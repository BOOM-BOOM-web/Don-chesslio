/* End-to-end test of online multiplayer: two browser pages connect through
   PeerJS cloud signalling, play moves both ways, test draw offer + rematch. */
const { chromium } = require('playwright');

const BASE = 'http://127.0.0.1:3000/';

function fail(msg) {
  console.error('FAIL:', msg);
  process.exitCode = 1;
  throw new Error(msg);
}

(async () => {
  const browser = await chromium.launch();
  const errors = { host: [], guest: [] };

  const host = await browser.newPage();
  const guest = await browser.newPage();
  host.on('pageerror', (e) => errors.host.push(e.message));
  guest.on('pageerror', (e) => errors.guest.push(e.message));

  await host.goto(BASE, { waitUntil: 'networkidle' });
  await guest.goto(BASE, { waitUntil: 'networkidle' });

  // ---- host: switch to online mode, create a room ----
  await host.selectOption('#modeSelect', 'online');
  await host.waitForSelector('#onlineOptions:not([hidden])');
  await host.selectOption('#onlineSide', 'w');
  await host.selectOption('#clockSelect', '5');
  await host.click('#btnHost');
  await host.waitForFunction(
    () => document.getElementById('roomRow').hidden === false &&
      document.getElementById('roomCode').textContent !== '—',
    null, { timeout: 20000 }
  );
  const code = await host.textContent('#roomCode');
  console.log('host room code:', code);
  if (!code || code === '—') fail('no room code shown');
  await host.waitForFunction(
    () => document.getElementById('onlineStatus').textContent.includes('Waiting'),
    null, { timeout: 10000 }
  );
  console.log('PASS host waiting');

  // ---- guest: join by code ----
  await guest.selectOption('#modeSelect', 'online');
  await guest.waitForSelector('#onlineOptions:not([hidden])');
  await guest.click('#btnJoinToggle');
  await guest.fill('#joinCode', code);
  await guest.click('#btnJoin');

  // both sides should reach "connected" and start the game
  await guest.waitForFunction(
    () => document.getElementById('onlineStatus').textContent.includes('connected') ||
      document.getElementById('onlineStatus').textContent.includes('Opponent'),
    null, { timeout: 25000 }
  );
  await host.waitForFunction(
    () => document.getElementById('onlineStatus').textContent.includes('connected'),
    null, { timeout: 25000 }
  );
  console.log('PASS both connected');

  // let the host's post-connect config/start messages settle
  await host.waitForTimeout(500);
  await guest.waitForTimeout(500);

  // host must be white (picked 'w'); guest black → board flipped for guest
  // (flipped render: first DOM square is h1 = index 7; unflipped = a8 = 56)
  const guestFirst = await guest.evaluate(() => document.querySelector('.sq').dataset.i);
  console.log('guest first square index:', guestFirst);
  if (guestFirst !== '7') fail('guest board not flipped for black');

  // ---- play e4 / e5 both directions ----
  const clickSq = (page) => async (name) => {
    await page.click(`.sq[data-i="${await page.evaluate((n) => {
      const f = 'abcdefgh'.indexOf(n[0]);
      const r = Number(n[1]) - 1;
      return r * 8 + f;
    }, name)}"]`);
  };
  const hc = clickSq(host);
  const gc = clickSq(guest);

  await hc('e2'); await hc('e4');           // host plays 1. e4
  await host.waitForFunction(() => document.getElementById('moves').textContent.includes('e4'));
  await guest.waitForFunction(() => document.getElementById('moves').textContent.includes('e4'));
  console.log('PASS move synced host→guest');

  await gc('e7'); await gc('e5');           // guest replies e5
  await host.waitForFunction(() => document.querySelectorAll('#moves .mv').length >= 2);
  console.log('PASS move synced guest→host');

  // guest cannot move out of turn: clicking a white piece should not select
  await gc('d2');
  const guestSel = await guest.evaluate(() => document.querySelectorAll('.sq.sel').length);
  if (guestSel !== 0) fail('guest could select pieces out of turn');
  console.log('PASS turn gating');

  // ---- draw offer flow ----
  await host.click('#btnDraw');
  await guest.waitForSelector('#offerModal:not([hidden])', { timeout: 10000 });
  await guest.click('#offerDecline');
  console.log('PASS draw offer delivered + declined');

  // ---- resign flow: guest resigns -> host wins ----
  await guest.click('#btnResign');
  await guest.waitForFunction(() => document.getElementById('btnResign').textContent.includes('Confirm'), { timeout: 3000 });
  await guest.click('#btnResign');
  await host.waitForFunction(
    () => document.getElementById('resultText').textContent.includes('resigned') ||
      document.getElementById('resultText').textContent.includes('wins'),
    null, { timeout: 10000 }
  );
  const result = await host.textContent('#resultText');
  console.log('PASS resign →', result.trim().slice(0, 60));

  // ---- rematch flow ----
  await host.click('#btnRematch');
  await guest.waitForSelector('#offerModal:not([hidden])', { timeout: 10000 });
  await guest.click('#offerAccept');
  await host.waitForFunction(
    () => document.querySelectorAll('#moves .mv').length === 0 &&
      document.getElementById('resultText').hidden === true,
    null, { timeout: 15000 }
  );
  await guest.waitForFunction(
    () => document.querySelectorAll('#moves .mv').length === 0 &&
      document.getElementById('resultText').hidden === true,
    null, { timeout: 15000 }
  );
  // colors swapped: host now black → flipped board
  const hostFirst = await host.evaluate(() => document.querySelector('.sq').dataset.i);
  if (hostFirst !== '7') fail('rematch did not swap colors (host should be black now)');
  console.log('PASS rematch with color swap');

  // play one more move pair after rematch to confirm state reset cleanly
  // (guest is white now after the swap, so guest moves first)
  await gc('e2'); await gc('e4');
  await host.waitForFunction(() => document.getElementById('moves').textContent.includes('e4'), null, { timeout: 10000 });
  console.log('PASS post-rematch moves sync');

  if (errors.host.length) fail('host page errors: ' + errors.host.join(' | '));
  if (errors.guest.length) fail('guest page errors: ' + errors.guest.join(' | '));

  console.log('MULTIPLAYER-E2E-OK');
  await browser.close();
})().catch((e) => {
  console.error('TEST ERROR:', e.message);
  process.exit(1);
});
