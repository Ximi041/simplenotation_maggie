import type { KeySelection, SolfegeMode } from "../ir/types";
import { COMMON_KEYS, keyEquals, keyLabel } from "../ir/key";
import type { MeasureNumberMode } from "../jianpu/layout";
import type { Lang } from "../i18n";
import { t } from "../i18n";

type PartOption = { id: string; name?: string };

const OCTAVE_MIN = -3;
const OCTAVE_MAX = 3;

type Props = {
  lang: Lang;
  solfege: SolfegeMode;
  onSolfege: (m: SolfegeMode) => void;
  keySel: KeySelection;
  onKey: (k: KeySelection) => void;
  fileKey: KeySelection | null;
  octaveShift: number;
  onOctaveShift: (n: number) => void;
  parts: PartOption[];
  partId: string;
  onPart: (id: string) => void;
  measureNumberMode: MeasureNumberMode;
  onMeasureNumberMode: (m: MeasureNumberMode) => void;
  canExport: boolean;
  onExportPng: () => void;
  onExportPdf: () => void;
};

function formatOctaveShift(n: number, lang: Lang): string {
  if (n === 0) return lang === "zh" ? "原高" : "0";
  const sign = n > 0 ? "+" : "";
  return lang === "zh" ? `${sign}${n} 八度` : `${sign}${n}`;
}

export function Toolbar({
  lang,
  solfege,
  onSolfege,
  keySel,
  onKey,
  fileKey,
  octaveShift,
  onOctaveShift,
  parts,
  partId,
  onPart,
  measureNumberMode,
  onMeasureNumberMode,
  canExport,
  onExportPng,
  onExportPdf,
}: Props) {
  return (
    <div className="toolbar">
      <div className="toolbar-group">
        <span className="toolbar-label">{t(lang, "solfege")}</span>
        <div className="segmented">
          <button
            type="button"
            className={solfege === "movable" ? "active" : ""}
            onClick={() => onSolfege("movable")}
          >
            {t(lang, "movable")}
          </button>
          <button
            type="button"
            className={solfege === "fixed" ? "active" : ""}
            onClick={() => onSolfege("fixed")}
          >
            {t(lang, "fixed")}
          </button>
        </div>
      </div>

      <div className="toolbar-group">
        <label className="toolbar-label" htmlFor="key-select">
          {t(lang, "key")}
        </label>
        <select
          id="key-select"
          disabled={solfege !== "movable"}
          value={`${keySel.tonicPc}-${keySel.mode}`}
          onChange={(e) => {
            const [pc, mode] = e.target.value.split("-");
            onKey({
              tonicPc: Number(pc),
              mode: mode === "minor" ? "minor" : "major",
            });
          }}
        >
          {COMMON_KEYS.map((k) => (
            <option key={`${k.tonicPc}-${k.mode}`} value={`${k.tonicPc}-${k.mode}`}>
              {keyLabel(k, lang)}
            </option>
          ))}
        </select>
        {fileKey && solfege === "movable" && !keyEquals(keySel, fileKey) ? (
          <button type="button" className="linkish" onClick={() => onKey(fileKey)}>
            {t(lang, "resetKey")}
          </button>
        ) : null}
      </div>

      <div className="toolbar-group">
        <span className="toolbar-label">{t(lang, "octave")}</span>
        <div className="octave-control">
          <button
            type="button"
            aria-label={t(lang, "octaveDown")}
            disabled={octaveShift <= OCTAVE_MIN}
            onClick={() => onOctaveShift(Math.max(OCTAVE_MIN, octaveShift - 1))}
          >
            −
          </button>
          <span className="octave-value" title={formatOctaveShift(octaveShift, lang)}>
            {formatOctaveShift(octaveShift, lang)}
          </span>
          <button
            type="button"
            aria-label={t(lang, "octaveUp")}
            disabled={octaveShift >= OCTAVE_MAX}
            onClick={() => onOctaveShift(Math.min(OCTAVE_MAX, octaveShift + 1))}
          >
            +
          </button>
          {octaveShift !== 0 ? (
            <button type="button" className="linkish" onClick={() => onOctaveShift(0)}>
              {t(lang, "octaveReset")}
            </button>
          ) : null}
        </div>
      </div>

      {parts.length > 1 ? (
        <div className="toolbar-group">
          <label className="toolbar-label" htmlFor="part-select">
            {t(lang, "part")}
          </label>
          <select
            id="part-select"
            value={partId}
            onChange={(e) => onPart(e.target.value)}
          >
            {parts.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name || p.id}
              </option>
            ))}
          </select>
        </div>
      ) : null}

      <div className="toolbar-group">
        <label className="toolbar-label" htmlFor="measure-num-mode">
          {t(lang, "measureNumbers")}
        </label>
        <select
          id="measure-num-mode"
          value={measureNumberMode}
          onChange={(e) =>
            onMeasureNumberMode(e.target.value as MeasureNumberMode)
          }
        >
          <option value="off">{t(lang, "measureNumOff")}</option>
          <option value="lineStart">{t(lang, "measureNumLineStart")}</option>
          <option value="all">{t(lang, "measureNumAll")}</option>
        </select>
      </div>

      <div className="toolbar-group grow-end">
        <button type="button" disabled={!canExport} onClick={onExportPng}>
          {t(lang, "exportPng")}
        </button>
        <button type="button" disabled={!canExport} onClick={onExportPdf}>
          {t(lang, "exportPdf")}
        </button>
      </div>
    </div>
  );
}
