import { useCallback, useState } from "react";
import type { Lang, MessageKey } from "../i18n";
import { t } from "../i18n";

type Props = {
  lang: Lang;
  disabled?: boolean;
  onFile: (file: File) => void;
  error?: MessageKey | null;
};

export function UploadZone({ lang, disabled, onFile, error }: Props) {
  const [dragging, setDragging] = useState(false);

  const handleFiles = useCallback(
    (files: FileList | null) => {
      const file = files?.[0];
      if (file) onFile(file);
    },
    [onFile],
  );

  return (
    <div className="upload-block">
      <div
        className={`upload-zone${dragging ? " is-dragging" : ""}${disabled ? " is-disabled" : ""}`}
        onDragEnter={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragOver={(e) => e.preventDefault()}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          handleFiles(e.dataTransfer.files);
        }}
      >
        <p>
          {t(lang, "uploadHint")}{" "}
          <label className="file-label">
            {t(lang, "uploadBrowse")}
            <input
              type="file"
              accept=".xml,.musicxml,.mid,.midi,.sib,audio/midi,text/xml,application/xml"
              disabled={disabled}
              onChange={(e) => handleFiles(e.target.files)}
            />
          </label>
        </p>
        <p className="upload-formats">{t(lang, "acceptedFormats")}</p>
      </div>
      {error ? <p className="banner error">{t(lang, error)}</p> : null}
    </div>
  );
}
