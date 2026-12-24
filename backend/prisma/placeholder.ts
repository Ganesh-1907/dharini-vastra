import sharp from 'sharp';

/** Draws a clearly labelled placeholder for sample products: a folded saree, or its pallu, in the item's colour. */
export type Motif = 'butta' | 'checks' | 'brocade' | 'plain' | 'stripes';
export interface Placeholder { body: string; border: string; motif: Motif; view: 'folded' | 'drape' }

const lotus = (x: number, y: number, s: number, fill: string, opacity = 1) =>
  `<g transform="translate(${x} ${y}) scale(${s})" fill="${fill}" opacity="${opacity}"><path d="M0-22C7-12 7-3 0 5C-7-3-7-12 0-22Z"/><path d="M-4 5C-14 1-18-8-16-17C-7-14-3-6-4 5Z"/><path d="M4 5C14 1 18-8 16-17C7-14 3-6 4 5Z"/><path d="M-6 7C-17 8-25 2-27-7C-17-7-9-2-6 7Z"/><path d="M6 7C17 8 25 2 27-7C17-7 9-2 6 7Z"/></g>`;

function pattern(motif: Motif): string {
  const g = '#F0C869';
  if (motif === 'butta') return `<pattern id="m" width="96" height="96" patternUnits="userSpaceOnUse">${lotus(24, 28, 0.42, g, 0.85)}${lotus(72, 76, 0.42, g, 0.85)}</pattern>`;
  if (motif === 'checks') return `<pattern id="m" width="72" height="72" patternUnits="userSpaceOnUse"><path d="M0 36H72M36 0V72" stroke="${g}" stroke-width="3" opacity=".55"/><path d="M0 0H72M0 0V72" stroke="#000" stroke-width="16" opacity=".12"/></pattern>`;
  if (motif === 'brocade') return `<pattern id="m" width="120" height="120" patternUnits="userSpaceOnUse"><path d="M60 4L116 60L60 116L4 60Z" fill="none" stroke="${g}" stroke-width="2.5" opacity=".7"/>${lotus(60, 66, 0.9, g, 0.8)}${lotus(0, 6, 0.4, g, 0.7)}${lotus(120, 6, 0.4, g, 0.7)}</pattern>`;
  if (motif === 'stripes') return `<pattern id="m" width="48" height="48" patternUnits="userSpaceOnUse"><path d="M12 0V48" stroke="${g}" stroke-width="2" opacity=".5"/><path d="M36 0V48" stroke="#fff" stroke-width="8" opacity=".09"/></pattern>`;
  return `<pattern id="m" width="6" height="6" patternUnits="userSpaceOnUse"><path d="M0 0L6 6" stroke="#fff" stroke-width=".6" opacity=".14"/></pattern>`;
}
/** Temple border: a row of small stepped peaks between zari lines. */
const templeRow = (x: number, y: number, w: number, step: number, fill: string) => {
  let d = '';
  for (let i = 0; i < w / step; i++) d += `M${x + i * step} ${y}l${step / 2}-${step * 0.8}l${step / 2} ${step * 0.8}z`;
  return `<path d="${d}" fill="${fill}"/>`;
};

export async function drawPlaceholder(p: Placeholder): Promise<Buffer> {
  const W = 1200;
  const H = 1600;
  const gold = '#D9A441';
  const folded = `
    <g filter="url(#shadow)">
      <rect x="190" y="330" width="820" height="900" rx="10" fill="${p.body}"/><rect x="190" y="330" width="820" height="900" rx="10" fill="url(#m)"/>
      <rect x="190" y="330" width="820" height="900" rx="10" fill="url(#folds)"/>
    </g>
    <g><rect x="190" y="1010" width="820" height="220" fill="${p.border}"/><rect x="190" y="1010" width="820" height="10" fill="${gold}"/><rect x="190" y="1030" width="820" height="4" fill="${gold}"/>
      ${templeRow(190, 1010, 820, 41, p.border)}
      ${Array.from({ length: 9 }, (_, i) => lotus(236 + i * 91, 1128, 1.15, gold)).join('')}
      <rect x="190" y="1186" width="820" height="4" fill="${gold}"/><rect x="190" y="1204" width="820" height="14" fill="${gold}"/></g>`;
  const drape = `
    <g filter="url(#shadow)"><path id="cloth" d="M330 230C520 190 700 200 880 240C905 560 885 980 930 1370C740 1330 500 1330 270 1380C320 980 300 600 330 230Z" fill="${p.body}"/></g>
    <clipPath id="c"><path d="M330 230C520 190 700 200 880 240C905 560 885 980 930 1370C740 1330 500 1330 270 1380C320 980 300 600 330 230Z"/></clipPath>
    <g clip-path="url(#c)"><rect width="1200" height="1600" fill="url(#m)"/>
      <rect x="0" y="820" width="1200" height="600" fill="${p.border}"/>${templeRow(200, 820, 800, 50, p.border)}
      ${[838, 1000, 1160].map((y) => `<rect x="0" y="${y}" width="1200" height="8" fill="${gold}"/><rect x="0" y="${y + 16}" width="1200" height="3" fill="${gold}"/>`).join('')}
      ${Array.from({ length: 8 }, (_, i) => lotus(290 + i * 92, 936, 1.2, gold)).join('')}${Array.from({ length: 6 }, (_, i) => lotus(310 + i * 118, 1096, 1.5, gold)).join('')}
      ${Array.from({ length: 40 }, (_, i) => `<rect x="${260 + i * 18}" y="1200" width="5" height="180" fill="${gold}" opacity=".7"/>`).join('')}
      <rect width="1200" height="1600" fill="url(#pleats)"/></g>`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><defs>${pattern(p.motif)}
    <linearGradient id="bg" x2="0" y2="1"><stop stop-color="#F7EBD6"/><stop offset="1" stop-color="#EAD6B8"/></linearGradient>
    <linearGradient id="folds" x2="0" y2="1"><stop stop-color="#fff" stop-opacity=".2"/><stop offset=".12" stop-color="#000" stop-opacity=".04"/><stop offset=".33" stop-color="#000" stop-opacity=".2"/><stop offset=".345" stop-color="#fff" stop-opacity=".16"/><stop offset=".7" stop-color="#000" stop-opacity=".12"/><stop offset="1" stop-color="#000" stop-opacity=".25"/></linearGradient>
    <linearGradient id="pleats" x1="0" x2=".17" spreadMethod="reflect"><stop stop-color="#000" stop-opacity=".26"/><stop offset=".6" stop-color="#fff" stop-opacity=".1"/><stop offset="1" stop-color="#000" stop-opacity=".05"/></linearGradient>
    <filter id="shadow" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="0" dy="26" stdDeviation="26" flood-color="#4a1a10" flood-opacity=".35"/></filter></defs>
    <rect width="${W}" height="${H}" fill="url(#bg)"/>${p.view === 'folded' ? folded : drape}
    <text x="600" y="1496" text-anchor="middle" font-family="Georgia, serif" font-size="34" fill="#6F5453">Sample picture, not a real product</text></svg>`;
  return sharp(Buffer.from(svg)).jpeg({ quality: 92 }).toBuffer();
}
