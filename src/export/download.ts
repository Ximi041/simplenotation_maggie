import { jsPDF } from "jspdf";

function svgToImage(svgMarkup: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const blob = new Blob([svgMarkup], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Failed to rasterize SVG"));
    };
    img.src = url;
  });
}

async function rasterizeTransparent(
  svgMarkup: string,
  scale = 2,
): Promise<HTMLCanvasElement> {
  const img = await svgToImage(svgMarkup);
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, img.naturalWidth * scale);
  canvas.height = Math.max(1, img.naturalHeight * scale);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas unsupported");
  // Transparent background — do not fill with cream
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  return canvas;
}

export async function exportPng(
  svgMarkup: string,
  filename: string,
  scale = 2,
): Promise<void> {
  const canvas = await rasterizeTransparent(svgMarkup, scale);
  const a = document.createElement("a");
  a.download = filename.endsWith(".png") ? filename : `${filename}.png`;
  a.href = canvas.toDataURL("image/png");
  a.click();
}

export async function exportPdf(
  svgMarkup: string,
  filename: string,
): Promise<void> {
  const canvas = await rasterizeTransparent(svgMarkup, 2);
  const dataUrl = canvas.toDataURL("image/png");

  const pdf = new jsPDF({
    orientation: canvas.width >= canvas.height ? "landscape" : "portrait",
    unit: "pt",
    format: "a4",
  });
  const pageW = pdf.internal.pageSize.getWidth();
  const pageH = pdf.internal.pageSize.getHeight();
  const margin = 36;
  const maxW = pageW - margin * 2;
  const maxH = pageH - margin * 2;
  const ratio = Math.min(maxW / canvas.width, maxH / canvas.height);
  const w = canvas.width * ratio;
  const h = canvas.height * ratio;

  if (h <= maxH) {
    // Center on page (equal left/right and top/bottom)
    const x = (pageW - w) / 2;
    const y = (pageH - h) / 2;
    pdf.addImage(dataUrl, "PNG", x, y, w, h);
  } else {
    const fitW = maxW;
    const fitH = (canvas.height / canvas.width) * fitW;
    const pageContentH = maxH;
    const pages = Math.ceil(fitH / pageContentH);
    const x = (pageW - fitW) / 2;
    for (let p = 0; p < pages; p++) {
      if (p > 0) pdf.addPage();
      const srcY = ((p * pageContentH) / fitH) * canvas.height;
      const srcH = Math.min(
        canvas.height - srcY,
        (pageContentH / fitH) * canvas.height,
      );
      const sliceCanvas = document.createElement("canvas");
      sliceCanvas.width = canvas.width;
      sliceCanvas.height = Math.max(1, Math.floor(srcH));
      const sctx = sliceCanvas.getContext("2d");
      if (!sctx) continue;
      sctx.clearRect(0, 0, sliceCanvas.width, sliceCanvas.height);
      sctx.drawImage(
        canvas,
        0,
        srcY,
        canvas.width,
        srcH,
        0,
        0,
        canvas.width,
        srcH,
      );
      const sliceUrl = sliceCanvas.toDataURL("image/png");
      const drawH = (srcH / canvas.width) * fitW;
      pdf.addImage(sliceUrl, "PNG", x, margin, fitW, drawH);
    }
  }

  pdf.save(filename.endsWith(".pdf") ? filename : `${filename}.pdf`);
}
