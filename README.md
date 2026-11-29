# Sovereign Cross Stitch Pattern Studio

Heirloom & Wedding Cross-Stitch Pattern Generator built with React, TypeScript, Vite, Tailwind CSS, jsPDF, JSZip, and D3.js.

## Features

- **Photo-to-Pattern Quantization:** CIE76 perceptual DMC floss color matching, Floyd-Steinberg dithering, backstitch outline detection, and complexity analysis.
- **Interactive Stitch Viewer:**
  - Real 3D Stitch View, Symbol Chart, Color Blocks, Density Heatmap (overlay + full view), Ghost Mode (`20%` completed stitch dimming), Embroidery Hoop Simulator, and Grid Snap Dynamic Aida Rulers.
  - Stitch Progress Tracker with Daily Stitch Goals, auto-save persistence toasts, Estimated Hourly Stitches & Velocity Score, Undo/Redo, and manual DMC Thread Color Swapping.
- **9-Sheet Booklet Layout & Export:**
  - Automatic 50×70 stitch sheet tiling (Sheets 1–9 on standard `150×150` heirloom grids) with 10×10 bold markers, center-mark arrows, and Print Preview modal.
  - **Stitcher's Kit (.ZIP) Export:** Bundles the multi-page PDF pattern booklet, DMC Floss Usage CSV, high-resolution cropped PNG chart tiles per sheet, and manifest summary into a single offline ZIP archive.
  - High-resolution PNG/JPG grid image export & social progress sharing card.
- **Ko-fi Membership:** Direct membership & supporter tiers via [ko-fi.com/handlevaultofficial/tiers](https://ko-fi.com/handlevaultofficial/tiers).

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
```
