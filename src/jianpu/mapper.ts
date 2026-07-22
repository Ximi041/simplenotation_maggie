import type { KeySelection, NoteIR, SolfegeMode } from "../ir/types";

export type JianpuAccidental = "" | "#" | "b";

export type JianpuGlyph = {
  kind: "note" | "rest" | "bar" | "finalBar";
  /** 1-7 for notes; 0 for rest */
  degree?: number;
  accidental?: JianpuAccidental;
  /** Positive = dots above, negative = dots below */
  octaveDots?: number;
  /** Underline count for sub-divisions (0=quarter-ish base unit handling via prolong) */
  underlines?: number;
  /** Number of prolong dashes after the digit */
  prolongs?: number;
  /** Dotted rhythm */
  dotted?: boolean;
  lyric?: string;
  /** Duration in quarter notes — used for beat-based underline beaming */
  durationQuarters?: number;
};

export type MappedMeasure = {
  number: number;
  glyphs: JianpuGlyph[];
};

export type MappedScore = {
  title?: string;
  timeLabel?: string;
  keyLabel?: string;
  /** Current / primary meter for beaming rules */
  time?: { beats: number; beatType: number };
  measures: MappedMeasure[];
};

/** Major scale pitch-class offsets from tonic */
const MAJOR_SCALE = [0, 2, 4, 5, 7, 9, 11];
/** Natural minor */
const MINOR_SCALE = [0, 2, 3, 5, 7, 8, 10];

function scaleFor(mode: KeySelection["mode"]): number[] {
  return mode === "minor" ? MINOR_SCALE : MAJOR_SCALE;
}

/**
 * Map MIDI pitch to Jianpu degree relative to tonic (movable) or C (fixed).
 * Returns degree 1-7, accidental, and octave dots relative to tonic's octave 4 register.
 */
export function mapPitch(
  midi: number,
  solfege: SolfegeMode,
  key: KeySelection,
): { degree: number; accidental: JianpuAccidental; octaveDots: number } {
  const tonicPc = solfege === "fixed" ? 0 : key.tonicPc;
  const scale = solfege === "fixed" ? MAJOR_SCALE : scaleFor(key.mode);

  // Reference MIDI for degree 1 with 0 dots: tonic at octave 4
  // C4 = 60. tonic at octave 4 = 12*5 + tonicPc? MIDI: C4=60 = 12*(4+1)+0
  const refMidi = 12 * 5 + tonicPc; // tonic in octave 4 (C4=60 → 12*5+0)

  const pc = ((midi % 12) + 12) % 12;
  const rel = (pc - tonicPc + 12) % 12;

  let degree = 1;
  let accidental: JianpuAccidental = "";
  const idx = scale.indexOf(rel);
  if (idx >= 0) {
    degree = idx + 1;
  } else {
    // Prefer sharp of degree below, else flat of degree above
    const flatRel = (rel + 1) % 12;
    const sharpRel = (rel + 11) % 12;
    const flatIdx = scale.indexOf(flatRel);
    const sharpIdx = scale.indexOf(sharpRel);
    if (sharpIdx >= 0) {
      degree = sharpIdx + 1;
      accidental = "#";
    } else if (flatIdx >= 0) {
      degree = flatIdx + 1;
      accidental = "b";
    } else {
      degree = 1;
      accidental = "#";
    }
  }

  const degreeOffset = scale[degree - 1];
  const naturalForDegree =
    midi - (accidental === "#" ? 1 : accidental === "b" ? -1 : 0);
  const octaveDots = Math.round(
    (naturalForDegree - (refMidi + degreeOffset)) / 12,
  );

  return { degree, accidental, octaveDots };
}

/**
 * Encode duration in quarters into underlines + prolongs + dotted.
 * Uses MusicXML <type> only when it agrees with duration; after tie-merge,
 * duration is the source of truth.
 */
export function mapDuration(
  durationQuarters: number,
  notationType?: string,
  dots = 0,
): {
  underlines: number;
  prolongs: number;
  dotted: boolean;
} {
  if (notationType) {
    const expected = expectedQuartersFromType(notationType, dots);
    if (
      expected !== null &&
      Math.abs(expected - durationQuarters) <= 0.06
    ) {
      const fromType = durationFromNotationType(notationType, dots);
      if (fromType) return fromType;
    }
  }

  const d = snapQuarters(durationQuarters);
  const table: {
    q: number;
    underlines: number;
    prolongs: number;
    dotted: boolean;
  }[] = [
    { q: 4, underlines: 0, prolongs: 3, dotted: false },
    { q: 3, underlines: 0, prolongs: 1, dotted: true },
    { q: 2, underlines: 0, prolongs: 1, dotted: false },
    { q: 1.5, underlines: 0, prolongs: 0, dotted: true },
    { q: 1, underlines: 0, prolongs: 0, dotted: false },
    { q: 0.75, underlines: 1, prolongs: 0, dotted: true },
    { q: 0.5, underlines: 1, prolongs: 0, dotted: false },
    { q: 0.375, underlines: 2, prolongs: 0, dotted: true },
    { q: 0.25, underlines: 2, prolongs: 0, dotted: false },
    { q: 0.1875, underlines: 3, prolongs: 0, dotted: true },
    { q: 0.125, underlines: 3, prolongs: 0, dotted: false },
    { q: 0.0625, underlines: 4, prolongs: 0, dotted: false },
  ];
  for (const row of table) {
    if (Math.abs(row.q - d) < 0.02) {
      return {
        underlines: row.underlines,
        prolongs: row.prolongs,
        dotted: row.dotted,
      };
    }
  }

  if (d >= 1) {
    // Prefer dotted forms over rounding 2.625 → 3 beats visually
    const nearestHalf = Math.round(d * 2) / 2;
    if (Math.abs(nearestHalf - 1.5) < 0.01) {
      return { underlines: 0, prolongs: 0, dotted: true };
    }
    if (Math.abs(nearestHalf - 2) < 0.01) {
      return { underlines: 0, prolongs: 1, dotted: false };
    }
    if (Math.abs(nearestHalf - 3) < 0.01) {
      return { underlines: 0, prolongs: 1, dotted: true };
    }
    if (Math.abs(nearestHalf - 4) < 0.01) {
      return { underlines: 0, prolongs: 3, dotted: false };
    }
    const prolongs = Math.max(0, Math.round(d) - 1);
    const rem = d - (prolongs + 1);
    return {
      underlines: 0,
      prolongs,
      dotted: rem > 0.4 && rem < 0.6,
    };
  }
  if (d >= 0.5) return { underlines: 1, prolongs: 0, dotted: d > 0.6 };
  if (d >= 0.25) return { underlines: 2, prolongs: 0, dotted: d > 0.3 };
  return { underlines: 3, prolongs: 0, dotted: false };
}

function expectedQuartersFromType(type: string, dots: number): number | null {
  const base: Record<string, number> = {
    whole: 4,
    half: 2,
    quarter: 1,
    eighth: 0.5,
    "16th": 0.25,
    "32nd": 0.125,
    "64th": 0.0625,
  };
  let q = base[type];
  if (q === undefined) return null;
  let add = q / 2;
  for (let i = 0; i < dots; i++) {
    q += add;
    add /= 2;
  }
  return q;
}

function snapQuarters(q: number): number {
  const candidates = [
    4, 3, 2, 1.5, 1, 0.75, 0.5, 0.375, 0.25, 0.1875, 0.125, 0.0625,
  ];
  let best = q;
  let bestErr = Infinity;
  for (const c of candidates) {
    const err = Math.abs(c - q);
    if (err < bestErr) {
      bestErr = err;
      best = c;
    }
  }
  return bestErr <= 0.12 ? best : Math.round(q * 8) / 8;
}

function durationFromNotationType(
  type: string,
  dots: number,
): { underlines: number; prolongs: number; dotted: boolean } | null {
  const base: Record<string, { underlines: number; prolongs: number }> = {
    whole: { underlines: 0, prolongs: 3 },
    half: { underlines: 0, prolongs: 1 },
    quarter: { underlines: 0, prolongs: 0 },
    eighth: { underlines: 1, prolongs: 0 },
    "16th": { underlines: 2, prolongs: 0 },
    "32nd": { underlines: 3, prolongs: 0 },
    "64th": { underlines: 4, prolongs: 0 },
    maxima: { underlines: 0, prolongs: 7 },
    long: { underlines: 0, prolongs: 5 },
    breve: { underlines: 0, prolongs: 4 },
  };
  const b = base[type];
  if (!b) return null;
  return {
    underlines: b.underlines,
    prolongs: b.prolongs,
    dotted: dots > 0,
  };
}

export function mapNote(
  note: NoteIR,
  solfege: SolfegeMode,
  key: KeySelection,
  octaveShift = 0,
): JianpuGlyph {
  const dur = mapDuration(
    note.durationQuarters,
    note.notationType,
    note.dots ?? 0,
  );
  if (note.type === "rest" || note.midi === undefined) {
    return {
      kind: "rest",
      degree: 0,
      underlines: dur.underlines,
      prolongs: dur.prolongs,
      dotted: dur.dotted,
      lyric: note.lyric,
      durationQuarters: note.durationQuarters,
    };
  }
  const pitch = mapPitch(note.midi, solfege, key);
  return {
    kind: "note",
    degree: pitch.degree,
    accidental: pitch.accidental,
    octaveDots: pitch.octaveDots + octaveShift,
    underlines: dur.underlines,
    prolongs: dur.prolongs,
    dotted: dur.dotted,
    lyric: note.lyric,
    durationQuarters: note.durationQuarters,
  };
}

export function mapPartToJianpu(
  measures: { number: number; notes: NoteIR[]; attributes?: { time?: { beats: number; beatType: number } } }[],
  solfege: SolfegeMode,
  key: KeySelection,
  title?: string,
  octaveShift = 0,
): MappedScore {
  let timeLabel: string | undefined;
  let time: { beats: number; beatType: number } | undefined;
  const mapped: MappedMeasure[] = measures.map((m, i) => {
    if (m.attributes?.time) {
      time = m.attributes.time;
      if (!timeLabel) {
        timeLabel = `${m.attributes.time.beats}/${m.attributes.time.beatType}`;
      }
    }
    const glyphs = m.notes.map((n) => mapNote(n, solfege, key, octaveShift));
    glyphs.push({ kind: i === measures.length - 1 ? "finalBar" : "bar" });
    return { number: m.number, glyphs };
  });
  return { title, timeLabel, time, measures: mapped };
}
