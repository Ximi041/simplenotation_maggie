import type { KeyMode, KeySelection, KeySignature } from "./types";

/** Map MusicXML fifths (+ mode) to tonic pitch class */
export function fifthsToKeySelection(
  fifths: number,
  mode: KeyMode = "major",
): KeySelection {
  // Major tonics by fifths: 0=C, 1=G, 2=D, ... -1=F, -2=Bb, ...
  const majorPc = (((fifths * 7) % 12) + 12) % 12;
  if (mode === "minor") {
    // Relative minor: tonic is major tonic - 3 semitones
    return { tonicPc: (majorPc + 9) % 12, mode: "minor" };
  }
  return { tonicPc: majorPc, mode: "major" };
}

export function keySignatureToSelection(key: KeySignature): KeySelection {
  return fifthsToKeySelection(key.fifths, key.mode);
}

export function findInitialKey(score: {
  parts: { measures: { attributes?: { key?: KeySignature } }[] }[];
}): KeySelection {
  for (const part of score.parts) {
    for (const measure of part.measures) {
      if (measure.attributes?.key) {
        return keySignatureToSelection(measure.attributes.key);
      }
    }
  }
  return { tonicPc: 0, mode: "major" };
}

export const TONIC_LABELS = [
  "C",
  "C#",
  "D",
  "Eb",
  "E",
  "F",
  "F#",
  "G",
  "Ab",
  "A",
  "Bb",
  "B",
] as const;

/** Common keys for the UI selector */
export const COMMON_KEYS: KeySelection[] = [
  { tonicPc: 0, mode: "major" },
  { tonicPc: 7, mode: "major" },
  { tonicPc: 2, mode: "major" },
  { tonicPc: 9, mode: "major" },
  { tonicPc: 4, mode: "major" },
  { tonicPc: 11, mode: "major" },
  { tonicPc: 5, mode: "major" },
  { tonicPc: 10, mode: "major" },
  { tonicPc: 3, mode: "major" },
  { tonicPc: 8, mode: "major" },
  { tonicPc: 1, mode: "major" },
  { tonicPc: 6, mode: "major" },
  { tonicPc: 9, mode: "minor" },
  { tonicPc: 4, mode: "minor" },
  { tonicPc: 11, mode: "minor" },
  { tonicPc: 6, mode: "minor" },
  { tonicPc: 1, mode: "minor" },
  { tonicPc: 8, mode: "minor" },
  { tonicPc: 2, mode: "minor" },
  { tonicPc: 7, mode: "minor" },
  { tonicPc: 0, mode: "minor" },
  { tonicPc: 5, mode: "minor" },
  { tonicPc: 10, mode: "minor" },
  { tonicPc: 3, mode: "minor" },
];

export function keyLabel(key: KeySelection, lang: "zh" | "en"): string {
  const tonic = TONIC_LABELS[key.tonicPc];
  if (lang === "zh") {
    return key.mode === "major" ? `${tonic}大调` : `${tonic}小调`;
  }
  return key.mode === "major" ? `${tonic} major` : `${tonic} minor`;
}

export function keyEquals(a: KeySelection, b: KeySelection): boolean {
  return a.tonicPc === b.tonicPc && a.mode === b.mode;
}
