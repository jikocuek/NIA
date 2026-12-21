import { registerPlugin, Capacitor } from '@capacitor/core';
const Live = registerPlugin('LiveStream');
const $ = (id) => document.getElementById(id);
let listening = false;

export function setupLive() {
  for (const id of ['rtmpServer', 'rtmpKey']) { try { $(id).value = localStorage.getItem(id) || ''; } catch (_) {} }
}
// dipanggil saat "Mulai LIVE": siaran jalan otomatis bila server & key diisi
export async function startBroadcast(say) {
  const s = $('rtmpServer').value.trim().replace(/\/+$/, ''), k = $('rtmpKey').value.trim();
  if (!s && !k) return;
  if (!/^rtmps?:\/\//.test(s) || !k) return say('server/key siaran belum benar');
  try { localStorage.setItem('rtmpServer', s); localStorage.setItem('rtmpKey', k); } catch (_) {}
  if (!Capacitor.isNativePlatform()) return say('siaran hanya di APK');
  if (!listening) { listening = true; Live.addListener('status', (e) => say(e.text)); }
  try { await Live.start({ url: `${s}/${k}` }); } catch (e) { say(e.message); }
}

// akhiri siaran: bisukan dulu, lalu hentikan
export async function endBroadcast() {
  if (!Capacitor.isNativePlatform()) return;
  try { await Live.mute(); await Live.stop(); } catch (_) {}
}

// status siaran asli dari Android, dibaca tiap 1 detik
export function watchState(cb) {
  if (!Capacitor.isNativePlatform()) return;
  setInterval(async () => { try { cb((await Live.state()).state); } catch (_) {} }, 1000);
}
