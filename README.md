# 🧊 Cubetown Live

Game gaya Roblox (karakter voxel) untuk TikTok LIVE. Penonton mengetik alasan masuk kota
(misal *"di kota ini aku mau jadi astronot biar bawain oleh-oleh meteor"*). Karakter mereka antre
di gerbang, **Petugas Gerbang** memberi jabatan lucu, lalu alasan itu jadi **aturan kota** atau
**bencana** (meteor, gempa, banjir, petir) secara real-time.

## Cara kerja (murni APK, tanpa PC)
Node.js ikut tertanam di dalam APK (plugin `capacitor-nodejs`) dan membaca chat/gift/like LIVE langsung di HP.
- **chat** → antre di gerbang (1 orang per 25 detik per akun, maks 25 antrean)
- **gift** → hujan meteor besar
- **like** → konfeti tiap 30 like
- **Mode Demo** → penonton palsu, tanpa TikTok

## Pakai
1. Buat repo GitHub, upload isi folder ini, push ke `main`.
2. Tab **Actions → Build APK** (jalan otomatis, atau *Run workflow*). Unduh `cubetown-live-apk` dari *Artifacts*. Push tag `v1.0.0` untuk melampirkannya ke *Releases*.
3. Pasang APK, buka, ketik username TikTok yang **sedang LIVE**, tekan **Sambung ke LIVE**, lalu bagikan layar HP ke LIVE.

> Library `tiktok-live-connector` tidak resmi; bisa berhenti bekerja bila TikTok mengubah sistemnya.

## Pengembangan
```bash
npm install
npm run dev     # buka di browser (mode Demo)
npm test        # tes logika jabatan & aturan
```
Uji manual di konsol browser: `onEvent({type:'chat',user:'Tes',text:'mau jadi raja'})`.

## Menambah aturan/bencana
Edit daftar `ROLES` di `src/logic.js` (kata kunci → jabatan, ikon, efek, kalimat Petugas).
Efek baru ditambahkan di `applyFx` pada `src/main.js`.

## Catatan
- APK yang dihasilkan adalah **debug** (bisa langsung dipasang). Untuk Play Store perlu keystore dan `assembleRelease`.
- Daftar kata terlarang sederhana ada di `src/logic.js` (`BAD`); sesuaikan dengan moderasi LIVE-mu.
