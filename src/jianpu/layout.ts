import type { JianpuGlyph, MappedScore } from "./mapper";
import { assignMeasureBeams } from "./beam";

export type LaidOutGlyph = {
  glyph: JianpuGlyph;
  x: number;
  y: number;
  /** >=0 means underlines are drawn via shared beams */
  beamGroupId: number;
  /**
   * Horizontal scale applied when fitting a measure into a fixed slot.
   * Must also stretch prolongation-dash gaps (they are drawn relative to the note,
   * not as separate layout advances).
   */
  spacingScale: number;
};

export type LaidOutBeam = {
  baseY: number;
  level: number;
  x1: number;
  x2: number;
};

export type MeasureLabel = {
  x: number;
  y: number;
  text: string;
};

export type LaidOutLine = {
  y: number;
  glyphs: LaidOutGlyph[];
  beams: LaidOutBeam[];
  measureLabels: MeasureLabel[];
};

export type LayoutResult = {
  width: number;
  height: number;
  title?: string;
  header?: string;
  lines: LaidOutLine[];
};

export type MeasureNumberMode = "off" | "lineStart" | "all";

export type LayoutOptions = {
  measureNumberMode?: MeasureNumberMode;
};

const MEASURES_PER_LINE = 4;
const PAGE_WIDTH = 960;
const MARGIN_X = 48;
const MARGIN_Y = 56;
const LINE_HEIGHT = 92;
const NOTE_GAP = 26;
const PROLONG_GAP = 16;
const BEAM_PAD = 8;
const SLOT_INSET = 8;

function glyphWidth(g: JianpuGlyph): number {
  if (g.kind === "bar" || g.kind === "finalBar") return 14;
  const prolongs = g.prolongs ?? 0;
  const dotted = g.dotted ? 10 : 0;
  const acc = g.accidental ? 10 : 0;
  return 18 + acc + prolongs * PROLONG_GAP + dotted + 8;
}

type MeasureLayout = {
  glyphs: LaidOutGlyph[];
  beams: LaidOutBeam[];
  width: number;
  measureNumber: number;
};

function layoutOneMeasure(
  glyphs: JianpuGlyph[],
  time: MappedScore["time"],
  measureNumber: number,
): MeasureLayout {
  const { groupIds, spans } = assignMeasureBeams(glyphs, time);
  const laid: LaidOutGlyph[] = [];
  const localX: number[] = [];
  let x = 0;

  for (let i = 0; i < glyphs.length; i++) {
    const glyph = glyphs[i];
    const w = glyphWidth(glyph);
    localX[i] = x;
    laid.push({
      glyph,
      x,
      y: 0,
      beamGroupId: groupIds[i] ?? -1,
      spacingScale: 1,
    });
    x += Math.max(w, NOTE_GAP * 0.6);
  }

  const beams: LaidOutBeam[] = spans.map((s) => ({
    baseY: 0,
    level: s.level,
    x1: localX[s.startIndex] - BEAM_PAD,
    x2: localX[s.endIndex] + BEAM_PAD,
  }));

  return {
    glyphs: laid,
    beams,
    width: Math.max(x, 1),
    measureNumber,
  };
}

function fitMeasureToSlot(
  m: MeasureLayout,
  slotLeft: number,
  slotWidth: number,
): MeasureLayout {
  const inner = Math.max(24, slotWidth - SLOT_INSET * 2);
  const scaleX = inner / m.width;
  const dx = slotLeft + SLOT_INSET;

  return {
    measureNumber: m.measureNumber,
    width: slotWidth,
    glyphs: m.glyphs.map((g) => ({
      ...g,
      x: dx + g.x * scaleX,
      spacingScale: scaleX,
    })),
    beams: m.beams.map((b) => ({
      ...b,
      x1: dx + b.x1 * scaleX,
      x2: dx + b.x2 * scaleX,
    })),
  };
}

/**
 * 4 equal-width measures per line. Content is scaled to fill each slot.
 * spacingScale also expands prolongation dashes (1 ---) so sparse bars don't
 * leave a hollow gap before the barline.
 */
export function layoutJianpu(
  score: MappedScore,
  maxWidth = PAGE_WIDTH,
  options: LayoutOptions = {},
): LayoutResult {
  const measureNumberMode = options.measureNumberMode ?? "off";
  const pageWidth = maxWidth;
  const contentWidth = pageWidth - MARGIN_X * 2;
  const slotWidth = contentWidth / MEASURES_PER_LINE;

  const prepared = score.measures.map((measure) =>
    layoutOneMeasure(measure.glyphs, score.time, measure.number),
  );

  const lines: LaidOutLine[] = [];
  let lineIndex = 0;

  for (let start = 0; start < prepared.length; start += MEASURES_PER_LINE) {
    const chunk = prepared.slice(start, start + MEASURES_PER_LINE);
    const y = MARGIN_Y + 40 + lineIndex * LINE_HEIGHT;
    const lineGlyphs: LaidOutGlyph[] = [];
    const lineBeams: LaidOutBeam[] = [];
    const measureLabels: MeasureLabel[] = [];

    for (let i = 0; i < MEASURES_PER_LINE; i++) {
      const slotLeft = MARGIN_X + i * slotWidth;
      if (i >= chunk.length) break;

      const placed = fitMeasureToSlot(chunk[i], slotLeft, slotWidth);
      lineGlyphs.push(...placed.glyphs);
      lineBeams.push(...placed.beams.map((b) => ({ ...b, baseY: y })));

      const showThis =
        measureNumberMode === "all" ||
        (measureNumberMode === "lineStart" && i === 0);
      if (showThis) {
        // Flush to the measure's left edge (slot boundary)
        measureLabels.push({
          x: slotLeft,
          y: y - 26,
          text: String(placed.measureNumber),
        });
      }
    }

    lines.push({ y, glyphs: lineGlyphs, beams: lineBeams, measureLabels });
    lineIndex += 1;
  }

  if (lines.length === 0) {
    lines.push({ y: MARGIN_Y + 40, glyphs: [], beams: [], measureLabels: [] });
  }

  const headerParts = [score.keyLabel, score.timeLabel].filter(Boolean);
  const height = MARGIN_Y + 40 + lines.length * LINE_HEIGHT + 40;

  return {
    width: pageWidth,
    height,
    title: score.title,
    header: headerParts.length ? headerParts.join("  ·  ") : undefined,
    lines,
  };
}

export const LAYOUT_MARGIN_X = MARGIN_X;
