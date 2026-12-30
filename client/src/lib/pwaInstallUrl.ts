/**
 * Pure helper to determine safe PWA install link behavior across
 * AI Studio private preview (ais-dev-), shared/published apps, and localhost.
 */

export interface PwaInstallTarget {
  isPrivatePreview: boolean;
  /** Safe public URL to open externally when live, or null if preview is unpublished/private. */
  externalUrl: string | null;
  /** URL text users can copy for use once published. */
  copyableUrl: string;
}

export function resolvePwaInstallTarget(origin: string): PwaInstallTarget {
  const cleanOrigin = origin.trim().replace(/\/+$/, '');
  if (!cleanOrigin) {
    return {
      isPrivatePreview: false,
      externalUrl: null,
      copyableUrl: '',
    };
  }

  // AI Studio private dev preview links return Google 403 outside AI Studio,
  // and their paired ais-pre- URL returns 404 until the user publishes/shares the app.
  if (cleanOrigin.includes('//ais-dev-') && cleanOrigin.endsWith('.run.app')) {
    const publishedCandidate = `${cleanOrigin.replace('//ais-dev-', '//ais-pre-')}/`;
    return {
      isPrivatePreview: true,
      externalUrl: null,
      copyableUrl: publishedCandidate,
    };
  }

  return {
    isPrivatePreview: false,
    externalUrl: `${cleanOrigin}/`,
    copyableUrl: `${cleanOrigin}/`,
  };
}
