import { describe, expect, it } from "vitest";
import { assignMeasureBeams } from "./beam";
import type { JianpuGlyph } from "./mapper";

function note(underlines: number, durationQuarters: number): JianpuGlyph {
  return {
    kind: "note",
    degree: 5,
    underlines,
    prolongs: 0,
    durationQuarters,
  };
}

function rest(underlines: number, durationQuarters: number): JianpuGlyph {
  return {
    kind: "rest",
    degree: 0,
    underlines,
    prolongs: 0,
    durationQuarters,
  };
}

describe("assignMeasureBeams", () => {
  it("beams two eighths within beat 1, and separately two eighths in beat 2", () => {
    const glyphs: JianpuGlyph[] = [
      note(1, 0.5),
      note(1, 0.5),
      note(1, 0.5),
      note(1, 0.5),
      { kind: "bar" },
    ];
    const { groupIds, spans } = assignMeasureBeams(glyphs, {
      beats: 4,
      beatType: 4,
    });
    expect(groupIds[0]).toBe(0);
    expect(groupIds[1]).toBe(0);
    expect(groupIds[2]).toBe(1);
    expect(groupIds[3]).toBe(1);
    expect(groupIds[0]).not.toBe(groupIds[2]);
    expect(spans.filter((s) => s.level === 0)).toHaveLength(2);
  });

  it("beams four sixteenths in one beat together", () => {
    const glyphs: JianpuGlyph[] = [
      note(2, 0.25),
      note(2, 0.25),
      note(2, 0.25),
      note(2, 0.25),
      { kind: "bar" },
    ];
    const { groupIds, spans } = assignMeasureBeams(glyphs, {
      beats: 4,
      beatType: 4,
    });
    expect(new Set(groupIds.slice(0, 4))).toEqual(new Set([0]));
    expect(
      spans.some((s) => s.level === 0 && s.startIndex === 0 && s.endIndex === 3),
    ).toBe(true);
    expect(
      spans.some((s) => s.level === 1 && s.startIndex === 0 && s.endIndex === 3),
    ).toBe(true);
  });

  it("beams 8th + 16th + 16th-rest as one beat (measure 10 style)", () => {
    // First beat: 5̲  5̲̲  0̲̲
    const glyphs: JianpuGlyph[] = [
      note(1, 0.5),
      note(2, 0.25),
      rest(2, 0.25),
      note(1, 0.5),
      rest(1, 0.5),
      note(1, 0.5),
      rest(1, 0.5),
      note(1, 0.5),
      { kind: "bar" },
    ];
    const { groupIds, spans } = assignMeasureBeams(glyphs, {
      beats: 4,
      beatType: 4,
    });
    // First three share one beam group
    expect(groupIds[0]).toBe(0);
    expect(groupIds[1]).toBe(0);
    expect(groupIds[2]).toBe(0);
    // Primary beam across all three
    expect(
      spans.some((s) => s.level === 0 && s.startIndex === 0 && s.endIndex === 2),
    ).toBe(true);
    // Secondary only under the two 16ths (note + rest)
    expect(
      spans.some((s) => s.level === 1 && s.startIndex === 1 && s.endIndex === 2),
    ).toBe(true);

    // Remaining 8th pairs beam within later beats: (3,4), (5,6), lone 7
    expect(groupIds[3]).toBe(1);
    expect(groupIds[4]).toBe(1);
    expect(groupIds[5]).toBe(2);
    expect(groupIds[6]).toBe(2);
    expect(groupIds[7]).toBe(-1);
  });

  it("does not beam a lone eighth", () => {
    const glyphs: JianpuGlyph[] = [
      note(1, 0.5),
      note(0, 0.5),
      { kind: "bar" },
    ];
    const { groupIds } = assignMeasureBeams(glyphs, { beats: 3, beatType: 4 });
    expect(groupIds[0]).toBe(-1);
  });
});
