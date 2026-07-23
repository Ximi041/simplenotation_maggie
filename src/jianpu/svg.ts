import type { LaidOutBeam, LaidOutGlyph, LayoutResult } from "./layout";
import type { JianpuGlyph } from "./mapper";

export const UNDERLINE_START = 12;
export const UNDERLINE_STEP = 4;
const DOT_GAP = 7;
const BELOW_DOT_GAP_AFTER_LINES = 6;

/** Shared notation typeface + size so every digit sits on one baseline */
const NOTE_FONT =
  "'Courier New', Courier, 'Noto Sans Mono', ui-monospace, monospace";
const NOTE_SIZE = 22;

/**
 * Layout `y` is the optical center of the staff line.
 * Alphabetic baseline keeps 0/1–7 on one horizontal line (unlike dominant-baseline=middle,
 * which jumps because glyph bounding boxes differ).
 */
function textBaseline(centerY: number): number {
  return centerY + NOTE_SIZE * 0.32;
}

function noteTextAttrs(x: number, centerY: number): string {
  return `x="${x}" y="${textBaseline(centerY)}" text-anchor="middle" dominant-baseline="alphabetic" font-size="${NOTE_SIZE}" font-family="${NOTE_FONT}" fill="currentColor"`;
}

function renderOctaveDots(
  x: number,
  y: number,
  dots: number,
  underlines: number,
  key: string,
): string {
  if (!dots) return "";
  const count = Math.abs(dots);
  const above = dots > 0;
  const belowBase =
    y +
    UNDERLINE_START +
    Math.max(underlines - 1, 0) * UNDERLINE_STEP +
    (underlines > 0 ? BELOW_DOT_GAP_AFTER_LINES : 8) +
    2.2;
  let out = "";
  for (let i = 0; i < count; i++) {
    const dy = above ? y - 16 - i * DOT_GAP : belowBase + i * DOT_GAP;
    out += `<circle key="${key}-d${i}" cx="${x}" cy="${dy}" r="2.2" fill="currentColor" />`;
  }
  return out;
}

function renderUnderlines(
  x: number,
  y: number,
  width: number,
  count: number,
  key: string,
): string {
  let out = "";
  for (let i = 0; i < count; i++) {
    const uy = y + UNDERLINE_START + i * UNDERLINE_STEP;
    out += `<line key="${key}-u${i}" x1="${x - width / 2}" y1="${uy}" x2="${x + width / 2}" y2="${uy}" stroke="currentColor" stroke-width="1.5" />`;
  }
  return out;
}

function renderBeams(beams: LaidOutBeam[], keyPrefix: string): string {
  let out = "";
  beams.forEach((b, i) => {
    const uy = b.baseY + UNDERLINE_START + b.level * UNDERLINE_STEP;
    out += `<line key="${keyPrefix}-b${i}" x1="${b.x1}" y1="${uy}" x2="${b.x2}" y2="${uy}" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" />`;
  });
  return out;
}

/** Prolongation dash as a line (not "-" text) so height matches digits exactly */
function renderProlong(x: number, centerY: number, key: string): string {
  const half = 5.5;
  return `<line key="${key}" x1="${x - half}" y1="${centerY}" x2="${x + half}" y2="${centerY}" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" />`;
}

function glyphToSvg(item: LaidOutGlyph, idx: number): string {
  const { glyph, x, beamGroupId, spacingScale } = item;
  const y = item.y;
  const key = `g${idx}`;
  const s = spacingScale > 0 ? spacingScale : 1;

  if (glyph.kind === "bar") {
    return `<line key="${key}" x1="${x}" y1="${y - 16}" x2="${x}" y2="${y + 16}" stroke="currentColor" stroke-width="1.5" />`;
  }
  if (glyph.kind === "finalBar") {
    return (
      `<line key="${key}a" x1="${x}" y1="${y - 16}" x2="${x}" y2="${y + 16}" stroke="currentColor" stroke-width="1.5" />` +
      `<line key="${key}b" x1="${x + 5}" y1="${y - 16}" x2="${x + 5}" y2="${y + 16}" stroke="currentColor" stroke-width="3" />`
    );
  }

  const degree = glyph.degree ?? 0;
  const acc = glyph.accidental ?? "";
  const label = `${acc}${degree}`;
  const underlines = glyph.underlines ?? 0;
  const prolongs = glyph.prolongs ?? 0;
  const octaveDots = glyph.octaveDots ?? 0;
  const beamed = beamGroupId >= 0;

  let svg = `<text key="${key}" ${noteTextAttrs(x, y)}>${label}</text>`;

  if (!beamed) {
    svg += renderUnderlines(x, y, 14, underlines, key);
  }

  svg += renderOctaveDots(x, y, octaveDots, underlines, key);

  // Prolong gaps must use spacingScale — otherwise "1 ---" stays left-clustered
  // while the barline alone is stretched to the slot edge.
  const prolongStep = 16 * s;
  for (let i = 0; i < prolongs; i++) {
    const px = x + prolongStep * (i + 1);
    svg += renderProlong(px, y, `${key}-p${i}`);
  }
  if (glyph.dotted) {
    const dx = x + 11 * s + prolongs * prolongStep;
    svg += `<circle key="${key}-dot" cx="${dx}" cy="${y}" r="2.1" fill="currentColor" />`;
  }
  if (glyph.lyric) {
    const lyricY =
      y +
      34 +
      (octaveDots < 0
        ? Math.abs(octaveDots) * DOT_GAP +
          (underlines > 0 ? underlines * UNDERLINE_STEP : 0)
        : underlines > 1
          ? (underlines - 1) * UNDERLINE_STEP
          : 0);
    svg += `<text key="${key}-ly" x="${x}" y="${lyricY}" text-anchor="middle" dominant-baseline="alphabetic" font-size="12" font-family="'Source Sans 3', sans-serif" fill="currentColor" opacity="0.75">${escapeXml(glyph.lyric)}</text>`;
  }
  return svg;
}

function escapeXml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/** Build full SVG markup string for preview and export */
export function layoutToSvgMarkup(
  layout: LayoutResult,
  options?: { background?: string | "none" },
): string {
  const bg = options?.background ?? "none";
  const parts: string[] = [];
  if (layout.title) {
    parts.push(
      `<text x="${layout.width / 2}" y="28" text-anchor="middle" font-size="20" font-weight="700" font-family="'Fraunces', Georgia, serif" fill="currentColor">${escapeXml(layout.title)}</text>`,
    );
  }
  if (layout.header) {
    // Align with left page margin
    parts.push(
      `<text x="48" y="48" font-size="13" font-family="'Source Sans 3', sans-serif" fill="currentColor" opacity="0.7">${escapeXml(layout.header)}</text>`,
    );
  }

  let gi = 0;
  layout.lines.forEach((line, li) => {
    for (const label of line.measureLabels) {
      parts.push(
        `<text key="mn-${li}-${label.text}" x="${label.x}" y="${label.y}" text-anchor="start" dominant-baseline="alphabetic" font-size="11" font-family="'Source Sans 3', sans-serif" fill="currentColor" opacity="0.55">${escapeXml(label.text)}</text>`,
      );
    }
    for (const item of line.glyphs) {
      parts.push(glyphToSvg({ ...item, y: line.y }, gi++));
    }
    parts.push(renderBeams(line.beams, `L${li}`));
  });

  const bgRect =
    bg && bg !== "none"
      ? `<rect width="100%" height="100%" fill="${bg}"/>`
      : "";

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${layout.width}" height="${layout.height}" viewBox="0 0 ${layout.width} ${layout.height}" color="#1a1f1c">
  ${bgRect}
  ${parts.join("\n  ")}
</svg>`;
}

export function measureGlyphLabel(g: JianpuGlyph): string {
  if (g.kind === "bar") return "|";
  if (g.kind === "finalBar") return "||";
  return `${g.accidental ?? ""}${g.degree ?? 0}`;
}
