import { z } from 'zod';
import { generateGeminiText } from './gemini.js';
import { analysisContext } from './intelligence.js';
import { getProject } from './projects.js';
import { projectManageable, overdue } from '../utils/domain.js';
import { assert } from '../utils/errors.js';

const riskSchema = z.object({
  overallRisk: z.enum(['HIGH', 'MEDIUM', 'LOW']),
  summary: z.string().trim().min(10).max(2000),
  risks: z.array(z.object({
    severity: z.enum(['HIGH', 'MEDIUM', 'LOW']),
    category: z.enum([
      'SCHEDULE',
      'BLOCKER',
      'CAPACITY',
      'ASSIGNMENT',
      'DEPENDENCY',
      'DELIVERY'
    ]),
    title: z.string().trim().min(3).max(160),
    explanation: z.string().trim().min(10).max(1200),
    evidence: z.array(z.string().trim().min(1).max(300)).max(6),
    recommendation: z.string().trim().min(10).max(1000)
  }).strict()).max(8),
  immediateActions: z.array(z.string().trim().min(5).max(500)).max(8)
}).strict();

const dateOnly = value => new Date(value).toISOString().slice(0, 10);

export async function analyzeProjectRisks(ctx, projectId) {
  assert(
    ['ORGANIZATION_ADMIN', 'PROJECT_MANAGER'].includes(ctx.role),
    403,
    'Only organization administrators and project managers can run AI risk analysis.'
  );

  const project = await getProject(ctx, projectId);

  assert(
    projectManageable(ctx, project),
    403,
    'You cannot analyze risks for this project.'
  );

  assert(
    !project.archived &&
    !['COMPLETED', 'CANCELLED'].includes(project.status),
    409,
    'Risk analysis is available only for active or ongoing projects.'
  );

  const context = await analysisContext(ctx, projectId);
  const tasks = context.tasks;
  const now = new Date();

  assert(
    tasks.length > 0,
    422,
    'Add project tasks before running AI risk analysis.'
  );

  const health = context.provider.health(
    project,
    tasks,
    context.loads,
    context.leaves
  );

  const openTasks = tasks.filter(task => task.status !== 'DONE');
  const blockedTasks = openTasks.filter(task =>
    task.blockedReason ||
    task.dependencies?.some(dependency =>
      tasks.find(item => String(item._id) === String(dependency))?.status !== 'DONE'
    )
  );
  const unassignedTasks = openTasks.filter(task => !task.assigneeId);
  const overdueTasks = openTasks.filter(task => overdue(task, now));
  const dueSoonTasks = openTasks.filter(task => {
    const due = new Date(task.dueDate);
    const days = (due.getTime() - now.getTime()) / 86400000;
    return days >= 0 && days <= 7;
  });

  const taskDetails = openTasks
    .map(task => ({
      title: task.title,
      status: task.status,
      priority: task.priority,
      dueDate: dateOnly(task.dueDate),
      remainingHours: task.remainingHours,
      estimatedHours: task.estimatedHours,
      assigned: Boolean(task.assigneeId),
      blocked: Boolean(
        task.blockedReason ||
        task.dependencies?.some(dependency =>
          tasks.find(item => String(item._id) === String(dependency))?.status !== 'DONE'
        )
      ),
      blockedReason: task.blockedReason || ''
    }))
    .sort((a, b) => {
      const priority = { CRITICAL: 4, HIGH: 3, MEDIUM: 2, LOW: 1 };
      return (
        Number(b.blocked) - Number(a.blocked) ||
        Number(priority[b.priority] || 0) - Number(priority[a.priority] || 0) ||
        new Date(a.dueDate) - new Date(b.dueDate)
      );
    })
    .slice(0, 80);

  const facts = {
    project: {
      name: project.name,
      description: project.description || '',
      priority: project.priority,
      status: project.status,
      startDate: dateOnly(project.startDate),
      dueDate: dateOnly(project.dueDate)
    },
    health: {
      score: health.score,
      level: health.level,
      progress: health.progress,
      daysLeft: health.daysLeft,
      reasons: health.reasons
    },
    taskCounts: {
      total: tasks.length,
      completed: tasks.length - openTasks.length,
      open: openTasks.length,
      overdue: overdueTasks.length,
      dueWithinSevenDays: dueSoonTasks.length,
      blocked: blockedTasks.length,
      unassigned: unassignedTasks.length
    },
    workload: {
      overloadedContributors: context.loads.filter(load => {
        const assignedIds = openTasks.map(task => String(task.assigneeId || ''));
        return load.overloaded && assignedIds.includes(String(load.employeeId));
      }).length
    },
    openTaskDetails: taskDetails
  };

  const prompt = `
Assess delivery risks for this IT project using only the supplied facts.

PROJECT FACTS:
${JSON.stringify(facts, null, 2)}

INSTRUCTIONS:
- Identify practical risks that are supported by the supplied facts.
- Do not invent people, task names, dates, causes, metrics, or events.
- Do not treat an unassigned task as automatically overdue or blocked.
- Distinguish current problems from possible future risks.
- Use HIGH only for serious or urgent delivery threats.
- Use MEDIUM for meaningful risks that need attention.
- Use LOW for minor risks or a generally controlled situation.
- If evidence is limited, clearly state that limitation.
- Recommendations must be specific, realistic, and actionable.
- Do not recommend changing data automatically.
- Do not claim that a prediction is certain.
- Return JSON only, without Markdown fences.

OUTPUT FORMAT:
{
  "overallRisk": "LOW",
  "summary": "Short evidence-based project risk summary.",
  "risks": [
    {
      "severity": "MEDIUM",
      "category": "SCHEDULE",
      "title": "Risk title",
      "explanation": "Explain the risk using the supplied facts.",
      "evidence": ["A factual observation from the supplied data."],
      "recommendation": "A practical corrective action."
    }
  ],
  "immediateActions": [
    "A specific action the project team should review."
  ]
}
`;

  const response = await generateGeminiText({
    systemInstruction:
      'You are an evidence-based IT project risk analyst. Use only supplied project facts. Never invent evidence. Return valid JSON only.',
    prompt
  });

  let parsed;

  try {
    const cleaned = response
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/\s*```$/, '')
      .trim();

    parsed = JSON.parse(cleaned);

    if (Array.isArray(parsed.risks)) {
      parsed.risks = parsed.risks.map(risk => ({
        ...risk,
        category: risk.category === 'RESOURCE'
          ? 'CAPACITY'
          : risk.category
      }));
    }
  } catch {
    throw new Error('Gemini returned an invalid risk assessment. Please try again.');
  }

  const result = riskSchema.parse(parsed);

  return {
    projectId: String(project._id),
    projectName: project.name,
    generatedAt: new Date().toISOString(),
    provider: 'Gemini AI',
    health,
    facts: {
      totalTasks: facts.taskCounts.total,
      completedTasks: facts.taskCounts.completed,
      openTasks: facts.taskCounts.open,
      overdueTasks: facts.taskCounts.overdue,
      dueWithinSevenDays: facts.taskCounts.dueWithinSevenDays,
      blockedTasks: facts.taskCounts.blocked,
      unassignedTasks: facts.taskCounts.unassigned,
      overloadedContributors: facts.workload.overloadedContributors
    },
    ...result
  };
}
