import type { Mermaid } from 'mermaid';

export type DrawnDiagram = { source: string; width: number };

let loading: Promise<Mermaid> | null = null;
let drawn = 0;

function loadMermaid(): Promise<Mermaid> {
  loading ??= import('mermaid').then(
    (module) => module.default,
    (error: unknown) => {
      loading = null;
      throw error;
    },
  );
  return loading;
}

function themeColors() {
  const styles = getComputedStyle(document.documentElement);
  const token = (name: string) => styles.getPropertyValue(`--${name}`).trim();
  const [surface, sidebar, text, muted, line] = ['surface', 'sidebar', 'text', 'muted', 'line'].map(token);
  return {
    background: surface,
    primaryColor: sidebar,
    primaryTextColor: text,
    primaryBorderColor: muted,
    secondaryColor: line,
    tertiaryColor: surface,
    lineColor: muted,
    textColor: text,
    noteBkgColor: sidebar,
    noteTextColor: text,
    noteBorderColor: muted,
    dropShadow: 'none',
  };
}

/**
 * The drawing is shown as an image, so nothing in it can run, be clicked or change the styles of the page:
 * the text of a diagram often comes from an agent.
 */
function asImage(markup: string): DrawnDiagram {
  const svg = new DOMParser().parseFromString(markup, 'text/html').querySelector('svg');
  if (!svg) throw new Error('The diagram is empty.');
  const [, , width = 0, height = 0] = (svg.getAttribute('viewBox') ?? '').split(/[\s,]+/).map(Number);
  if (width > 0 && height > 0) {
    svg.setAttribute('width', String(width));
    svg.setAttribute('height', String(height));
  }
  return { source: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(svg))}`, width };
}

/** Draws a Mermaid diagram with the colors of the theme in use. It fails with the reason when the text has an error. */
export async function drawDiagram(text: string, dark: boolean): Promise<DrawnDiagram> {
  const mermaid = await loadMermaid();
  mermaid.initialize({
    startOnLoad: false,
    securityLevel: 'strict',
    suppressErrorRendering: true,
    htmlLabels: false,
    theme: 'base',
    // An image cannot use the fonts of the page, so the text is measured with one that every computer has.
    fontFamily: 'Arial, Helvetica, sans-serif',
    themeVariables: { ...themeColors(), darkMode: dark },
  });
  drawn += 1;
  const { svg } = await mermaid.render(`hatstand-diagram-${drawn}`, text);
  return asImage(svg);
}
