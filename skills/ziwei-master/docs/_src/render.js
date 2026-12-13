const { chromium } = require('playwright-core');
const path = require('path');

const SRC = __dirname;
const OUT = path.join(__dirname, '..', 'images');

const designs = [
  { name: 'banner', w: 1280, h: 640 },
  { name: 'features', w: 1280, h: 800 },
  { name: 'effect-chart', w: 1280, h: 1180 },
  { name: 'effect-liunian', w: 1280, h: 760 },
  { name: 'effect-hepan', w: 1280, h: 820 },
  { name: 'architecture', w: 1280, h: 720 },
];

(async () => {
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  for (const d of designs) {
    const ctx = await browser.newContext({
      viewport: { width: d.w, height: d.h },
      deviceScaleFactor: 2,
    });
    const page = await ctx.newPage();
    await page.goto('file:///' + path.join(SRC, d.name + '.html'), { waitUntil: 'networkidle' });
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(1200);
    await page.screenshot({ path: path.join(OUT, d.name + '.png') });
    await ctx.close();
    console.log('OK', d.name);
  }
  await browser.close();
})().catch((e) => { console.error('ERR', e.message); process.exit(1); });
