const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch();
  const errors = [];

  async function newPage(url) {
    const page = await browser.newPage({ viewport: { width: 1440, height: 950 } });
    page.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message));
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push('CONSOLE ' + m.text());
    });
    await page.goto(url, { waitUntil: 'networkidle' });
    return page;
  }

  async function computerReplies(page, expected = 2, timeoutMs = 60000) {
    await page.waitForFunction(
      (n) => document.querySelectorAll('#moves .mv').length >= n,
      expected,
      { timeout: timeoutMs }
    );
    return (await page.locator('#moves').innerText()).replace(/\n/g, ' | ');
  }

  // 1. Served app: default engine choice (should be SF 17.1 because COOP/COEP is set).
  const page = await newPage('http://127.0.0.1:3000/');
    await page.selectOption('#modeSelect', 'computer');
  await page.waitForTimeout(300);
  await page.selectOption('#sideSelect', 'w');
  await page.selectOption('#levelSelect', 'normal');
  await page.click('#btnNew');
  await page.waitForTimeout(300);
  await page.click('.sq[data-i="12"]');
  await page.click('.sq[data-i="28"]');
  const moves1 = await computerReplies(page);
  console.log('engine info:', await page.locator('#engineInfo').innerText());
  console.log('moves after 1.e4:', moves1);
  await page.screenshot({ path: '/tmp/render/chess-computer.png' });

  // 2. Undo removes both the engine reply and the human move.
  await page.click('#btnUndo');
  await page.waitForTimeout(200);
  console.log('after undo:', (await page.locator('#moves').innerText()).replace(/\n/g, ' | '));
  console.log('turn text after undo:', await page.locator('#turnText').innerText());
  await page.close();

  // 3. SF 10 path.
  const page2 = await newPage('http://127.0.0.1:3000/');
  await page2.evaluate(() => { window.__ENGINE_PREFER__ = 'sf10'; });
  await page2.selectOption('#modeSelect', 'computer');
  await page2.waitForTimeout(200);
  await page2.click('.sq[data-i="12"]');
  await page2.click('.sq[data-i="28"]');
  const moves2 = await computerReplies(page2);
  console.log('sf10 engine info:', await page2.locator('#engineInfo').innerText());
  console.log('sf10 moves:', moves2);
  await page2.close();

  // 4. Built-in JS fallback path.
  const page3 = await newPage('http://127.0.0.1:3000/');
  await page3.evaluate(() => { window.__ENGINE_PREFER__ = 'js'; });
  await page3.selectOption('#modeSelect', 'computer');
  await page3.waitForTimeout(200);
  await page3.click('.sq[data-i="12"]');
  await page3.click('.sq[data-i="28"]');
  const moves3 = await computerReplies(page3, 2, 30000);
  console.log('js engine info:', await page3.locator('#engineInfo').innerText());
  console.log('js moves:', moves3);
  await page3.close();

  // 5. Human plays black: engine must open the game.
  const page4 = await newPage('http://127.0.0.1:3000/');
  await page4.selectOption('#modeSelect', 'computer');
  await page4.waitForTimeout(200);
  await page4.selectOption('#sideSelect', 'b');
  await page4.waitForTimeout(300);
  await page4.click('#btnNew');
  const moves4 = await computerReplies(page4, 1);
  console.log('engine opens as white:', moves4);
  console.log('turn text (black human):', await page4.locator('#turnText').innerText());
  await page4.screenshot({ path: '/tmp/render/chess-asblack.png' });
  await page4.close();

  // 6. Standalone file with inline Stockfish.
  const page5 = await newPage('file://' + require('path').join(__dirname, '..', 'docs', 'offline.html'));
  await page5.selectOption('#modeSelect', 'computer');
  await page5.waitForTimeout(200);
  await page5.click('.sq[data-i="12"]');
  await page5.click('.sq[data-i="28"]');
  const moves5 = await computerReplies(page5);
  console.log('standalone engine info:', await page5.locator('#engineInfo').innerText());
  console.log('standalone moves:', moves5);
  await page5.close();

  console.log('errors:', errors.length ? errors : 'none');
  await browser.close();
})();
