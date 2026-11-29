<div align="center">

<img src="./assets/sovereign-cross-stitch.png" alt="Embroidery hoop with a pink cross-stitch heart pattern, a needle and thread skeins" width="700" />

---

# 🧵 Sovereign Cross Stitch Pattern Studio

Heirloom & Wedding Cross-Stitch Pattern Generator built with React, TypeScript, Vite, Tailwind CSS, jsPDF, JSZip, and D3.js.

[🌐 Open the App](https://handlevault-official.github.io/sovereign-cross-stitch/) · [☕ Support on Ko-fi](https://ko-fi.com/handlevaultofficial)


</div>

---

## Features

- **Photo-to-Pattern Quantization:** CIE76 perceptual DMC floss color matching, Floyd-Steinberg dithering, backstitch outline detection, and complexity analysis.
- **Interactive Stitch Viewer:**
  - Real 3D Stitch View, Symbol Chart, Color Blocks, Density Heatmap (overlay + full view), Ghost Mode (`20%` completed stitch dimming), Embroidery Hoop Simulator, and Grid Snap Dynamic Aida Rulers.
  - Stitch Progress Tracker with Daily Stitch Goals, auto-save persistence toasts, Estimated Hourly Stitches & Velocity Score, Undo/Redo, and manual DMC Thread Color Swapping.
- **9-Sheet Booklet Layout & Export:**
  - Automatic 50×70 stitch sheet tiling (Sheets 1–9 on standard `150×150` heirloom grids) with 10×10 bold markers, center-mark arrows, and Print Preview modal.
  - **Stitcher's Kit (.ZIP) Export:** Bundles the multi-page PDF pattern booklet, DMC Floss Usage CSV, high-resolution cropped PNG chart tiles per sheet, and manifest summary into a single offline ZIP archive.
  - High-resolution PNG/JPG grid image export & social progress sharing card.
 
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-646CFF?logo=vite&logoColor=white)
![Bun](https://img.shields.io/badge/Bun-000000?logo=bun&logoColor=white)

</div>

---

## GitHub Setup & Local Development

```bash
# Clone from GitHub
git clone https://github.com/<your-username>/sovereign-cross-stitch.git
cd sovereign-cross-stitch

# Install dependencies
npm install

# Start full-stack dev server (Express + Vite on port 3000)
npm run dev

# Type-check & production build
npm run lint
npm run build
npm start


---

<div align="center">

Built by **HandleVault Digital**

</div>
```
