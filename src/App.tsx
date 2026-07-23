import { useCallback, useMemo, useRef, useState } from "react";
import type { KeySelection, ScoreIR, SolfegeMode } from "./ir/types";
import { findInitialKey, keyLabel } from "./ir/key";
import { parseMusicXml } from "./parse/musicxml";
import { parseMidi } from "./parse/midi";
import { mapPartToJianpu } from "./jianpu/mapper";
import { layoutJianpu, type MeasureNumberMode } from "./jianpu/layout";
import { layoutToSvgMarkup } from "./jianpu/svg";
import { exportPdf, exportPng } from "./export/download";
import {
  detectLang,
  persistLang,
  t,
  type Lang,
  type MessageKey,
} from "./i18n";
import { UploadZone } from "./ui/UploadZone";
import { Toolbar } from "./ui/Toolbar";
import { Preview } from "./ui/Preview";

function extOf(name: string): string {
  const i = name.lastIndexOf(".");
  return i >= 0 ? name.slice(i + 1).toLowerCase() : "";
}

/** Default score title = uploaded file name without extension */
function titleFromFilename(name: string): string {
  const base = name.replace(/^.*[/\\]/, "");
  const i = base.lastIndexOf(".");
  return (i > 0 ? base.slice(0, i) : base).trim() || "jianpu";
}

function asMessageKey(err: unknown): MessageKey {
  if (err instanceof Error) {
    const k = err.message as MessageKey;
    if (k in { errSib: 1, errInvalidMusicXml: 1, errTimewiseUnsupported: 1, errNotMusicXml: 1, errNoParts: 1, errEmptyMidi: 1, errUnsupported: 1 }) {
      return k;
    }
  }
  return "errGeneric";
}

export default function App() {
  const [lang, setLang] = useState<Lang>(() => detectLang());
  const [solfege, setSolfege] = useState<SolfegeMode>("movable");
  const [score, setScore] = useState<ScoreIR | null>(null);
  const [partId, setPartId] = useState("");
  const [keySel, setKeySel] = useState<KeySelection>({ tonicPc: 0, mode: "major" });
  const [fileKey, setFileKey] = useState<KeySelection | null>(null);
  const [octaveShift, setOctaveShift] = useState(0);
  const [measureNumberMode, setMeasureNumberMode] =
    useState<MeasureNumberMode>("off");
  const [error, setError] = useState<MessageKey | null>(null);
  const [busy, setBusy] = useState(false);
  const previewRef = useRef<HTMLDivElement>(null);

  const switchLang = (next: Lang) => {
    setLang(next);
    persistLang(next);
  };

  const onFile = useCallback(async (file: File) => {
    setError(null);
    setBusy(true);
    try {
      const ext = extOf(file.name);
      if (ext === "sib") {
        setScore(null);
        setError("errSib");
        return;
      }

      if (ext === "mid" || ext === "midi") {
        const buf = await file.arrayBuffer();
        const ir = await parseMidi(buf);
        ir.title = titleFromFilename(file.name);
        const key = findInitialKey(ir);
        setScore(ir);
        setPartId(ir.parts[0]?.id ?? "");
        setKeySel(key);
        setFileKey(key);
        setOctaveShift(0);
        return;
      }

      if (ext === "xml" || ext === "musicxml" || file.type.includes("xml")) {
        const text = await file.text();
        const ir = parseMusicXml(text);
        ir.title = titleFromFilename(file.name);
        const key = findInitialKey(ir);
        setScore(ir);
        setPartId(ir.parts[0]?.id ?? "");
        setKeySel(key);
        setFileKey(key);
        setOctaveShift(0);
        return;
      }

      setScore(null);
      setError("errUnsupported");
    } catch (e) {
      setScore(null);
      setError(asMessageKey(e));
    } finally {
      setBusy(false);
    }
  }, []);

  const part = useMemo(
    () => score?.parts.find((p) => p.id === partId) ?? score?.parts[0],
    [score, partId],
  );

  const mapped = useMemo(() => {
    if (!part) return null;
    const m = mapPartToJianpu(
      part.measures,
      solfege,
      keySel,
      score?.title,
      octaveShift,
    );
    m.keyLabel =
      solfege === "movable"
        ? keyLabel(keySel, lang)
        : lang === "zh"
          ? "固定调"
          : "Fixed Do";
    return m;
  }, [part, solfege, keySel, score?.title, lang, octaveShift]);

  const warnings = score?.warnings ?? [];

  const baseName = score?.title?.replace(/[^\w\u4e00-\u9fff-]+/g, "_") || "jianpu";

  const doExportPng = async () => {
    if (!mapped) return;
    const svg = layoutToSvgMarkup(
      layoutJianpu(mapped, 960, { measureNumberMode }),
      { background: "none" },
    );
    await exportPng(svg, `${baseName}.png`);
  };

  const doExportPdf = async () => {
    if (!mapped) return;
    const svg = layoutToSvgMarkup(
      layoutJianpu(mapped, 960, { measureNumberMode }),
      { background: "none" },
    );
    await exportPdf(svg, `${baseName}.pdf`);
  };

  return (
    <div className="app">
      <header className="hero">
        <div className="hero-top">
          <h1>{t(lang, "productName")}</h1>
          <div className="lang-switch" aria-label={t(lang, "language")}>
            <button
              type="button"
              className={lang === "zh" ? "active" : ""}
              onClick={() => switchLang("zh")}
            >
              中文
            </button>
            <button
              type="button"
              className={lang === "en" ? "active" : ""}
              onClick={() => switchLang("en")}
            >
              EN
            </button>
          </div>
        </div>
        <p className="tagline">{t(lang, "tagline")}</p>
      </header>

      <UploadZone lang={lang} disabled={busy} onFile={onFile} error={error} />

      <Toolbar
        lang={lang}
        solfege={solfege}
        onSolfege={setSolfege}
        keySel={keySel}
        onKey={setKeySel}
        fileKey={fileKey}
        octaveShift={octaveShift}
        onOctaveShift={setOctaveShift}
        parts={(score?.parts ?? []).map((p) => ({ id: p.id, name: p.name }))}
        partId={part?.id ?? ""}
        onPart={setPartId}
        measureNumberMode={measureNumberMode}
        onMeasureNumberMode={setMeasureNumberMode}
        canExport={!!mapped}
        onExportPng={() => void doExportPng()}
        onExportPdf={() => void doExportPdf()}
      />

      {warnings.length > 0 ? (
        <ul className="banner warn">
          {warnings.map((w) => (
            <li key={w}>{t(lang, w as MessageKey)}</li>
          ))}
        </ul>
      ) : null}

      <Preview
        lang={lang}
        score={mapped}
        measureNumberMode={measureNumberMode}
        svgRef={previewRef}
      />

      <footer className="footer">
        <span>Client-side only · 纯前端本地转换</span>
      </footer>
    </div>
  );
}
