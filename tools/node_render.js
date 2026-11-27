#!/usr/bin/env node
/* 在 Node 里渲染高清美术到 PNG（不需要浏览器）。需要 @napi-rs/canvas（开发用，不随游戏发布）：
 *   NODE_PATH=<装了 @napi-rs/canvas 的 node_modules> node tools/node_render.js <kind> <ids> [选项]
 *   kind: bg | pt | ic | sp | map
 *   ids : 逗号分隔；bg 可写 id:variant；pt 可写 id:expr（或 --exprs all）
 *   选项：--out 目录（默认 ./_render） --s 0.5 --q 2（或 --model --tex --light） --anchors（画锚点框） --lights（画光源） --sheet（拼成一张总览图）
 * 例：node tools/node_render.js bg waiting_room,platform:past --s 0.4 --anchors --sheet
 */
'use strict';
var fs = require('fs'), path = require('path'), vm = require('vm');
var NC = require('@napi-rs/canvas');
var ROOT = path.resolve(__dirname, '..');
var args = process.argv.slice(2);
function opt(n, d) { var i = args.indexOf('--' + n); return i >= 0 ? (args[i + 1] && !/^--/.test(args[i + 1]) ? args[i + 1] : true) : d; }
var kind = args[0] || 'bg', idsArg = args[1] && !/^--/.test(args[1]) ? args[1] : '';
var out = path.resolve(opt('out', path.join(ROOT, '_render')));
var s = +opt('s', 0.5), qv = opt('q', null);
var Q = { s: s, model: +(opt('model', qv !== null ? qv : 2)), tex: +(opt('tex', qv !== null ? qv : 2)), light: +(opt('light', qv !== null ? qv : 2)) };

var ctx = { console: console, Math: Math, Date: Date, JSON: JSON, Object: Object, Array: Array, String: String, Number: Number, parseInt: parseInt, parseFloat: parseFloat, isNaN: isNaN, Error: Error, RegExp: RegExp, performance: { now: function () { return Date.now(); } } };
ctx.window = ctx; ctx.globalThis = ctx;
ctx.document = { createElement: function (t) { if (t !== 'canvas') throw new Error('only canvas'); return NC.createCanvas(1, 1); } };
ctx.Image = NC.Image;
vm.createContext(ctx);
function load(f) { vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), ctx, { filename: f }); }
['js/data/game.js', 'js/data/characters.js', 'js/data/locations.js', 'js/hd/manifest.js'].forEach(load);
ctx.DM.HD_FILES.forEach(function (f) { if (fs.existsSync(path.join(ROOT, f))) load(f); else console.warn('缺少 ' + f); });
var DM = ctx.DM, A = DM.HDArt;
A.setQuality(Q, 2048);
fs.mkdirSync(out, { recursive: true });

var EX = DM.EXPRS;
var items = [];
if (kind === 'bg') {
  var list = idsArg ? idsArg.split(',') : Object.keys(DM.LOCS).filter(function (k) { return ['black', 'white'].indexOf(k) < 0; });
  list.forEach(function (x) { var p = x.split(':'); items.push({ id: p[0], v: p[1] || '' }); });
} else if (kind === 'pt') {
  var ids = idsArg ? idsArg.split(',') : Object.keys(DM.CHARS);
  var exprs = opt('exprs', 'normal'); exprs = exprs === 'all' ? EX : String(exprs).split(',');
  ids.forEach(function (x) { var p = x.split(':'); (p[1] ? [p[1]] : exprs).forEach(function (e) { items.push({ id: p[0], v: e }); }); });
} else if (kind === 'ic') {
  var icons = idsArg ? idsArg.split(',') : Object.keys((DM.HDIcon && DM.HDIcon.list && DM.HDIcon.list()) || {});
  icons.forEach(function (x) { items.push({ id: x }); });
} else if (kind === 'sp') {
  (idsArg ? idsArg.split(',') : Object.keys(DM.CHARS)).forEach(function (x) { items.push({ id: x }); });
} else if (kind === 'map') items.push({ id: 'map' });

var made = [];
items.forEach(function (it) {
  var t0 = Date.now(), c;
  try {
    if (kind === 'bg') c = A.getBackground(it.id, it.v);
    else if (kind === 'pt') c = A.getPortrait(it.id, it.v);
    else if (kind === 'ic') c = A.getIcon(it.id);
    else if (kind === 'sp') c = A.getSprite(it.id);
    else c = A.getMap();
  } catch (e) { console.log('✗ ' + it.id + ' ' + (e && e.stack || e)); return; }
  var ms = Date.now() - t0;
  var o = NC.createCanvas(c.width, c.height), g = o.getContext('2d');
  if (kind !== 'bg' && kind !== 'map') { g.fillStyle = '#3a3a48'; g.fillRect(0, 0, c.width, c.height); }
  g.drawImage(c, 0, 0);
  if (kind === 'bg' && (opt('anchors') || opt('lights'))) {
    var k = c.width / 480, loc = DM.LOCS[it.id];
    if (opt('anchors') && loc) Object.keys(loc.anchors).forEach(function (n) {
      var a = loc.anchors[n]; g.strokeStyle = '#ff2'; g.lineWidth = 2; g.strokeRect(a[0] * k, a[1] * k, a[2] * k, a[3] * k);
      g.fillStyle = '#ff2'; g.font = Math.round(11 * k / 2) + 'px sans-serif'; g.fillText(n, a[0] * k + 3, a[1] * k + 12 * k / 2);
    });
    if (opt('lights')) {
      var m = A.meta(it.id, it.v) || {}, k2 = c.width / 1920;
      (m.lights || []).forEach(function (L) { g.strokeStyle = '#0ff'; g.beginPath(); g.arc(L.x * k2, L.y * k2, L.r * k2, 0, Math.PI * 2); g.stroke(); });
    }
  }
  var fn = path.join(out, kind + '_' + it.id + (it.v ? '_' + it.v : '') + '.png');
  fs.writeFileSync(fn, o.toBuffer('image/png'));
  made.push({ fn: fn, c: o });
  console.log('✓ ' + kind + ' ' + it.id + (it.v ? ':' + it.v : '') + ' ' + c.width + 'x' + c.height + ' ' + ms + 'ms → ' + path.relative(process.cwd(), fn));
});
if (opt('sheet') && made.length > 1) {
  var cols = Math.min(made.length, kind === 'bg' ? 2 : 6), cw = 0, ch = 0;
  made.forEach(function (m) { cw = Math.max(cw, m.c.width); ch = Math.max(ch, m.c.height); });
  var sc = Math.min(1, (kind === 'bg' ? 1600 : 1800) / (cw * cols));
  var rows = Math.ceil(made.length / cols), S = NC.createCanvas(Math.round(cw * cols * sc), Math.round(ch * rows * sc)), sg = S.getContext('2d');
  sg.fillStyle = '#222'; sg.fillRect(0, 0, S.width, S.height);
  made.forEach(function (m, i) { sg.drawImage(m.c, (i % cols) * cw * sc, Math.floor(i / cols) * ch * sc, m.c.width * sc, m.c.height * sc); });
  var sf = path.join(out, kind + '_sheet.png'); fs.writeFileSync(sf, S.toBuffer('image/png')); console.log('总览 → ' + path.relative(process.cwd(), sf));
}
