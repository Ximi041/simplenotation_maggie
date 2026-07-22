import { describe, expect, it } from "vitest";
import { mapPitch, mapDuration, mapNote } from "./mapper";
import { snapDurationQuarters } from "../parse/midi";
import { mergeTies, normalizeMeasureDuration } from "../parse/musicxml";
import { rewriteRestsForMeter } from "./restNotation";

describe("rewriteRestsForMeter", () => {
  it("writes two quarter rests before a half note in 4/4", () => {
    // Logic-style fragments: forward + tiny rests totaling 2 beats
    const input = [
      { type: "rest" as const, durationQuarters: 1.375 },
      { type: "rest" as const, durationQuarters: 0.125, notationType: "32nd" },
      { type: "rest" as const, durationQuarters: 0.5, notationType: "eighth" },
      {
        type: "note" as const,
        midi: 34,
        durationQuarters: 2,
        notationType: "half",
      },
    ];
    const out = rewriteRestsForMeter(input, { beats: 4, beatType: 4 });
    expect(out.map((n) => [n.type, n.durationQuarters])).toEqual([
      ["rest", 1],
      ["rest", 1],
      ["note", 2],
    ]);
  });

  it("keeps a full-bar rest as one whole rest", () => {
    const out = rewriteRestsForMeter(
      [{ type: "rest", durationQuarters: 4 }],
      { beats: 4, beatType: 4 },
    );
    expect(out).toHaveLength(1);
    expect(out[0].durationQuarters).toBe(4);
    expect(out[0].notationType).toBe("whole");
  });
});

describe("mapPitch fixed Do", () => {
  it("maps C4 to 1", () => {
    const r = mapPitch(60, "fixed", { tonicPc: 0, mode: "major" });
    expect(r.degree).toBe(1);
    expect(r.accidental).toBe("");
    expect(r.octaveDots).toBe(0);
  });

  it("maps G4 to 5", () => {
    const r = mapPitch(67, "fixed", { tonicPc: 0, mode: "major" });
    expect(r.degree).toBe(5);
  });

  it("maps C5 to 1 with octave up", () => {
    const r = mapPitch(72, "fixed", { tonicPc: 0, mode: "major" });
    expect(r.degree).toBe(1);
    expect(r.octaveDots).toBe(1);
  });
});

describe("mapPitch movable Do", () => {
  it("maps G4 to 1 in G major", () => {
    const r = mapPitch(67, "movable", { tonicPc: 7, mode: "major" });
    expect(r.degree).toBe(1);
    expect(r.accidental).toBe("");
  });

  it("maps C4 to 4 in G major", () => {
    const r = mapPitch(60, "movable", { tonicPc: 7, mode: "major" });
    expect(r.degree).toBe(4);
  });
});

describe("mapDuration", () => {
  it("encodes common lengths", () => {
    expect(mapDuration(1)).toEqual({ underlines: 0, prolongs: 0, dotted: false });
    expect(mapDuration(0.5)).toEqual({ underlines: 1, prolongs: 0, dotted: false });
    expect(mapDuration(2)).toEqual({ underlines: 0, prolongs: 1, dotted: false });
    expect(mapDuration(1.5)).toEqual({ underlines: 0, prolongs: 0, dotted: true });
  });

  it("uses MusicXML type only when consistent with duration", () => {
    expect(mapDuration(0.5, "eighth", 0)).toEqual({
      underlines: 1,
      prolongs: 0,
      dotted: false,
    });
    // Tied 1.5 with leftover type=quarter must follow duration, not type
    expect(mapDuration(1.5, "quarter", 0)).toEqual({
      underlines: 0,
      prolongs: 0,
      dotted: true,
    });
  });
});

describe("mergeTies", () => {
  it("merges quarter+eighth into 1.5 and clears notation type", () => {
    const merged = mergeTies([
      {
        type: "note",
        midi: 56,
        durationQuarters: 1,
        notationType: "quarter",
        tie: "start",
      },
      {
        type: "note",
        midi: 56,
        durationQuarters: 0.5,
        notationType: "eighth",
        tie: "stop",
      },
    ]);
    expect(merged).toHaveLength(1);
    expect(merged[0].durationQuarters).toBe(1.5);
    expect(merged[0].notationType).toBeUndefined();
    expect(mapDuration(merged[0].durationQuarters, merged[0].notationType)).toEqual({
      underlines: 0,
      prolongs: 0,
      dotted: true,
    });
  });
});

describe("normalizeMeasureDuration", () => {
  it("expands incomplete lone rest to full 4/4 bar", () => {
    const out = normalizeMeasureDuration(
      [{ type: "rest", durationQuarters: 21 / 8 }],
      4,
    );
    expect(out).toHaveLength(1);
    expect(out[0].durationQuarters).toBe(4);
    expect(out[0].notationType).toBe("whole");
  });
});

describe("snapDurationQuarters", () => {
  it("snaps performance lengths to notation values", () => {
    expect(snapDurationQuarters(0.47)).toBe(0.5);
    expect(snapDurationQuarters(0.98)).toBe(1);
    expect(snapDurationQuarters(1.48)).toBe(1.5);
  });
});

describe("octaveShift", () => {
  it("adds to octave dots via mapNote", () => {
    const base = mapNote(
      { type: "note", midi: 60, durationQuarters: 1 },
      "fixed",
      { tonicPc: 0, mode: "major" },
      0,
    );
    const up = mapNote(
      { type: "note", midi: 60, durationQuarters: 1 },
      "fixed",
      { tonicPc: 0, mode: "major" },
      1,
    );
    expect(base.octaveDots).toBe(0);
    expect(up.octaveDots).toBe(1);
  });
});
