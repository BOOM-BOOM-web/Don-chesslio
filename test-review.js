const { chromium } = require('playwright');

const MOVES = [
  // 1. e4 e5  2. Qh5 Nc6  3. Bc4 Nf6??  4. Qxf7#
  [12, 28], [52, 36],
  [3, 39], [57, 42],
  [5, 26], [62, 45],
  [39, 53]
];

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1440, height: 980 }, deviceScaleFactor: 1 });
  const errors = [];
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push('CONSOLE ' + m.text());
  });
  page.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message));

  await page.goto('http://127.0.0.1:3000/', { waitUntil: 'networkidle' });
  await page.waitForTimeout(400);

  // play the game
  for (const [from, to] of MOVES) {
    await page.click(`.sq[data-i="${from}"]`);
    await page.click(`.sq[data-i="${to}"]`);
    await page.waitForTimeout(150);
  }
  const moveText = await page.locator('#moves').innerText();
  console.log('game moves:', moveText.replace(/\n/g, ' | '));
  await page.screenshot({ path: '/tmp/render/review-1-play.png' });

  // start the review
  await page.click('#btnReviewTop');
  await page.waitForTimeout(600);
  await page.screenshot({ path: '/tmp/render/review-2-analyzing.png' });
  const progShown = await page.locator('#reviewProg').isVisible();
  console.log('progress visible while analyzing:', progShown);

  // wait for analysis to finish
  await page.waitForFunction(
    () => window.__reviewState && window.__reviewState.analysed,
    null,
    { timeout: 180000 }
  );
  await page.waitForTimeout(400);

  const data = await page.evaluate(() => {
    const st = window.__reviewState;
    return {
      classes: st.analysed.moves.map((m) => m.cls + ':' + m.san),
      annotations: st.analysed.moves.map((m) => (m.bestSan || '-') ),
      cursor: st.cursor,
      engine: document.getElementById('engineInfo') ? 'n/a' : 'n/a'
    };
  });
  console.log('classifications:', data.classes.join('  '));
  console.log('best moves:', data.annotations.join(' '));

  // review list rows + icons
  const rows = await page.locator('#reviewMoves .rrow').count();
  const icons = await page.locator('#reviewMoves .rmv .micon').count();
  console.log('review rows:', rows, 'icons:', icons);

  // header + eval
  console.log('header:', await page.locator('#reviewText').innerText());
  console.log('eval badge:', await page.locator('#reviewEval').innerText());

  // graph painted?
  const graphPixels = await page.evaluate(() => {
    const c = document.getElementById('reviewGraph');
    const ctx = c.getContext('2d');
    const img = ctx.getImageData(0, 0, c.width, c.height).data;
    let n = 0;
    for (let i = 3; i < img.length; i += 4) if (img[i] > 0) n++;
    return n;
  });
  console.log('graph painted pixels:', graphPixels);

  // eval bar
  console.log('evalbar fill:', await page.locator('#evalbarFill').evaluate((el) => el.style.height));

  await page.screenshot({ path: '/tmp/render/review-3-start.png' });

  // navigate to the blunder (position 6 = after 3...Nf6??)
  for (let n = 0; n < 6; n++) await page.click('#navNext');
  await page.waitForTimeout(300);
  console.log('header @6:', await page.locator('#reviewText').innerText());
  const arrowCount = await page.locator('#arrows g').count();
  console.log('arrows at blunder position:', arrowCount);
  await page.screenshot({ path: '/tmp/render/review-4-blunder.png' });

  // jump to end via navLast
  await page.click('#navLast');
  await page.waitForTimeout(300);
  console.log('header @end:', await page.locator('#reviewText').innerText());
  console.log('eval badge @end:', await page.locator('#reviewEval').innerText());
  await page.screenshot({ path: '/tmp/render/review-5-end.png' });

  // click a move cell jumps
  await page.locator('.rmv[data-k="2"]').click();
  await page.waitForTimeout(200);
  const curCell = await page.locator('.rmv.cur').innerText();
  console.log('selected cell after click:', curCell.trim());

  // graph seek: click right edge
  const gb = await page.locator('#reviewGraph').boundingBox();
  await page.mouse.click(gb.x + gb.width - 4, gb.y + gb.height / 2);
  await page.waitForTimeout(200);
  console.log('cursor after graph click:', await page.evaluate(() => window.__reviewState.cursor));

  // exit review
  await page.click('#btnReviewClose');
  await page.waitForTimeout(300);
  console.log('back to play panel:', await page.locator('#statusCard').isVisible());
  await page.screenshot({ path: '/tmp/render/review-6-exit.png' });

  // mobile layout
  await page.setViewportSize({ width: 390, height: 844 });
  await page.click('#btnReviewTop');
  await page.waitForFunction(
    () => window.__reviewState && window.__reviewState.analysed,
    null,
    { timeout: 180000 }
  );
  await page.waitForTimeout(400);
  await page.screenshot({ path: '/tmp/render/review-7-mobile.png', fullPage: true });

  console.log('errors:', errors.length ? errors : 'none');
  await browser.close();
})().catch((e) => {
  console.error('TEST FAILED:', e);
  process.exit(1);
});
