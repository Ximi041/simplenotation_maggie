import type { JianpuGlyph, MappedScore } from "./mapper";
import { assignMeasureBeams } from "./beam";

export type LaidOutGlyph = {
  glyph: JianpuGlyph;
  x: number;
  y: number;
  /** >=0 means underlines are drawn via shared beams */
  beamGroupId: number;
};

export type LaidOutBeam = {
  baseY: number;
  level: number;
  x1: number;
  x2: number;
};

export type LaidOutLine = {
  y: number;
  glyphs: LaidOutGlyph[];
  beams: LaidOutBeam[];
};

export type LayoutResult = {
  width: number;
  height: number;
  title?: string;
  header?: string;
  lines: LaidOutLine[];
};

const NOTE_GAP = 28;
const PROLONG_GAP = 16;
const LINE_HEIGHT = 84;
const MARGIN_X = 40;
const MARGIN_Y = 56;
const BEAM_PAD = 8;

function glyphWidth(g: JianpuGlyph): number {
  if (g.kind === "bar" || g.kind === "finalBar") return 14;
  const prolongs = g.prolongs ?? 0;
  const dotted = g.dotted ? 10 : 0;
  const acc = g.accidental ? 10 : 0;
  return 18 + acc + prolongs * PROLONG_GAP + dotted + 8;
}

/**
 * Layout Jianpu with beat-grouped underline beams (3/4, 4/4).
 * Measures are kept on one line when possible so beams stay intact.
 */
export function layoutJianpu(
  score: MappedScore,
  maxWidth = 900,
): LayoutResult {
  const contentWidth = maxWidth - MARGIN_X * 2;
  const lines: LaidOutLine[] = [];
  let x = 0;
  let lineGlyphs: LaidOutGlyph[] = [];
  let lineBeams: LaidOutBeam[] = [];
  let lineIndex = 0;

  const flush = () => {
    if (!lineGlyphs.length) return;
    const y = MARGIN_Y + 36 + lineIndex * LINE_HEIGHT;
    lines.push({
      y,
      glyphs: lineGlyphs,
      beams: lineBeams.map((b) => ({ ...b, baseY: y })),
    });
    lineGlyphs = [];
    lineBeams = [];
    lineIndex += 1;
    x = 0;
  };

  for (const measure of score.measures) {
    const { groupIds, spans } = assignMeasureBeams(measure.glyphs, score.time);
    const measureWidth = measure.glyphs.reduce(
      (sum, g) => sum + glyphWidth(g),
      0,
    );

    if (x > 0 && x + measureWidth > contentWidth) {
      flush();
    }

    const localX: number[] = [];
    for (let i = 0; i < measure.glyphs.length; i++) {
      const glyph = measure.glyphs[i];
      const w = glyphWidth(glyph);
      localX[i] = MARGIN_X + x;
      lineGlyphs.push({
        glyph,
        x: MARGIN_X + x,
        y: 0,
        beamGroupId: groupIds[i] ?? -1,
      });
      x += Math.max(w, NOTE_GAP * 0.6);
    }

    for (const s of spans) {
      lineBeams.push({
        baseY: 0,
        level: s.level,
        x1: localX[s.startIndex] - BEAM_PAD,
        x2: localX[s.endIndex] + BEAM_PAD,
      });
    }
  }
  flush();

  const headerParts = [score.keyLabel, score.timeLabel].filter(Boolean);
  const height = MARGIN_Y + 36 + Math.max(lines.length, 1) * LINE_HEIGHT + 40;

  return {
    width: maxWidth,
    height,
    title: score.title,
    header: headerParts.length ? headerParts.join("  ·  ") : undefined,
    lines,
  };
}
