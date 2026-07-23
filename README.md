# SimpleNotation Maggie

Browser-based MusicXML / MIDI → Chinese Jianpu (numbered notation) converter.

**使用说明（本地运行 / 他人如何下载使用）：** [docs/使用说明.md](docs/使用说明.md)

## Features

- MusicXML & MIDI upload (Sibelius `.sib`: export MusicXML first)
- Movable Do / Fixed Do
- Octave shift, bilingual UI (ZH/EN)
- SVG preview, PNG / PDF export
- Client-side only — scores never leave the browser

## Develop

```bash
npm install
npm run dev
```

```bash
npm test
npm run build
```

## Deploy

Static site (`dist/`). See `netlify.toml` for Netlify.
