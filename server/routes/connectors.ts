import { Router } from 'express';
import type { ConnectorCredentials, ConnectorId } from '../../client/src/lib/connectors.ts';
import { verifyConnectorCredentials } from '../lib/connectors.ts';

export const connectorsRouter = Router();

connectorsRouter.post('/verify', async (req, res) => {
  const body = (req.body ?? {}) as {
    connectorId?: unknown;
    credentials?: unknown;
  };

  const connectorId = typeof body.connectorId === 'string' ? (body.connectorId as ConnectorId) : null;
  if (!connectorId) {
    res.status(400).json({ ok: false, error: 'Missing connectorId.' });
    return;
  }

  const credentials = (body.credentials ?? {}) as ConnectorCredentials;
  const result = await verifyConnectorCredentials(connectorId, credentials);
  res.status(result.ok ? 200 : 400).json(result);
});
