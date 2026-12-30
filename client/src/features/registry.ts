import type { Translations } from '../lib/i18n';

export type FeatureModeId = 'chat' | 'homework' | 'classwork' | 'image' | 'animate' | 'tasks';

export interface FeatureMode {
  id: FeatureModeId;
  enabled: boolean;
  labelKey: keyof Translations;
}

export const FEATURE_MODES: FeatureMode[] = [
  { id: 'chat', enabled: true, labelKey: 'mode_chat' },
  { id: 'homework', enabled: true, labelKey: 'mode_homework' },
  { id: 'classwork', enabled: true, labelKey: 'mode_classwork' },
  { id: 'image', enabled: true, labelKey: 'mode_image' },
  { id: 'animate', enabled: true, labelKey: 'mode_animate' },
  { id: 'tasks', enabled: true, labelKey: 'mode_tasks' },
];
