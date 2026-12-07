const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1440, height: 950 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });

  await page.goto('http://127.0.0.1:3000/', { waitUntil: 'networkidle' });

  // Castling through the UI.
  const opening = [[12, 28], [52, 36], [6, 21], [57, 42], [5, 26], [61, 34], [4, 6]];
  for (const [from, to] of opening) {
    await page.click(`.sq[data-i="${from}"]`);
    await page.click(`.sq[data-i="${to}"]`);
    await page.waitForTimeout(90);
  }
  await page.waitForTimeout(200);
  const castleMove = (await page.locator('#moves').innerText()).replace(/\n/g, ' | ');
  const kingG1 = await page.locator('.sq[data-i="6"] .pc').count();
  const rookF1 = await page.locator('.sq[data-i="5"] .pc').count();
  console.log('castle move list:', castleMove);
  console.log('king on g1 / rook on f1:', kingG1 === 1, rookF1 === 1);

  // Promotion cancel.
  await page.click('#btnNew');
  await page.waitForTimeout(120);
  await page.click('#btnNew');
  await page.waitForTimeout(150);
  const promo = [[8, 24], [49, 33], [24, 33], [62, 45], [33, 41], [45, 28], [41, 49], [28, 38]];
  for (const [from, to] of promo) {
    await page.click(`.sq[data-i="${from}"]`);
    await page.click(`.sq[data-i="${to}"]`);
    await page.waitForTimeout(80);
  }
  await page.click('.sq[data-i="49"]');
  await page.click('.sq[data-i="56"]');
  await page.waitForTimeout(200);
  await page.click('#promoCancel');
  await page.waitForTimeout(200);
  const movesAfterCancel = (await page.locator('#moves').innerText()).replace(/\n/g, ' | ');
  console.log('moves after promo cancel:', movesAfterCancel);
  console.log('modal hidden after cancel:', !(await page.locator('#promoModal').isVisible()));

  // No clock on a new game.
  await page.selectOption('#clockSelect', '0');
  await page.waitForTimeout(100);
  await page.click('#btnNew');
  await page.waitForTimeout(120);
  await page.click('#btnNew');
  await page.waitForTimeout(200);
  console.log('clocks hidden with no clock:', !(await page.locator('#clocks').isVisible()));
  console.log('undo disabled on fresh game:', await page.locator('#btnUndo').isDisabled());
  await page.screenshot({ path: '/tmp/render/chess-noclock.png' });

  console.log('errors:', errors.length ? errors : 'none');
  await browser.close();
})();
