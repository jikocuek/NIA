import { TextToSpeech } from '@capacitor-community/text-to-speech';

let ctx, on = true, chain = Promise.resolve(), pending = 0, playing;
export const VOICE_DEFAULT = { elBase: 'https://api.elevenlabs.io', elKey: '', elModel: 'eleven_v4_turbo', elVoice: 'JBFqnCBsd6RMkjVDRZzb' };
export function voiceConfig() {
  let saved = {}; try { saved = JSON.parse(localStorage.getItem('voice')) || {}; } catch (_) {}
  const c = { ...VOICE_DEFAULT, ...saved };
  for (const k of ['elBase', 'elModel', 'elVoice']) c[k] ||= VOICE_DEFAULT[k];
  return c;
}
export const saveVoice = (c) => { try { localStorage.setItem('voice', JSON.stringify(c)); } catch (_) {} };

async function eleven(text, c) {
  const abort = new AbortController(), timer = setTimeout(() => abort.abort(), 8000);
  try {
    const r = await fetch(`${c.elBase.replace(/\/+$/, '').replace(/\/v1$/, '')}/v1/text-to-speech/${encodeURIComponent(c.elVoice)}?output_format=mp3_44100_128`, {
      method: 'POST', signal: abort.signal, headers: { 'xi-api-key': c.elKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, model_id: c.elModel }),
    });
    if (!r.ok) throw new Error(`ElevenLabs ${r.status}`);
    return await ctx.decodeAudioData(await r.arrayBuffer());
  } finally { clearTimeout(timer); }
}
const play = (buf) => new Promise((res) => { playing = ctx.createBufferSource(); playing.buffer = buf; playing.connect(ctx.destination); playing.onended = res; playing.start(); });
const phone = (text) => Promise.race([TextToSpeech.speak({ text, lang: 'id-ID', rate: 1.05, pitch: 0.9 }), new Promise((r) => setTimeout(r, 9000))]);

export async function testVoice() {
  unlockAudio();
  const c = voiceConfig(), text = 'Halo, selamat datang di Gerbang Kota!';
  if (!c.elKey) { await phone(text); return 'API key kosong, pakai suara HP'; }
  await play(await eleven(text, c)); return 'Suara AI berhasil';
}
export const unlockAudio = () => { ctx ||= new (window.AudioContext || window.webkitAudioContext)(); ctx.resume(); };
export function toggleSound() { on = !on; if (!on) { TextToSpeech.stop().catch(() => {}); try { playing?.stop(); } catch (_) {} } return on; }

// Suara Petugas (Indonesia), diantre supaya tidak bertabrakan
export function speak(text) {
  if (!on || pending > 2) return Promise.resolve();
  pending++;
  const clean = String(text).replace(/[\p{Extended_Pictographic}\uFE0F]/gu, '');
  chain = chain.then(async () => {
    if (!on) return;
    const c = voiceConfig();
    if (c.elKey && ctx) { try { await play(await eleven(clean, c)); return; } catch (e) { console.warn(e); } }
    await phone(clean); // cadangan bila ElevenLabs gagal
  }).catch(() => {}).finally(() => pending--);
  return chain;
}

export function sfx(kind) {
  if (!on || !ctx) return;
  const t = ctx.currentTime, g = ctx.createGain(); g.connect(ctx.destination);
  if (kind === 'win' || kind === 'fail') {
    const notes = kind === 'win' ? [523, 659, 784, 1047] : [311, 233, 155];
    const o = ctx.createOscillator(); o.type = kind === 'win' ? 'triangle' : 'sawtooth';
    notes.forEach((f, i) => o.frequency.setValueAtTime(f, t + i * 0.12));
    g.gain.setValueAtTime(0.2, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.8);
    o.connect(g); o.start(t); o.stop(t + 0.8); return;
  }
  const len = kind === 'rumble' ? 1.8 : kind === 'boom' ? 0.7 : 0.35;
  g.gain.setValueAtTime(0.25, t); g.gain.exponentialRampToValueAtTime(0.001, t + len);
  if (kind === 'coin') {
    const o = ctx.createOscillator(); o.type = 'square';
    o.frequency.setValueAtTime(988, t); o.frequency.setValueAtTime(1319, t + 0.08);
    o.connect(g); o.start(t); o.stop(t + len); return;
  }
  const buf = ctx.createBuffer(1, ctx.sampleRate * len, ctx.sampleRate), d = buf.getChannelData(0);
  let v = 0; for (let i = 0; i < d.length; i++) { v = (v + (Math.random() * 2 - 1) * 0.08) * 0.98; d[i] = v; }
  const src = ctx.createBufferSource(); src.buffer = buf; src.connect(g); src.start(t);
}
