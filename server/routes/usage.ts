import { Router } from 'express';
import { imageRateLimiter, rateLimiter } from '../lib/limits.ts';

export const usageRouter = Router();

usageRouter.get('/', (req, res) => {
  const rawDeviceId = req.query.deviceId;
  const deviceId =
    typeof rawDeviceId === 'string' && rawDeviceId.trim().length >= 4
      ? rawDeviceId.trim().slice(0, 128)
      : 'anonymous-device';

  const { used, limit } = rateLimiter.getUsage(deviceId);
  const { used: imagesUsed, limit: imagesLimit } = imageRateLimiter.getUsage(deviceId);
  res.json({ used, limit, imagesUsed, imagesLimit });
});
