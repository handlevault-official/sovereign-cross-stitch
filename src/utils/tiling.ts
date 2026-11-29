/**
 * Returns balanced chart sheet tile dimensions (in stitches).
 * Standard multi-page booklets use 50x70 tiles, while 150-row square
 * heirloom grids (150x150) tile evenly into 3x3 = 9 full 50x50 sheets
 * so Sheets 7-9 are full-sized rather than 10-row edge strips.
 */
export function getSheetTileDimensions(
  _width: number,
  height: number
): { tileW: number; tileH: number } {
  const tileW = 50;
  const tileH = height === 150 ? 50 : 70;
  return { tileW, tileH };
}
