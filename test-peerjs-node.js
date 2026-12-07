/* Quick check that the PeerJS cloud signalling server is reachable and two
   peers can exchange a message over a WebRTC data channel. */
process.on('unhandledRejection', (e) => { console.error('unhandled', e); process.exit(1); });

const Peer = require('../docs/vendor/peerjs.min.js');

const ROOM = 'freechess-selftest-' + Math.random().toString(36).slice(2, 8);

const host = new Peer(ROOM, { debug: 0 });
host.on('error', (e) => { console.error('host error', e.type, e.message); process.exit(1); });

host.on('open', () => {
  console.log('host opened', ROOM);
  const guest = new Peer({ debug: 0 });
  guest.on('error', (e) => { console.error('guest error', e.type, e.message); process.exit(1); });
  guest.on('open', () => {
    const conn = guest.connect(ROOM, { reliable: true });
    conn.on('open', () => {
      console.log('guest connected');
      conn.send({ t: 'ping', n: 1 });
    });
    conn.on('data', (d) => {
      console.log('guest got', JSON.stringify(d));
      finish();
    });
    conn.on('error', (e) => { console.error('conn error', e.type); process.exit(1); });
  });
});

host.on('connection', (conn) => {
  console.log('host: incoming connection');
  conn.on('data', (d) => {
    console.log('host got', JSON.stringify(d));
    conn.send({ t: 'pong', n: 2 });
  });
});

let finished = false;
function finish() {
  if (finished) return;
  finished = true;
  console.log('PEERJS-OK');
  process.exit(0);
}

setTimeout(() => {
  if (!finished) { console.error('TIMEOUT'); process.exit(1); }
}, 30000);
