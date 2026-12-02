
import { z } from 'zod';
import { generateGeminiText } from './gemini.js';
import { getProject } from './projects.js';
import { projectManageable } from '../utils/domain.js';
import { assert } from '../utils/errors.js';

const generatedTaskSchema = z.object({
  title: z.string().trim().min(2).max(180),
  description: z.string().max(8000).default(''),
  priority: z.enum(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  estimatedHours: z.number().min(0.25).max(1000),
  complexity: z.number().int().min(1).max(5),
  requiredSkills: z.array(z.string().trim().min(1).max(40)).max(30).default([])
}).strict();

const generatedTasksSchema = z.array(generatedTaskSchema).min(1).max(20);

function dateOnly(value) {
  return new Date(value).toISOString().slice(0, 10);
}

export async function generateProjectTasks(ctx, projectId) {
  assert(
    ['ORGANIZATION_ADMIN', 'PROJECT_MANAGER'].includes(ctx.role),
    403,
    'Only organization administrators and project managers can generate project tasks.'
  );

  const project = await getProject(ctx, projectId);

  assert(
    projectManageable(ctx, project),
    403,
    'You cannot generate tasks for this project.'
  );

  assert(
    !project.archived &&
    !['COMPLETED', 'CANCELLED'].includes(project.status),
    409,
    'Reopen this project before generating tasks.'
  );

  const prompt = `
Create a practical project task breakdown.

PROJECT:
Name: ${project.name}
Description: ${project.description || 'No description provided'}
Priority: ${project.priority}
Start date: ${dateOnly(project.startDate)}
Due date: ${dateOnly(project.dueDate)}
Required skills: ${(project.requiredSkills || []).join(', ') || 'Not specified'}
Tags: ${(project.tags || []).join(', ') || 'None'}

REQUIREMENTS:
- Generate between 5 and 15 meaningful tasks.
- Cover the complete project lifecycle.
- Use clear, actionable task titles.
- Avoid duplicate or overlapping tasks.
- Keep estimated hours realistic.
- Use only the supplied project date range.
- Schedule tasks in a logical order.
- Use dependencies in the descriptions when relevant, but do not invent database IDs.
- Do not assign employees.
- Return only valid JSON.
- Do not use Markdown code fences.

OUTPUT FORMAT:
{
  "tasks": [
    {
      "title": "Task title",
      "description": "What needs to be completed",
      "priority": "MEDIUM",
      "startDate": "YYYY-MM-DD",
      "dueDate": "YYYY-MM-DD",
      "estimatedHours": 8,
      "complexity": 2,
      "requiredSkills": ["JavaScript"]
    }
  ]
}
`;

  const response = await generateGeminiText({
    systemInstruction:
      'You are a professional IT project planning assistant. Generate realistic and structured project tasks. Return JSON only.',
    prompt
  });

  let parsed;

  try {
    const cleaned = response
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/\s*```$/, '')
      .trim();

    parsed = JSON.parse(cleaned);
  } catch {
    throw new Error('Gemini returned an invalid task plan. Please try again.');
  }

  const tasks = generatedTasksSchema.parse(parsed.tasks);

  const projectStart = dateOnly(project.startDate);
  const projectEnd = dateOnly(project.dueDate);

  for (const task of tasks) {
    assert(
      task.startDate >= projectStart &&
      task.dueDate <= projectEnd &&
      task.dueDate >= task.startDate,
      422,
      `Generated dates for "${task.title}" fall outside the project schedule.`
    );
  }

  return {
    projectId: project._id,
    projectName: project.name,
    generatedCount: tasks.length,
    requiresApproval: true,
    tasks: tasks.map(task => ({
      ...task,
      projectId: project._id.toString(),
      assigneeId: null,
      teamId: null,
      remainingHours: task.estimatedHours,
      tags: [],
      dependencies: [],
      blockedReason: ''
    }))
  };
}
