import { Router } from 'express';
import { listModels } from '../intelligence/modelRegistry.ts';
import { INTELLIGENCE_MODE_POLICIES } from '../intelligence/modes.ts';
import { diagnosticsStore, modelHealthMonitor } from '../intelligence/performance.ts';

export const intelligenceRouter = Router();

intelligenceRouter.get('/registry', (_req, res) => {
  res.status(200).json({
    models: listModels(),
  });
});

intelligenceRouter.get('/modes', (_req, res) => {
  res.status(200).json({
    modes: INTELLIGENCE_MODE_POLICIES,
  });
});

intelligenceRouter.get('/health', (_req, res) => {
  res.status(200).json({
    models: modelHealthMonitor.getSnapshots(),
  });
});

intelligenceRouter.get('/diagnostics', (req, res) => {
  const rawLimit = Number(req.query.limit);
  const limit = Number.isFinite(rawLimit) ? Math.max(1, Math.min(rawLimit, 200)) : 50;
  res.status(200).json({
    summary: diagnosticsStore.getSummary(),
    recent: diagnosticsStore.getRecent(limit),
    privacyNotice: 'Diagnostics exclude raw prompts, user identifiers, API keys, and credentials.',
  });
});
