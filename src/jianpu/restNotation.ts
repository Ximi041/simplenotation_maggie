import type { NoteIR, TimeSignature } from "../ir/types";

function nearly(a: number, b: number, eps = 1e-6): boolean {
  return Math.abs(a - b) <= eps;
}

function roundDur(q: number): number {
  return Math.round(q * 10000) / 10000;
}

function restPiece(durationQuarters: number): NoteIR {
  const q = roundDur(durationQuarters);
  const note: NoteIR = { type: "rest", durationQuarters: q };
  // Only attach notationType when it uniquely matches a simple value
  if (nearly(q, 4)) note.notationType = "whole";
  else if (nearly(q, 2)) note.notationType = "half";
  else if (nearly(q, 1)) note.notationType = "quarter";
  else if (nearly(q, 0.5)) note.notationType = "eighth";
  else if (nearly(q, 0.25)) note.notationType = "16th";
  else if (nearly(q, 0.125)) note.notationType = "32nd";
  else if (nearly(q, 1.5)) {
    note.notationType = "quarter";
    note.dots = 1;
  } else if (nearly(q, 0.75)) {
    note.notationType = "eighth";
    note.dots = 1;
  }
  return note;
}

/** Largest conventional rest length that fits within max (quarters). */
function largestFittingRest(max: number): number {
  const candidates = [4, 3, 2, 1.5, 1, 0.75, 0.5, 0.375, 0.25, 0.125, 0.0625];
  for (const c of candidates) {
    if (c <= max + 1e-9) return c;
  }
  return Math.max(0.0625, roundDur(max));
}

/**
 * Rewrite rests for Jianpu / 简谱记谱习惯 (aligned with common GB numbered-notation practice):
 * - Merge consecutive rests first
 * - Prefer one quarter rest (`0`) per beat in simple meters (e.g. 4/4),
 *   so 2 beats of rest + half note becomes `0 0 5 -`, not fragmented Logic rests
 * - Full-bar rest stays a single whole rest
 * - Partial beats use largest fitting subdivision up to the next beat
 */
export function rewriteRestsForMeter(
  notes: NoteIR[],
  time: TimeSignature,
): NoteIR[] {
  const beat = 4 / time.beatType;
  const barLen = time.beats * beat;
  if (!(beat > 0) || !(barLen > 0)) return notes;

  // 1) Merge consecutive rests
  const merged: NoteIR[] = [];
  for (const n of notes) {
    const last = merged[merged.length - 1];
    if (n.type === "rest" && last?.type === "rest") {
      last.durationQuarters = roundDur(last.durationQuarters + n.durationQuarters);
      delete last.notationType;
      delete last.dots;
    } else {
      merged.push({ ...n });
    }
  }

  // 2) Split rests on beat boundaries
  const out: NoteIR[] = [];
  let pos = 0;

  for (const n of merged) {
    if (n.type !== "rest") {
      out.push(n);
      pos = roundDur(pos + n.durationQuarters);
      continue;
    }

    let left = roundDur(n.durationQuarters);
    const posInBar = roundDur(((pos % barLen) + barLen) % barLen);

    // Entire empty bar → one whole-bar rest
    if (nearly(posInBar, 0) && nearly(left, barLen)) {
      out.push(restPiece(barLen));
      pos = roundDur(pos + left);
      continue;
    }

    while (left > 1e-6) {
      const inBar = roundDur(((pos % barLen) + barLen) % barLen);
      const beatPos = roundDur(inBar % beat);
      const onBeat = nearly(beatPos, 0) || nearly(beatPos, beat);

      let chunk: number;
      if (onBeat && left + 1e-9 >= beat) {
        // Jianpu habit: write one `0` per beat (not `0 -` for two beats mid-phrase)
        chunk = beat;
      } else {
        const toNextBeat = onBeat ? beat : roundDur(beat - beatPos);
        chunk = largestFittingRest(Math.min(toNextBeat, left));
      }

      // Guard against infinite loop on tiny leftovers
      if (chunk < 1e-6) chunk = left;

      out.push(restPiece(chunk));
      pos = roundDur(pos + chunk);
      left = roundDur(left - chunk);
    }
  }

  return out;
}
