#!/usr/bin/env node
/* 剧情逻辑模拟（不需要浏览器）：按引擎规则执行全部章节，检查能否从序章一路走到结局。
 *   node tools/simulate.js [起始章节] [--be 片段] [--ft 角色,角色] [--drop 证据,...] [--bond 角色=数字,...] [--quiet] [--trace]
 * 默认避开坏结局选项（目标标签含 _be_）；--be xxx 选择目标标签含 xxx 的选项。
 * 搜查：依次点击每个地点的所有调查点与人物，直到满足 done.need（最多 4 轮）。小游戏视为一次解开，
 * 但会检查「出示证据」的答案证据此时是否已经拿到、证言交锋的弹药是否都拿到（没拿到 = 不公平 / 卡死）。
 * --only：只跑起始章节，遇到 @chapterend 即停。
 * --all-endings：依次跑正常路线、每个坏结局、无羁绊路线，汇总结局可达性。
 */
'use strict';
var fs = require('fs'), path = require('path');
var ROOT = path.resolve(__dirname, '..');
var args = process.argv.slice(2);
function opt(n) { var i = args.indexOf('--' + n); return i >= 0 ? args[i + 1] : null; }
var flagArg = function (n) { return args.indexOf('--' + n) >= 0; };

globalThis.window = undefined;
var DM = globalThis.DM = {};
['js/data/game.js', 'js/data/characters.js', 'js/data/locations.js', 'js/data/endings.js', 'js/engine/parser.js'].forEach(function (f) { require(path.join(ROOT, f)); });
var chapters = {}, ft = null;
DM.registerChapter = function (c) { chapters[c.id] = c; };
DM.registerFreetime = function (f) { ft = f; };
var chDir = path.join(ROOT, 'js/data/chapters');
fs.readdirSync(chDir).filter(function (f) { return /\.js$/.test(f); }).forEach(function (f) { try { require(path.join(chDir, f)); } catch (e) { console.log('\x1b[33m载入失败（跳过）\x1b[0m ' + f + '：' + e.message); } });
require(path.join(ROOT, 'js/data/freetime.js'));
var progs = {};
Object.keys(chapters).forEach(function (id) { var p = DM.parseScript(chapters[id].script || '', id); if (p.errors.length) console.log('解析错误', id, p.errors); progs[id] = p; });
var ftp = ft ? DM.parseScript(ft.script || '', 'ft') : { ops: [], labels: {} };
var ORDER = DM.GAME.chapters;

function findEv(id) { for (var c in chapters) if (chapters[c].evidence && chapters[c].evidence[id]) return chapters[c].evidence[id]; return null; }

function run(cfg) {
  var S = { chapter: cfg.start, flags: {}, ev: {}, bonds: {}, ft: {}, endings: [] };
  // 从中间章节开始时，视为前面各章的证据都已持有（--no-carry 关闭）
  if (!cfg.noCarry) { var k0 = ORDER.indexOf(cfg.start); for (var i0 = 0; i0 < k0; i0++) { var pc = chapters[ORDER[i0]]; if (pc && pc.evidence) Object.keys(pc.evidence).forEach(function (e) { S.ev[e] = 1; }); } }
  (cfg.bond || []).forEach(function (b) { var kv = b.split('='); S.bonds[kv[0]] = +kv[1]; });
  var errors = [], warns = [], log = [], stats = {}, choicesMade = [];
  function st() { return stats[S.chapter] || (stats[S.chapter] = { lines: 0, chars: 0, games: 0, spots: 0, ft: 0 }); }
  function E(m) { errors.push('[' + S.chapter + '] ' + m); }
  function W(m) { warns.push('[' + S.chapter + '] ' + m); }
  function has(id) { return !!S.ev[id]; }
  function cond(c) {
    var neg = false; c = c.trim(); if (c[0] === '!') { neg = true; c = c.slice(1); }
    var r, m;
    if (c.indexOf('has:') === 0) r = has(c.slice(4));
    else if (c.indexOf('ending:') === 0) r = false;
    else if ((m = /^bond:([a-z_0-9]+)>=(\d+)$/.exec(c))) r = (S.bonds[m[1]] || 0) >= +m[2];
    else if ((m = /^([a-zA-Z0-9_]+)>=(\d+)$/.exec(c))) r = (+S.flags[m[1]] || 0) >= +m[2];
    else r = !!S.flags[c];
    return neg ? !r : r;
  }
  var steps = 0;
  // 执行 prog 中从 label 开始的段落；mode: 'main' | 'sub'（调查点/自由时间，遇 @return 返回）
  // 返回 {end:'return'|'ending'|'end'|'chapterend'|'explore'|..., ...}
  function exec(prog, ip, mode) {
    var P = prog === 'ft' ? ftp : progs[prog];
    var def = prog === 'ft' ? null : chapters[prog];
    while (true) {
      if (++steps > 400000) { E('步数过多，疑似死循环'); return { end: 'abort' }; }
      var op = P.ops[ip];
      if (!op) { E('程序在 ' + prog + ' 末尾意外结束'); return { end: 'abort' }; }
      ip++;
      if (op.op === 'say' || op.op === 'narr' || op.op === 'think') { st().lines++; st().chars += (op.text || '').length; if (cfg.trace && op.op === 'say') log.push(op.who + ': ' + op.text); continue; }
      var a = op.args || [];
      switch (op.cmd) {
        case 'bg': if (!DM.LOCS[a[0]]) E('未知背景 ' + a[0]); else if (a[1] && (!DM.BG_VARIANTS[a[0]] || DM.BG_VARIANTS[a[0]].indexOf(a[1]) < 0)) W('未登记的背景变体 ' + a[0] + ':' + a[1]); break;
        case 'goto': if (P.labels[a[0]] === undefined) { E('@goto 找不到 ' + a[0]); return { end: 'abort' }; } ip = P.labels[a[0]]; break;
        case 'if': if (cond(op.cond)) { if (P.labels[op.target] === undefined) { E('@if 找不到 ' + op.target); return { end: 'abort' }; } ip = P.labels[op.target]; } break;
        case 'choice': {
          var tg = op.options.map(function (o) { return o.target; }), k = -1;
          if (cfg.be) k = tg.findIndex(function (t) { return t.indexOf(cfg.be) >= 0; });
          if (k < 0) k = tg.findIndex(function (t) { return t.indexOf('_be_') < 0 && !/_be$/.test(t); });
          if (k < 0) k = 0;
          choicesMade.push(S.chapter + ':' + tg[k]);
          if (P.labels[tg[k]] === undefined) { E('选项目标不存在 ' + tg[k]); return { end: 'abort' }; }
          ip = P.labels[tg[k]]; break;
        }
        case 'set': S.flags[a[0]] = a.length > 1 ? (isNaN(+a[1]) ? a[1] : +a[1]) : true; break;
        case 'inc': S.flags[a[0]] = (+S.flags[a[0]] || 0) + (a[1] ? +a[1] : 1); break;
        case 'get': if (!findEv(a[0])) E('未知证据 ' + a[0]); if ((cfg.drop || []).indexOf(a[0]) < 0) S.ev[a[0]] = 1; break;
        case 'bond': S.bonds[a[0]] = (S.bonds[a[0]] || 0) + 1; break;
        case 'return': if (mode === 'sub') return { end: 'return' }; E('主线中出现 @return（行 ' + op.line + '）'); break;
        case 'explore': {
          var xd = def.explore[a[0]];
          if (!xd) { E('未定义探索 ' + a[0]); return { end: 'abort' }; }
          var r = explore(prog, a[0], xd);
          if (r.end !== 'done') return r;
          if (P.labels[xd.done.run] === undefined) { E('done.run 找不到 ' + xd.done.run); return { end: 'abort' }; }
          ip = P.labels[xd.done.run]; break;
        }
        case 'freetime': {
          var n = +a[0] || 1;
          for (var i = 0; i < n; i++) { var r2 = freetime(); if (r2 === 'none') break; if (r2 && r2.end && r2.end !== 'return') return r2; }
          break;
        }
        case 'game': {
          var g = def.games[a[0]];
          if (!g) { E('未定义游戏 ' + a[0]); break; }
          st().games++;
          if (g.type === 'present' && !has(g.answer)) E('出示证据 ' + a[0] + ' 的答案 ' + g.answer + ' 此时还没拿到');
          if (g.type === 'debate') { if (!has(g.answer.ammo)) E('证言交锋 ' + a[0] + ' 的正解证据 ' + g.answer.ammo + ' 此时还没拿到'); g.ammo.forEach(function (x) { if (!has(x)) W('证言交锋 ' + a[0] + ' 的弹药 ' + x + ' 此时还没拿到'); }); }
          break;
        }
        case 'checkpoint': break;
        case 'ending': S.endings.push(a[0]); if (!DM.ENDINGS[a[0]]) E('未知结局 ' + a[0]); return { end: 'ending', id: a[0] };
        case 'end': return { end: 'end' };
        case 'chapterend': {
          if (mode === 'sub') { E('调查点/自由时间里出现 @chapterend'); }
          var nx = def.next;
          if (!nx) return { end: 'end' };
          if (cfg.only) return { end: 'chapterend', id: nx };
          if (!progs[nx]) { W('下一章 ' + nx + ' 还不存在，模拟到此为止'); return { end: 'missing', id: nx }; }
          S.chapter = nx; prog = nx; P = progs[nx]; def = chapters[nx];
          ip = P.labels[def.start]; if (ip === undefined) { E(nx + ' 的入口标签不存在'); return { end: 'abort' }; }
          break;
        }
        default: break;
      }
    }
  }
  function sub(prog, label) {
    var P = progs[prog];
    if (P.labels[label] === undefined) { E('调查点标签不存在 ' + label); return { end: 'abort' }; }
    return exec(prog, P.labels[label], 'sub');
  }
  function needMet(need) { return (need || []).every(function (n) { return n.indexOf('flag:') === 0 ? !!S.flags[n.slice(5)] : has(n); }); }
  function explore(prog, id, xd) {
    for (var round = 0; round < 4; round++) {
      var places = xd.places || [];
      for (var i = 0; i < places.length; i++) {
        var pl = places[i];
        if (!(xd.custom && xd.custom[pl]) && !DM.LOCS[pl]) E('探索 ' + id + ' 的场所不存在 ' + pl);
        var list = ((xd.spots || {})[pl] || []).concat((xd.people || {})[pl] || []);
        for (var j = 0; j < list.length; j++) {
          var sp = list[j];
          if (sp.anchor) { var locId = xd.custom && xd.custom[pl] ? xd.custom[pl].bg : pl; var L = DM.LOCS[locId]; if (L && !L.anchors[sp.anchor]) E('探索 ' + id + ' 场所 ' + pl + ' 没有锚点 ' + sp.anchor); }
          if (cfg.skipOpt && cfg.skipOpt.length) {
            var P = progs[prog], k = P.labels[sp.run], bad = false;
            for (var q = k; q < Math.min(P.ops.length, k + 80); q++) { if (P.ops[q].cmd === 'return') break; if (P.ops[q].cmd === 'get' && cfg.skipOpt.indexOf(P.ops[q].args[0]) >= 0) bad = true; }
            if (bad) continue;
          }
          st().spots++;
          var r = sub(prog, sp.run);
          if (r.end !== 'return') return r;
        }
      }
      if (!xd.done) { E('探索 ' + id + ' 没有 done'); return { end: 'abort' }; }
      if (needMet(xd.done.need)) return { end: 'done' };
    }
    E('探索 ' + id + ' 卡住：缺少 ' + JSON.stringify((xd.done.need || []).filter(function (n) { return n.indexOf('flag:') === 0 ? !S.flags[n.slice(5)] : !has(n); })));
    return { end: 'abort' };
  }
  function freetime() {
    if (!ft || !ft.events) return 'none';
    var cur = ORDER.indexOf(S.chapter), avail = [];
    Object.keys(ft.events).forEach(function (c) {
      var list = ft.events[c];
      for (var idx = S.ft[c] || 0; idx < list.length; idx++) {
        var ev = list[idx];
        if (ev.chapters.indexOf(S.chapter) >= 0) { avail.push({ c: c, ev: ev, idx: idx }); break; }
        var latest = Math.max.apply(null, ev.chapters.map(function (x) { return ORDER.indexOf(x); }));
        if (latest >= cur) break;
      }
    });
    if (!avail.length) return 'none';
    var pick = avail[0];
    (cfg.ft || []).some(function (c) { var f = avail.find(function (x) { return x.c === c; }); if (f) { pick = f; return true; } return false; });
    S.ft[pick.c] = pick.idx + 1;
    st().ft++;
    if (ftp.labels[pick.ev.label] === undefined) { E('自由时间标签不存在 ' + pick.ev.label); return { end: 'abort' }; }
    var r = exec('ft', ftp.labels[pick.ev.label], 'sub');
    if (cfg.trace) log.push('[自由时间] ' + pick.ev.label);
    return r;
  }
  var start = chapters[cfg.start];
  if (!start) { console.log('没有章节 ' + cfg.start); process.exit(1); }
  var res = exec(cfg.start, progs[cfg.start].labels[start.start], 'main');
  return { res: res, errors: errors, warns: warns, stats: stats, endings: S.endings, choices: choicesMade, bonds: S.bonds, log: log, ev: Object.keys(S.ev) };
}

function report(name, out, quiet) {
  console.log('\n=== ' + name + ' ===  结果：' + out.res.end + (out.res.id ? ' ' + out.res.id : ''));
  if (!quiet) {
    Object.keys(out.stats).forEach(function (c) { var s = out.stats[c]; console.log('  ' + c + '：对白 ' + s.lines + ' 句 / ' + s.chars + ' 字，小游戏 ' + s.games + '，调查点 ' + s.spots + '，自由时间 ' + s.ft); });
    console.log('  选择：' + out.choices.join(' , '));
    console.log('  羁绊：' + JSON.stringify(out.bonds));
  }
  out.errors.forEach(function (e) { console.log('  \x1b[31mERROR\x1b[0m ' + e); });
  var uniqW = out.warns.filter(function (w, i, a) { return a.indexOf(w) === i; });
  uniqW.slice(0, 30).forEach(function (w) { console.log('  \x1b[33mwarn\x1b[0m  ' + w); });
  return out.errors.length;
}

var startCh = args.find(function (a, i) { return !/^--/.test(a) && !/^--/.test(args[i - 1] || ''); }) || ORDER[0];
var base = { start: startCh, ft: (opt('ft') || '').split(',').filter(Boolean), drop: (opt('drop') || '').split(',').filter(Boolean), bond: (opt('bond') || '').split(',').filter(Boolean), skipOpt: (opt('skip-optional') || '').split(',').filter(Boolean), trace: flagArg('trace'), only: flagArg('only'), noCarry: flagArg('no-carry') };
var nErr = 0;
if (flagArg('all-endings')) {
  var runs = [['正常路线（偏好 ' + (base.ft.join(',') || '默认') + '）', {}]];
  Object.keys(DM.ENDINGS).filter(function (k) { return DM.ENDINGS[k].type === 'BE'; }).forEach(function (k) {
    var frag = k.replace(/^be_/, '') + '_be';
    var hasLabel = Object.keys(progs).some(function (c) { return progs[c].ops.some(function (o) { return o.cmd === 'choice' && o.options.some(function (x) { return x.target.indexOf(frag) >= 0; }); }); });
    if (hasLabel) runs.push(['坏结局 ' + k, { be: frag }]);
  });
  // 本作：终章坏结局由缺证据触发；好结局（非真结局）由羁绊不足/缺卡片触发
  runs.push(['终章缺复制带 → be_ch5', { drop: base.drop.concat(['ch5_vhs_copy']), ft: ['rin', 'sayo'] }]);
  runs.push(['羁绊偏向别人 → he_ch5', { ft: ['kiryu', 'aoi', 'tsuji', 'osawa', 'hamada'] }]);
  runs.push(['缺卡片 → he_ch5', { drop: base.drop.concat(['ch5_card']), ft: ['rin', 'sayo'] }]);
  runs.push(['专选铃与小夜 → te_ch5', { ft: ['rin', 'sayo'] }]);
  var reached = {};
  runs.forEach(function (r) {
    var cfg = Object.assign({}, base, r[1]);
    var o = run(cfg); nErr += report(r[0], o, flagArg('quiet'));
    o.endings.forEach(function (e) { reached[e] = 1; });
  });
  var extra = opt('extra');
  console.log('\n结局可达：' + Object.keys(DM.ENDINGS).map(function (k) { return k + (reached[k] ? ' ✓' : ' ✗'); }).join('  '));
} else {
  var o = run(Object.assign({}, base, { be: opt('be') }));
  nErr += report(startCh + ' 起', o, flagArg('quiet'));
  console.log('  结局：' + (o.endings.join(',') || '无'));
  if (base.trace) console.log(o.log.join('\n'));
}
process.exit(nErr ? 1 : 0);
