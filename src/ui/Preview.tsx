import { useMemo, type RefObject } from "react";
import type { MappedScore } from "../jianpu/mapper";
import { layoutJianpu, type MeasureNumberMode } from "../jianpu/layout";
import { layoutToSvgMarkup } from "../jianpu/svg";
import type { Lang } from "../i18n";
import { t } from "../i18n";

type Props = {
  lang: Lang;
  score: MappedScore | null;
  measureNumberMode: MeasureNumberMode;
  svgRef: RefObject<HTMLDivElement | null>;
};

export function Preview({ lang, score, measureNumberMode, svgRef }: Props) {
  const markup = useMemo(() => {
    if (!score) return null;
    const layout = layoutJianpu(score, 960, { measureNumberMode });
    return layoutToSvgMarkup(layout, { background: "none" });
  }, [score, measureNumberMode]);

  return (
    <div className="preview-panel">
      <div className="preview-scroll" ref={svgRef}>
        {markup ? (
          <div
            className="preview-svg"
            dangerouslySetInnerHTML={{ __html: markup }}
          />
        ) : (
          <p className="preview-empty">{t(lang, "emptyPreview")}</p>
        )}
      </div>
    </div>
  );
}
