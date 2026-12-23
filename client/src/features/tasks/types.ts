export type TaskType = 'reminder' | 'image' | 'animation' | 'video';
export type TaskRepeat = 'once' | 'daily' | 'weekly';
export type TaskFilter = 'all' | 'today' | 'paused';
export type TaskStatus = 'active' | 'paused' | 'completed';

export type TaskToolName =
  | 'create_image'
  | 'create_video'
  | 'create_animation'
  | 'schedule_task'
  | 'list_tasks'
  | 'pause_task'
  | 'delete_task'
  | 'remind';

export interface AurexTask {
  id: string;
  type: TaskType;
  prompt: string;
  repeat: TaskRepeat;
  timeLabel: string;
  scheduledHour: number;
  scheduledMinute: number;
  weekday?: number;
  nextRunAt: number;
  timezone: string;
  status: TaskStatus;
  /** Toggle shown for image and video tasks ("Run when I open AUREX"). */
  runOnOpen: boolean;
  /** True when a scheduled video is ready and waiting for explicit student approval. */
  needsVideoApproval?: boolean;
  durationSec?: number;
  style?: string;
  lastRunAt?: number;
  createdAt: number;
}

export interface PendingTaskProposal {
  id: string;
  kind: 'schedule' | 'immediate_image' | 'immediate_video' | 'immediate_animation' | 'pause' | 'delete';
  type: TaskType;
  prompt: string;
  repeat: TaskRepeat;
  timeLabel: string;
  scheduledHour: number;
  scheduledMinute: number;
  weekday?: number;
  nextRunAt: number;
  timezone: string;
  runOnOpen: boolean;
  targetTaskId?: string;
  durationSec?: number;
  style?: string;
}

export const TASK_FILTERS: readonly TaskFilter[] = ['all', 'today', 'paused'] as const;

export const ALLOWED_TASK_TOOLS: ReadonlySet<TaskToolName> = new Set<TaskToolName>([
  'create_image',
  'create_video',
  'create_animation',
  'schedule_task',
  'list_tasks',
  'pause_task',
  'delete_task',
  'remind',
]);
