import assert from 'node:assert/strict';
import { sanitize, extractThing, decide } from '../src/logic.js';

assert.equal(sanitize('  halo   <b>dunia</b>  '), 'halo b dunia /b');
assert.equal(sanitize('x'.repeat(200)).length, 80);
assert.ok(sanitize('dasar bangsat').includes('***'));
assert.equal(extractThing('di kota ini aku mau jadi pemain sepak bola'), 'pemain sepak bola');
assert.equal(extractThing('halo semua'), 'halo semua');

let d = decide('Rasyid', 'di kota ini aku mau jadi pemain sepak bola');
assert.equal(d.kind, 'rule'); assert.equal(d.fx.prop, 'ball'); assert.ok(d.quip.includes('Rasyid'));
d = decide('A!p', 'aku mau jadi astronot biar aku bawain oleh oleh meteor');
assert.equal(d.kind, 'disaster'); assert.equal(d.fx.type, 'meteor'); assert.equal(d.banner, 'BENCANA!');
d = decide('Dewi', 'aku mau jadi penari balon');
assert.equal(d.kind, 'rule'); assert.match(d.job, /Penari Balon/); assert.equal(d.fx.type, 'confetti');
d = decide('Bud', 'mau jadi raja');
assert.equal(d.fx.type, 'big');
console.log('logic OK');
