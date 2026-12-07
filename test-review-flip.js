const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1440, height: 980 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push('CONSOLE ' + m.text()); });

  await page.goto('http://127.0.0.1:3000/', { waitUntil: 'networkidle' });
  // 1.e4 e5 2.Nf3 Nc6 3.Bc4 Nf6 4.d3  (book run: first 7 plies, d3 leaves book)
  const seq = [[12, 28], [52, 36], [6, 21], [57, 42], [5, 26], [62, 45], [27, 35]];
  for (const [f, t] of seq) {
    await page.click(`.sq[data-i="${f}"]`);
    await page.click(`.sq[data-i="${t}"]`);
    await page.waitForTimeout(120);
  }
  await page.click('#btnReviewTop');
  await page.waitForFunction(() => window.__reviewState && window.__reviewState.analysed, null, { timeout: 240000 });
  await page.waitForTimeout(400);
  const data = await page.evaluate(() => ({
    classes: window.__reviewState.analysed.moves.map((m) => m.cls + ':' + m.san),
    lastBook: window.__reviewState.analysed.moves.map((m) => m.san + (m.lastBook ? '*' : ''))
  }));
  console.log('classes:', data.classes.join(' '));
  console.log('lastBook (*):', data.lastBook.join(' '));

  // jump to position 7 (after 3...Nf6, the last book move)
  for (let n = 0; n < 7; n++) await page.click('#navNext');
  await page.waitForTimeout(200);
  console.log('header @7:', await page.locator('#reviewText').innerText());

  // flip board during review: arrows + evalbar must mirror
  await page.keyboard.press('f');
  await page.waitForTimeout(400);
  const flip = await page.evaluate(() => ({
    flipped: document.getElementById('evalbar').classList.contains('flipped'),
    arrows: document.querySelectorAll('#arrows g').length
  }));
  console.log('flip state:', JSON.stringify(flip));
  await page.screenshot({ path: '/tmp/render/review-8-flipped.png' });
  console.log('errors:', errors.length ? errors : 'none');
  await browser.close();
})().catch((e) => { console.error('FAILED', e); process.exit(1); });
