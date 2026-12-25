// E2E for the new features: drag & drop, right-click arrows/marks, PGN export.
const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1440, height: 950 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push('CONSOLE ' + m.text()); });

  await page.goto('http://127.0.0.1:3000/', { waitUntil: 'networkidle' });
  await page.waitForTimeout(300);
  let pass = 0, fail = 0;
  const check = (name, ok) => {
    console.log((ok ? 'PASS ' : 'FAIL ') + name);
    ok ? pass++ : fail++;
  };

  // ---- drag & drop: 1. e4 by dragging e2 to e4 ----
  const sq = (i) => page.locator(`.sq[data-i="${i}"]`);
  const e2 = await sq(12).boundingBox();
  const e4 = await sq(28).boundingBox();
  await page.mouse.move(e2.x + e2.width / 2, e2.y + e2.height / 2);
  await page.mouse.down();
  await page.mouse.move(e4.x + e4.width / 2, e4.y + e4.height / 2, { steps: 6 });
  // ghost must exist mid-drag and source piece dimmed
  const ghostDuring = await page.locator('.drag-ghost').count();
  const dimmedDuring = await page.locator('.pc.dragging-src').count();
  const hoverMark = await page.locator('.sq.drag-over').count();
  await page.mouse.up();
  await page.waitForTimeout(150);
  check('drag ghost appears mid-drag', ghostDuring === 1);
  check('source piece dimmed mid-drag', dimmedDuring === 1);
  check('legal target highlighted mid-drag', hoverMark === 1);
  check('ghost removed after drop', (await page.locator('.drag-ghost').count()) === 0);
  const moves1 = (await page.locator('#moves').innerText()).replace(/\n/g, ' ');
  check('drag played 1.e4', moves1.includes('e4'));

  // ---- drag with illegal drop keeps selection ----
  const e7 = await sq(52).boundingBox();
  await page.mouse.move(e7.x + e7.width / 2, e7.y + e7.height / 2);
  await page.mouse.down();
  const d5 = await sq(35).boundingBox();
  await page.mouse.move(d5.x + d5.width / 2, d5.y + d5.height / 2, { steps: 5 });
  await page.mouse.up();
  await page.waitForTimeout(120);
  check('illegal drop selects the dragged piece', (await page.locator('.sq.sel').count()) === 1);
  check('no move added by illegal drop', (await page.locator('#moves .mv').count()) === 1);

  // ---- click still works alongside drag (black's turn: e7-e5, then white Nf3) ----
  // the illegal drop left e7 selected; click an empty square to clear it first
  await sq(35).click();
  await page.waitForTimeout(80);
  await sq(52).click();
  await sq(36).click();
  await page.waitForTimeout(120);
  const movesAfterBlack = await page.locator('#moves .mv').count();
  const movesText = (await page.locator('#moves').innerText()).replace(/\n/g, ' ');
  check('plain click move still works (1...e5)', movesAfterBlack === 2 && movesText.includes('e5'));
  await sq(6).click();
  await sq(21).click();
  await page.waitForTimeout(120);
  check('white click move after drag (2.Nf3)', (await page.locator('#moves .mv').count()) === 3);

  // ---- right-click drag arrow (e4 -> e5 style: e4 to d5) ----
  const from = await sq(28).boundingBox();
  const to = await sq(35).boundingBox();
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down({ button: 'right' });
  await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 4 });
  const previewArrows = await page.evaluate(() => document.querySelectorAll('#arrows g').length);
  await page.mouse.up({ button: 'right' });
  await page.waitForTimeout(120);
  check('arrow preview drawn while right-dragging', previewArrows >= 1);
  const afterArrow = await page.evaluate(() => document.querySelectorAll('#arrows g').length);
  check('arrow stays after release', afterArrow >= 1);

  // toggle the same arrow away
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down({ button: 'right' });
  await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 4 });
  await page.mouse.up({ button: 'right' });
  await page.waitForTimeout(120);
  const afterToggle = await page.evaluate(() => document.querySelectorAll('#arrows g').length);
  check('same arrow toggles off', afterToggle === 0);

  // ---- right-click square mark (yellow with shift) ----
  await page.keyboard.down('Shift');
  await sq(27).click({ button: 'right' });
  await page.keyboard.up('Shift');
  await page.waitForTimeout(100);
  check('shift+right-click marks square yellow', (await page.locator('.sq.mark-y').count()) === 1);
  // cycle it off: plain right-click marks red, then re-mark same color removes... use shift again to remove
  await page.keyboard.down('Shift');
  await sq(27).click({ button: 'right' });
  await page.keyboard.up('Shift');
  await page.waitForTimeout(100);
  check('same-color mark toggles off', (await page.locator('.sq.mark-y').count()) === 0);

  // ---- annotations clear after a move ----
  await sq(28).click({ button: 'right' }); // mark e4 red
  await page.waitForTimeout(80);
  check('red mark applied', (await page.locator('.sq.mark-r').count()) === 1);
  await sq(62).click(); // black replies Ng8-f6 (e7 is empty since e5 was played)
  await sq(45).click();
  await page.waitForTimeout(120);
  check('marks cleared after a move', (await page.locator('.sq.mark-r').count()) === 0);

  // ---- Escape clears marks ----
  await sq(35).click({ button: 'right' });
  await page.waitForTimeout(80);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(80);
  check('Escape clears marks', (await page.locator('.sq.mark-r').count()) === 0);

  // ---- PGN export ----
  const pgn = await page.evaluate(() => {
    const before = document.getElementById('btnPgn').disabled;
    return { disabled: before };
  });
  check('Export PGN enabled with moves', pgn.disabled === false);
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.click('#btnPgn');
  await page.waitForTimeout(300);
  const clip = await page.evaluate(() => navigator.clipboard.readText());
  console.log('PGN:\n' + clip);
  check('PGN has headers', clip.includes('[Event "Casual game"]') && clip.includes('[Result "'));
  check('PGN has moves + result', clip.includes('1. e4 e5') && clip.includes('Nf3') && clip.trim().endsWith('*'));

  // PGN disabled on a fresh game
  await page.click('#btnNew');
  await page.waitForTimeout(120);
  await page.click('#btnNew');
  await page.waitForTimeout(120);
  check('Export PGN disabled with no moves', await page.locator('#btnPgn').isDisabled());

  // ---- flipped-board drag: flip, then drag d2->d4 (indices swap visually) ----
  await page.keyboard.press('f');
  await page.waitForTimeout(100);
  // flipped: display row/col inverted; d2 index 11, d4 index 27 — drag square 11 to 27
  const b1 = await sq(11).boundingBox();
  const b2 = await sq(27).boundingBox();
  await page.mouse.move(b1.x + b1.width / 2, b1.y + b1.height / 2);
  await page.mouse.down();
  await page.mouse.move(b2.x + b2.width / 2, b2.y + b2.height / 2, { steps: 6 });
  await page.mouse.up();
  await page.waitForTimeout(150);
  const mv = (await page.locator('#moves').innerText()).replace(/\n/g, ' ');
  check('drag works on flipped board (d2-d4)', mv.includes('d4'));

  console.log(`\n${pass} passed, ${fail} failed`);
  console.log('errors:', errors.length ? errors : 'none');
  await browser.close();
  process.exit(fail || errors.length ? 1 : 0);
})().catch((e) => { console.error('TEST FAILED:', e); process.exit(1); });
