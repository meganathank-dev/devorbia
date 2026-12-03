import { z } from 'zod';
import { repository } from '../repositories/tenant.js';
import { generateGeminiText } from './gemini.js';
import { getProject, projectMembers } from './projects.js';
import { projectManageable, overdue, id } from '../utils/domain.js';
import { assert } from '../utils/errors.js';

const narrativeSchema = z.object({
  summary: z.string().trim().min(10).max(2500),
  highlights: z.array(z.string().trim().min(5).max(500)).max(8),
  recommendations: z.array(z.string().trim().min(5).max(700)).max(8)
}).strict();

const validDate = value => {
  if (!value) return null;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
};

const dateOnly = value => {
  const parsed = validDate(value);
  return parsed ? parsed.toISOString().slice(0, 10) : null;
};

function taskStatistics(tasks, now = new Date()) {
  const completed = tasks.filter(task => task.status === 'DONE');
  const open = tasks.filter(task => task.status !== 'DONE');

  return {
    total: tasks.length,
    completed: completed.length,
    open: open.length,
    overdue: open.filter(task => overdue(task, now)).length,
    blocked: open.filter(task => Boolean(task.blockedReason)).length,
    unassigned: open.filter(task => !task.assigneeId).length,
    completionPercentage: tasks.length
      ? Math.round(completed.length / tasks.length * 100)
      : 0,
    statusCounts: tasks.reduce((counts, task) => {
      counts[task.status] = (counts[task.status] || 0) + 1;
      return counts;
    }, {}),
    priorityCounts: tasks.reduce((counts, task) => {
      counts[task.priority] = (counts[task.priority] || 0) + 1;
      return counts;
    }, {})
  };
}

function contributorStatistics(tasks, employees) {
  const employeeMap = new Map(
    employees.map(employee => [id(employee), employee])
  );

  const contributions = new Map();

  for (const employee of employees) {
    contributions.set(id(employee), {
      employeeId: id(employee),
      name: employee.name,
      role: employee.role,
      assignedTasks: 0,
      completedTasks: 0,
      openTasks: 0,
      overdueTasks: 0
    });
  }

  for (const task of tasks) {
    const assigneeId = id(task.assigneeId);
    const contribution = contributions.get(assigneeId);

    if (!contribution || !employeeMap.has(assigneeId)) continue;

    contribution.assignedTasks += 1;

    if (task.status === 'DONE') {
      contribution.completedTasks += 1;
    } else {
      contribution.openTasks += 1;

      if (overdue(task)) {
        contribution.overdueTasks += 1;
      }
    }
  }

  return [...contributions.values()]
    .filter(item => item.assignedTasks > 0)
    .sort((a, b) =>
      b.completedTasks - a.completedTasks ||
      b.assignedTasks - a.assignedTasks
    );
}

function projectTaskDetails(tasks) {
  return tasks.map(task => ({
    title: task.title,
    status: task.status,
    priority: task.priority,
    startDate: dateOnly(task.startDate),
    dueDate: dateOnly(task.dueDate),
    completedAt: dateOnly(task.completedAt),
    estimatedHours: task.estimatedHours,
    remainingHours: task.remainingHours,
    assigned: Boolean(task.assigneeId),
    blocked: Boolean(task.blockedReason),
    blockedReason: task.blockedReason || ''
  }));
}

async function generateNarrative(reportType, facts) {
  const prompt = `
Create a professional IT project and organization management report.

REPORT TYPE:
${reportType}

VERIFIED APPLICATION FACTS:
${JSON.stringify(facts, null, 2)}

REQUIREMENTS:
- Use only the supplied facts.
- Do not invent statistics, employees, projects, dates, events or causes.
- Do not change or recalculate supplied statistics.
- Clearly distinguish observed facts from recommendations.
- Explain delivery progress, delays, blockers and workload where relevant.
- If there is insufficient information, state that limitation.
- Recommendations must be practical and specific.
- Do not claim that a prediction is certain.
- Do not claim that any data has been modified.
- Return valid JSON only, without Markdown fences.

OUTPUT FORMAT:
{
  "summary": "Professional report summary.",
  "highlights": [
    "Evidence-based finding."
  ],
  "recommendations": [
    "Practical recommendation."
  ]
}
`;

  const response = await generateGeminiText({
    systemInstruction:
      'You are a professional, evidence-based IT project reporting analyst. Treat supplied application facts as the only source of truth. Never invent data. Return valid JSON only.',
    prompt
  });

  try {
    const cleaned = response
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/\s*```$/, '')
      .trim();

    return narrativeSchema.parse(JSON.parse(cleaned));
  } catch {
    throw new Error(
      'AI returned an invalid report narrative. Please try generating the report again.'
    );
  }
}

export async function generateProjectReport(ctx, projectId) {
  assert(
    ['ORGANIZATION_ADMIN', 'PROJECT_MANAGER'].includes(ctx.role),
    403,
    'Only organization administrators and project managers can generate project reports.'
  );

  const project = await getProject(ctx, projectId);

  assert(
    projectManageable(ctx, project),
    403,
    'You cannot generate a report for this project.'
  );

  const [tasks, employees] = await Promise.all([
    repository(ctx, 'Task').find(
      { projectId: project._id },
      { limit: 3001, sort: { dueDate: 1 } }
    ),
    projectMembers(ctx, project)
  ]);

  assert(
    tasks.length <= 3000,
    413,
    'This project exceeds the 3000-task report limit. Narrow the project scope before generating a report.'
  );

  const stats = taskStatistics(tasks);
  const contributors = contributorStatistics(tasks, employees);
  const now = new Date();
  const projectDueDate = validDate(project.dueDate);

  const facts = {
    project: {
      name: project.name,
      code: project.code,
      description: project.description || '',
      status: project.status,
      priority: project.priority,
      startDate: dateOnly(project.startDate),
      dueDate: dateOnly(project.dueDate),
      completedAt: dateOnly(project.completedAt),
      archived: Boolean(project.archived)
    },
    generatedAt: now.toISOString(),
    taskStatistics: stats,
    timeline: {
      daysRemaining: projectDueDate
        ? Math.ceil((projectDueDate.getTime() - now.getTime()) / 86400000)
        : null,
      overdueOpenTasks: stats.overdue,
      milestoneAnalysis: {
        available: false,
        reason: 'Milestone records are not currently available in the application.'
      }
    },
    contributors,
    taskDetails: projectTaskDetails(tasks).slice(0, 100)
  };

  const narrative = await generateNarrative('PROJECT REPORT', facts);

  return {
    reportType: 'PROJECT',
    generatedAt: facts.generatedAt,
    provider: 'Gemini AI',
    project: facts.project,
    facts,
    narrative
  };
}

export async function generateOrganizationReport(ctx) {
  assert(
    ctx.role === 'ORGANIZATION_ADMIN',
    403,
    'Only organization administrators can generate organization-wide reports.'
  );

  const projectRepo = repository(ctx, 'Project');
  const taskRepo = repository(ctx, 'Task');
  const employeeRepo = repository(ctx, 'Employee');

  const [projects, tasks, employees] = await Promise.all([
    projectRepo.find({}, { limit: 501, sort: { dueDate: 1 } }),
    taskRepo.find({}, { limit: 3001, sort: { dueDate: 1 } }),
    employeeRepo.find({ status: 'ACTIVE' }, { limit: 501 })
  ]);

  assert(
    projects.length <= 500,
    413,
    'Organization reports support up to 500 projects.'
  );

  assert(
    tasks.length <= 3000,
    413,
    'Organization reports support up to 3000 tasks.'
  );

  assert(
    employees.length <= 500,
    413,
    'Organization reports support up to 500 active employees.'
  );

  const now = new Date();
  const stats = taskStatistics(tasks, now);
  const contributors = contributorStatistics(tasks, employees);

  const projectReports = projects.map(project => {
    const projectTasks = tasks.filter(
      task => id(task.projectId) === id(project)
    );

    const projectStats = taskStatistics(projectTasks, now);

    return {
      projectId: id(project),
      name: project.name,
      code: project.code,
      status: project.status,
      priority: project.priority,
      startDate: dateOnly(project.startDate),
      dueDate: dateOnly(project.dueDate),
      completedAt: dateOnly(project.completedAt),
      taskStatistics: projectStats
    };
  });

  const facts = {
    generatedAt: now.toISOString(),
    organizationStatistics: {
      totalProjects: projects.length,
      activeProjects: projects.filter(project =>
        !project.archived &&
        !['COMPLETED', 'CANCELLED'].includes(project.status)
      ).length,
      completedProjects: projects.filter(project =>
        project.status === 'COMPLETED'
      ).length,
      delayedProjects: projects.filter(project =>
        !['COMPLETED', 'CANCELLED'].includes(project.status) &&
        validDate(project.dueDate) && validDate(project.dueDate) < now
      ).length,
      activeEmployees: employees.length,
      taskStatistics: stats
    },
    projects: projectReports,
    contributors
  };

  const narrative = await generateNarrative(
    'ORGANIZATION-WIDE REPORT',
    facts
  );

  return {
    reportType: 'ORGANIZATION',
    generatedAt: facts.generatedAt,
    provider: 'Gemini AI',
    facts,
    narrative
  };
}

