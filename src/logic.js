// Logika murni (tanpa three.js) supaya bisa dites dengan node.
const BAD = /\b(bangsat|kontol|memek|bajingan|goblok|tolol)\b/gi;

export function sanitize(s = '', max = 80) {
  return String(s)
    .replace(/[\u0000-\u001f\u007f<>]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max)
    .replace(BAD, '***');
}

// Ambil "profesi" dari kalimat: "di kota ini aku mau jadi astronot biar ..." -> "astronot biar ..."
export function extractThing(reason) {
  const m = reason.match(/(?:mau|ingin|pengen|pingin)?\s*jadi\s+(.+)/i);
  let t = (m ? m[1] : reason).replace(/[.!?,;:]+$/g, '').trim();
  if (t.length > 40) t = t.slice(0, 40).replace(/\s+\S*$/, '') + '…';
  return t || 'sesuatu';
}

const ROLES = [
  { re: /meteor|astronot|roket|komet|asteroid/i, job: 'Makelar Oleh-Oleh Angkasa', icon: '☄️', kind: 'disaster', fx: { type: 'meteor', n: 7 },
    quips: ['{n}? Astronot dan meteor? Bapak minta meteor yang masih hangat!', 'Waduh {n}, ide "{t}" bikin langit ikut antre. Cap stempel!'] },
  { re: /gempa|goyang|lindu/i, job: 'Penjaga Goyangan Kota', icon: '🌋', kind: 'disaster', fx: { type: 'quake' },
    quips: ['{n} mau "{t}"? Pegangan semuanya, kursi bapak sudah goyang!'] },
  { re: /banjir|tsunami|hujan|badai laut/i, job: 'Kapten Becak Air', icon: '🌊', kind: 'disaster', fx: { type: 'flood' },
    quips: ['{n}? "{t}"? Siapkan perahu, sepatu bapak sudah basah!'] },
  { re: /petir|kilat|listrik|badai/i, job: 'Penangkap Petir Profesional', icon: '⚡', kind: 'disaster', fx: { type: 'lightning' },
    quips: ['{n} minta "{t}"! Jauhi tiang listrik, tolong!'] },
  { re: /bola|sepak|futsal/i, job: 'Karir Bola Gelinding', icon: '⚽', kind: 'rule', fx: { type: 'props', prop: 'ball', n: 5 },
    quips: ['{n}? Jadi {t}? Dulu bapak juara se-RT, sudah jago!', '{n}, kota ini butuh {t}. Bolanya silakan ambil sendiri!'] },
  { re: /bakso|mie ayam|sate|nasi|jualan|dagang|gorengan/i, job: 'Juru Dorong Gerobak Bakso', icon: '🍜', kind: 'rule', fx: { type: 'props', prop: 'cart', n: 2 },
    quips: ['{n}? Jadi {t}?! Gerobaknya nyangkut di gang, ya!', 'Hmm {n}, {t}... bapak pesan satu, kuah banyak!'] },
  { re: /kopi|barista|teh|boba/i, job: 'Barista Keliling Gerbang', icon: '☕', kind: 'rule', fx: { type: 'props', prop: 'cart', n: 2 },
    quips: ['{n} mau {t}? Bapak pesan yang tanpa gula, tapi kuat!'] },
  { re: /ayam|bebek|burung|kandang/i, job: 'Satpam Kandang Ayam', icon: '🐔', kind: 'rule', fx: { type: 'props', prop: 'chicken', n: 5 },
    quips: ['{n}? {t}? Awas, ayamnya lebih galak dari bapak!'] },
  { re: /kucing|meong|kitty/i, job: 'Pawang Kucing Kota', icon: '🐱', kind: 'rule', fx: { type: 'props', prop: 'cat', n: 4 },
    quips: ['{n} jadi {t}? Kucingnya sudah antre duluan di belakangmu!'] },
  { re: /raja|ratu|wali ?kota|presiden|bos|sultan|pemimpin/i, job: 'Wali Kota Dadakan', icon: '👑', kind: 'rule', fx: { type: 'big' },
    quips: ['{n}?! Jadi {t}?! Bapak pura-pura tidak dengar. Tanda tangan di sini, Yang Mulia!'] },
  { re: /kaya|uang|duit|crypto|miliarder|konglomerat/i, job: 'Konglomerat Warung Kopi', icon: '💰', kind: 'rule', fx: { type: 'coins' },
    quips: ['{n} mau {t}? Bayar dulu retribusi gerbang, ya!'] },
  { re: /tidur|rebahan|malas|santai/i, job: 'Penjaga Kasur Umum', icon: '😴', kind: 'rule', fx: { type: 'confetti' },
    quips: ['{n}? {t}? Pekerjaan paling berat sedunia. Diterima!'] },
];

const GENERIC_QUIPS = [
  '{n}? Jadi {t}? Hmm... formulirmu bau petualangan. Cap stempel!',
  'Wah {n}, "{t}" belum pernah ada di buku aturan. Bapak setujui!',
  '{n} mau jadi {t}? Silakan masuk, tapi jangan bikin ribut!',
  'Bapak baca dua kali: {t}. Baiklah, selamat datang {n}!',
];
const PREFIX = ['Juru', 'Pawang', 'Tukang', 'Kapten', 'Koordinator', 'Jenderal', 'Duta'];
const FALLBACK_ICONS = ['🧊', '🎒', '🛠️', '🎈', '🎪', '🪄'];

const pickFrom = (a, rng) => a[Math.floor(rng() * a.length)];
const fill = (tpl, n, t) => tpl.replaceAll('{n}', n).replaceAll('{t}', t);
const cap = (w) => w.charAt(0).toUpperCase() + w.slice(1);

export function decide(user, reason, rng = Math.random) {
  const name = sanitize(user, 14) || 'Warga';
  const thing = extractThing(reason);
  const role = ROLES.find((r) => r.re.test(reason));
  if (role) {
    return {
      job: role.job, icon: role.icon, kind: role.kind, fx: role.fx, thing,
      quip: fill(pickFrom(role.quips, rng), name, thing),
      banner: role.kind === 'disaster' ? 'BENCANA!' : 'ATURAN BARU!',
    };
  }
  const words = thing.replace('…', '').split(' ').filter(Boolean).slice(0, 2).map(cap).join(' ');
  return {
    job: `${pickFrom(PREFIX, rng)} ${words || 'Misterius'}`, icon: pickFrom(FALLBACK_ICONS, rng),
    kind: 'rule', fx: { type: 'confetti' }, thing,
    quip: fill(pickFrom(GENERIC_QUIPS, rng), name, thing), banner: 'ATURAN BARU!',
  };
}
