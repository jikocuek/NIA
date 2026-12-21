// Event yang diterima game: {type:'chat',user,text} {type:'gift',user,gift,count}
// {type:'like',user,count} {type:'viewers',count}
export function connectRelay(url, onEvent, onStatus, hello) {
  let ws, closed = false, retry = 1000;
  const open = () => {
    try { ws = new WebSocket(url); } catch (e) { onStatus('url salah'); return; }
    ws.onopen = () => { retry = 1000; onStatus('mesin siap'); if (hello) ws.send(JSON.stringify(hello)); };
    ws.onmessage = (e) => { try { onEvent(JSON.parse(e.data)); } catch (_) {} };
    ws.onerror = () => { try { ws.close(); } catch (_) {} };
    ws.onclose = () => {
      if (closed) return;
      onStatus('menyambung ulang…');
      retry = Math.min(retry * 1.5, 10000);
      setTimeout(open, retry);
    };
  };
  open();
  return () => { closed = true; try { ws && ws.close(); } catch (_) {} };
}

const NAMES = ['Rasyid', 'Dewi', 'Bima', 'Sari', 'Joko', 'Mira', 'Fajar', 'Lina', 'Tegar', 'Nanda', 'A!p', 'Kiki', 'Rani', 'Dimas'];
const REASONS = [
  'di kota ini aku mau jadi pemain sepak bola',
  'di kota ini aku mau jadi tukang bakso',
  'di kota ini aku mau jadi astronot biar aku bawain oleh oleh meteor',
  'aku mau jadi raja kota ini',
  'mau jadi pawang kucing',
  'aku mau jadi barista keliling',
  'di kota ini aku mau gempa bumi tiap hari',
  'mau jadi penjaga ayam',
  'aku mau jadi orang kaya',
  'mau banjir biar bisa naik perahu',
  'aku mau jadi penari balon',
  'mau jadi tukang tidur profesional',
  'aku pengen petir menyambar terus',
  'mau jadi detektif sandal hilang',
  'di kota ini aku mau jadi pemadam kebakaran sirkus',
];

export function startDemo(onEvent) {
  const timers = [];
  const loop = (fn, min, max) => {
    const tick = () => { fn(); timers.push(setTimeout(tick, min + Math.random() * (max - min))); };
    timers.push(setTimeout(tick, 600));
  };
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  let viewers = 40;
  loop(() => onEvent({ type: 'chat', user: pick(NAMES) + Math.floor(Math.random() * 90), text: pick(REASONS) }), 3500, 7000);
  loop(() => onEvent({ type: 'like', user: pick(NAMES), count: 8 + Math.floor(Math.random() * 20) }), 2500, 5000);
  loop(() => { viewers += Math.floor(Math.random() * 7) - 2; onEvent({ type: 'viewers', count: viewers }); }, 4000, 6000);
  loop(() => onEvent({ type: 'gift', user: pick(NAMES), gift: 'Rose', count: 1 }), 40000, 70000);
  return () => timers.forEach(clearTimeout);
}
