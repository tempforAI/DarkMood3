#!/usr/bin/env node
/* 不用浏览器的「真引擎」自动通关：在 jsdom 里加载 index.html，用 @napi-rs/canvas 提供 Canvas 2D，
 * 跑真正的引擎（解析、解释器、UI、小游戏、探索、自由时间、论坛、渲染），自动操作与 tools/autoplay.js 相同（复用其中的 step()）。
 * 适合没有浏览器的环境（CI、云端）。有浏览器时请用 tools/autoplay.js（更真实：有布局、有音频）。
 *   NODE_PATH=<装了 jsdom 与 @napi-rs/canvas 的 node_modules> node tools/dom_play.js [章节id] [--all] [--be 片段] [--ft 角色,...] [--drop 证据,...] [--bond 角色=n,...] [--skip-optional 证据,...] [--max 步数] [--shots 目录]
 */
'use strict';
var fs = require('fs'), path = require('path');
var jsdom = require('jsdom'), NC = require('@napi-rs/canvas');
var ROOT = path.resolve(__dirname, '..');
var args = process.argv.slice(2);
function opt(n) { var i = args.indexOf(n); return i >= 0 ? args[i + 1] : null; }
var chapter = args.find(function (a, i) { return !/^--/.test(a) && !/^--/.test(args[i - 1] || ''); }) || 'prologue';
var all = args.indexOf('--all') >= 0, maxSteps = +(opt('--max') || 200000), shots = opt('--shots');
var AP = { be: opt('--be'), ft: (opt('--ft') || '').split(',').filter(Boolean), drop: (opt('--drop') || '').split(',').filter(Boolean), bond: (opt('--bond') || '').split(',').filter(Boolean), skip: (opt('--skip-optional') || '').split(',').filter(Boolean), thorough: args.indexOf('--thorough') >= 0 };

// step() 取自 autoplay.js，保证两种测试的自动操作完全一致
var apSrc = fs.readFileSync(path.join(__dirname, 'autoplay.js'), 'utf8');
var stepSrc = apSrc.slice(apSrc.indexOf('function step()'));

var errors = [];
var vc = new jsdom.VirtualConsole();
vc.on('error', function (e) { errors.push('[console.error] ' + (e && e.stack || e)); });
vc.on('warn', function (e) { errors.push('[console.warn] ' + e); });
vc.on('jsdomError', function (e) { errors.push('[jsdomError] ' + (e && (e.detail && e.detail.stack || e.message) || e)); });

// 把 http://game.local/ 映射到项目目录（localStorage 需要非 file:// 的源）
var BASE = 'http://game.local/';
function mime(p) { return /\.js$/.test(p) ? 'application/javascript' : /\.css$/.test(p) ? 'text/css' : /\.html$/.test(p) ? 'text/html' : 'application/octet-stream'; }
var interceptor = jsdom.requestInterceptor(function (request) {
  if (request.url.indexOf(BASE) !== 0) return new Response('', { status: 404 });
  var p = path.join(ROOT, decodeURIComponent(request.url.slice(BASE.length).split('?')[0]));
  try { return new Response(fs.readFileSync(p), { headers: { 'Content-Type': mime(p) } }); } catch (e) { return new Response('', { status: 404 }); }
});
var html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
var storagePrefix = (/storage:\s*'([^']+)'/.exec(fs.readFileSync(path.join(ROOT, 'js/data/game.js'), 'utf8')) || [0, 'darkmood_'])[1];
var dom = new jsdom.JSDOM(html, {
  url: BASE + 'index.html?ch=' + chapter, runScripts: 'dangerously', resources: { interceptors: [interceptor] }, pretendToBeVisual: true, virtualConsole: vc,
  beforeParse: function (w) {
    // ---- Canvas：每个 <canvas> 背后一张 napi 画布，尺寸变化时重建 ----
    var CP = w.HTMLCanvasElement.prototype;
    function back(el) {
      var W = +el.getAttribute('width') || 300, H = +el.getAttribute('height') || 150;
      if (!el.__nc || el.__nc.width !== W || el.__nc.height !== H) el.__nc = NC.createCanvas(Math.max(1, W), Math.max(1, H));
      return el.__nc;
    }
    ['width', 'height'].forEach(function (k) {
      Object.defineProperty(CP, k, { configurable: true, get: function () { var v = this.getAttribute(k); return v == null ? (k === 'width' ? 300 : 150) : +v; },
        set: function (v) { this.setAttribute(k, String(Math.floor(+v) || 0)); this.__nc = null; } });
    });
    function unwrap(x) { return x && x.__nc !== undefined ? back(x) : x; }
    CP.getContext = function (t) {
      if (t !== '2d') return null;
      var el = this;
      if (el.__ctx) return el.__ctx;
      // 代理每次都取当前的后备画布：改 width/height 后旧的 ctx 依然有效（与浏览器一致）
      el.__ctx = new Proxy({}, {
        get: function (_, k) {
          var o = back(el).getContext('2d');
          if (k === 'canvas') return el;
          if (k === 'drawImage') return function (img) { var a = Array.prototype.slice.call(arguments); a[0] = unwrap(img); return o.drawImage.apply(o, a); };
          if (k === 'createPattern') return function (img, r) { return o.createPattern(unwrap(img), r); };
          var v = o[k]; return typeof v === 'function' ? v.bind(o) : v;
        },
        set: function (_, k, v) { back(el).getContext('2d')[k] = v; return true; }
      });
      return el.__ctx;
    };
    CP.toDataURL = function () { return back(this).toDataURL.apply(back(this), arguments); };
    // ---- 布局相关的最小模拟：offsetParent（step() 用来判断是否可见）----
    Object.defineProperty(w.HTMLElement.prototype, 'offsetParent', { configurable: true, get: function () {
      for (var e = this; e && e.nodeType === 1; e = e.parentNode) { if (e.classList && e.classList.contains('hidden')) return null; if (e.style && e.style.display === 'none') return null; }
      return this.parentNode;
    } });
    w.matchMedia = w.matchMedia || function () { return { matches: false, addListener: function () {}, removeListener: function () {}, addEventListener: function () {}, removeEventListener: function () {} }; };
    w.scrollTo = function () {};
    w.HTMLElement.prototype.scrollIntoView = function () {};
    w.HTMLElement.prototype.requestFullscreen = function () { return Promise.resolve(); };
    // 画质：最低，加快速度
    try { w.localStorage.setItem(storagePrefix + 'settings', JSON.stringify({ style: 'hd', preset: 'custom', res: 540, model: 0, tex: 0, light: 0, post: 0, particles: 0, fps: 30 })); } catch (e) {}
    w.__AP = AP;
  }
});
var win = dom.window;
var step = win.eval('(' + stepSrc + ')');

function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
(async function () {
  for (var i = 0; i < 200 && !(win.DM && win.DM.State && win.DM.State.s && win.DM.Interp && win.DM.Interp.progs[chapter]); i++) await sleep(50);
  if (!(win.DM && win.DM.State && win.DM.State.s)) { console.log('启动失败'); errors.forEach(function (e) { console.log('  ' + e); }); process.exit(1); }
  // 从中间章节开始：载入前面各章，并视为已持有它们的全部证据（与真实一路玩下来的状态接近；--no-carry 关闭）
  if (args.indexOf('--no-carry') < 0) {
    var ord = win.DM.State.CHAPTER_ORDER, k0 = ord.indexOf(chapter);
    for (var c0 = 0; c0 < k0; c0++) {
      try { await win.DM.Interp.loadChapter(ord[c0]); } catch (e) { errors.push('[carry] ' + e.message); continue; }
      var evd = win.DM.chapters[ord[c0]].evidence || {};
      Object.keys(evd).forEach(function (id) { win.DM.State.addEv(id); });
    }
  }
  win.DM.State.settings.textSpeed = 3; win.DM.State.settings.shake = false;
  var t0 = Date.now(), steps = 0, stuck = 0, lastSig = '', seen = [chapter], shotN = 0, endings = [];
  var stats = { lines: 0, games: 0, spots: 0, choices: 0, ft: 0 };
  var stuckInfo = null;
  while (steps++ < maxSteps) {
    var r;
    try { r = step(); } catch (e) { errors.push('[step] ' + e.stack); break; }
    if (r.act === 'say') stats.lines++;
    if (r.act.indexOf('game') === 0) stats.games++;
    if (r.act === 'spot') stats.spots++;
    if (r.act === 'choice') stats.choices++;
    if (r.act === 'freetime') stats.ft++;
    if (r.chapter && seen.indexOf(r.chapter) < 0) { seen.push(r.chapter); process.stdout.write('  → ' + r.chapter + '（' + ((Date.now() - t0) / 1000).toFixed(0) + 's）\n'); if (!all) break; }
    if (r.act === 'ending') { endings.push(r.extra); console.log('结局：' + String(r.extra).replace(/\s+/g, ' ').trim()); }
    if (r.act === 'credits' || r.act === 'title' || r.act === 'badend') { console.log('到达' + ({ credits: '片尾', title: '标题', badend: '坏结局画面' })[r.act]); break; }
    if (r.act === 'explore_stuck' || r.act === 'game_missing_evidence') { stuckInfo = r; console.log('卡住：' + JSON.stringify(r)); break; }
    if (shots && (r.act.indexOf('game') === 0 && stats.games % 25 === 1 || r.act === 'explore')) {
      fs.mkdirSync(shots, { recursive: true });
      var cv = win.document.getElementById('screen');
      if (cv) fs.writeFileSync(path.join(shots, String(++shotN).padStart(4, '0') + '_' + r.act + '.png'), (cv.__nc || NC.createCanvas(1, 1)).toBuffer('image/png'));
    }
    if (r.sig === lastSig) { stuck++; await sleep(20); } else { stuck = 0; lastSig = r.sig; }
    if (stuck > 400) { stuckInfo = r; console.log('卡住了：' + JSON.stringify(r)); break; }
    await sleep(r.act === 'say' ? 2 : 6);
  }
  var secs = ((Date.now() - t0) / 1000).toFixed(1);
  console.log('步数 ' + steps + '，对白 ' + stats.lines + '，小游戏操作 ' + stats.games + '，调查点 ' + stats.spots + '，选项 ' + stats.choices + '，自由时间 ' + stats.ft + '，用时 ' + secs + 's，经过 ' + seen.join(' → '));
  var S = win.DM.State.s;
  if (S) console.log('羁绊 ' + JSON.stringify(S.bonds) + '，证据 ' + S.ev.length + ' 件');
  var uniq = errors.filter(function (e, i, a) { return a.indexOf(e) === i; });
  console.log(uniq.length ? '错误/警告 ' + uniq.length + ' 条：\n  ' + uniq.slice(0, 30).join('\n  ') : '没有错误');
  process.exit(uniq.some(function (e) { return /error|Error/.test(e); }) || stuckInfo ? 1 : 0);
})();
