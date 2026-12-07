const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push('CONSOLE ' + m.text()); });

  await page.goto('file://' + require('path').join(__dirname, '..', 'docs', 'offline.html'), { waitUntil: 'load' });
  await page.waitForTimeout(300);
  console.log('standalone pieces:', await page.locator('.sq .pc').count());
  console.log('standalone title:', await page.title());

  // 1.e4 e5 2.Qh5 Nc6 3.Bc4 Nf6?? 4.Qxf7#
  const seq = [[12, 28], [52, 36], [3, 39], [57, 42], [5, 26], [62, 45], [39, 53]];
  for (const [f, t] of seq) {
    await page.click(`.sq[data-i="${f}"]`);
    await page.click(`.sq[data-i="${t}"]`);
    await page.waitForTimeout(120);
  }
  console.log('standalone moves:', (await page.locator('#moves').innerText()).replace(/\n/g, ' | '));

  await page.click('#btnReviewTop');
  await page.waitForFunction(() => window.__reviewState && window.__reviewState.analysed, null, { timeout: 240000 });
  await page.waitForTimeout(400);
  const data = await page.evaluate(() => ({
    classes: window.__reviewState.analysed.moves.map((m) => m.cls + ':' + m.san),
    engine: null
  }));
  console.log('standalone review classes:', data.classes.join(' '));
  console.log('review rows:', await page.locator('#reviewMoves .rrow').count());
  await page.screenshot({ path: '/tmp/render/chess-standalone-review.png' });
  console.log('errors:', errors.length ? errors : 'none');
  await browser.close();
})().catch((e) => { console.error('FAILED', e); process.exit(1); });
