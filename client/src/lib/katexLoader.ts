export type KatexRenderer = {
  renderToString: (
    tex: string,
    options?: { throwOnError?: boolean; displayMode?: boolean; strict?: boolean },
  ) => string;
};

let katexPromise: Promise<KatexRenderer | null> | null = null;
let loadedKatex: KatexRenderer | null = null;

export function getLoadedKatex(): KatexRenderer | null {
  return loadedKatex;
}

export async function loadKatex(): Promise<KatexRenderer | null> {
  if (loadedKatex) return loadedKatex;
  if (!katexPromise) {
    katexPromise = Promise.all([
      import('katex'),
      import('katex/dist/katex.min.css'),
    ])
      .then(([mod]) => {
        const renderer = (mod.default ?? mod) as KatexRenderer;
        loadedKatex = renderer;
        return renderer;
      })
      .catch(() => null);
  }
  return katexPromise;
}
