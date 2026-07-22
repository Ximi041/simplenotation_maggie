# Jianpu Converter — Design Spec

**Date:** 2026-07-22  
**Project:** `jianpu-converter` (`C:\Users\lingsimin\jianpu-converter`)  
**Status:** Draft for vibecoding — review before implementation

---

## 1. Product summary

A **browser-only web app** that converts **MusicXML** and **MIDI** into **Chinese numbered notation (简谱 / Jianpu)**, shows an on-page preview, and exports **PNG / PDF**.

Sibelius `.sib` is **not parsed**. The UI tells users to export MusicXML from Sibelius first.

The app is intended for **online use** via static hosting (e.g. Netlify). Local disk path does **not** affect online availability; only the built `dist/` (or equivalent) is deployed.

---

## 2. Goals and non-goals

### Goals (MVP)

- Upload `.xml` / `.musicxml` / `.mid` / `.midi`
- Convert to **monophonic** Jianpu and preview as SVG in the browser
- User chooses **首调 (movable Do)** or **固定调 (fixed Do)**
- In 首调 mode, user can **set / override the key** (tonality)
- Export **PNG** and **PDF**
- **Bilingual UI** (Chinese + English), switchable
- Clear handling for `.sib` and parse failures
- All conversion runs **client-side** (no server upload of scores)

### Non-goals (v1)

- Native `.sib` parsing
- Multi-voice / piano grand-staff Jianpu
- Chord symbols above the melody
- Full Jianpu editor / undo history / cloud save / accounts
- Perfect MIDI transcription (MIDI is best-effort; MusicXML is preferred)
- Complex ornaments, tuplets beyond simple support, free-time / cadenza

---

## 3. Personas and primary flow

**Primary user:** Someone with a melody in MusicXML (or MIDI) who needs a printable / shareable Jianpu sheet.

**Happy path:**

1. Open site → (optional) switch language EN/中文  
2. Drop or select a file  
3. App parses → builds Score IR → maps to Jianpu → lays out SVG  
4. User adjusts **solfege mode** and, if 首调, **key**  
5. Preview updates  
6. Export PNG or PDF  

---

## 4. Product decisions (locked)

| Topic | Decision |
|--------|----------|
| Product form | Web app, static deploy |
| Processing | Client-side only |
| Primary input | MusicXML |
| Secondary input | MIDI (approximate) |
| `.sib` | Guide to export MusicXML; reject parse |
| Output | On-page SVG preview + PNG/PDF |
| Voice scope | Single melody line |
| Multi-part MusicXML | Default: first part; UI may offer part picker (Phase 2) |
| Solfege | User chooses **首调** or **固定调**; 首调 allows key input |
| UI language | **Bilingual** ZH / EN |
| Project folder | `~/jianpu-converter` (local only; unrelated to online URL) |

### Defaults (can change later without redesign)

- Solfege mode on first visit: **首调 (movable Do)**
- Key source: MusicXML `key` if present; else **C major / a minor** until user overrides
- UI language: follow `navigator.language` (`zh*` → 中文, else English); remember last choice in `localStorage`
- Display product name: **Jianpu Converter** / **简谱转换**

---

## 5. Solfege rules

### 5.1 固定调 (fixed Do)

- Scale degree numbers are relative to **C**:
  - C→1, D→2, E→3, F→4, G→5, A→6, B→7
- Accidentals: sharp/flat shown on the degree (e.g. `#1`, `b7`) when the written pitch is not a natural C-major degree
- Octave dots: above = higher octave(s), below = lower, relative to a reference octave (middle C region as “no dots” for degree 1 = C4). Spec detail for rendering: **C4 = `1` with no dots**; each octave up/down adds one row of dots

### 5.2 首调 (movable Do)

- User-selected (or file-derived) **tonic** defines where `1` is
- Major / minor: store as tonic pitch class + mode (`major` | `minor`)
- Mapping: absolute pitch → scale degree in that key’s diatonic collection; chromatic tones get `#` / `b` on the nearest degree (prefer sharp or flat consistent with key signature when ambiguous)
- Changing key in the UI **recomputes numbers** without re-parsing the file

### 5.3 Key input UI (首调)

- Control: key selector (e.g. C / G / D / … / F / Bb / …) + mode (Major / Minor)
- Labels bilingual, e.g. `C major` / `C大调`
- “Reset to file key” when MusicXML provided a key

### 5.4 MIDI and key

- MIDI usually has no key → default C major + show notice: prefer MusicXML; set key manually for 首调
- 固定调 does not require key for number mapping (still may show time signature if inferred)

---

## 6. Jianpu rhythm and symbols (MVP)

| Western duration | Jianpu rendering |
|------------------|------------------|
| Quarter | Digit alone |
| Eighth | Digit + one underline |
| 16th | Digit + two underlines |
| Half | Digit + one prolong dash `-` |
| Whole | Digit + three prolong dashes (or equivalent duration fill) |
| Dotted | Dot after the rhythmic group |
| Rest | `0` with same rhythm marks as notes |
| Barline | `\|` between measures |
| Final bar | `\|\|` or thick end bar (simple double bar OK) |

**Octave:** dots above/below the digit (SVG), not text characters like `·` alone if avoidable — prefer geometric dots for print quality.

**Unsupported in MVP:** show a non-blocking warning banner listing skipped elements (tuplets, grace notes, etc.); skip those events or approximate to nearest supported duration.

**Lyrics:** optional under the notes when present in MusicXML; omit for MIDI unless future karaoke lyrics exist (out of scope).

---

## 7. Architecture

```text
Upload → Detect format
       → MusicXMLParser | MidiQuantizer
       → Score IR
       → JianpuMapper (solfege mode + key)
       → JianpuLayout (line breaks, spacing)
       → SVG Preview
       → Export PNG | PDF
```

### 7.1 Score IR (canonical intermediate)

All parsers emit the same shape (TypeScript types; names may vary slightly in code):

```ts
type ScoreIR = {
  title?: string;
  parts: PartIR[];       // MVP uses one selected part
  source: "musicxml" | "midi";
  warnings: string[];    // i18n keys or bilingual messages
};

type PartIR = {
  id: string;
  name?: string;
  measures: MeasureIR[];
};

type MeasureIR = {
  number: number;
  attributes?: {
    divisions?: number;
    key?: { fifths: number; mode?: "major" | "minor" };
    time?: { beats: number; beatType: number };
  };
  notes: NoteIR[];
};

type NoteIR = {
  type: "note" | "rest";
  /** MIDI note number when pitched */
  midi?: number;
  durationQuarters: number; // 1 = quarter
  dots?: number;
  tie?: "start" | "stop" | "continue";
  lyric?: string;
};
```

**Rules:**

- IR stores **absolute pitch** (MIDI number), never Jianpu digits
- Jianpu digits are pure view-model derived from IR + solfege settings
- One measure’s notes are time-ordered; chords in MusicXML → keep **highest** pitch only (monophonic policy)

### 7.2 Modules (suggested paths)

```text
src/
  parse/musicxml.ts
  parse/midi.ts
  ir/types.ts
  jianpu/mapper.ts      # pitch + duration → Jianpu glyphs
  jianpu/layout.ts      # lines, measures, coordinates
  jianpu/svg.tsx        # SVG render
  export/png.ts
  export/pdf.ts
  i18n/zh.ts
  i18n/en.ts
  ui/App.tsx
  ui/Upload.tsx
  ui/Toolbar.tsx        # solfege, key, language, export
  ui/Preview.tsx
```

---

## 8. Input formats

### 8.1 MusicXML

- Accept `.xml`, `.musicxml` (and `.mxl` **optional later**; not MVP unless easy)
- Prefer **partwise**; if timewise only, convert or reject with clear message
- Read: title, parts, key, time, pitches, durations, rests, dots, ties (ties: extend visually or merge durations in MVP — **merge tied notes into one prolonged duration** when simple)
- Lyrics: first lyric syllable per note if present

### 8.2 MIDI

- Accept `.mid`, `.midi`
- Library: `@tonejs/midi`
- Quantize to a grid (default 16th); build measures from time signature if present in MIDI header / track, else assume **4/4**
- Multi-track: use first non-empty track or merge by taking highest note at each onset (document choice in UI: default **first melodic track with notes**)
- Always push a warning that MIDI is approximate

### 8.3 Sibelius `.sib`

- Do not parse
- Show bilingual help: export MusicXML from Sibelius, then upload

---

## 9. UI / UX

### 9.1 Layout

1. **Header:** product name (ZH/EN) + language toggle  
2. **Upload zone:** drag-and-drop + file picker; list accepted extensions  
3. **Toolbar:** solfege mode, key/mode (enabled for 首调), part select (if >1), export buttons  
4. **Preview:** scrollable SVG; empty state with short instructions  
5. **Warnings / errors:** banner below toolbar  

### 9.2 i18n

- All user-visible strings via i18n dictionaries (`zh` / `en`)
- No hardcoded UI copy in components except test fixtures
- Solfege mode labels: `首调` / `Movable Do`, `固定调` / `Fixed Do`

### 9.3 Accessibility (light MVP)

- File input keyboard-reachable  
- Buttons have clear labels  
- Contrast sufficient for body text (preview is typographic SVG)

### 9.4 Design notes for vibecoding

- Single composition upload → preview flow (not a dense dashboard)
- Brand/product name visible in the first viewport
- Avoid generic “AI purple” / cream-serif clichés per project frontend rules
- Prefer expressive typography and a light atmospheric background; preview area remains high-contrast for reading notation

---

## 10. Export

- **PNG:** rasterize preview SVG at 2× (or 3×) device pixel ratio for clarity  
- **PDF:** multi-page if score taller than one page; prefer vector when practical (`svg2pdf` or equivalent); acceptable fallback: high-res PNG embedded in PDF for MVP  
- Filename default: `{title || "jianpu"}-{date}.png|.pdf`

---

## 11. Tech stack

| Layer | Choice |
|-------|--------|
| Build | Vite |
| UI | React + TypeScript |
| MIDI | `@tonejs/midi` |
| PDF | `jspdf` + SVG path (vector preferred) |
| Deploy | Static host (Netlify recommended) |
| Test | Vitest for mapper + MusicXML fixtures |

**Bind / deploy notes:** pure static site; no server `PORT` binding required. No secrets in repo.

---

## 12. Phased delivery

### Phase 1 — Core MusicXML → Jianpu preview

- Scaffold Vite React TS  
- Score IR + MusicXML parser (monophonic)  
- Mapper (首调 + 固定调) + key control  
- SVG layout + preview  
- i18n ZH/EN  
- `.sib` rejection copy  

### Phase 2 — Export + MIDI

- PNG / PDF export  
- MIDI import + warnings + key manual set  
- Part picker when multiple parts  

### Phase 3 — Polish

- Lyrics under notes  
- Sample score “Try demo”  
- Print CSS / tighter layout  
- Optional `.mxl` (compressed MusicXML)  

---

## 13. Acceptance criteria (MVP = Phase 1 + export from Phase 2 minimum)

1. Given a simple monophonic MusicXML in C major, preview shows correct `1–7` in 固定调 and matching 首调 when key = C.  
2. Switching 首调 key from C to G recomputes degrees (e.g. written G becomes `1`).  
3. Language toggle switches all chrome strings ZH ↔ EN.  
4. Uploading `.sib` never crashes; shows export guidance.  
5. Export produces a downloadable PNG and PDF that include the visible Jianpu.  
6. MIDI file produces a preview with an explicit approximate-quality warning.  
7. No score file contents are uploaded to a backend (network tab: only static assets).  

---

## 14. Testing fixtures

Keep small checked-in fixtures under `testdata/`:

- `melody-c-major.musicxml` — scale + simple rhythm  
- `melody-g-major.musicxml` — key signature G  
- `rests-and-dots.musicxml` — rests, dotted quarters  
- `simple.mid` — monophonic MIDI  

Unit-test `JianpuMapper` for fixed vs movable mappings on known pitches.

---

## 15. Open points (defaults applied; change if you disagree)

These are **not blockers**; current defaults are in §4:

1. Compressed `.mxl` — deferred to Phase 3  
2. Tie handling — merge into single prolonged note when possible  
3. PDF — vector preferred; PNG-in-PDF OK for first ship  
4. Product public URL / Netlify site name — decide at first deploy  

If any default is wrong, say so before coding Phase 1.

---

## 16. Vibecoding implementation norms

When implementing from this spec:

1. **IR before UI polish** — parsers and mapper must be correct before visual tuning  
2. **Digits from mapper only** — never compute solfege inside SVG layout ad hoc  
3. **Every new user string** goes through i18n  
4. **Do not add** native `.sib`, multi-voice, or accounts unless spec is revised  
5. Prefer small PRs / commits by phase; keep `warnings[]` for graceful degradation  

---

## 17. Revision history

| Date | Change |
|------|--------|
| 2026-07-22 | Initial design spec from planning session |
