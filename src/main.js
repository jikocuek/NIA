import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { speak, sfx, unlockAudio, voiceConfig, saveVoice, testVoice } from './audio.js';
import { setupLive, startBroadcast, endBroadcast, watchState } from './live.js';
import { judge, setupSettings } from './ai.js';
import { sanitize, decide } from './logic.js';
import { connectRelay, startDemo } from './net.js';

const $ = (id) => document.getElementById(id);
const rnd = (a, b) => a + Math.random() * (b - a);
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/* ---------- renderer, kamera, cahaya ---------- */
const renderer = new THREE.WebGLRenderer({ canvas: $('c'), antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.15;
const SKY = new THREE.Color(0xcfe0ee), RED = new THREE.Color(0xe0504a);
const scene = new THREE.Scene();
scene.background = SKY.clone();
scene.fog = new THREE.Fog(0xcfe0ee, 45, 130);
const camera = new THREE.PerspectiveCamera(52, 1, 0.1, 250);
const CAM = new THREE.Vector3(0.5, 7.4, 14.5), LOOK = new THREE.Vector3(0.8, 1.2, -4);
function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.fov = w / h < 0.8 ? 58 : 46;
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize); resize();
scene.add(new THREE.HemisphereLight(0xcfe6ff, 0x7a6248, 1.25));
const sun = new THREE.DirectionalLight(0xffd9a0, 3.1); sun.position.set(9, 15, 8);
sun.castShadow = true; sun.shadow.radius = 3;
const rim = new THREE.DirectionalLight(0x9cc4ff, 1.1); rim.position.set(-10, 8, -12); scene.add(rim); sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.03;
Object.assign(sun.shadow.camera, { left: -16, right: 16, top: 22, bottom: -22, far: 50 });
const shade = (o) => o.traverse((m) => { if (m.isMesh && m.material.isMeshStandardMaterial) m.castShadow = m.receiveShadow = true; }); scene.add(sun);

/* ---------- helper mesh ---------- */
const mats = {}, geos = {};
const M = (c) => mats[c] || (mats[c] = new THREE.MeshStandardMaterial({ color: c, roughness: 0.75, flatShading: true }));
const G = (w, h, d) => geos[`${w},${h},${d}`] || (geos[`${w},${h},${d}`] = new RoundedBoxGeometry(w, h, d, 1, Math.min(w, h, d) * 0.22));
const box = (w, h, d, c) => new THREE.Mesh(G(w, h, d), M(c));
function canvasTex(w, h, draw) {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  draw(cv.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function sign(text, w, h, bg, fg = '#fff') {
  const tex = canvasTex(256, Math.round(256 * h / w), (x, cw, ch) => {
    x.fillStyle = bg; x.fillRect(0, 0, cw, ch); x.strokeStyle = '#fff'; x.lineWidth = 8; x.strokeRect(4, 4, cw - 8, ch - 8);
    x.fillStyle = fg; x.font = `900 ${ch * 0.5}px sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(text, cw / 2, ch / 2 + 2);
  });
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex }));
}

/* ---------- dunia ---------- */
const groundTex = canvasTex(128, 128, (x) => {
  for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) {
    x.fillStyle = (i + j) % 2 ? '#e8c9a4' : '#dfb893'; x.fillRect(i * 32, j * 32, 32, 32);
    x.strokeStyle = '#c99d78'; x.strokeRect(i * 32, j * 32, 32, 32);
  }
});
groundTex.wrapS = groundTex.wrapT = THREE.RepeatWrapping; groundTex.repeat.set(10, 16); groundTex.magFilter = THREE.NearestFilter;
const ground = new THREE.Mesh(new THREE.PlaneGeometry(40, 64), new THREE.MeshStandardMaterial({ map: groundTex, roughness: 0.95 }));
ground.rotation.x = -Math.PI / 2; ground.position.z = -14; scene.add(ground);

const winTex = canvasTex(64, 64, (x) => {
  x.fillStyle = '#fff'; x.fillRect(0, 0, 64, 64);
  for (let j = 0; j < 4; j++) for (let i = 0; i < 3; i++) { x.fillStyle = (i * 7 + j * 3) % 5 ? '#6fa8dc' : '#ffe08a'; x.fillRect(6 + i * 20, 6 + j * 15, 12, 9); }
});
const BCOL = [0xf4a261, 0x2a9d8f, 0xe76f51, 0x8ecae6, 0xb5838d, 0xffb703, 0x90be6d, 0x9d8df1];
for (let i = 0; i < 28; i++) {
  const side = i % 2 ? 1 : -1, n = Math.floor(i / 2), h = 4 + ((n * 7 + i) % 5) * 1.3, x = side * (10.5 + (n % 3) * 0.7), z = 6 - n * 3.6, c = BCOL[(n + i) % BCOL.length];
  const b = new THREE.Mesh(new THREE.BoxGeometry(3, h, 3), new THREE.MeshStandardMaterial({ color: c, map: winTex, roughness: 0.6 }));
  b.position.set(x, h / 2, z); scene.add(b);
  const roof = new THREE.Mesh(new THREE.BoxGeometry(3.3, 0.25, 3.3), M(0xf6f1e7)); roof.position.set(x, h + 0.12, z); scene.add(roof);
  const top = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.6, 1.2), M(c)); top.position.set(x, h + 0.55, z); scene.add(top);
}
// gerbang CUBETOWN di ujung jalan
{
  const put = (geo, c, x, y, z = -19) => { const m = new THREE.Mesh(geo, M(c)); m.position.set(x, y, z); scene.add(m); return m; };
  const glow = new THREE.MeshBasicMaterial({ color: 0xffdf80 });
  for (const x of [-4.8, 4.8]) {
    put(G(2.2, 0.9, 2.2), 0x8d8f99, x, 0.45);
    put(new THREE.CylinderGeometry(0.8, 0.95, 6.4, 10), 0xe9d3a8, x, 4);
    for (const y of [1.4, 4, 6.8]) put(new THREE.CylinderGeometry(1.02, 1.02, 0.28, 10), 0xb5533c, x, y);
    put(new THREE.ConeGeometry(1.35, 2, 10), 0xc8453a, x, 8.2); put(new THREE.SphereGeometry(0.2, 8, 6), 0xffd23f, x, 9.35);
    for (const y of [2.6, 5.3]) { const w = new THREE.Mesh(G(0.45, 0.7, 0.2), glow); w.position.set(x, y, -18.1); scene.add(w); }
  }
  put(new THREE.TorusGeometry(4.1, 0.45, 8, 32, Math.PI), 0xb5533c, 0, 5);
  put(new THREE.TorusGeometry(3.6, 0.13, 6, 32, Math.PI), 0xffd23f, 0, 5);
  put(G(8, 0.7, 1), 0xe9d3a8, 0, 5.05); put(new THREE.OctahedronGeometry(0.55), 0xffd23f, 0, 9.3);
}
// bendera
const FLAGS = [0xe63946, 0xffd23f, 0x2a9d8f, 0x4361ee, 0xf72585];
for (const z of [-13]) for (let i = 0; i <= 20; i++) {
  const x = -9 + i * 0.9, f = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.55, 3), M(FLAGS[i % 5]));
  f.rotation.x = Math.PI; f.position.set(x, 7.6 - 0.9 * Math.sin(Math.PI * i / 20) + 0.9, z); scene.add(f);
}
// pos gerbang + petugas
const counter = box(3.4, 1.1, 1.2, 0x8a4b22); counter.position.set(2.4, 0.55, 1.2); scene.add(counter);
const monitor = box(0.8, 0.55, 0.08, 0x222831); monitor.position.set(3.1, 1.4, 1.1); scene.add(monitor);
const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.85, 0.12, 24), M(0xffd23f)); pad.position.set(-2.1, 0.06, 2.5); scene.add(pad);
const PAD = { x: -0.4, z: 2.4 };
pad.position.set(PAD.x, 0.06, PAD.z);
const jail = new THREE.Group();
jail.add(box(2.2, 0.1, 2, 0x555a66));
for (let i = 0; i < 6; i++) { const bar = box(0.08, 2.4, 0.08, 0xcfd3da); bar.position.set(-1 + i * 0.4, 1.25, 1); jail.add(bar); }
const jtop = box(2.2, 0.1, 2, 0x555a66); jtop.position.y = 2.5; jail.add(jtop);
const jsign = sign('PENJARA', 2, 0.5, '#c62828'); jsign.position.set(0, 2.9, 1); jail.add(jsign);
jail.position.set(6, 0, -0.5); scene.add(jail);

/* ---------- karakter voxel ---------- */
const PAL = [0xe63946, 0x4361ee, 0x2a9d8f, 0xf4a261, 0x9d4edd, 0x43aa8b, 0xf72585, 0x577590];
const SKINS = [0xf2c9a0, 0xd9a272, 0x9c6b43, 0x6b4428], HAIRS = [0x222222, 0x5a3a1c, 0xe0b040, 0x8b2e2e];
// bagian tubuh membulat (kapsul & bola) agar terlihat lebih hidup
function pill(w, h, d, c) { return box(w, h, d, c); }
const ballGeo = geos.ball || (geos.ball = new THREE.IcosahedronGeometry(1, 2));
function ball(rx, ry, rz, c, x, y, z) { const m = new THREE.Mesh(ballGeo, M(c)); m.scale.set(rx, ry, rz); m.position.set(x, y, z); return m; }
function limb(w, h, d, c, x, y, c2) {
  const p = new THREE.Group(); p.position.set(x, y, 0);
  const up = pill(w, h * 0.58, d, c); up.position.y = -h * 0.25;
  const joint = new THREE.Group(); joint.position.y = -h / 2;
  const low = pill(w * 0.86, h * 0.56, d * 0.86, c2 || c); low.position.y = -h * 0.23;
  const end = c2 ? ball(0.12, 0.13, 0.12, c2, 0, -h * 0.5, 0) : ball(0.16, 0.1, 0.23, 0x2b2b33, 0, -h * 0.46, 0.07);
  joint.add(low, end); p.add(up, joint); p.userData.joint = joint; return p;
}
function makeChar(o) {
  const g = new THREE.Group();
  const legs = [limb(0.27, 0.62, 0.29, o.pants, -0.17, 0.66), limb(0.27, 0.62, 0.29, o.pants, 0.17, 0.66)];
  const arms = [limb(0.22, 0.68, 0.23, o.shirt, -0.46, 1.34, o.skin), limb(0.22, 0.68, 0.23, o.shirt, 0.46, 1.34, o.skin)];
  const torso = pill(0.72, 0.9, 0.46, o.shirt); torso.position.y = 1.02;
  const head = new THREE.Group(); head.position.y = 1.78; head.scale.setScalar(1.18);
  const skull = box(0.66, 0.62, 0.56, o.skin);
  const hair = box(0.7, 0.18, 0.62, o.hair);
  hair.position.set(0, 0.3, -0.02);
  const mouth = ball(0.09, 0.028, 0.03, 0x7a2d2d, 0, -0.14, 0.295);
  const eyes = [-0.12, 0.12].map((x) => {
    const e = new THREE.Group(); e.position.set(x, 0.02, 0.3);
    e.add(ball(0.062, 0.08, 0.035, 0x1d1d24, 0, 0, 0), ball(0.022, 0.026, 0.012, 0xffffff, 0.018, 0.028, 0.033));
    return e;
  });
  const nose = ball(0.045, 0.05, 0.055, o.skin, 0, -0.04, 0.32);
  const extra = [nose];
  for (const x of [-1, 1]) {
    const brow = ball(0.07, 0.016, 0.02, o.hair, x * 0.12, 0.13, 0.3); brow.rotation.z = -x * 0.1;
    extra.push(brow, ball(0.05, 0.08, 0.05, o.skin, x * 0.325, 0, 0), ball(0.05, 0.03, 0.015, 0xe8948a, x * 0.2, -0.08, 0.26));
  }
  const style = Math.floor(Math.random() * 3);
  if (style === 1) extra.push(ball(0.16, 0.14, 0.16, o.hair, 0, 0.31, -0.06));
  if (style === 2) extra.push(ball(0.3, 0.34, 0.18, o.hair, 0, -0.05, -0.19));
  head.add(skull, hair, mouth, ...eyes, ...extra);
  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.355, 0.355, 0.09, 18), M(0x2b2b33)); belt.scale.z = 0.65; belt.position.y = 0.78;
  const neck = ball(0.12, 0.12, 0.12, o.skin, 0, 1.44, 0);
  g.add(...legs, ...arms, torso, head, belt, neck, ball(0.1, 0.05, 0.04, 0xffffff, -0.09, 1.38, 0.2), ball(0.1, 0.05, 0.04, 0xffffff, 0.09, 1.38, 0.2));
  shade(g);
  return { g, legs, arms, head, skull, hair, torso, eyes, mouth };
}
function makeTag() {
  const cv = document.createElement('canvas'); cv.width = 320; cv.height = 100;
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }));
  s.scale.set(1.9, 0.6, 1); s.renderOrder = 10; s.userData = { cv, ctx: cv.getContext('2d'), tex }; return s;
}
function setTag(s, name, job, icon) {
  const { cv, ctx, tex } = s.userData; ctx.clearRect(0, 0, cv.width, cv.height);
  ctx.textAlign = 'center'; ctx.lineJoin = 'round';
  const l1 = (icon ? icon + ' ' : '') + name.slice(0, 14);
  ctx.font = '900 40px sans-serif'; ctx.lineWidth = 8; ctx.strokeStyle = '#14213d'; ctx.strokeText(l1, 160, 46); ctx.fillStyle = '#fff'; ctx.fillText(l1, 160, 46);
  if (job) { ctx.font = '800 24px sans-serif'; ctx.lineWidth = 6; ctx.strokeText(job, 160, 82); ctx.fillStyle = '#ffd23f'; ctx.fillText(job, 160, 82); }
  tex.needsUpdate = true;
}

// petugas
const officer = makeChar({ shirt: 0x1b2a5c, pants: 0x1b2a5c, skin: 0xf2c9a0, hair: 0x1b2a5c });
officer.g.scale.setScalar(1.3); officer.g.position.set(2.4, 0, 0.1); scene.add(officer.g);
{
  const cap = box(0.74, 0.22, 0.74, 0xffffff); cap.position.y = 0.34;
  const visor = box(0.6, 0.06, 0.3, 0x1b2a5c); visor.position.set(0, 0.23, 0.3);
  const must = box(0.42, 0.09, 0.05, 0x5a3a1c); must.position.set(0, -0.09, 0.34);
  const badge = box(0.12, 0.12, 0.04, 0xffd23f); badge.position.set(0.2, 1.25, 0.23);
  officer.head.add(cap, visor, must); officer.g.add(badge);
}
// title di atas kepala petugas
{
  const tex = canvasTex(512, 128, (x) => {
    x.beginPath(); x.roundRect(8, 16, 496, 96, 48);
    x.fillStyle = 'rgba(16,26,63,0.92)'; x.fill(); x.lineWidth = 6; x.strokeStyle = '#ffd23f'; x.stroke();
    x.font = '900 52px system-ui, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillStyle = '#fff'; x.fillText('👑 ADMIN KOTA', 256, 67);
  });
  const title = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }));
  title.scale.set(1.9, 0.475, 1); title.position.y = 2.6; title.renderOrder = 11; officer.g.add(title);
}
{
  const add = (m, x, y, z, parent = officer.g) => { m.position.set(x, y, z); parent.add(m); return m; };
  add(box(0.11, 0.44, 0.04, 0xc62828), 0, 1.12, 0.25);
  for (const x of [-1, 1]) { add(box(0.26, 0.08, 0.3, 0xffd23f), x * 0.38, 1.42, 0); add(ball(0.035, 0.035, 0.02, 0xffd23f, 0, 0, 0), x * 0.14, 1.04, 0.24); }
  add(box(0.16, 0.16, 0.05, 0xffd23f), 0, 0.36, 0.38, officer.head);
  add(box(3.7, 0.12, 1.45, 0xf1d9a7), 2.4, 1.16, 1.2, scene);
  add(box(2.9, 0.62, 0.06, 0x1b2a5c), 2.4, 0.55, 1.83, scene);
  for (const y of [0.2, 0.9]) add(box(3, 0.06, 0.08, 0xffd23f), 2.4, y, 1.86, scene);
  add(new THREE.Mesh(new THREE.OctahedronGeometry(0.22), M(0xffd23f)), 2.4, 0.55, 1.9, scene);
  for (let i = 0; i < 3; i++) add(box(0.5, 0.03, 0.36, 0xffffff), 1.3 + i * 0.03, 1.24 + i * 0.03, 1.35, scene);
  add(box(0.2, 0.22, 0.2, 0xc62828), 1.8, 1.33, 1.5, scene);
  shade(scene);
}
let officerTalk = false;
const skinMat = M(0xf2c9a0), angryMat = M(0xd9503a);

/* ---------- warga ---------- */
const citizens = [];
function spawnCitizen(name, x, z, opts = {}) {
  const ch = makeChar({ shirt: pick(PAL), pants: pick(PAL), skin: pick(SKINS), hair: pick(HAIRS) });
  const tag = makeTag(); tag.position.y = 2.65; ch.g.add(tag); setTag(tag, name, '', '');
  ch.g.position.set(x, 0, z); scene.add(ch.g);
  const c = { ch, tag, name, x, z, y: 0, tx: x, tz: z, speed: 2.1 + Math.random() * 0.6, id: Math.random() * 20, mode: 'wander', wait: rnd(0, 2), phase: Math.random() * 6, vx: 0, vy: 0, vz: 0, spin: 0, resolve: null, ...opts };
  citizens.push(c); hudCount(); return c;
}
function removeCitizen(c) {
  scene.remove(c.ch.g); c.tag.userData.tex.dispose(); c.tag.material.dispose();
  citizens.splice(citizens.indexOf(c), 1); hudCount();
}
function walkTo(c, x, z) { return new Promise((res) => { c.mode = 'walk'; c.wait = 0; c.tx = x; c.tz = z; c.resolve = res; }); }
function knock(c, px, pz, force) {
  if (c.mode === 'walk') return;
  const dx = c.x - px, dz = c.z - pz, d = Math.hypot(dx, dz) || 1;
  c.mode = 'fly'; c.vx = dx / d * force * 0.6 + rnd(-1, 1); c.vz = dz / d * force * 0.6 + rnd(-1, 1); c.vy = force * 0.8 + rnd(1, 3); c.spin = rnd(-8, 8);
}
function updCitizen(c, dt, t) {
  const g = c.ch.g;
  if (c.mode === 'fly') {
    c.vy -= 18 * dt; c.x += c.vx * dt; c.z += c.vz * dt; c.y += c.vy * dt; g.rotation.x += c.spin * dt;
    c.x = Math.max(-9, Math.min(9, c.x)); c.z = Math.max(-17, Math.min(4, c.z));
    if (c.y <= 0) { c.y = 0; c.mode = 'wander'; c.wait = rnd(0.6, 1.6); g.rotation.x = 0; c.land = 0.35; }
    pose(c.ch, t * 14, 1, t, dt, true); g.position.set(c.x, c.y, c.z); return;
  }
  let moving = false;
  if (c.wait > 0) c.wait -= dt;
  else {
    const dx = c.tx - c.x, dz = c.tz - c.z, d = Math.hypot(dx, dz);
    if (d < 0.08) {
      if (c.resolve) { const r = c.resolve; c.resolve = null; c.wave = 1.6; r(); }
      if (c.mode === 'wander') { c.wait = rnd(0.8, 3); c.tx = rnd(0.2, 6.5); c.tz = rnd(-17, -3); if (Math.random() < 0.3) c.wave = 1.4; }
    } else {
      const v = c.speed * Math.min(1, d / 0.7 + 0.25) * (c.gait || 0.3), step = Math.min(d, v * dt);
      c.x += dx / d * step; c.z += dz / d * step; moving = true; c.phase += step * 4.6;
      const diff = Math.atan2(dx, dz) - g.rotation.y;
      g.rotation.y += Math.atan2(Math.sin(diff), Math.cos(diff)) * (1 - Math.exp(-10 * dt));
    }
  }
  if (c.mode === 'wander') for (const o of citizens) {
    const dx = c.x - o.x, dz = c.z - o.z, d = Math.hypot(dx, dz);
    if (o !== c && d > 0.01 && d < 1.4) { c.x += dx / d * (1.4 - d) * dt * 2; c.z += dz / d * (1.4 - d) * dt * 2; }
  }
  c.gait = THREE.MathUtils.damp(c.gait || 0, moving ? 1 : 0, 7, dt);
  c.wave = Math.max(0, (c.wave || 0) - dt);
  c.cheer = Math.max(0, (c.cheer || 0) - dt); c.land = Math.max(0, (c.land || 0) - dt); c.age = (c.age || 0) + dt;
  pose(c.ch, c.phase, c.gait, t + c.id, dt, c.wave > 0 && !moving, false, c.cheer > 0 ? 'happy' : c.sad ? 'sad' : '');
  const hop = c.cheer > 0 ? Math.abs(Math.sin(c.cheer * 7)) : 0, squash = Math.sin(c.land / 0.35 * Math.PI) * 0.22;
  const base = (c.size || 1) * Math.min(1, 0.3 + c.age * 2.5);
  g.scale.set(base * (1 + squash * 0.6), base * (1 - squash), base * (1 + squash * 0.6));
  c.ch.torso.rotation.z = Math.sin(c.phase) * 0.06 * c.gait;
  g.position.set(c.x, Math.abs(Math.sin(c.phase)) * 0.09 * c.gait + hop * 0.45, c.z);
}
function pose(ch, ph, w, t, dt, wave, talk, mood) {
  const k = 1 - Math.exp(-14 * dt), to = (o, ax, v) => { o.rotation[ax] += (v - o.rotation[ax]) * k; };
  for (let i = 0; i < 2; i++) {
    const s = i ? -1 : 1, leg = ch.legs[i], arm = ch.arms[i];
    to(leg, 'x', Math.sin(ph) * 0.7 * w * s);
    to(leg.userData.joint, 'x', Math.max(0, -Math.cos(ph) * s) * 1.1 * w);
    const up = wave && i === 1, gest = talk ? Math.max(0, Math.sin(t * 3 + i * 2.5)) : 0;
    to(arm, 'x', up ? 0 : -Math.sin(ph) * 0.6 * w * s - gest * 0.9);
    to(arm, 'z', up ? 2.5 : -s * (0.07 + Math.sin(t * 1.8) * 0.03));
    to(arm.userData.joint, 'x', -0.15 - 0.45 * w - gest * 0.8);
    to(arm.userData.joint, 'z', up ? Math.sin(t * 11) * 0.5 : 0);
  }
  const happy = mood === 'happy', sad = mood === 'sad';
  if (happy) ch.arms.forEach((a, i) => { to(a, 'z', (i ? 1 : -1) * (2.6 + Math.sin(t * 12) * 0.25)); to(a.userData.joint, 'x', -0.3); });
  to(ch.head, 'x', sad ? 0.45 : talk ? Math.sin(t * 5) * 0.08 : happy ? -0.2 : 0);
  to(ch.head, 'z', sad ? Math.sin(t * 6) * 0.16 : Math.sin(t * 1.1) * 0.05);
  ch.torso.scale.y = 1 + Math.sin(t * 2.2) * 0.018;
  to(ch.torso, 'x', sad ? 0.28 : 0.09 * w);
  to(ch.head, 'y', w > 0.5 ? 0 : Math.sin(t * 0.7) * 0.4);
  const blink = t % 3.7 < 0.12 ? 0.1 : 1; ch.eyes.forEach((e) => (e.scale.y = blink));
}
['Budi', 'Siti', 'Agus', 'Wati'].forEach((n) => spawnCitizen(n, rnd(-6, 6), rnd(-14, -4)));

/* ---------- pemandangan low poly ---------- */
const low = (geo, c, x, y, z, parent = scene) => { const m = new THREE.Mesh(geo, M(c)); m.position.set(x, y, z); parent.add(m); return m; };
const trunk = new THREE.CylinderGeometry(0.13, 0.22, 1.2, 6), leaf = new THREE.IcosahedronGeometry(0.85, 0);
const trees = [], clouds = [];
for (let i = 0; i < 12; i++) {
  const g = new THREE.Group(); g.position.set((i % 2 ? 1 : -1) * 7.4, 0, 2 - Math.floor(i / 2) * 3.6);
  low(trunk, 0x7a4f2e, 0, 0.6, 0, g);
  const top = new THREE.Group(); top.position.y = 1.2; g.add(top);
  low(leaf, 0x4f9d55, 0, 0.55, 0, top); low(leaf, 0x6dbb5a, 0.2, 1.25, 0.1, top).scale.setScalar(0.65);
  scene.add(g); trees.push(top);
}
for (let i = 0; i < 7; i++) {
  const g = new THREE.Group(); g.position.set(rnd(-18, 18), rnd(11, 15), rnd(-34, -24));
  for (let j = 0; j < 3; j++) low(leaf, 0xffffff, j * 1.1 - 1.1, j % 2 * 0.4, 0, g).scale.set(1.3, 0.8, 0.9);
  scene.add(g); clouds.push(g);
}
for (let i = 0; i < 26; i++) {
  const a = -Math.PI * 0.85 + (i / 25) * Math.PI * 1.7, far = i % 2, R = far ? 72 : 54, h = far ? rnd(20, 30) : rnd(10, 17), r = h * 0.75;
  const x = Math.sin(a) * R, z = -10 - Math.cos(a) * R;
  low(new THREE.ConeGeometry(r, h, 7), far ? 0x7390ad : 0x5d8f6a, x, h / 2 - 1, z);
  if (far) low(new THREE.ConeGeometry(r * 0.31, h * 0.31, 7), 0xf4f8ff, x, h * 0.85 - 0.9, z);
}
const grass = low(new THREE.CircleGeometry(100, 48), 0x79b35a, 0, -0.06, -14); grass.rotation.x = -Math.PI / 2;
for (let i = 0; i < 70; i++) {
  const x = (i % 2 ? 1 : -1) * rnd(14, 30), z = rnd(-40, 8), k = rnd(0.7, 1.4);
  low(new THREE.ConeGeometry(1, 2.6, 7), i % 3 ? 0x3f7d4a : 0x56995a, x, 1.3 * k, z).scale.setScalar(k);
}
const skyMat = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { tint: { value: 0 } },
  vertexShader: 'varying vec3 p; void main(){ p = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
  fragmentShader: 'uniform float tint; varying vec3 p; void main(){ float h = clamp(normalize(p).y*2.2,0.0,1.0); vec3 c = mix(vec3(0.99,0.86,0.70), vec3(0.22,0.50,0.92), pow(h,0.6)); float s = pow(max(dot(normalize(p), normalize(vec3(0.45,0.28,-0.85))),0.0),300.0); c += vec3(1.0,0.85,0.55)*s; gl_FragColor = vec4(mix(c, vec3(0.75,0.18,0.16), tint*0.65),1.0); }' });
scene.add(new THREE.Mesh(new THREE.SphereGeometry(150, 32, 16), skyMat));
low(G(5.6, 0.06, 44), 0x6b6f7a, 0, 0.0, -14);
for (let z = 4; z > -34; z -= 3) low(G(0.18, 0.03, 1.3), 0xfff1b0, 0, 0.04, z);
shade(scene); ground.castShadow = false;
function updScenery(dt, t) {
  trees.forEach((l, i) => { l.rotation.z = Math.sin(t * 1.3 + i) * 0.05; });
  for (const c of clouds) { c.position.x += dt * 0.35; if (c.position.x > 22) c.position.x = -22; }
}

/* ---------- hiasan kota ---------- */
const sway = [], floaters = [];
for (const [z, y] of [[-3, 8.6], [-8, 8], [-18, 9], [-24, 9.5]]) for (let i = 0; i <= 22; i++) {
  const f = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.6, 3), M(FLAGS[i % 5]));
  f.rotation.x = Math.PI; f.position.set(-9 + i * 0.82, y - Math.sin(Math.PI * i / 22), z); scene.add(f); sway.push(f);
}
[[-6, 12, -22, 0xe63946], [6, 13, -26, 0x4361ee], [0, 15, -32, 0xffd23f]].forEach(([x, y, z, c]) => {
  const g = new THREE.Group(); g.add(ball(1.5, 1.8, 1.5, c, 0, 0, 0), ball(1.52, 0.35, 1.52, 0xffffff, 0, 0, 0));
  const k = box(0.6, 0.45, 0.6, 0x8a4b22); k.position.y = -2.5; g.add(k); g.position.set(x, y, z); scene.add(g); floaters.push(g);
});
[['CUBETOWN', -6.5, 6, -10, '#1d4ed8'], ['KIOS', -6.8, 2.6, -2, '#7c3aed'], ['BAKSO', -6.8, 2.6, -8, '#c62828'], ['SALON', 7.4, 2.6, -9, '#db2777'], ['CAYDEN LIVE', 6.5, 6.5, -12, '#b91c1c']].forEach(([t, x, y, z, c]) => {
  const s = sign(t, 2.8, 0.85, c); s.position.set(x, y, z); s.rotation.y = x < 0 ? 0.35 : -0.35; scene.add(s);
  const p = box(0.15, y, 0.15, 0x555a66); p.position.set(x, y / 2, z - 0.1); scene.add(p);
});
const credit = sign('PETUGAS', 1.6, 0.4, '#15803d'); credit.position.set(1.4, 1.42, 1.9); scene.add(credit);
for (let i = 0; i < 22; i++) {
  const d = new THREE.Mesh(G(0.7, 0.03, 0.7), M(i % 2 ? 0xd9503a : 0x2a9d8f)); d.rotation.y = Math.PI / 4; d.position.set(PAD.x, 0.05, 5 - i * 1.5); scene.add(d);
}
for (let i = 0; i < 14; i++) spawnCitizen(pick(['Ujang', 'Tini', 'Eko', 'Rina', 'Dodi', 'Ayu']), rnd(-6.5, 6.5), rnd(-17, -4)).tag.visible = false;
const by = canvasTex(512, 256, () => {});
function setCredit(name) {
  const cv = by.image, x = cv.getContext('2d');
  x.fillStyle = '#8a4b22'; x.fillRect(0, 0, 512, 256); x.strokeStyle = '#ffd23f'; x.lineWidth = 16; x.strokeRect(8, 8, 496, 240);
  x.textAlign = 'center'; x.fillStyle = '#fff'; x.font = '800 54px sans-serif'; x.fillText('Game oleh', 256, 96);
  x.fillStyle = '#ffd23f'; x.font = '900 82px sans-serif'; x.fillText(name, 256, 194, 460); by.needsUpdate = true;
}
const board = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 1.1), new THREE.MeshBasicMaterial({ map: by }));
board.position.set(2.4, 0.56, 1.97); scene.add(board);
setCredit('Cubetown');
function updDecor(t) {
  sway.forEach((f, i) => { f.rotation.z = Math.sin(t * 2.4 + i * 0.6) * 0.22; });
  floaters.forEach((g, i) => { g.position.y += Math.sin(t * 0.8 + i * 2) * 0.006; g.rotation.y = t * 0.15; });
}

/* ---------- partikel & efek ---------- */
const parts = [], pgeo = new THREE.BoxGeometry(0.14, 0.14, 0.14);
function burst(x, y, z, colors, n, spd = 4, life = 0.9) {
  for (let i = 0; i < n; i++) {
    const m = new THREE.Mesh(pgeo, M(pick(colors))); m.position.set(x, y, z); scene.add(m);
    parts.push({ m, vx: rnd(-spd, spd), vy: rnd(spd * 0.3, spd * 1.4), vz: rnd(-spd, spd), life: life * rnd(0.6, 1.2), max: life });
  }
}
let shakeT = 0, shakeA = 0, tint = 0, flashN = 0;
const shake = (t, a) => { shakeT = Math.max(shakeT, t); shakeA = Math.max(shakeA, a); };
function flash() { const f = $('flash'); f.style.opacity = 0.9; setTimeout(() => (f.style.opacity = 0), 90); }

const meteors = [];
function meteorShower(n, big = false) {
  tint = 1;
  for (let i = 0; i < n; i++) setTimeout(() => {
    const tx = rnd(-6, 6), tz = rnd(-14, -3);
    const m = new THREE.Mesh(new THREE.SphereGeometry(big ? 0.9 : 0.5, 8, 6), new THREE.MeshBasicMaterial({ color: 0xff8a1f }));
    m.position.set(tx - 8, 18, tz - 4); scene.add(m); meteors.push({ m, big });
  }, i * rnd(140, 380));
}
function explode(x, z, big) {
  sfx('boom');
  burst(x, 0.5, z, [0xffd23f, 0xff7a1a, 0xe23b1d, 0x4a3b32], big ? 40 : 24, big ? 8 : 6, 0.9);
  const r = big ? 4.2 : 2.7;
  for (const c of citizens) if (Math.hypot(c.x - x, c.z - z) < r) knock(c, x, z, big ? 9 : 6);
  shake(big ? 0.7 : 0.3, big ? 0.35 : 0.18);
}
function quake() { sfx('rumble'); shake(2, 0.25); tint = 0.5; for (const c of citizens) if (c.mode !== 'walk') { c.mode = 'fly'; c.vx = rnd(-1, 1); c.vz = rnd(-1, 1); c.vy = rnd(3, 6); c.spin = rnd(-2, 2); } }
const water = new THREE.Mesh(new THREE.PlaneGeometry(40, 60), new THREE.MeshLambertMaterial({ color: 0x3a9ad9, transparent: true, opacity: 0.6 }));
water.rotation.x = -Math.PI / 2; water.position.set(0, -1, -14); scene.add(water);
let floodT = -1;
const flood = () => { floodT = 0; };
function lightning() {
  sfx('boom');
  flash(); shake(0.3, 0.2); tint = 0.4;
  for (let i = 0; i < 3 && citizens.length; i++) { const c = pick(citizens); burst(c.x, 1.5, c.z, [0xffee58, 0xffffff], 14, 5); knock(c, c.x, c.z + 0.1, 6); }
}
const confetti = (n = 50) => burst(rnd(-4, 4), 7, rnd(-8, -2), [0xe63946, 0xffd23f, 0x2a9d8f, 0x4361ee, 0xf72585], n, 4, 1.4);

const props = [];
function addProp(kind, n) {
  for (let i = 0; i < n; i++) {
    let m;
    if (kind === 'ball') m = new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 8), M(0xffffff));
    else {
      m = new THREE.Group();
      if (kind === 'cart') { const b = box(1, 0.5, 0.65, 0xe9a8c5); b.position.y = 0.6; const r = box(1.1, 0.12, 0.75, 0xe63946); r.position.y = 1.2; const w = box(0.25, 0.25, 0.7, 0x333333); w.position.y = 0.15; m.add(b, r, w); }
      if (kind === 'chicken') { const b = box(0.4, 0.35, 0.5, 0xffd23f); b.position.y = 0.3; const c = box(0.12, 0.12, 0.12, 0xe63946); c.position.set(0, 0.6, 0.12); m.add(b, c); }
      if (kind === 'cat') { const b = box(0.4, 0.35, 0.55, 0xf4a261); b.position.y = 0.3; const e1 = box(0.1, 0.12, 0.1, 0xf4a261), e2 = e1.clone(); e1.position.set(-0.12, 0.55, 0.18); e2.position.set(0.12, 0.55, 0.18); m.add(b, e1, e2); }
    }
    const p = { m, kind, x: rnd(-6, 6), z: rnd(-14, -3), y: 0, vy: 0, vx: rnd(-1.2, 1.2), vz: rnd(-0.8, 0.8), ph: Math.random() * 6 };
    m.position.set(p.x, 0, p.z); shade(m); scene.add(m); props.push(p);
    if (props.length > 45) { const o = props.shift(); scene.remove(o.m); }
  }
}
function updProps(dt, t) {
  for (const p of props) {
    if (p.kind === 'cart') { p.x += p.vx * dt * 0.7; if (Math.abs(p.x) > 7) p.vx *= -1; p.m.rotation.y = p.vx > 0 ? Math.PI / 2 : -Math.PI / 2; p.m.position.set(p.x, 0, p.z); continue; }
    if (p.kind === 'ball') { p.vy -= 14 * dt; p.y += p.vy * dt; if (p.y <= 0.28) { p.y = 0.28; p.vy = rnd(3, 6.5); } }
    else p.y = Math.abs(Math.sin(t * 4 + p.ph)) * 0.25;
    p.x += p.vx * dt; p.z += p.vz * dt;
    if (Math.abs(p.x) > 7) p.vx *= -1; if (p.z > -3 || p.z < -15) p.vz *= -1;
    p.m.position.set(p.x, p.y, p.z); if (p.kind !== 'ball') p.m.rotation.y = Math.atan2(p.vx, p.vz);
  }
}

addProp('cat', 7); addProp('cart', 2);
function applyFx(fx, c, big = false) {
  switch (fx.type) {
    case 'meteor': meteorShower(big ? 14 : fx.n, big); break;
    case 'quake': quake(); break;
    case 'flood': flood(); break;
    case 'lightning': lightning(); break;
    case 'props': addProp(fx.prop, fx.n); break;
    case 'big': c.size = 1.35; burst(c.x, 1.5, c.z, [0xffd23f], 20, 4); break;
    case 'coins': burst(c.x, 1.8, c.z, [0xffd23f, 0xffb703], 30, 5, 1.2); break;
    default: confetti(60);
  }
}

/* ---------- efek lolos / ditolak ---------- */
let officerMood = '', officerMoodT = 0;
const vfx = [];
function verdictFx(c, ok) {
  const color = ok ? 0x35e07a : 0xff3b4e;
  const mat = () => new THREE.MeshBasicMaterial({ color, transparent: true, side: THREE.DoubleSide, depthWrite: false, blending: ok ? THREE.AdditiveBlending : THREE.NormalBlending });
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.7, 0.95, 40), mat()); ring.rotation.x = -Math.PI / 2; ring.position.set(c.x, 0.15, c.z);
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.8, 7, 24, 1, true), mat()); beam.position.set(c.x, 3.5, c.z);
  scene.add(ring, beam); vfx.push({ ring, beam, t: 0 });
  const el = $('stamp'); el.textContent = ok ? 'DITERIMA' : 'DIPENJARA'; el.className = ''; void el.offsetWidth; el.className = ok ? 'ok show' : 'no show';
  officerMood = ok ? 'happy' : 'sad'; officerMoodT = 2;
  sfx(ok ? 'win' : 'fail');
  if (ok) { c.cheer = 2.2; burst(c.x, 2, c.z, [0x35e07a, 0xffd23f, 0xffffff, 0x4361ee], 60, 5, 1.6); }
  else { c.sad = true; shake(0.45, 0.16); burst(c.x, 2, c.z, [0xff3b4e, 0x555a66], 25, 3, 1); }
}
function updVerdictFx(dt) {
  for (let i = vfx.length - 1; i >= 0; i--) {
    const f = vfx[i]; f.t += dt; const k = f.t / 1.4;
    f.ring.scale.setScalar(1 + k * 3); f.ring.material.opacity = Math.max(0, 1 - k);
    f.beam.scale.set(1 - k * 0.5, 1, 1 - k * 0.5); f.beam.material.opacity = Math.max(0, 0.4 * (1 - k));
    if (k >= 1) { for (const o of [f.ring, f.beam]) { scene.remove(o); o.geometry.dispose(); o.material.dispose(); } vfx.splice(i, 1); }
  }
}

/* ---------- HUD ---------- */
let typer = 0;
function say(text, who = 'Petugas Gerbang') {
  $('who').textContent = who; $('who').className = who === 'Petugas Gerbang' ? '' : 'me';
  const el = $('subtext'); $('sub').classList.add('show'); el.textContent = ''; clearInterval(typer);
  let i = 0; typer = setInterval(() => { el.textContent = text.slice(0, ++i); if (i >= text.length) clearInterval(typer); }, 28);
}
const hush = () => $('sub').classList.remove('show');
function hudCount() { $('pop').textContent = `🏙️ Warga: ${citizens.length}`; }
let viewers = null;
let shown = 0;
function hudQueue() { $('que').textContent = `⏳ Antrean: ${queue.length}`; }
function tickViewers(dt) {
  if (viewers == null || Math.round(shown) === viewers) return;
  shown += (viewers - shown) * (1 - Math.exp(-5 * dt)); if (Math.abs(viewers - shown) < 0.6) shown = viewers;
  $('vw').textContent = `👁 ${Math.round(shown).toLocaleString('id-ID')}`;
}
function banner(kind, title, text, from, icon) {
  const b = $('banner'); b.className = kind; avatar($('bava'), from.replace('dari ', ''));
  $('btitle').textContent = title; $('btext').textContent = text; $('bfrom').textContent = from; $('bicon').textContent = icon; $('bava').textContent = (from.replace('dari ', '')[0] || '?').toUpperCase();
  void b.offsetWidth; b.classList.add('show'); return () => b.classList.remove('show');
}

/* ---------- antrean & alur gerbang ---------- */
const queue = [], lastSeen = new Map();
let busy = false;
// barisan di sisi kiri jalan
function lineUp() {
  queue.forEach(({ c }, i) => { c.mode = 'walk'; c.wait = 0; c.tx = -2.3 - Math.floor(i / 9) * 1.5; c.tz = 1.2 - (i % 9) * 1.7; c.tag.visible = i < 6; });
}
const pics = new Map();
function avatar(el, user) {
  const u = pics.get(user);
  el.style.background = u ? `center/cover url("${u}")` : ''; el.style.color = u ? 'transparent' : '';
}
function enqueue(user, reason) {
  const now = Date.now();
  if (now - (lastSeen.get(user) || 0) < 25000 || queue.length >= 25) return;
  lastSeen.set(user, now);
  const c = spawnCitizen(user, -10, -6, { mode: 'walk', speed: 5 });
  queue.push({ user, reason, c, ai: judge(user, reason) }); // AI langsung berpikir saat antre lineUp(); hudQueue();
}
const prisoners = [];
function imprison(c) {
  c.tag.visible = false; prisoners.push(c);
  walkTo(c, 6, 1.4).then(() => {
    citizens.splice(citizens.indexOf(c), 1); hudCount();
    const n = prisoners.indexOf(c); c.ch.g.position.set(5.5 + (n % 3) * 0.5, 0.05, -0.8 + Math.floor(n / 3) * 0.6);
    c.ch.g.rotation.set(0, 0, 0); c.ch.g.scale.setScalar(0.85);
    for (let i = 0; i < 4; i++) { const s = box(0.76, 0.07, 0.5, 0x222831); s.position.y = 0.72 + i * 0.2; c.ch.g.add(s); }
    if (prisoners.length > 6) { const o = prisoners.shift(); scene.remove(o.ch.g); }
  });
}
async function process(a) {
  const fast = queue.length > 3, T = (ms) => sleep(fast ? ms * 0.55 : ms);
  const c = a.c; c.tag.visible = true; c.speed = fast ? 6 : 4; lineUp();
  await walkTo(c, PAD.x, PAD.z); c.ch.g.rotation.y = 0.5;
  $('fname').textContent = a.user.slice(0, 18); $('freason').textContent = `"${a.reason}"`; $('fjob').textContent = '…';
  $('av').textContent = (a.user[0] || '?').toUpperCase(); avatar($('av'), a.user); $('form').classList.add('show');
  say(a.reason, a.user);
  await Promise.all([speak(a.reason), T(1800)]);
  const d = decide(a.user, a.reason), ai = await a.ai, no = ai?.lolos === false;
  if (ai?.jawaban) d.quip = ai.jawaban;
  if (no) Object.assign(d, { kind: 'disaster', job: 'DITOLAK', icon: '⛔' });
  officerTalk = true; say(d.quip);
  $('fjob').textContent = d.job;
  const voice = speak(`${a.user}. ${d.quip}`);
  if (d.kind === 'disaster') officer.skull.material = angryMat;
  await Promise.all([voice, T(3300)]);
  officerTalk = false;
  if (no) verdictFx(c, false);
  await T(no ? 1400 : 200);
  $('form').classList.remove('show');
  const hideBanner = banner(d.kind, no ? 'DITOLAK' : `LOLOS · ${d.banner}`, no ? 'Permohonan belum disetujui' : d.kind === 'disaster' ? a.reason : `Mau jadi ${d.thing}`, `dari ${a.user}`, no ? '⛔' : d.icon);
  if (!no) verdictFx(c, true);
  if (!no) { speak(d.banner); applyFx(d.fx, c); } setTag(c.tag, a.user, d.job, d.icon); 
  await T(1800);
  hideBanner(); hush(); $('form').classList.remove('show'); officer.skull.material = skinMat;
  c.ch.g.rotation.y = 0; c.mode = 'wander'; c.speed = 2.2; c.tx = rnd(0.5, 6); c.tz = rnd(-15, -4);
  if (no) c.speed = 1.8;
  if (no) imprison(c);
  while (citizens.length > 26 + queue.length) { const old = citizens.find((x) => x !== c && x.mode === 'wander'); if (!old) break; burst(old.x, 1, old.z, [0xffffff], 8, 2); removeCitizen(old); }
  await sleep(500);
}
(async function loop() {
  for (;;) {
    if (!queue.length) { await sleep(250); continue; }
    busy = true; const a = queue.shift(); hudQueue();
    try { await process(a); } catch (e) { console.error(e); }
    busy = false;
  }
})();

/* ---------- event live ---------- */
let likes = 0;
function onEvent(e) {
  if (!e || typeof e !== 'object') return;
  if (e.type === 'chat') {
    const text = sanitize(e.text), user = sanitize(e.user, 18) || 'Penonton';
    if (/^https:\/\/[^"\s]+$/.test(e.pic || '')) pics.set(user, e.pic);
    if (text.length >= 3 && !text.startsWith('@')) enqueue(user, text);
  } else if (e.type === 'gift') {
    const user = sanitize(e.user, 18) || 'Penonton';
    speak(`Terima kasih ${user}! Awas hujan meteor!`);
    meteorShower(Math.min(8 + (e.count || 1) * 2, 20), true);
    const hide = banner('disaster', 'BENCANA BESAR!', `${user} kirim ${sanitize(e.gift, 20) || 'hadiah'}`, 'Hujan meteor!', '☄️');
    officer.skull.material = angryMat; setTimeout(() => { hide(); officer.skull.material = skinMat; }, 3500);
  } else if (e.type === 'like') {
    likes += e.count || 1; while (likes >= 30) { likes -= 30; confetti(40); }
  } else if (e.type === 'viewers') { viewers = Number(e.count) || 0; const v = $('vw'); v.classList.remove('pop'); void v.offsetWidth; v.classList.add('pop'); }
}

/* ---------- loop render ---------- */
const camBase = CAM.clone(), camGoal = new THREE.Vector3(), lookNow = new THREE.Vector3();
let last = performance.now(), time = 0, zoom = 0;
renderer.setAnimationLoop(() => {
  const now = performance.now(), dt = Math.min((now - last) / 1000, 0.1); last = now; time += dt;
  for (const c of citizens.slice()) updCitizen(c, dt, time);
  updProps(dt, time); updScenery(dt, time); updDecor(time); tickViewers(dt);
  officerMoodT = Math.max(0, officerMoodT - dt);
  pose(officer, 0, 0, time, dt, false, officerTalk, officerMoodT > 0 ? officerMood : '');
  updVerdictFx(dt);
  for (let i = meteors.length - 1; i >= 0; i--) {
    const s = meteors[i], p = s.m.position; p.x += 8 * dt; p.y -= 16 * dt; p.z += 4 * dt;
    if (Math.random() < 0.6) burst(p.x, p.y, p.z, [0xffa84a, 0xff6a1a], 1, 0.6, 0.5);
    if (p.y <= 0.3) { explode(p.x, p.z, s.big); scene.remove(s.m); meteors.splice(i, 1); }
  }
  for (let i = parts.length - 1; i >= 0; i--) {
    const q = parts[i]; q.vy -= 12 * dt; q.m.position.x += q.vx * dt; q.m.position.y += q.vy * dt; q.m.position.z += q.vz * dt;
    q.life -= dt; q.m.scale.setScalar(Math.max(q.life / q.max, 0.01));
    if (q.life <= 0 || q.m.position.y < 0) { scene.remove(q.m); parts.splice(i, 1); }
  }
  if (floodT >= 0) { floodT += dt; const k = Math.sin(Math.PI * Math.min(floodT / 7, 1)); water.position.y = -1 + 1.45 * k + Math.sin(time * 3) * 0.04 * k; if (floodT > 7) { floodT = -1; water.position.y = -1; } }
  tint = Math.max(0, tint - dt * 0.25);
  scene.background.copy(SKY).lerp(RED, tint * 0.6); scene.fog.color.copy(scene.background); skyMat.uniforms.tint.value = tint;
  officer.mouth.scale.y = officerTalk ? 0.03 + Math.abs(Math.sin(time * 13)) * 0.07 : 0.028;
  shakeT = Math.max(0, shakeT - dt); if (shakeT === 0) shakeA = 0;
  const sh = shakeT > 0 ? shakeA : 0;
  zoom = THREE.MathUtils.damp(zoom, officerTalk ? 1 : 0, 2.5, dt);
  camGoal.set(CAM.x + Math.sin(time * 0.25) * 0.8 - zoom * 0.6, CAM.y - zoom * 1.8 + Math.sin(time * 0.4) * 0.15, CAM.z - zoom * 4);
  camBase.lerp(camGoal, 1 - Math.exp(-3 * dt));
  camera.position.set(camBase.x + rnd(-sh, sh), camBase.y + rnd(-sh, sh), camBase.z);
  lookNow.set(LOOK.x, LOOK.y + zoom * 0.4, LOOK.z + zoom * 3); camera.lookAt(lookNow); renderer.render(scene, camera);
});

/* ---------- ketuk layar kosong 5x = akhiri LIVE ---------- */
let taps = 0, tapTimer = 0;
addEventListener('pointerdown', (e) => {
  if ($('menu').style.display !== 'none' || !$('ended').hidden || e.target.closest('button,input')) return;
  taps++; clearTimeout(tapTimer); tapTimer = setTimeout(() => (taps = 0), 1200);
  if (taps >= 5) { taps = 0; endBroadcast().finally(() => { $('ended').hidden = false; }); }
});

/* ---------- menu mulai ---------- */
const store = { get: (k) => { try { return localStorage.getItem(k); } catch (_) { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch (_) {} } };
$('url').value = store.get('ttUser') || '';
async function begin() {
  $('menu').style.display = 'none'; $('cap').textContent = $('caption').value.trim(); unlockAudio();
}
$('bDemo').onclick = () => { begin(); $('vw').textContent = '● demo'; startDemo(onEvent); };
$('relay').value = store.get('relayUrl') || '';
$('bLive').onclick = () => {
  const raw = $('url').value.trim(), user = (raw.match(/@([\w.]+)/)?.[1] || raw).replace(/^@/, ''), custom = $('relay').value.trim();
  const embedded = !!window.Capacitor?.isPluginAvailable?.('CapacitorNodeJS');
  const cast = $('rtmpServer').value.trim() && $('rtmpKey').value.trim();
  if (!user && !cast) { $('st').textContent = 'Isi username, atau server URL dan stream key'; return; }
  store.set('ttUser', user); store.set('relayUrl', custom); begin();
  setCredit(user || 'Cubetown');
  startBroadcast((t) => toast('Siaran', t)); // siaran tidak bergantung pada chat
  if (!user) return toast('Chat', 'username kosong, chat tidak dibaca');
  if (!custom && !embedded) return toast('Chat', 'APK tanpa mesin Node (MODE=plain), chat tidak bisa dibaca');
  connectRelay(custom || 'ws://127.0.0.1:8080', (e) => { if (e.type === 'status') toast('Chat', e.text); else onEvent(e); },
    (s) => toast('Mesin', s), { type: 'connect', user, signKey: $('signKey').value.trim() });
};
setupLive();
setupSettings();
$('bBack').onclick = () => location.reload();
watchState((s) => ($('lv').textContent = { LIVE: '🔴 LIVE', MENYAMBUNG: '🟡 Menyambung' }[s] || '⚫ OFFLINE'));
for (const id of ['caption', 'signKey']) { $(id).value = store.get(id) || ''; $(id).onchange = () => store.set(id, $(id).value.trim()); }
const toasts = {};
function toast(src, text) {
  clearTimeout(toasts[src]?.timer); toasts[src] = { text };
  const draw = () => ($('toast').textContent = Object.entries(toasts).map(([k, v]) => `${k}: ${v.text}`).join(' · '));
  toasts[src].timer = setTimeout(() => { delete toasts[src]; draw(); }, 6000);
  draw();
}
const VF = ['elBase', 'elKey', 'elModel', 'elVoice'];
VF.forEach((k) => { $(k).value = voiceConfig()[k]; $(k).onchange = () => saveVoice(Object.fromEntries(VF.map((f) => [f, $(f).value.trim()]))); });
$('bTes').onclick = async () => {
  $(VF[0]).onchange(); $('elSt').textContent = 'mencoba…';
  try { $('elSt').textContent = await testVoice(); } catch (e) { $('elSt').textContent = `Gagal: ${e.message}`; }
};
Object.assign(window, { onEvent }); // untuk uji manual di konsol: onEvent({type:'chat',user:'Tes',text:'mau jadi raja'})
