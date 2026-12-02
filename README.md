<div align="center">

<img src="assets/logo.svg" alt="WrappedEditor Logo" width="84" height="84" />

<h1>WrappedEditor</h1>

<p><strong>Create, customize, and share realistic Spotify Wrapped 2026 cards right in your browser.</strong></p>

<p>
  <a href="https://wrappededitor.pages.dev/">
    <img src="https://img.shields.io/badge/Launch%20Live%20App-wrappededitor.pages.dev-1ED760?style=for-the-badge&logo=cloudflarepages&logoColor=121212" alt="Launch WrappedEditor" />
  </a>
</p>

<p>
  <img src="https://img.shields.io/badge/Formats-1080×1920%20%7C%201080×1080-222222?style=flat-square" alt="Formats" />
  <img src="https://img.shields.io/badge/Export-Native%20PNG-1ED760?style=flat-square" alt="Native PNG Export" />
  <img src="https://img.shields.io/badge/Presets-Shareable%20Links%20%26%20JSON-FCA19E?style=flat-square" alt="Shareable Presets" />
  <img src="https://img.shields.io/badge/Stack-100%25%20Client--Side-222222?style=flat-square" alt="Client-Side" />
</p>

<br />

<a href="https://wrappededitor.pages.dev/">
  <img src="assets/preview.png" alt="WrappedEditor Preview" width="900" />
</a>

</div>

---

## Features

| Feature | Details |
| :--- | :--- |
| **Inline & Sidebar Editing** | Click any text directly on the card or edit via the sidebar — Top Artists, Top Songs, Minutes Listened, Top Genre, headings, and footer URL stay synced in real time. |
| **Story & Square Formats** | Switch seamlessly between **Story (`1080×1920`)** and **Square (`1080×1080`)** with grain-matched background plates. |
| **Cover Photo Studio** | Drag & drop or upload any JPG, PNG, or WebP with **Zoom**, **Pan X**, and **Pan Y** controls. |
| **Typography & Colour Controls** | Fine-tune **Text Size (`75%–125%`)**, pick custom text colours or quick presets, and shift the iridescent swirl **Hue & Saturation**. |
| **Presets & Sharing** | Switch between built-in themes, save your own custom presets locally, **Copy Share Link** (`#preset=...`), **Copy/Paste Preset Code**, or **Import/Export `.json`**. |
| **Crisp 1080p PNG Export** | One-click full-resolution PNG download rendered completely client-side with zero uploads or accounts. |

---

## Sharing & Importing Presets

1. **Share via URL:** Click **Copy Share Link** to get a link like `https://wrappededitor.pages.dev/#preset=WE1_...`. Anyone who opens it automatically loads your preset.
2. **Share via Code:** Click **Copy Preset Code** and send the compact `WE1_...` string — recipients click **Paste Preset** to load it.
3. **Share with Custom Cover Art:** Use **Export File** / **Import File** (`.json`) to preserve uploaded cover images alongside all text and colour settings.

---

## Run Locally

No build step or Node.js required — just serve the folder statically:

```bash
git clone https://github.com/culturalize/WrappedEditor.git
cd WrappedEditor
python -m http.server 5173
```

Open **[http://localhost:5173](http://localhost:5173)** (or double-click `serve.bat` on Windows).

---

<div align="center">
  <sub>Built for fast, client-side card editing — deployed on <a href="https://wrappededitor.pages.dev/">Cloudflare Pages</a>.</sub>
</div>
