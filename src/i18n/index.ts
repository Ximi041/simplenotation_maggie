export type Lang = "zh" | "en";

export type MessageKey =
  | "productName"
  | "tagline"
  | "uploadHint"
  | "uploadBrowse"
  | "acceptedFormats"
  | "solfege"
  | "movable"
  | "fixed"
  | "key"
  | "resetKey"
  | "octave"
  | "octaveUp"
  | "octaveDown"
  | "octaveReset"
  | "part"
  | "measureNumbers"
  | "measureNumOff"
  | "measureNumLineStart"
  | "measureNumAll"
  | "exportPng"
  | "exportPdf"
  | "language"
  | "emptyPreview"
  | "errSib"
  | "errInvalidMusicXml"
  | "errTimewiseUnsupported"
  | "errNotMusicXml"
  | "errNoParts"
  | "errEmptyMidi"
  | "errUnsupported"
  | "errGeneric"
  | "warnMidiApproximate"
  | "warnMidiFirstTrack"
  | "warnMidiNoTimeSig"
  | "warnSkippedBackupVoice"
  | "warnSkippedGrace"
  | "warnSkippedTuplet"
  | "warnMissingDuration"
  | "warnUnpitched";

const zh: Record<MessageKey, string> = {
  productName: "简谱转换",
  tagline: "MusicXML / MIDI 转单声部简谱，本地浏览器完成，可导出图片与 PDF",
  uploadHint: "拖拽乐谱文件到此处，或",
  uploadBrowse: "选择文件",
  acceptedFormats: "支持 .xml .musicxml .mid .midi · .sib 请先从 Sibelius 导出 MusicXML",
  solfege: "唱名",
  movable: "首调",
  fixed: "固定调",
  key: "调性",
  resetKey: "恢复文件调号",
  octave: "八度",
  octaveUp: "升高",
  octaveDown: "降低",
  octaveReset: "复位",
  part: "声部",
  measureNumbers: "小节号",
  measureNumOff: "不显示",
  measureNumLineStart: "仅行首",
  measureNumAll: "每小节",
  exportPng: "导出 PNG",
  exportPdf: "导出 PDF",
  language: "语言",
  emptyPreview: "上传文件后，简谱预览将显示在这里",
  errSib: "无法直接读取 .sib。请在 Sibelius 中导出 MusicXML（.xml / .musicxml）后再上传。",
  errInvalidMusicXml: "MusicXML 解析失败，请检查文件是否损坏。",
  errTimewiseUnsupported: "暂不支持 timewise MusicXML，请导出为 partwise。",
  errNotMusicXml: "不是有效的 MusicXML（score-partwise）文件。",
  errNoParts: "文件中没有找到声部。",
  errEmptyMidi: "MIDI 中没有音符。",
  errUnsupported: "不支持的文件类型。",
  errGeneric: "处理失败，请换一个文件试试。",
  warnMidiApproximate:
    "MIDI 为近似转换：已按音头间距量化节奏；复杂演奏 MIDI 仍可能不准，优先使用 MusicXML。",
  warnMidiFirstTrack: "MIDI 含多个音轨，已自动选择音符最多的非打击乐音轨。",
  warnMidiNoTimeSig: "MIDI 未写入拍号，已按 4/4 分小节；若不对请改用带拍号的 MusicXML。",
  warnSkippedBackupVoice: "检测到多声部 backup，已只保留主时间线声部。",
  warnSkippedGrace: "已跳过装饰音（倚音等）。",
  warnSkippedTuplet: "连音已按普通时值近似处理。",
  warnMissingDuration: "部分音符缺少时值，已跳过。",
  warnUnpitched: "跳过了无音高音符。",
};

const en: Record<MessageKey, string> = {
  productName: "Jianpu Converter",
  tagline:
    "Convert MusicXML / MIDI to monophonic Jianpu in your browser — export PNG or PDF",
  uploadHint: "Drop a score file here, or",
  uploadBrowse: "browse",
  acceptedFormats:
    "Accepts .xml .musicxml .mid .midi · For .sib, export MusicXML from Sibelius first",
  solfege: "Solfege",
  movable: "Movable Do",
  fixed: "Fixed Do",
  key: "Key",
  resetKey: "Reset to file key",
  octave: "Octave",
  octaveUp: "Up",
  octaveDown: "Down",
  octaveReset: "Reset",
  part: "Part",
  measureNumbers: "Bar #",
  measureNumOff: "Off",
  measureNumLineStart: "Line start",
  measureNumAll: "Every bar",
  exportPng: "Export PNG",
  exportPdf: "Export PDF",
  language: "Language",
  emptyPreview: "Your Jianpu preview will appear here after you upload a file",
  errSib:
    "Cannot open .sib directly. Export MusicXML (.xml / .musicxml) from Sibelius, then upload.",
  errInvalidMusicXml: "Failed to parse MusicXML. The file may be damaged.",
  errTimewiseUnsupported:
    "Timewise MusicXML is not supported yet. Please export partwise.",
  errNotMusicXml: "Not a valid MusicXML (score-partwise) file.",
  errNoParts: "No parts found in the file.",
  errEmptyMidi: "No notes found in the MIDI file.",
  errUnsupported: "Unsupported file type.",
  errGeneric: "Something went wrong. Try another file.",
  warnMidiApproximate:
    "MIDI conversion is approximate (onset-based quantization). Prefer MusicXML for exact rhythm.",
  warnMidiFirstTrack:
    "Multiple MIDI tracks found; selected the busiest non-drum track.",
  warnMidiNoTimeSig:
    "No time signature in MIDI — assuming 4/4. Prefer MusicXML with meter if bars look wrong.",
  warnSkippedBackupVoice:
    "Multi-voice backup detected; kept the primary timeline only.",
  warnSkippedGrace: "Grace notes were skipped.",
  warnSkippedTuplet: "Tuplets were approximated as regular durations.",
  warnMissingDuration: "Some notes missing duration were skipped.",
  warnUnpitched: "Unpitched notes were skipped.",
};

export const messages = { zh, en };

export function t(lang: Lang, key: MessageKey): string {
  return messages[lang][key] ?? messages.en[key] ?? key;
}

export function detectLang(): Lang {
  try {
    const saved = localStorage.getItem("jianpu-lang");
    if (saved === "zh" || saved === "en") return saved;
  } catch {
    /* ignore */
  }
  return navigator.language.toLowerCase().startsWith("zh") ? "zh" : "en";
}

export function persistLang(lang: Lang): void {
  try {
    localStorage.setItem("jianpu-lang", lang);
  } catch {
    /* ignore */
  }
}
