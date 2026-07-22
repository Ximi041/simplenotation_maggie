import type {
  MeasureIR,
  NoteIR,
  PartIR,
  ScoreIR,
  KeyMode,
  TimeSignature,
} from "../ir/types";
import { rewriteRestsForMeter } from "../jianpu/restNotation";

function textContent(el: Element | null, tag: string): string | undefined {
  const child = el?.getElementsByTagName(tag)[0];
  const t = child?.textContent?.trim();
  return t || undefined;
}

function numContent(el: Element | null, tag: string): number | undefined {
  const t = textContent(el, tag);
  if (t === undefined) return undefined;
  const n = Number(t);
  return Number.isFinite(n) ? n : undefined;
}

function pitchToMidi(noteEl: Element): number | undefined {
  const pitch = noteEl.getElementsByTagName("pitch")[0];
  if (!pitch) return undefined;
  const step = textContent(pitch, "step");
  const octave = numContent(pitch, "octave");
  if (!step || octave === undefined) return undefined;
  const alter = numContent(pitch, "alter") ?? 0;
  const base = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }[step];
  if (base === undefined) return undefined;
  return (octave + 1) * 12 + base + alter;
}

function parseNote(
  noteEl: Element,
  divisions: number,
  warnings: string[],
): NoteIR | null {
  if (noteEl.getElementsByTagName("chord")[0]) {
    return null;
  }
  if (noteEl.getElementsByTagName("grace")[0]) {
    warnings.push("warnSkippedGrace");
    return null;
  }

  const isRest = !!noteEl.getElementsByTagName("rest")[0];
  const durationDiv = numContent(noteEl, "duration");
  if (durationDiv === undefined || divisions <= 0) {
    warnings.push("warnMissingDuration");
    return null;
  }

  if (noteEl.getElementsByTagName("time-modification")[0]) {
    warnings.push("warnSkippedTuplet");
  }

  const dots = noteEl.getElementsByTagName("dot").length || undefined;
  const notationType = textContent(noteEl, "type");
  const tieEls = noteEl.getElementsByTagName("tie");
  let tie: NoteIR["tie"];
  for (const tieEl of Array.from(tieEls)) {
    const type = tieEl.getAttribute("type");
    if (type === "start" || type === "stop") tie = type;
  }

  const lyric = textContent(
    noteEl.getElementsByTagName("lyric")[0] ?? null,
    "text",
  );

  const midi = isRest ? undefined : pitchToMidi(noteEl);
  if (!isRest && midi === undefined) {
    warnings.push("warnUnpitched");
    return null;
  }

  return {
    type: isRest ? "rest" : "note",
    midi,
    durationQuarters: durationDiv / divisions,
    dots,
    notationType,
    tie,
    lyric,
  };
}

/** After merging tied notes, rhythm must come from total duration — not the first <type>. */
export function mergeTies(notes: NoteIR[]): NoteIR[] {
  const out: NoteIR[] = [];
  for (const n of notes) {
    const prev = out[out.length - 1];
    if (
      prev &&
      prev.type === n.type &&
      prev.midi === n.midi &&
      (prev.tie === "start" || prev.tie === "continue") &&
      (n.tie === "stop" || n.tie === "continue")
    ) {
      prev.durationQuarters += n.durationQuarters;
      // Clear visual type from the first segment — combined length may be dotted etc.
      delete prev.notationType;
      delete prev.dots;
      if (n.tie === "stop") delete prev.tie;
      else prev.tie = "continue";
      if (n.lyric && !prev.lyric) prev.lyric = n.lyric;
      continue;
    }
    out.push({ ...n });
  }
  for (const n of out) {
    if (n.tie) delete n.tie;
  }
  return out;
}

function barQuarters(time: TimeSignature): number {
  return time.beats * (4 / time.beatType);
}

/**
 * Logic/DAW MusicXML often writes incomplete empty bars (e.g. rest duration 21/8
 * instead of 32/8 in 4/4). Pad — or replace a lone short rest — to full bar length.
 */
export function normalizeMeasureDuration(
  notes: NoteIR[],
  expectedQuarters: number,
): NoteIR[] {
  if (expectedQuarters <= 0) return notes;
  const sum = notes.reduce((s, n) => s + n.durationQuarters, 0);
  const deficit = expectedQuarters - sum;

  if (Math.abs(deficit) < 0.001) return notes;

  if (deficit > 0.001) {
    // Single incomplete rest → one full-bar rest (cleaner Jianpu)
    if (notes.length === 1 && notes[0].type === "rest") {
      const full: NoteIR = {
        type: "rest",
        durationQuarters: expectedQuarters,
      };
      if (Math.abs(expectedQuarters - 4) < 0.001) full.notationType = "whole";
      else if (Math.abs(expectedQuarters - 2) < 0.001) full.notationType = "half";
      else if (Math.abs(expectedQuarters - 1) < 0.001) full.notationType = "quarter";
      return [full];
    }
    return [
      ...notes,
      { type: "rest", durationQuarters: deficit },
    ];
  }

  // Slight overflow from quantization — trim last rest if possible
  if (deficit < -0.001 && notes.length) {
    const last = notes[notes.length - 1];
    if (last.type === "rest" && last.durationQuarters + deficit > 0.05) {
      const copy = notes.map((n) => ({ ...n }));
      copy[copy.length - 1] = {
        ...last,
        durationQuarters: last.durationQuarters + deficit,
      };
      delete copy[copy.length - 1].notationType;
      return copy;
    }
  }
  return notes;
}

export function parseMusicXml(xmlText: string): ScoreIR {
  const warnings: string[] = [];
  const doc = new DOMParser().parseFromString(xmlText, "application/xml");
  const parseError = doc.getElementsByTagName("parsererror")[0];
  if (parseError) {
    throw new Error("errInvalidMusicXml");
  }

  if (doc.getElementsByTagName("score-timewise")[0]) {
    throw new Error("errTimewiseUnsupported");
  }

  const scorePartwise = doc.getElementsByTagName("score-partwise")[0];
  if (!scorePartwise) {
    throw new Error("errNotMusicXml");
  }

  const workTitle = doc.getElementsByTagName("work-title")[0]?.textContent?.trim();
  const movementTitle = doc
    .getElementsByTagName("movement-title")[0]
    ?.textContent?.trim();
  const resolvedTitle = workTitle || movementTitle || undefined;

  const partList = doc.getElementsByTagName("score-part");
  const partNames = new Map<string, string>();
  for (const sp of Array.from(partList)) {
    const id = sp.getAttribute("id") ?? "";
    const name =
      sp.getElementsByTagName("part-name")[0]?.textContent?.trim() || id;
    partNames.set(id, name);
  }

  const partEls = doc.getElementsByTagName("part");
  if (partEls.length === 0) {
    throw new Error("errNoParts");
  }

  const parts: PartIR[] = [];

  for (const partEl of Array.from(partEls)) {
    const id = partEl.getAttribute("id") ?? `P${parts.length + 1}`;
    let divisions = 1;
    let currentTime: TimeSignature = { beats: 4, beatType: 4 };
    const measures: MeasureIR[] = [];

    for (const measureEl of Array.from(partEl.getElementsByTagName("measure"))) {
      const number = Number(measureEl.getAttribute("number") ?? measures.length + 1);
      const measure: MeasureIR = { number, notes: [] };

      const attributes = measureEl.getElementsByTagName("attributes")[0];
      if (attributes) {
        const div = numContent(attributes, "divisions");
        if (div !== undefined) divisions = div;

        const keyEl = attributes.getElementsByTagName("key")[0];
        const timeEl = attributes.getElementsByTagName("time")[0];
        measure.attributes = { divisions };
        if (keyEl) {
          const fifths = numContent(keyEl, "fifths") ?? 0;
          const modeText = (textContent(keyEl, "mode") ?? "major").toLowerCase();
          const mode: KeyMode = modeText.startsWith("min") ? "minor" : "major";
          measure.attributes.key = { fifths, mode };
        }
        if (timeEl) {
          currentTime = {
            beats: numContent(timeEl, "beats") ?? 4,
            beatType: numContent(timeEl, "beat-type") ?? 4,
          };
          measure.attributes.time = currentTime;
        }
      }

      // Always expose current time on measure for UI / padding
      measure.attributes = {
        ...measure.attributes,
        divisions,
        time: measure.attributes?.time ?? currentTime,
        key: measure.attributes?.key,
      };

      const rawChildren = Array.from(measureEl.children);
      let pendingChord: { primary: NoteIR; midis: number[] } | null = null;

      const flushChord = () => {
        if (!pendingChord) return;
        if (pendingChord.midis.length) {
          pendingChord.primary.midi = Math.max(...pendingChord.midis);
        }
        measure.notes.push(pendingChord.primary);
        pendingChord = null;
      };

      for (const child of rawChildren) {
        const tag = child.tagName;

        // <forward> advances musical time — treat as rest (Logic uses this a lot)
        if (tag === "forward") {
          flushChord();
          const dur = numContent(child, "duration");
          if (dur !== undefined && divisions > 0) {
            measure.notes.push({
              type: "rest",
              durationQuarters: dur / divisions,
            });
          }
          continue;
        }

        // <backup> rewinds for another voice — monophonic MVP: stop reading further
        // notes in this measure after backup (secondary voices).
        if (tag === "backup") {
          flushChord();
          warnings.push("warnSkippedBackupVoice");
          break;
        }

        if (tag !== "note") continue;

        const hasChord = !!child.getElementsByTagName("chord")[0];
        if (hasChord) {
          const midi = pitchToMidi(child);
          if (midi !== undefined && pendingChord) {
            pendingChord.midis.push(midi);
          }
          continue;
        }
        flushChord();
        const parsed = parseNote(child, divisions, warnings);
        if (!parsed) continue;
        if (parsed.type === "note" && parsed.midi !== undefined) {
          pendingChord = { primary: parsed, midis: [parsed.midi] };
        } else {
          measure.notes.push(parsed);
        }
      }
      flushChord();

      measure.notes = mergeTies(measure.notes);
      measure.notes = normalizeMeasureDuration(
        measure.notes,
        barQuarters(currentTime),
      );
      measure.notes = rewriteRestsForMeter(measure.notes, currentTime);
      measures.push(measure);
    }

    parts.push({
      id,
      name: partNames.get(id),
      measures,
    });
  }

  return {
    title: resolvedTitle,
    parts,
    source: "musicxml",
    warnings: [...new Set(warnings)],
  };
}
