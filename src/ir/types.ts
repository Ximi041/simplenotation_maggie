export type ScoreSource = "musicxml" | "midi";

export type KeyMode = "major" | "minor";

export type KeySignature = {
  /** Circle-of-fifths: positive = sharps, negative = flats */
  fifths: number;
  mode: KeyMode;
};

export type TimeSignature = {
  beats: number;
  beatType: number;
};

export type NoteIR = {
  type: "note" | "rest";
  /** MIDI note number when pitched */
  midi?: number;
  /** Duration in quarter-note units (1 = quarter) */
  durationQuarters: number;
  dots?: number;
  /** MusicXML <type> when present: whole | half | quarter | eighth | 16th | ... */
  notationType?: string;
  tie?: "start" | "stop" | "continue";
  lyric?: string;
};

export type MeasureIR = {
  number: number;
  attributes?: {
    divisions?: number;
    key?: KeySignature;
    time?: TimeSignature;
  };
  notes: NoteIR[];
};

export type PartIR = {
  id: string;
  name?: string;
  measures: MeasureIR[];
};

export type ScoreIR = {
  title?: string;
  parts: PartIR[];
  source: ScoreSource;
  warnings: string[];
};

export type SolfegeMode = "movable" | "fixed";

export type KeySelection = {
  /** Pitch class 0=C .. 11=B for tonic */
  tonicPc: number;
  mode: KeyMode;
};
