import { GoogleGenAI } from '@google/genai';
import { Router, type Response } from 'express';

export const tasksRouter = Router();

const MODEL_ID = 'gemini-helium';

const ALLOWED_TASK_TOOLS = new Set([
  'create_image',
  'create_video',
  'create_animation',
  'schedule_task',
  'list_tasks',
  'pause_task',
  'delete_task',
  'remind',
]);

let cachedClient: GoogleGenAI | null = null;

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }
  if (!cachedClient) {
    cachedClient = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
  }
  return cachedClient;
}

const TASK_TOOLS = [
  {
    type: 'function' as const,
    name: 'create_image',
    description: 'Create a picture right now from a student prompt.',
    parameters: {
      type: 'object',
      properties: {
        prompt: {
          type: 'string',
          description: 'What image to generate.',
        },
      },
      required: ['prompt'],
    },
  },
  {
    type: 'function' as const,
    name: 'create_video',
    description: 'Start a short educational video from a student idea.',
    parameters: {
      type: 'object',
      properties: {
        idea: {
          type: 'string',
          description: 'Short description of the video to create.',
        },
      },
      required: ['idea'],
    },
  },
  {
    type: 'function' as const,
    name: 'create_animation',
    description: 'Create a free 2D educational animation.',
    parameters: {
      type: 'object',
      properties: {
        topic: {
          type: 'string',
          description: 'The educational topic to animate.',
        },
        style: {
          type: 'string',
          description: 'Visual style such as clean, educational, or playful.',
        },
        length: {
          type: 'number',
          description: 'Duration in seconds (between 10 and 30).',
        },
      },
      required: ['topic'],
    },
  },
  {
    type: 'function' as const,
    name: 'schedule_task',
    description:
      'Schedule a recurring or one-time task (reminder, image, animation, or video) to run when the student opens AUREX.',
    parameters: {
      type: 'object',
      properties: {
        type: {
          type: 'string',
          enum: ['reminder', 'image', 'animation', 'video'],
          description: 'Type of task.',
        },
        prompt: {
          type: 'string',
          description: 'Short clear description of the task or reminder.',
        },
        repeat: {
          type: 'string',
          enum: ['once', 'daily', 'weekly'],
          description: 'How often the task repeats.',
        },
        time: {
          type: 'string',
          description:
            'Requested time in natural readable form preserving weekday/time, e.g. "6:00 PM", "Sunday 9:00 AM", "18:30".',
        },
      },
      required: ['type', 'prompt', 'repeat', 'time'],
    },
  },
  {
    type: 'function' as const,
    name: 'list_tasks',
    description: 'List the student’s saved tasks.',
    parameters: {
      type: 'object',
      properties: {},
    },
  },
  {
    type: 'function' as const,
    name: 'pause_task',
    description: 'Pause an active task by its ID.',
    parameters: {
      type: 'object',
      properties: {
        id: {
          type: 'string',
          description: 'The task ID from the provided task list.',
        },
      },
      required: ['id'],
    },
  },
  {
    type: 'function' as const,
    name: 'delete_task',
    description: 'Delete a saved task by its ID.',
    parameters: {
      type: 'object',
      properties: {
        id: {
          type: 'string',
          description: 'The task ID from the provided task list.',
        },
      },
      required: ['id'],
    },
  },
  {
    type: 'function' as const,
    name: 'remind',
    description: 'Set a one-time study reminder for the student.',
    parameters: {
      type: 'object',
      properties: {
        text: {
          type: 'string',
          description: 'What to remind the student about.',
        },
        time: {
          type: 'string',
          description: 'Time for the reminder, e.g. "6:00 PM" or "tomorrow 7:30 AM".',
        },
      },
      required: ['text', 'time'],
    },
  },
];

function isRateLimitError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const status = Number((err as { status?: unknown }).status);
  const msg = String((err as { message?: unknown }).message ?? '');
  return status === 429 || /429|RESOURCE_EXHAUSTED|quota|rate limit/i.test(msg);
}

function sendError(res: Response, err: unknown, fallbackMessage: string): void {
  if (isRateLimitError(err)) {
    res.status(429).json({
      error: 'AUREX is busy right now. Please try again in a moment.',
    });
    return;
  }
  const msg = err instanceof Error ? err.message : fallbackMessage;
  console.error('[tasks-route]', msg);
  res.status(500).json({ error: fallbackMessage });
}

interface TaskSummaryInput {
  id: string;
  type: string;
  prompt: string;
  repeat: string;
  timeLabel: string;
  status: string;
}

/** POST /api/tasks/agent — Interpret natural language task requests via Gemini function calling. */
tasksRouter.post('/agent', async (req, res) => {
  try {
    const message = String(req.body?.message ?? '').trim().slice(0, 600);
    const timezone = String(req.body?.timezone ?? 'UTC').slice(0, 80);
    const nowIso = String(req.body?.nowIso ?? new Date().toISOString()).slice(0, 64);
    const existingTasks: TaskSummaryInput[] = Array.isArray(req.body?.tasks)
      ? req.body.tasks.slice(0, 40).map((t: Record<string, unknown>) => ({
          id: String(t?.id ?? '').slice(0, 64),
          type: String(t?.type ?? 'reminder').slice(0, 20),
          prompt: String(t?.prompt ?? '').slice(0, 140),
          repeat: String(t?.repeat ?? 'once').slice(0, 20),
          timeLabel: String(t?.timeLabel ?? '').slice(0, 40),
          status: String(t?.status ?? 'active').slice(0, 20),
        }))
      : [];

    if (!message) {
      res.status(400).json({ error: 'Message is required.' });
      return;
    }

    const ai = getAiClient();
    const tasksContext =
      existingTasks.length > 0
        ? existingTasks
            .map(
              (t) =>
                `- id="${t.id}" type=${t.type} status=${t.status} repeat=${t.repeat} time="${t.timeLabel}" prompt="${t.prompt}"`,
            )
            .join('\n')
        : '(no saved tasks yet)';

    const systemInstruction = [
      'You are the AUREX Tasks assistant for students.',
      'Be honest, concise, and friendly. Always remember: tasks run when the student opens AUREX.',
      'STRICT RULES:',
      '- Use ONLY the 8 declared tools: create_image, create_video, create_animation, schedule_task, list_tasks, pause_task, delete_task, remind.',
      '- NEVER sign in to other websites, NEVER ask for passwords, and NEVER browse the web on the student’s behalf.',
      '- If the student asks to remember something once, call remind(text, time) or schedule_task(type="reminder", repeat="once", ...).',
      '- If the student asks for a recurring reminder, image, animation, or video, call schedule_task(type, prompt, repeat, time).',
      '- If the student asks to pause/delete a task, match it by ID from the saved list below and call pause_task(id) or delete_task(id).',
      '- If the student asks to see their tasks, call list_tasks().',
      '- If the student asks to immediately make an image/video/animation without a schedule, call create_image, create_video, or create_animation.',
      '- Keep any text reply short (1–2 sentences) and remind the student to tap Confirm before a task is saved.',
      `Current local time: ${nowIso} (timezone: ${timezone}).`,
      `Saved tasks:\n${tasksContext}`,
    ].join('\n');

    const interaction = await ai.interactions.create({
      model: MODEL_ID,
      system_instruction: systemInstruction,
      input: message,
      tools: TASK_TOOLS,
      generation_config: { thinking_level: 'low' },
      store: false,
    });

    const rawCalls = (interaction.steps ?? []).filter(
      (step): step is Extract<typeof step, { type: 'function_call' }> =>
        step.type === 'function_call',
    );

    const toolCalls = rawCalls
      .filter((call) => call.name && ALLOWED_TASK_TOOLS.has(call.name))
      .map((call) => ({
        name: call.name,
        arguments:
          call.arguments && typeof call.arguments === 'object'
            ? (call.arguments as Record<string, unknown>)
            : {},
      }));

    const reply = String(interaction.output_text ?? '').trim();

    res.status(200).json({
      reply:
        reply ||
        (toolCalls.length > 0
          ? 'Review the details below and tap Confirm to save.'
          : 'Try asking me to remind you about homework or schedule a weekly animation.'),
      toolCalls,
    });
  } catch (err) {
    sendError(res, err, 'Could not understand that task right now. Please try again.');
  }
});
