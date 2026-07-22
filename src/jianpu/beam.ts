import type { JianpuGlyph } from "./mapper";

export type BeamSpan = {
  /** 0 = first underline, 1 = second, ... */
  level: number;
  /** Inclusive glyph indices in the measure */
  startIndex: number;
  endIndex: number;
};

/**
 * Beat-unit beaming for simple meters (2/4, 3/4, 4/4):
 * Any subdivision in the same beat — notes AND rests, mixed 8ths/16ths/etc. —
 * share underlines. Never beam across beat boundaries.
 *
 * Example (one beat): 8th + 16th + 16th-rest → one primary beam across all three,
 * secondary beam only under the two 16ths.
 */
export function usesBeatBeaming(time?: {
  beats: number;
  beatType: number;
}): boolean {
  if (!time) return true;
  return time.beatType === 4 && time.beats >= 2 && time.beats <= 4;
}

function glyphDuration(g: JianpuGlyph): number {
  if (g.durationQuarters !== undefined) return g.durationQuarters;
  const under = g.underlines ?? 0;
  const prolongs = g.prolongs ?? 0;
  let base = under === 0 ? 1 : 1 / 2 ** under;
  if (g.dotted) base *= 1.5;
  return base + prolongs;
}

/** Notes or rests shorter than a beat (have underlines) can join a beam. */
function isBeamable(g: JianpuGlyph): boolean {
  return (
    (g.kind === "note" || g.kind === "rest") && (g.underlines ?? 0) >= 1
  );
}

type BeamItem = { index: number; start: number; underlines: number };

function pushGroupSpans(run: BeamItem[], spans: BeamSpan[]) {
  if (run.length < 2) return;
  const maxU = Math.max(...run.map((r) => r.underlines));
  for (let level = 0; level < maxU; level++) {
    let s = 0;
    while (s < run.length) {
      while (s < run.length && run[s].underlines <= level) s += 1;
      if (s >= run.length) break;
      let e = s;
      while (e + 1 < run.length && run[e + 1].underlines > level) e += 1;
      spans.push({
        level,
        startIndex: run[s].index,
        endIndex: run[e].index,
      });
      s = e + 1;
    }
  }
}

/**
 * Assign beam group ids and continuous underline spans for one measure.
 * groupIds[i] >= 0 → glyph i participates in a multi-event beam (skip solo underlines).
 */
export function assignMeasureBeams(
  glyphs: JianpuGlyph[],
  time?: { beats: number; beatType: number },
): { groupIds: number[]; spans: BeamSpan[] } {
  const groupIds = glyphs.map(() => -1);
  const spans: BeamSpan[] = [];
  if (!usesBeatBeaming(time)) {
    return { groupIds, spans };
  }

  const beatUnit = 4 / (time?.beatType ?? 4);
  const beatOf = (start: number) => Math.floor((start + 1e-9) / beatUnit);

  // Timeline of all sounding glyphs with start positions
  type Timed = {
    index: number;
    start: number;
    glyph: JianpuGlyph;
  };
  const timed: Timed[] = [];
  let pos = 0;
  for (let i = 0; i < glyphs.length; i++) {
    const g = glyphs[i];
    if (g.kind === "bar" || g.kind === "finalBar") continue;
    timed.push({ index: i, start: pos, glyph: g });
    pos += glyphDuration(g);
  }

  // Bucket by beat, preserve order
  const byBeat = new Map<number, Timed[]>();
  for (const t of timed) {
    const b = beatOf(t.start);
    const list = byBeat.get(b) ?? [];
    list.push(t);
    byBeat.set(b, list);
  }

  let nextGroupId = 0;
  const beats = [...byBeat.keys()].sort((a, b) => a - b);

  for (const b of beats) {
    const inBeat = byBeat.get(b)!;
    // Consecutive beamable runs within this beat (rests with underlines included)
    let r = 0;
    while (r < inBeat.length) {
      if (!isBeamable(inBeat[r].glyph)) {
        r += 1;
        continue;
      }
      const runTimed: Timed[] = [inBeat[r]];
      let k = r + 1;
      while (
        k < inBeat.length &&
        isBeamable(inBeat[k].glyph) &&
        // Must be adjacent in the measure (no quarter / unbeamed event between)
        inBeat[k].index === runTimed[runTimed.length - 1].index + 1
      ) {
        runTimed.push(inBeat[k]);
        k += 1;
      }

      if (runTimed.length >= 2) {
        const gid = nextGroupId++;
        const run: BeamItem[] = runTimed.map((t) => ({
          index: t.index,
          start: t.start,
          underlines: t.glyph.underlines ?? 0,
        }));
        for (const it of run) groupIds[it.index] = gid;
        pushGroupSpans(run, spans);
      }
      r = k > r ? k : r + 1;
    }
  }

  return { groupIds, spans };
}
