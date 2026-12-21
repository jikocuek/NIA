// Jalan DI DALAM APK (Node.js tertanam) atau di PC: node public/nodejs/index.js
// Game mengirim {type:'connect',user:'username'} lewat ws://127.0.0.1:8080
const { WebSocketServer } = require('ws');
const { TikTokLiveConnection, SignConfig } = require('tiktok-live-connector');

const PORT = Number(process.env.PORT || 8080);
const wss = new WebSocketServer({ host: '127.0.0.1', port: PORT });
const send = (o) => { const s = JSON.stringify(o); for (const c of wss.clients) if (c.readyState === 1) c.send(s); };
const who = (d) => d.user?.nickname || d.user?.uniqueId || d.nickname || d.uniqueId || 'Penonton';
const pic = (d) => d.user?.profilePicture?.url?.[0] || d.user?.profilePicture?.urls?.[0] || d.user?.avatarThumb?.urlList?.[0] || d.user?.profilePictureUrl || d.profilePictureUrl || '';
let conn = null, wanted = '', retry = 0, timer = null;

function stop() { clearTimeout(timer); if (conn) { try { conn.disconnect(); } catch (_) {} conn = null; } }
function connect(user) {
  stop(); wanted = user; if (!user) return;
  const c = (conn = new TikTokLiveConnection(user));
  const again = () => { if (conn !== c || wanted !== user) return; try { c.disconnect(); } catch (_) {} timer = setTimeout(() => connect(user), Math.min(5000 + retry++ * 3000, 30000)); };
  send({ type: 'status', text: 'menyambung ke @' + user + '…' });
  c.connect().then(() => { retry = 0; send({ type: 'status', text: 'tersambung @' + user }); })
    .catch((e) => { send({ type: 'status', text: 'gagal: ' + (e.message || e).toString().slice(0, 100) }); again(); });
  c.on('chat', (d) => send({ type: 'chat', user: who(d), pic: pic(d), text: d.comment ?? d.content }));
  c.on('gift', (d) => { const g = d.giftDetails || d.gift || d; if ((g.giftType ?? g.type) === 1 && !d.repeatEnd) return; send({ type: 'gift', user: who(d), gift: g.giftName || g.name, count: d.repeatCount || 1 }); });
  c.on('like', (d) => send({ type: 'like', user: who(d), count: d.likeCount || 1 }));
  c.on('roomUser', (d) => send({ type: 'viewers', count: d.viewerCount ?? d.total ?? 0 }));
  c.on('disconnected', again);
  c.on('error', (e) => send({ type: 'status', text: 'error: ' + String(e?.info || e?.message || e).slice(0, 100) }));
  c.on('streamEnd', () => send({ type: 'status', text: 'LIVE berakhir' }));
}

wss.on('connection', (ws) => {
  ws.on('message', (m) => { try { const o = JSON.parse(m); if (o.type === 'connect') SignConfig.apiKey = o.signKey || undefined, connect(String(o.user || '').replace(/^@/, '').trim()); } catch (_) {} });
});
process.on('uncaughtException', (e) => send({ type: 'status', text: 'error: ' + String(e.message).slice(0, 60) }));
