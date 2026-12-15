// Renders the launcher icons from icon.svg: classic icons (rounded square) and the foreground of
// the adaptive icon (full bleed; the launcher masks it). Needs Playwright with Chromium.
// usage: node android/tools/make-icons.js
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..', '..');
const svg = fs.readFileSync(path.join(root, 'icon.svg'), 'utf8');
const full = svg.replace('rx="96" ', '');
const DPI = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage();
  for (const [name, k] of Object.entries(DPI)) {
    const dir = path.join(root, 'android', 'res', 'mipmap-' + name);
    fs.mkdirSync(dir, { recursive: true });
    for (const [file, src, dp] of [['ic_launcher.png', svg, 48], ['ic_launcher_fg.png', full, 108]]) {
      const px = Math.round(dp * k);
      await p.setViewportSize({ width: px, height: px });
      await p.setContent(`<html><body style="margin:0;background:transparent">${src.replace('<svg ', `<svg width="${px}" height="${px}" `)}</body></html>`);
      await p.screenshot({ path: path.join(dir, file), omitBackground: true, clip: { x: 0, y: 0, width: px, height: px } });
    }
  }
  await b.close();
})();
