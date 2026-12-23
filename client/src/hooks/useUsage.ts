import { useCallback, useEffect, useState } from 'react';
import {
  DAILY_MESSAGES_PER_DEVICE,
  IMAGES_PER_DEVICE_PER_DAY,
} from '../../../config/limits';

export interface UsageState {
  used: number;
  limit: number;
  imagesUsed: number;
  imagesLimit: number;
}

export function useUsage(deviceId: string) {
  const [usage, setUsage] = useState<UsageState>({
    used: 0,
    limit: DAILY_MESSAGES_PER_DEVICE,
    imagesUsed: 0,
    imagesLimit: IMAGES_PER_DEVICE_PER_DAY,
  });

  const refreshUsage = useCallback(async () => {
    try {
      const res = await fetch(`/api/usage?deviceId=${encodeURIComponent(deviceId)}`);
      if (!res.ok) return;
      const data = (await res.json()) as {
        used?: unknown;
        limit?: unknown;
        imagesUsed?: unknown;
        imagesLimit?: unknown;
      };
      setUsage((prev) => ({
        used: typeof data.used === 'number' ? data.used : prev.used,
        limit: typeof data.limit === 'number' ? data.limit : prev.limit,
        imagesUsed: typeof data.imagesUsed === 'number' ? data.imagesUsed : prev.imagesUsed,
        imagesLimit: typeof data.imagesLimit === 'number' ? data.imagesLimit : prev.imagesLimit,
      }));
    } catch {
      // Keep last known usage when offline
    }
  }, [deviceId]);

  useEffect(() => {
    void refreshUsage();
  }, [refreshUsage]);

  const remaining = Math.max(0, usage.limit - usage.used);
  const imagesRemaining = Math.max(0, usage.imagesLimit - usage.imagesUsed);

  return {
    used: usage.used,
    limit: usage.limit,
    remaining,
    imagesUsed: usage.imagesUsed,
    imagesLimit: usage.imagesLimit,
    imagesRemaining,
    refreshUsage,
    setUsage,
  };
}
