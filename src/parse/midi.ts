import { Midi } from "@tonejs/midi";
import type { MeasureIR, NoteIR, ScoreIR, TimeSignature } from "../ir/types";
import { rewriteRestsForMeter } from "../jianpu/restNotation";

function quantizeTicks(ticks: number, grid: number): number {
  if (grid <= 0) return ticks;
  return Math.round(ticks / grid) * grid;
}

/** Snap noisy MIDI lengths to common notation durations (in quarter notes). */
export function snapDurationQuarters(q: number): number {
  if (q <= 0) return 0.25;
  const candidates = [
    4, 3, 2, 1.5, 1, 0.75, 0.5, 0.375, 0.25, 0.1875, 0.125, 0.0625,
  ];
  let best = candidates[0];
  let bestErr = Infinity;
  for (const c of candidates) {
    const err = Math.abs(c - q);
    if (err < bestErr) {
      bestErr = err;
      best = c;
    }
  }
  if (bestErr > 0.2 && q > 4) return Math.round(q * 4) / 4;
  if (bestErr > 0.15) return Math.max(0.0625, Math.round(q * 8) / 8);
  return best;
}

type TimeSpan = { ticks: number; time: TimeSignature };

function buildTimeMap(midi: Midi): TimeSpan[] {
  const raw = midi.header.timeSignatures ?? [];
  if (raw.length === 0) {
    return [{ ticks: 0, time: { beats: 4, beatType: 4 } }];
  }
  return raw
    .map((ts) => ({
      ticks: ts.ticks ?? 0,
      time: {
        beats: ts.timeSignature?.[0] ?? 4,
        beatType: ts.timeSignature?.[1] ?? 4,
      },
    }))
    .sort((a, b) => a.ticks - b.ticks);
}

function timeAt(map: TimeSpan[], ticks: number): TimeSignature {
  let cur = map[0].time;
  for (const span of map) {
    if (ticks >= span.ticks) cur = span.time;
    else break;
  }
  return cur;
}

function ticksPerBar(ppq: number, time: TimeSignature): number {
  return ppq * time.beats * (4 / time.beatType);
}

function pickMelodyTrack(midi: Midi) {
  const tracks = midi.tracks.filter((t) => t.notes.length > 0);
  if (tracks.length === 0) return null;
  const scored = tracks.map((t, index) => {
    const drumPenalty = t.channel === 9 ? -10_000 : 0;
    const name = (t.name || "").toLowerCase();
    const nameBonus =
      /melody|vocal|lead|soprano|voice|主旋|人声/.test(name) ? 500 : 0;
    return { t, index, score: t.notes.length + drumPenalty + nameBonus };
  });
  scored.sort((a, b) => b.score - a.score);
  return scored[0];
}

type MonoEvent = { ticks: number; durationTicks: number; midi: number };

/**
 * Monophonic line from inter-onset intervals (not MIDI note-off lengths).
 * Gate lengths create fake rests; IOI matches written rhythm much better.
 */
function buildMonoEvents(
  notes: { ticks: number; durationTicks: number; midi: number }[],
  grid: number,
): MonoEvent[] {
  const byOnset = new Map<number, { ticks: number; midi: number; gate: number }>();
  for (const n of notes) {
    const onset = quantizeTicks(n.ticks, grid);
    const prev = byOnset.get(onset);
    if (!prev || n.midi > prev.midi) {
      byOnset.set(onset, {
        ticks: onset,
        midi: n.midi,
        gate: Math.max(n.durationTicks, grid),
      });
    }
  }

  const onsets = [...byOnset.keys()].sort((a, b) => a - b);
  const events: MonoEvent[] = [];

  for (let i = 0; i < onsets.length; i++) {
    const onset = onsets[i];
    const cur = byOnset.get(onset)!;
    const next = onsets[i + 1];
    let durTicks =
      next !== undefined ? next - onset : Math.max(cur.gate, grid);
    durTicks = Math.max(grid, quantizeTicks(durTicks, grid));
    events.push({ ticks: onset, durationTicks: durTicks, midi: cur.midi });
  }
  return events;
}

function pushRest(notes: NoteIR[], quarters: number) {
  const q = snapDurationQuarters(quarters);
  if (q >= 0.0625) {
    notes.push({ type: "rest", durationQuarters: q });
  }
}

function eventsToMeasures(
  events: MonoEvent[],
  ppq: number,
  timeMap: TimeSpan[],
): MeasureIR[] {
  if (events.length === 0) {
    return [
      {
        number: 1,
        attributes: {
          time: timeMap[0].time,
          key: { fifths: 0, mode: "major" },
        },
        notes: [],
      },
    ];
  }

  const scoreEnd =
    events[events.length - 1].ticks + events[events.length - 1].durationTicks;

  const measures: MeasureIR[] = [];
  let cursor = 0;
  let measureNumber = 1;
  let prevTimeKey = "";

  while (cursor < scoreEnd - 1 && measureNumber < 10_000) {
    const time = timeAt(timeMap, cursor);
    const barLen = ticksPerBar(ppq, time);
    if (barLen <= 0) break;

    const barStart = cursor;
    const barEnd = cursor + barLen;
    const barQuarters = time.beats * (4 / time.beatType);
    const notes: NoteIR[] = [];
    let t = barStart;

    const inBar = events.filter((e) => e.ticks >= barStart && e.ticks < barEnd);

    for (const e of inBar) {
      if (e.ticks > t + 1) {
        pushRest(notes, (e.ticks - t) / ppq);
      }
      const rawDurTicks = Math.min(e.durationTicks, barEnd - e.ticks);
      const durQ = snapDurationQuarters(rawDurTicks / ppq);
      notes.push({
        type: "note",
        midi: e.midi,
        durationQuarters: durQ,
      });
      t = e.ticks + Math.round(durQ * ppq);
    }

    if (t < barEnd - 1) {
      pushRest(notes, (barEnd - t) / ppq);
    }

    // Fit sum to bar length
    let sum = notes.reduce((s, n) => s + n.durationQuarters, 0);
    if (sum > barQuarters + 0.01 && notes.length) {
      const overflow = sum - barQuarters;
      const last = notes[notes.length - 1];
      last.durationQuarters = snapDurationQuarters(
        Math.max(0.125, last.durationQuarters - overflow),
      );
      sum = notes.reduce((s, n) => s + n.durationQuarters, 0);
    }
    if (sum < barQuarters - 0.08) {
      pushRest(notes, barQuarters - sum);
    }

    const timeKey = `${time.beats}/${time.beatType}`;
    const showTime = measureNumber === 1 || timeKey !== prevTimeKey;
    prevTimeKey = timeKey;

    const rewritten = rewriteRestsForMeter(notes, time);

    measures.push({
      number: measureNumber,
      attributes: {
        time: showTime ? time : time,
        key:
          measureNumber === 1 ? { fifths: 0, mode: "major" } : undefined,
      },
      notes: rewritten,
    });

    measureNumber += 1;
    cursor = barEnd;
  }

  return measures;
}

export async function parseMidi(data: ArrayBuffer): Promise<ScoreIR> {
  const midi = new Midi(data);
  const warnings = ["warnMidiApproximate"];

  const picked = pickMelodyTrack(midi);
  if (!picked) throw new Error("errEmptyMidi");

  const { t: track, index } = picked;
  const ppq = midi.header.ppq || 480;
  const grid = Math.max(1, Math.round(ppq / 4)); // 16th notes
  const timeMap = buildTimeMap(midi);

  if ((midi.header.timeSignatures?.length ?? 0) === 0) {
    warnings.push("warnMidiNoTimeSig");
  }

  const rawNotes = track.notes.map((n) => ({
    ticks: n.ticks,
    durationTicks: n.durationTicks,
    midi: n.midi,
  }));

  const mono = buildMonoEvents(rawNotes, grid);
  const measures = eventsToMeasures(mono, ppq, timeMap);

  if (midi.tracks.filter((tr) => tr.notes.length > 0).length > 1) {
    warnings.push("warnMidiFirstTrack");
  }

  return {
    title: midi.name || undefined,
    parts: [
      {
        id: `T${index + 1}`,
        name: track.name || `Track ${index + 1}`,
        measures,
      },
    ],
    source: "midi",
    warnings: [...new Set(warnings)],
  };
}
