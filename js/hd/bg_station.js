/* DARK MOOD Ⅲ 站舍室内 HD 背景（DM.HDBG）
 * ------------------------------------------------------------------
 * waiting_room(+monitor) stationmaster dining(+party) patisserie office corridor guest_room kiosk train_int
 * 设计坐标 1920x1080；锚点 = locations.js × 4。2005 年 12 月，北海道东部，即将废线的雾笛站（昭和初年木造洋风站舍改成的酒店）。
 * 光照流程：反照率 → AO/接触阴影 → 低分辨率光照贴图 multiply → 自发光（灯、炉火、雪光、屏幕、彩灯、浮尘）。
 * 规则：ES5；不用 ctx.filter / Path2D / roundRect；shadowBlur 只经 K.shadow；确定性随机（K.rng）。
 */
(function (root) {
  'use strict';
  var DM = root.DM = root.DM || {};
  var K = DM.HK;
  if (!K || !DM.HDBG) return;
  var W = K.DW, H = K.DH, PI = Math.PI, TAU = PI * 2;
  var KX = 0;                          // 当前场景主光的水平方向（-1 左 … 1 右）

  /* ================================================================
   * 基础工具
   * ================================================================ */
  function setKey(kx) { KX = kx; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function M(q, a, b, c) { return K.byModel(q, a, b, c); }
  function fillP(g, pts, st) { K.poly(g, pts); g.fillStyle = st; g.fill(); }
  function rect(g, x, y, w, h, st) { g.fillStyle = st; g.fillRect(x, y, w, h); }
  function hi(a) { return 'rgba(255,238,214,' + a + ')'; }
  function lo(a) { return 'rgba(0,0,0,' + a + ')'; }
  function circle(g, x, y, r, st) { g.beginPath(); g.arc(x, y, r, 0, TAU); g.fillStyle = st; g.fill(); }
  function ell(g, x, y, rx, ry, st) { K.ellipse(g, x, y, rx, ry); g.fillStyle = st; g.fill(); }
  function stroke(g, w, st) { g.lineWidth = w; g.strokeStyle = st; g.stroke(); }
  function seg(g, x0, y0, x1, y1, w, st) { g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); stroke(g, w, st); }
  function cylGrad(g, x, w, col, o) {
    o = o || {};
    var h = KX <= 0 ? 0.3 : 0.7;
    return K.lin(g, x, 0, x + w, 0, [
      [0, K.shade(col, -0.55)], [Math.max(0.05, h - 0.22), K.shade(col, -0.05)],
      [h, K.shade(col, o.spec || 0.28)], [Math.min(0.95, h + 0.2), col], [1, K.shade(col, -0.6)]]);
  }
  function cyl(g, x, y, w, h, col, o) { g.fillStyle = cylGrad(g, x, w, col, o); g.fillRect(x, y, w, h); }
  function metalGrad(g, x0, y0, x1, y1, base) {
    return K.lin(g, x0, y0, x1, y1, [[0, K.shade(base, -0.6)], [0.3, K.shade(base, -0.1)], [0.45, K.shade(base, 0.45)],
      [0.55, K.shade(base, 0.1)], [0.8, K.shade(base, -0.35)], [1, K.shade(base, -0.65)]]);
  }
  // 纹理填充当前路径（可非等比缩放）；tex=0 时回退纯色
  function texFill(g, q, fallback, t, ox, oy, sx, sy, alpha) {
    if (!t || q.tex <= 0) { if (alpha !== undefined) { g.save(); g.globalAlpha *= alpha; } g.fillStyle = fallback; g.fill(); if (alpha !== undefined) g.restore(); return; }
    var size = K.tileSize(q, t[2]), tile = K.tex(t[0], t[1], size);
    var pat = g.createPattern(tile, 'repeat');
    g.save(); if (alpha !== undefined) g.globalAlpha *= alpha;
    g.translate(ox || 0, oy || 0); var m = t[2] / tile.width; g.scale(m * (sx || 1), m * (sy || 1));
    g.fillStyle = pat; g.fill(); g.restore();
  }
  function bevel(g, x, y, w, h, b, ha, la) {
    ha = ha === undefined ? 0.16 : ha; la = la === undefined ? 0.38 : la;
    fillP(g, [x, y, x + w, y, x + w - b, y + b, x + b, y + b], hi(ha));
    fillP(g, [x, y + h, x + b, y + h - b, x + w - b, y + h - b, x + w, y + h], lo(la));
    var L = KX <= 0, l1 = L ? hi(ha * 0.7) : lo(la * 0.6), r1 = L ? lo(la * 0.7) : hi(ha * 0.6);
    fillP(g, [x, y, x + b, y + b, x + b, y + h - b, x, y + h], l1);
    fillP(g, [x + w, y, x + w, y + h, x + w - b, y + h - b, x + w - b, y + b], r1);
  }
  function groove(g, x, y, w, h, b, a) {
    a = a === undefined ? 0.4 : a;
    fillP(g, [x, y, x + w, y, x + w - b, y + b, x + b, y + b], lo(a));
    fillP(g, [x, y + h, x + b, y + h - b, x + w - b, y + h - b, x + w, y + h], hi(a * 0.35));
    fillP(g, [x, y, x + b, y + b, x + b, y + h - b, x, y + h], KX <= 0 ? lo(a * 0.8) : hi(a * 0.3));
    fillP(g, [x + w, y, x + w, y + h, x + w - b, y + h - b, x + w - b, y + b], KX <= 0 ? hi(a * 0.3) : lo(a * 0.8));
  }
  // 多层叠加的柔和矩形阴影（不用 shadowBlur）
  function softRect(g, x, y, w, h, r, a, col) {
    col = col || '#000';
    for (var i = 0; i < 4; i++) {
      var e = r * (1 - i / 4);
      K.rr(g, x - e, y - e, w + e * 2, h + e * 2, e + 2);
      g.fillStyle = K.rgba(col, a / 4); g.fill();
    }
  }
  // 灯光 meta
  function LT(x, y, r, color, i, flicker, kind) { return { x: x, y: y, r: r, color: color, i: i, flicker: flicker || 0, kind: kind }; }

  /* ---------------- 单点透视房间 ---------------- */
  // 后墙铺满画面；vx,vy 消失点；base 后墙墙脚 y；f 相机到后墙的距离（设计像素）
  function Room(vx, vy, base, f) {
    var R = { vx: vx, vy: vy, base: base, f: f || 1500 };
    R.dB = (H - vy) / (base - vy);
    R.p = function (x, y, k) { return [vx + (x - vx) * k, vy + (y - vy) * k]; };
    R.px = function (x, k) { return vx + (x - vx) * k; };
    R.py = function (y, k) { return vy + (y - vy) * k; };
    R.dAt = function (y) { return (y - vy) / (base - vy); };
    R.yAt = function (d) { return vy + (base - vy) * d; };
    R.fp = function (X, d) { return [vx + (X - vx) * d, vy + (base - vy) * d]; };
    return R;
  }
  function floorQuad(R, X0, X1, d0, d1) {
    var a = R.fp(X0, d0), b = R.fp(X1, d0), c = R.fp(X1, d1), e = R.fp(X0, d1);
    return [a[0], a[1], b[0], b[1], c[0], c[1], e[0], e[1]];
  }
  // 屏幕 x 与地面深度 d → 后墙坐标 X
  function Xat(R, x, d) { return R.vx + (x - R.vx) / d; }
  // 透视长方体：正面 (x,y,w,h)，背面缩放 k（<1 表示背面更远）
  function boxGeo(R, x, y, w, h, k) {
    var p = R.p, tl = p(x, y, k), tr = p(x + w, y, k), bl = p(x, y + h, k), br = p(x + w, y + h, k);
    return {
      x: x, y: y, w: w, h: h, k: k, tl: tl, tr: tr, bl: bl, br: br,
      top: y > R.vy ? [x, y, x + w, y, tr[0], tr[1], tl[0], tl[1]] : null,
      bottom: y + h < R.vy ? [x, y + h, x + w, y + h, br[0], br[1], bl[0], bl[1]] : null,
      left: x > R.vx ? [x, y, tl[0], tl[1], bl[0], bl[1], x, y + h] : null,
      right: x + w < R.vx ? [x + w, y, x + w, y + h, br[0], br[1], tr[0], tr[1]] : null
    };
  }
  function box(g, q, R, x, y, w, h, k, o) {
    o = o || {};
    var b = boxGeo(R, x, y, w, h, k), col = o.col || '#4a2c1a';
    var sideL = KX < 0 ? 0.06 : -0.3, sideR = KX < 0 ? -0.32 : 0.04;
    if (b.left && o.sides !== false) { K.poly(g, b.left); texFill(g, q, o.sideCol || col, o.t); fillP(g, b.left, sideL >= 0 ? hi(sideL) : lo(-sideL)); }
    if (b.right && o.sides !== false) { K.poly(g, b.right); texFill(g, q, o.sideCol || col, o.t); fillP(g, b.right, sideR >= 0 ? hi(sideR) : lo(-sideR)); }
    if (b.bottom && o.bottomFace !== false) fillP(g, b.bottom, K.shade(col, -0.6));
    if (b.top && o.topFace !== false) {
      K.poly(g, b.top); texFill(g, q, o.topCol || K.shade(col, 0.1), o.tt || o.t);
      K.poly(g, b.top); g.fillStyle = K.lin(g, 0, b.tl[1], 0, y, [hi(0.02), hi(o.topHi === undefined ? 0.14 : o.topHi)]); g.fill();
    }
    if (o.front !== false) {
      K.rr(g, x, y, w, h, 0); texFill(g, q, col, o.t);
      g.fillStyle = K.lin(g, 0, y, 0, y + h, [hi(0.05), lo(o.frontLo === undefined ? 0.22 : o.frontLo)]); g.fillRect(x, y, w, h);
    }
    if (o.edge !== false && q.light >= 1 && b.top) { g.fillStyle = hi(0.22); g.fillRect(x, y, w, Math.max(1.2, h * 0.01)); }
    return b;
  }
  // 透视木地板（逐板仿射纹理映射）
  function plankFloor(g, q, R, o) {
    o = o || {};
    var vx = R.vx, base = R.base, dB = R.dB, pw = o.pw || 70, rnd = K.rng(o.seed || 7);
    var far = o.far || '#2c1a0e', near = o.near || '#5a3a20', t = o.t || TX.floor;
    K.poly(g, [0, base, W, base, W, H, 0, H]);
    g.fillStyle = K.lin(g, 0, base, 0, H, [far, near]); g.fill();
    var pat = null, N = 0;
    if (q.tex > 0) { N = K.tileSize(q, t[2]); pat = g.createPattern(K.tex(t[0], t[1], N), 'repeat'); }
    var Lz = (o.len || 7) * pw / R.f, zF = 1 / dB;
    for (var X = -pw * 8; X < W + pw * 8; X += pw) {
      var a0 = X, a1 = X + pw, f0 = vx + (a0 - vx) * dB, f1 = vx + (a1 - vx) * dB;
      if (f1 < -50) continue;
      if (f0 > W + 50) continue;
      var pts = [a0, base, a1, base, f1, H, f0, H];
      if (pat) {
        g.save(); K.poly(g, pts); g.clip();
        var wf = f1 - f0, bx = f0 - a0, by = H - base, rep = 2 + rnd() * 1.5;
        g.globalAlpha = o.ta || 0.95;
        g.transform(wf / N, 0, bx / (N * rep), by / (N * rep), a0, base);
        g.fillStyle = pat; g.fillRect(0, -N, N, N * (rep + 2));
        g.restore();
      }
      var tone = rnd.range(-1, 1);
      fillP(g, pts, tone > 0 ? hi(tone * 0.05) : lo(-tone * 0.16));
      if (q.model >= 1) {
        var z = 1 - rnd() * Lz;
        while (z > zF) {
          var d = 1 / z, y = R.yAt(d), xa = vx + (a0 - vx) * d, xb = vx + (a1 - vx) * d;
          rect(g, xa, y - 0.8 * d, xb - xa, 1.4 * d, lo(0.5));
          z -= Lz * (0.8 + rnd() * 0.4);
        }
      }
    }
    for (var X2 = -pw * 8; X2 < W + pw * 8; X2 += pw) {
      var fx = vx + (X2 - vx) * dB;
      if (fx < -60 || fx > W + 60) { if (X2 < 0 || X2 > W) continue; }
      fillP(g, [X2 - 0.7, base, X2 + 0.7, base, fx + 0.7 * dB, H, fx - 0.7 * dB, H], lo(0.55));
    }
    K.poly(g, [0, base, W, base, W, H, 0, H]);
    g.fillStyle = K.lin(g, 0, base, 0, H, [[0, lo(0.42)], [0.25, lo(0.12)], [1, lo(0)]]); g.fill();
  }
  // 透视方砖地面
  function tileFloor(g, q, R, o) {
    o = o || {};
    var vx = R.vx, base = R.base, dB = R.dB, ts = o.tile || 110, rnd = K.rng(o.seed || 9);
    var zF = 1 / dB, dz = ts / R.f;
    K.poly(g, [0, base, W, base, W, H, 0, H]); g.fillStyle = o.mortar || '#141018'; g.fill();
    var gap = o.gap === undefined ? 2.2 : o.gap, rows = [], z = 1;
    while (z > zF - dz) { rows.push(z); z -= dz; }
    for (var r = 0; r < rows.length; r++) {
      var dA = 1 / rows[r], dBn = rows[r] - dz > 0.05 ? 1 / (rows[r] - dz) : dB * 2;
      var yA = R.yAt(dA), yB = R.yAt(dBn);
      if (yA > H) break;
      for (var X = -ts * 8; X < W + ts * 8; X += ts) {
        var ga = gap * dA * 0.5, gb = gap * dBn * 0.5;
        var x0a = vx + (X - vx) * dA, x1a = vx + (X + ts - vx) * dA, x0b = vx + (X - vx) * dBn, x1b = vx + (X + ts - vx) * dBn;
        if (Math.max(x1a, x1b) < 0 || Math.min(x0a, x0b) > W) continue;
        var pts = [x0a + ga, yA + ga, x1a - ga, yA + ga, x1b - gb, yB - gb, x0b + gb, yB - gb];
        var ci = (Math.round(X / ts) + r) & 1, col = o.cols ? o.cols[ci] : o.col, tv = rnd.range(-1, 1);
        K.poly(g, pts); texFill(g, q, col, o.ts ? o.ts[ci] : o.t, x0a * 0.37, yA * 0.53);
        fillP(g, pts, tv > 0 ? hi(tv * (o.vr || 0.05)) : lo(-tv * (o.vr || 0.05) * 2.4));
        if (q.model >= 1) fillP(g, [x0a + ga, yA + ga, x1a - ga, yA + ga, x1a - ga - 2 * dA, yA + ga + 2.5 * dA, x0a + ga + 2 * dA, yA + ga + 2.5 * dA], hi(0.07));
      }
    }
    K.poly(g, [0, base, W, base, W, H, 0, H]);
    g.fillStyle = K.lin(g, 0, base, 0, H, [[0, lo(0.45)], [0.3, lo(0.1)], [1, lo(0)]]); g.fill();
  }
  // 低分辨率光照贴图 → multiply。项：{x,y,r,ry,c,i,fall,q} 椭圆；{pts,c,i,fx0..,q} 多边形；{lin:[..],stops,q} 整屏渐变；{dark:fn,a} 压暗
  function lightMap(g, q, amb, list) {
    var f = q.light >= 2 ? 0.25 : q.light === 1 ? 0.2 : 0.125;
    var lw = Math.max(32, Math.round(W * q.s * f)), lh = Math.max(18, Math.round(H * q.s * f));
    var c = K.canvas(lw, lh), x = c.getContext('2d');
    x.setTransform(lw / W, 0, 0, lh / H, 0, 0);
    x.fillStyle = K.mix(amb, '#ffffff', 0.07); x.fillRect(0, 0, W, H);
    x.globalCompositeOperation = 'lighter';
    for (var i = 0; i < list.length; i++) {
      var L = list[i];
      if ((L.q || 0) > q.light) continue;
      if (L.dark) { x.save(); x.globalCompositeOperation = 'source-over'; x.fillStyle = 'rgba(0,0,0,' + L.a + ')'; L.dark(x); x.fill(); x.restore(); continue; }
      if (L.lin) { x.fillStyle = K.lin(x, L.lin[0], L.lin[1], L.lin[2], L.lin[3], L.stops); x.fillRect(0, 0, W, H); continue; }
      if (L.pts) { K.poly(x, L.pts); x.fillStyle = K.lin(x, L.fx0, L.fy0, L.fx1, L.fy1, [[0, K.rgba(L.c, L.i)], [1, K.rgba(L.c, 0)]]); x.fill(); continue; }
      x.save(); x.translate(L.x, L.y); x.scale(1, (L.ry || L.r) / L.r);
      var a = L.i, fall = L.fall || 0.4;
      x.fillStyle = K.rad(x, 0, 0, 0, L.r, [[0, K.rgba(L.c, a)], [fall, K.rgba(L.c, a * 0.45)], [1, K.rgba(L.c, 0)]]);
      x.fillRect(-L.r, -L.r, L.r * 2, L.r * 2); x.restore();
    }
    g.save(); g.globalCompositeOperation = 'multiply'; g.drawImage(c, 0, 0, W, H); g.restore();
  }
  function shaft(g, q, pts, c, a, x0, y0, x1, y1) { if (q.light >= 2) K.shaft(g, pts, c, a, x0, y0, x1, y1); }
  function finish(g, q, o) {
    o = o || {};
    if (o.vOnly) {
      g.fillStyle = K.lin(g, 0, 0, 0, H, [[0, lo(o.vig * 0.9)], [0.25, lo(0)], [0.75, lo(0)], [1, lo(o.vig * 0.8)]]); g.fillRect(0, 0, W, H);
    } else K.vignette(g, W, H, o.vig === undefined ? 0.5 : o.vig, o.inner || 0.42);
    if (q.tex >= 2 && o.grain !== false) {
      g.save(); g.globalCompositeOperation = 'overlay'; g.beginPath(); g.rect(0, 0, W, H);
      texFill(g, q, '#808080', TX.grain, 0, 0, 1, 1, 0.06); g.restore();
    }
  }
  function floorSheen(g, q, R, x, w, c, a, y1) {
    if (q.light < 2) return;
    g.save(); g.globalCompositeOperation = 'lighter';
    var y0 = R.base + 2, yy = y1 || H, xa = R.vx + (x - R.vx) * ((yy - R.vy) / (R.base - R.vy));
    K.poly(g, [x - w / 2, y0, x + w / 2, y0, xa + w * 0.9, yy, xa - w * 0.9, yy]);
    g.fillStyle = K.lin(g, 0, y0, 0, yy, [[0, K.rgba(c, a)], [0.5, K.rgba(c, a * 0.35)], [1, K.rgba(c, 0)]]); g.fill();
    g.restore();
  }
  function glowRect(g, x, y, w, h, c, a) {
    g.save(); g.globalCompositeOperation = 'lighter'; g.fillStyle = K.rgba(c, a); g.fillRect(x, y, w, h); g.restore();
  }
  function steam(g, q, x, y, h, a, seed) {
    if (q.light < 1) return;
    var r = K.rng(seed || 5);
    g.save(); g.globalCompositeOperation = 'lighter'; g.lineCap = 'round';
    for (var i = 0; i < 3; i++) {
      g.strokeStyle = 'rgba(235,235,240,' + (a * (1 - i * 0.25)) + ')'; g.lineWidth = 5 + i * 3;
      g.beginPath(); g.moveTo(x, y);
      var px = x, py = y;
      for (var k = 0; k < 4; k++) { var nx = px + r.range(-14, 14), ny = py - h / 4; g.quadraticCurveTo(px + r.range(-18, 18), py - h / 8, nx, ny); px = nx; py = ny; }
      g.stroke();
    }
    g.restore();
  }

  /* ================================================================
   * 材质预设（参数固定以共享缓存）
   * ================================================================ */
  var TX = {
    teak:    ['wood', { c1: '#2a160a', c2: '#5c341a', gap: '#2a160a', planks: 1, dir: 'v', seed: 301, ring: 3 }, 160],
    teakH:   ['wood', { c1: '#2a160a', c2: '#5c341a', gap: '#2a160a', planks: 1, dir: 'h', seed: 302, ring: 3 }, 160],
    oak:     ['wood', { c1: '#5a3c20', c2: '#946a3e', gap: '#5a3c20', planks: 1, dir: 'v', seed: 303, ring: 2.4 }, 160],
    oakH:    ['wood', { c1: '#5a3c20', c2: '#946a3e', gap: '#5a3c20', planks: 1, dir: 'h', seed: 304, ring: 2.4 }, 160],
    wain:    ['wood', { c1: '#2e1a0c', c2: '#5a3618', gap: '#140a04', planks: 4, dir: 'v', seed: 305, ring: 2.6 }, 176],
    floor:   ['wood', { c1: '#2a180c', c2: '#5a3a20', gap: '#2a180c', planks: 1, dir: 'v', seed: 306, ring: 2.4 }, 128],
    floorH:  ['wood', { c1: '#2a180c', c2: '#5a3a20', gap: '#2a180c', planks: 1, dir: 'h', seed: 307, ring: 2.4 }, 176],
    floorL:  ['wood', { c1: '#5a3e24', c2: '#8a6640', gap: '#5a3e24', planks: 1, dir: 'v', seed: 308, ring: 2.2 }, 128],
    plaster: ['plaster', { c1: '#c4b89e', c2: '#ddd2ba', seed: 309, stain: 0.3 }, 200],
    plasterW:['plaster', { c1: '#cfcbc2', c2: '#e6e2da', seed: 310, stain: 0.2 }, 200],
    plasterG:['plaster', { c1: '#8c9488', c2: '#a6ae9e', seed: 311, stain: 0.35 }, 200],
    paperD:  ['wallpaper', { c1: '#2c3a30', c2: '#3a4c3e', line: 'rgba(200,170,100,0.18)', seed: 312 }, 160],
    paperR:  ['wallpaper', { c1: '#c8bca0', c2: '#d8ccb0', seed: 313 }, 150],
    steel:   ['metal', { c1: '#7a8088', c2: '#d4d8de', seed: 314 }, 160],
    steelV:  ['metal', { c1: '#7a8088', c2: '#d4d8de', seed: 315, dir: 'v' }, 160],
    iron:    ['metal', { c1: '#1a1a1e', c2: '#46464e', seed: 316 }, 120],
    green:   ['metal', { c1: '#3e4c44', c2: '#62746a', seed: 317 }, 160],
    marble:  ['noise', { c1: '#c8c8c4', c2: '#f4f2ee', scale: 4, oct: 5, seed: 318, contrast: 1.5 }, 200],
    linen:   ['fabric', { c1: '#d6d0c4', c2: '#f6f2ea', threads: 48, seed: 319 }, 60],
    wool:    ['fabric', { c1: '#3a1a1a', c2: '#5a2a28', threads: 40, seed: 320 }, 70],
    blueF:   ['fabric', { c1: '#16243e', c2: '#2a3e62', threads: 44, seed: 321 }, 70],
    carpet:  ['carpet', { c1: '#3a0e16', c2: '#561a24', c3: 'rgba(201,162,90,0.3)', seed: 322 }, 150],
    carpetG: ['carpet', { c1: '#1e2a22', c2: '#2c3c30', c3: 'rgba(190,160,100,0.25)', seed: 323 }, 150],
    paper:   ['paper', { c1: '#d8d0bc', c2: '#f2ecde', seed: 325 }, 120],
    cork:    ['noise', { c1: '#7a5430', c2: '#b08050', scale: 24, oct: 3, seed: 326, contrast: 1.4 }, 120],
    concrete:['noise', { c1: '#4a4a4c', c2: '#6c6c6e', scale: 7, oct: 4, seed: 327, contrast: 1.2 }, 176],
    grain:   ['noise', { c1: '#000000', c2: '#ffffff', scale: 32, oct: 2, seed: 77, contrast: 1.2 }, 96]
  };

  /* ================================================================
   * 共用物件
   * ================================================================ */
  // 室外：阴天的雪景（月台 / 调车场 / 海），o.kind: 'platform' | 'yard' | 'sea' | 'night'
  function outView(g, q, x, y, w, h, o) {
    o = o || {};
    var rnd = K.rng(o.seed || 11), hz = y + h * (o.horizon === undefined ? 0.55 : o.horizon), night = o.kind === 'night';
    g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip();
    if (night) g.fillStyle = K.lin(g, 0, y, 0, y + h, ['#0a0e1c', '#141c30', '#1c2640']);
    else g.fillStyle = K.lin(g, 0, y, 0, hz + h * 0.1, ['#7c889c', '#a6b0c0', '#cdd3dc']);
    g.fillRect(x, y, w, h);
    if (!night) for (var c = 0; c < M(q, 2, 4, 7); c++) K.blob(g, x + rnd() * w, y + rnd() * h * 0.35, w * (0.18 + rnd() * 0.3), rnd() < 0.5 ? '#6c788c' : '#d8dce4', 0.3);
    if (o.kind === 'platform') {
      // 雨棚下的月台：远处的雪、单线铁轨、对面的雪丘与电线杆
      var gy = hz;
      g.fillStyle = K.lin(g, 0, gy - h * 0.12, 0, gy, ['#c4ccd8', '#9aa6b6']);
      g.beginPath(); g.moveTo(x, gy); for (var i = 0; i <= 8; i++) g.lineTo(x + w * i / 8, gy - h * (0.04 + 0.05 * Math.sin(i * 1.7 + 2) + rnd() * 0.02)); g.lineTo(x + w, gy + 2); g.lineTo(x, gy + 2); g.closePath(); g.fill();
      for (var t = 0; t < M(q, 3, 6, 10); t++) { var tx = x + rnd() * w, th = h * (0.08 + rnd() * 0.1); fillP(g, [tx, gy - th, tx + th * 0.3, gy, tx - th * 0.3, gy], K.mix('#2c3640', '#8a96a6', 0.5 + rnd() * 0.2)); }
      for (var pI = 0; pI < 3; pI++) { var px = x + w * (0.2 + pI * 0.33); rect(g, px, gy - h * 0.3, 3, h * 0.3, '#3a3e44'); rect(g, px - 12, gy - h * 0.28, 27, 2, '#3a3e44'); }
      g.strokeStyle = 'rgba(40,44,52,0.6)'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(x, gy - h * 0.27); g.quadraticCurveTo(x + w * 0.5, gy - h * 0.22, x + w, gy - h * 0.27); g.stroke();
      // 雪面 + 铁轨
      g.fillStyle = K.lin(g, 0, gy, 0, y + h, ['#d6dce6', '#eef2f8']); g.fillRect(x, gy, w, y + h - gy);
      seg(g, x, gy + h * 0.12, x + w, gy + h * 0.1, 3, 'rgba(60,60,66,0.8)'); seg(g, x, gy + h * 0.17, x + w, gy + h * 0.15, 3, 'rgba(60,60,66,0.8)');
      // 月台边（近处，黄线）
      var py = y + h * 0.8;
      g.fillStyle = K.lin(g, 0, py, 0, y + h, ['#8a8c90', '#6a6c70']); g.fillRect(x, py, w, y + h - py);
      rect(g, x, py + 6, w, 5, '#c8a640');
      g.fillStyle = 'rgba(240,244,250,0.85)'; g.fillRect(x, py - 3, w, 6);
      // 雨棚檐（上方）
      g.fillStyle = '#3a3c42'; g.fillRect(x, y, w, h * 0.08);
      for (var cI = 0; cI < 3; cI++) rect(g, x + w * (0.15 + cI * 0.35), y, 8, py - y, '#40444c');
    } else if (o.kind === 'yard') {
      g.fillStyle = K.lin(g, 0, hz - h * 0.2, 0, hz, ['#bfc8d4', '#97a3b4']);
      g.beginPath(); g.moveTo(x, hz); for (var j = 0; j <= 10; j++) g.lineTo(x + w * j / 10, hz - h * (0.08 + 0.08 * Math.sin(j * 1.3 + 1) + rnd() * 0.03)); g.lineTo(x + w, hz + 2); g.lineTo(x, hz + 2); g.closePath(); g.fill();
      g.fillStyle = K.lin(g, 0, hz, 0, y + h, ['#d4dae4', '#f0f3f8']); g.fillRect(x, hz, w, y + h - hz);
      // 扇形车库与转车台（远景）
      var rx = x + w * 0.12, ry = hz - h * 0.02;
      fillP(g, [rx, ry, rx + w * 0.36, ry - h * 0.06, rx + w * 0.36, ry + h * 0.05, rx, ry + h * 0.08], '#4a3e38');
      fillP(g, [rx - 4, ry - 4, rx + w * 0.37, ry - h * 0.1, rx + w * 0.37, ry - h * 0.06, rx - 4, ry + 2], '#eef2f8');
      ell(g, x + w * 0.66, hz + h * 0.12, w * 0.14, h * 0.035, 'rgba(70,76,88,0.7)');
      rect(g, x + w * 0.54, hz + h * 0.115, w * 0.24, 4, '#3a3a40');
      for (var tr = 0; tr < 4; tr++) seg(g, x, hz + h * (0.2 + tr * 0.06), x + w, hz + h * (0.17 + tr * 0.07), 2, 'rgba(70,70,80,0.55)');
    } else if (o.kind === 'sea') {
      // 灰色的海 + 远处的岬角 + 近处雪覆的屋顶
      var sh = hz - h * 0.08;
      g.fillStyle = K.lin(g, 0, sh, 0, hz + h * 0.1, ['#6a7686', '#4e5a6a']); g.fillRect(x, sh, w, h);
      g.fillStyle = 'rgba(220,228,240,0.35)'; g.fillRect(x, sh, w, 2);
      for (var wv = 0; wv < M(q, 4, 10, 18); wv++) { var wx = x + rnd() * w, wy = sh + 6 + rnd() * h * 0.16; seg(g, wx, wy, wx + 10 + rnd() * 30, wy, 1.5, 'rgba(220,230,240,0.3)'); }
      fillP(g, [x + w * 0.62, sh + 1, x + w * 0.72, sh - h * 0.06, x + w * 0.86, sh - h * 0.09, x + w * 0.98, sh - h * 0.05, x + w, sh + 1], '#5a6474');
      rect(g, x + w * 0.9, sh - h * 0.16, 4, h * 0.08, '#e8ecf2');
      var ry = y + h * 0.78;
      fillP(g, [x - 4, y + h + 4, x - 4, ry, x + w * 0.4, ry - h * 0.08, x + w * 0.7, ry + h * 0.02, x + w + 4, ry - h * 0.03, x + w + 4, y + h + 4], '#e8edf4');
      fillP(g, [x - 4, ry + h * 0.1, x + w * 0.4, ry + h * 0.02, x + w * 0.4, y + h + 4, x - 4, y + h + 4], '#bcc6d4');
    } else if (night) {
      for (var st = 0; st < M(q, 6, 14, 24); st++) { var sx = x + rnd() * w, sy = y + rnd() * h; seg(g, sx, sy, sx - 10, sy + 26, 1.5, 'rgba(220,230,250,' + (0.25 + rnd() * 0.4) + ')'); }
      g.fillStyle = K.lin(g, 0, hz, 0, y + h, ['#2a3450', '#3a4664']); g.fillRect(x, hz, w, y + h - hz);
    } else {
      g.fillStyle = K.lin(g, 0, hz, 0, y + h, ['#d8dee8', '#f2f5fa']); g.fillRect(x, hz, w, y + h - hz);
    }
    g.restore();
  }
  // 洋式窗：外框 + 窗景 + 竖横窗棂 + 窗台积雪/结霜。返回玻璃区域
  function wWindow(g, q, x, y, w, h, o) {
    o = o || {};
    var fc = o.frame || '#e4ddcc', fw = o.fw || 16, arch = o.arch;
    if (o.trim !== false) {
      g.beginPath();
      if (arch) { g.moveTo(x - fw, y + h + fw); g.lineTo(x - fw, y + arch); g.quadraticCurveTo(x - fw, y - fw, x + w / 2, y - fw); g.quadraticCurveTo(x + w + fw, y - fw, x + w + fw, y + arch); g.lineTo(x + w + fw, y + h + fw); g.closePath(); }
      else g.rect(x - fw, y - fw, w + fw * 2, h + fw * 2);
      texFill(g, q, fc, o.ft); g.fillStyle = K.lin(g, 0, y - fw, 0, y + h + fw, [hi(0.12), lo(0.18)]); g.fill();
    }
    g.save(); g.beginPath();
    if (arch) { g.moveTo(x, y + h); g.lineTo(x, y + arch); g.quadraticCurveTo(x, y, x + w / 2, y); g.quadraticCurveTo(x + w, y, x + w, y + arch); g.lineTo(x + w, y + h); g.closePath(); }
    else g.rect(x, y, w, h);
    g.clip();
    outView(g, q, x, y, w, h, { kind: o.kind || 'yard', seed: o.seed, horizon: o.horizon });
    if (o.sillSnow !== false && o.kind !== 'night') {
      g.beginPath(); g.moveTo(x, y + h); g.lineTo(x, y + h - 14); g.quadraticCurveTo(x + w * 0.3, y + h - 26, x + w * 0.55, y + h - 20); g.quadraticCurveTo(x + w * 0.8, y + h - 14, x + w, y + h - 24); g.lineTo(x + w, y + h); g.closePath();
      g.fillStyle = K.lin(g, 0, y + h - 28, 0, y + h, ['#f4f7fc', '#c8d2e2']); g.fill();
    }
    g.fillStyle = K.lin(g, x, y, x + w, y + h, ['rgba(220,230,245,0.14)', 'rgba(150,170,190,0.03)', 'rgba(220,230,245,0.1)']); g.fillRect(x, y, w, h);
    if (q.model >= 1 && o.frost !== false) {
      g.fillStyle = K.rad(g, x, y + h, 4, w * 0.35, ['rgba(240,246,255,0.45)', 'rgba(240,246,255,0)']); g.fillRect(x, y, w, h);
      g.fillStyle = K.rad(g, x + w, y + h, 4, w * 0.3, ['rgba(240,246,255,0.4)', 'rgba(240,246,255,0)']); g.fillRect(x, y, w, h);
    }
    var mc = o.muntin || fc, cols = o.cols || 2, rows = o.rows || 3, mw = o.mw || 7;
    for (var i = 1; i < cols; i++) { var mx = x + w * i / cols; rect(g, mx - mw / 2, y, mw, h, mc); rect(g, mx - mw / 2, y, 1.5, h, hi(0.2)); }
    for (var r = 1; r < rows; r++) { var my = y + h * r / rows; rect(g, x, my - mw / 2, w, mw, mc); rect(g, x, my - mw / 2, w, 1.5, hi(0.2)); }
    if (q.light >= 1) { g.fillStyle = K.lin(g, 0, y, 0, y + 30, [lo(0.3), lo(0)]); g.fillRect(x, y, w, 30); }
    g.restore();
    g.strokeStyle = K.shade(mc, -0.25); g.lineWidth = 3;
    g.beginPath();
    if (arch) { g.moveTo(x, y + h); g.lineTo(x, y + arch); g.quadraticCurveTo(x, y, x + w / 2, y); g.quadraticCurveTo(x + w, y, x + w, y + arch); g.lineTo(x + w, y + h); g.closePath(); }
    else g.rect(x, y, w, h);
    g.stroke();
    if (o.sill !== false) {
      g.fillStyle = K.lin(g, 0, y + h + fw - 4, 0, y + h + fw + 14, [K.shade(fc, 0.15), K.shade(fc, -0.35)]);
      g.fillRect(x - fw - 10, y + h + fw - 4, w + fw * 2 + 20, 16);
    }
    return { x: x, y: y, w: w, h: h };
  }
  function windowGlow(g, q, Wn, a, c) {
    if (!Wn || q.light < 1) return;
    g.save(); g.globalCompositeOperation = 'lighter';
    c = c || '200,214,236';
    g.fillStyle = K.lin(g, 0, Wn.y, 0, Wn.y + Wn.h, ['rgba(' + c + ',' + a + ')', 'rgba(' + c + ',' + (a * 0.4) + ')']); g.fillRect(Wn.x, Wn.y, Wn.w, Wn.h);
    g.restore();
  }
  // 乳白玻璃吊灯
  function globeLamp(g, q, x, y, r, top) {
    seg(g, x, top || 0, x, y - r - 10, 2.5, '#1a1612');
    g.fillStyle = metalGrad(g, x - r * 0.4, 0, x + r * 0.4, 0, '#8a6a3a');
    K.rr(g, x - r * 0.35, y - r - 12, r * 0.7, 14, 3); g.fill();
    g.fillStyle = K.rad(g, x - r * 0.3, y - r * 0.3, r * 0.1, r * 1.05, ['#fffbee', '#f6e6c4', '#d8b884']);
    circle(g, x, y, r, g.fillStyle);
    return { x: x, y: y, r: r };
  }
  function globeGlow(g, q, L, a) {
    g.save(); g.globalCompositeOperation = 'lighter';
    g.fillStyle = K.rad(g, L.x, L.y, 0, L.r, ['rgba(255,240,200,' + a + ')', 'rgba(255,210,150,' + (a * 0.4) + ')']);
    circle(g, L.x, L.y, L.r, g.fillStyle); g.restore();
    if (q.light >= 1) K.glow(g, L.x, L.y, L.r * 5, '#ffcc88', 0.28 * a / 0.6);
  }
  // 荧光灯（吸顶）
  function fluoLamp(g, q, x, y, w, h) {
    h = h || 18;
    rect(g, x - 6, y - 4, w + 12, h + 8, '#d8d8d4');
    g.fillStyle = K.lin(g, 0, y, 0, y + h, ['#ffffff', '#e8f0f4']); g.fillRect(x, y, w, h);
    return { x: x, y: y, w: w, h: h };
  }
  function fluoGlow(g, q, F, a) {
    glowRect(g, F.x, F.y, F.w, F.h, '#f4fbff', a * 0.6);
    if (q.light >= 1) { g.save(); g.globalCompositeOperation = 'lighter'; g.translate(F.x + F.w / 2, F.y + F.h); g.scale(1, 0.35); g.fillStyle = K.rad(g, 0, 0, 0, F.w * 0.9, [[0, 'rgba(230,244,255,' + a * 0.5 + ')'], [1, 'rgba(230,244,255,0)']]); g.fillRect(-F.w, -F.w, F.w * 2, F.w * 2); g.restore(); }
  }
  // 小圆点彩灯串（悬垂曲线）；返回灯泡位置
  function fairyLights(g, q, pts, n, sag, seed, o) {
    o = o || {};
    var r = K.rng(seed || 3), out = [], cols = o.cols || ['#ff4a3a', '#ffd24a', '#4ad06a', '#4aa0ff', '#ff8ad0'];
    g.strokeStyle = o.wire || 'rgba(30,40,30,0.8)'; g.lineWidth = 1.6;
    for (var s = 0; s + 3 < pts.length; s += 2) {
      var x0 = pts[s], y0 = pts[s + 1], x1 = pts[s + 2], y1 = pts[s + 3], cx = (x0 + x1) / 2, cy = (y0 + y1) / 2 + sag;
      g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo(cx, cy, x1, y1); g.stroke();
      for (var i = 0; i < n; i++) {
        var t = (i + 0.5) / n, bx = (1 - t) * (1 - t) * x0 + 2 * t * (1 - t) * cx + t * t * x1, by = (1 - t) * (1 - t) * y0 + 2 * t * (1 - t) * cy + t * t * y1;
        out.push([bx, by + 4, cols[(i + s) % cols.length]]);
      }
    }
    for (var k = 0; k < out.length; k++) { var b = out[k]; circle(g, b[0], b[1], o.r || 4, K.shade(b[2], -0.1)); }
    void r;
    return out;
  }
  function bulbsGlow(g, q, bulbs, rr, a) {
    g.save(); g.globalCompositeOperation = 'lighter';
    for (var i = 0; i < bulbs.length; i++) {
      var b = bulbs[i];
      circle(g, b[0], b[1], (rr || 4) * 0.7, 'rgba(255,255,240,0.9)');
      if (q.light >= 1) { g.fillStyle = K.rad(g, b[0], b[1], 0, (rr || 4) * 5, [K.rgba(b[2], a), K.rgba(b[2], 0)]); g.fillRect(b[0] - rr * 5, b[1] - rr * 5, rr * 10, rr * 10); }
    }
    g.restore();
  }
  // 圣诞树（冷杉，分层枝叶 + 彩灯 + 饰球 + 金星），返回灯泡数组
  function xmasTree(g, q, cx, by, h, w, seed) {
    var r = K.rng(seed || 41), top = by - h, tiers = M(q, 4, 6, 7), bulbs = [];
    // 木箱底座 + 礼物
    var potW = w * 0.32;
    if (q.light >= 1) K.contact(g, cx, by, w * 0.6, 14, 0.6);
    g.beginPath(); g.rect(cx - potW / 2, by - 70, potW, 70); texFill(g, q, '#6a2a20', TX.oak); g.fillStyle = K.lin(g, cx - potW / 2, 0, cx + potW / 2, 0, [lo(0.4), hi(0.1), lo(0.45)]); g.fillRect(cx - potW / 2, by - 70, potW, 70);
    rect(g, cx - potW / 2 - 4, by - 74, potW + 8, 10, '#3a1a10'); rect(g, cx - potW / 2, by - 40, potW, 6, '#c8a24a');
    seg(g, cx, by - 80, cx, by - 140, 16, '#3a2414');
    // 枝叶
    for (var t = 0; t < tiers; t++) {
      var u0 = t / tiers, u1 = (t + 1.35) / tiers;
      var yA = top + h * 0.06 + (h * 0.82) * u0 * 0.95, yB = top + h * 0.06 + (h * 0.82) * Math.min(1, u1) * 0.95 + 20;
      var wB = w * 0.5 * (0.22 + 0.78 * Math.min(1, u1));
      g.beginPath(); g.moveTo(cx, yA - 10);
      var nb = M(q, 5, 8, 11);
      for (var i = 0; i <= nb; i++) { var a = i / nb, xx = cx - wB + wB * 2 * a, yy = yB + Math.sin(a * PI) * 10 + (i % 2 ? -10 : 6); g.lineTo(xx, yy); }
      g.closePath();
      g.fillStyle = K.lin(g, cx - wB, 0, cx + wB, 0, ['#0e2618', '#1e4a2c', '#2a5e38', '#163a24', '#0a1c12']); g.fill();
      if (q.model >= 1) {
        g.strokeStyle = 'rgba(80,140,90,0.35)'; g.lineWidth = 1.5;
        for (var n2 = 0; n2 < M(q, 0, 14, 26); n2++) { var nx = cx + r.range(-wB * 0.9, wB * 0.9), ny = lerp(yA, yB, 0.3 + r() * 0.65); if (Math.abs(nx - cx) > wB * (ny - yA) / (yB - yA + 1) + 6) continue; g.beginPath(); g.moveTo(nx, ny); g.lineTo(nx + r.range(-10, 10), ny + 8); g.stroke(); }
      }
      g.fillStyle = 'rgba(0,0,0,0.25)'; g.beginPath(); g.moveTo(cx - wB * 0.9, yB - 6); g.quadraticCurveTo(cx, yB + 10, cx + wB * 0.9, yB - 6); g.lineTo(cx + wB * 0.6, yB - 18); g.lineTo(cx - wB * 0.6, yB - 18); g.closePath(); g.fill();
      // 金色缎带（斜挂）
      if (q.model >= 1) { g.strokeStyle = 'rgba(220,180,80,0.8)'; g.lineWidth = 3; g.beginPath(); g.moveTo(cx - wB * 0.75, lerp(yA, yB, 0.45)); g.quadraticCurveTo(cx, lerp(yA, yB, 0.95), cx + wB * 0.8, lerp(yA, yB, 0.6)); g.stroke(); }
      // 饰球 + 灯泡
      var nOrn = M(q, 2, 4, 5);
      for (var o2 = 0; o2 < nOrn; o2++) {
        var ox = cx + r.range(-wB * 0.75, wB * 0.75), oy = lerp(yA, yB, 0.55 + r() * 0.35);
        if (Math.abs(ox - cx) > wB * ((oy - yA) / (yB - yA)) * 0.95) continue;
        var oc = r.pick(['#b8202a', '#c8a03a', '#d8d8e0', '#2a4aa0']);
        circle(g, ox, oy, 9, oc); circle(g, ox - 3, oy - 3, 3, 'rgba(255,255,255,0.7)');
      }
      var nB = M(q, 4, 6, 8);
      for (var b2 = 0; b2 < nB; b2++) {
        var bu = (b2 + 0.5) / nB, bx = cx - wB * 0.85 + wB * 1.7 * bu, byy = lerp(yA, yB, 0.5) + Math.sin(bu * PI) * (yB - yA) * 0.38;
        if (Math.abs(bx - cx) > wB * ((byy - yA) / (yB - yA))) continue;
        bulbs.push([bx, byy, ['#ff5040', '#ffd040', '#50e070', '#50a8ff', '#ff90d0'][(b2 + t) % 5]]);
      }
    }
    for (var k = 0; k < bulbs.length; k++) circle(g, bulbs[k][0], bulbs[k][1], 4.5, K.shade(bulbs[k][2], -0.15));
    // 金星
    var sy = top + 10;
    g.beginPath();
    for (var s = 0; s < 10; s++) { var ang = -PI / 2 + s * PI / 5, rr = s % 2 ? 12 : 30; g.lineTo(cx + Math.cos(ang) * rr, sy + Math.sin(ang) * rr); }
    g.closePath(); g.fillStyle = K.lin(g, cx - 30, sy - 30, cx + 30, sy + 30, ['#fff4b0', '#e8b830', '#a87810']); g.fill();
    // 礼物盒
    if (q.model >= 1) {
      var gifts = [[-w * 0.42, 70, 56, '#8a1a24', '#e8d070'], [-w * 0.22, 50, 46, '#1e4a7a', '#e8e8f0'], [w * 0.28, 64, 52, '#e8e2d0', '#b02030'], [w * 0.44, 44, 40, '#2a6a3a', '#e8c050']];
      for (var gI = 0; gI < gifts.length; gI++) {
        var G = gifts[gI], gx = cx + G[0] - G[1] / 2, gyb = by + 6 - (gI % 2) * 4;
        if (q.light >= 1) K.contact(g, gx + G[1] / 2, gyb, G[1] * 0.7, 6, 0.5);
        g.fillStyle = K.lin(g, gx, 0, gx + G[1], 0, [K.shade(G[3], 0.12), K.shade(G[3], -0.35)]); g.fillRect(gx, gyb - G[2], G[1], G[2]);
        fillP(g, [gx, gyb - G[2], gx + G[1], gyb - G[2], gx + G[1] - 6, gyb - G[2] - 8, gx + 6, gyb - G[2] - 8], K.shade(G[3], 0.25));
        rect(g, gx + G[1] / 2 - 4, gyb - G[2] - 8, 8, G[2] + 8, G[4]);
        ell(g, gx + G[1] / 2 - 8, gyb - G[2] - 12, 9, 5, G[4]); ell(g, gx + G[1] / 2 + 8, gyb - G[2] - 12, 9, 5, G[4]);
      }
    }
    return { bulbs: bulbs, star: [cx, sy] };
  }
  function treeGlow(g, q, T) {
    bulbsGlow(g, q, T.bulbs, 4.5, 0.5);
    if (q.light >= 1) K.glow(g, T.star[0], T.star[1], 70, '#ffe080', 0.45);
  }
  // 茶壶（白瓷）+ 茶杯
  function teapot(g, q, x, by, s, col) {
    col = col || '#ece6da';
    var w = 34 * s, h = 26 * s;
    g.fillStyle = K.rad(g, x - w * 0.3, by - h * 0.7, 2, w * 1.1, [K.shade(col, 0.4), col, K.shade(col, -0.45)]);
    K.ellipse(g, x, by - h * 0.5, w * 0.55, h * 0.55); g.fill();
    g.beginPath(); g.moveTo(x + w * 0.45, by - h * 0.45); g.quadraticCurveTo(x + w * 0.85, by - h * 0.55, x + w * 0.95, by - h * 1.0); g.lineTo(x + w * 0.88, by - h * 1.02); g.quadraticCurveTo(x + w * 0.75, by - h * 0.7, x + w * 0.42, by - h * 0.7); g.closePath(); g.fillStyle = K.shade(col, -0.15); g.fill();
    g.beginPath(); g.arc(x - w * 0.55, by - h * 0.55, h * 0.3, PI * 0.5, PI * 1.5); stroke(g, 3.5 * s, K.shade(col, -0.2));
    ell(g, x, by - h * 1.02, w * 0.28, h * 0.1, K.shade(col, -0.1)); circle(g, x, by - h * 1.12, 3.5 * s, K.shade(col, 0.1));
    if (q.model >= 1) { g.strokeStyle = 'rgba(40,70,140,0.7)'; g.lineWidth = 1.5 * s; g.beginPath(); g.moveTo(x - w * 0.4, by - h * 0.5); g.quadraticCurveTo(x, by - h * 0.32, x + w * 0.4, by - h * 0.5); g.stroke(); }
  }
  function cup(g, q, x, by, s, col) {
    col = col || '#f0ece4';
    ell(g, x, by, 15 * s, 4 * s, 'rgba(0,0,0,0.25)');
    ell(g, x, by - 1, 14 * s, 4 * s, K.shade(col, -0.1));
    g.fillStyle = K.lin(g, x - 8 * s, 0, x + 8 * s, 0, [K.shade(col, -0.3), col, K.shade(col, -0.35)]);
    K.poly(g, [x - 8 * s, by - 14 * s, x + 8 * s, by - 14 * s, x + 6 * s, by - 2 * s, x - 6 * s, by - 2 * s]); g.fill();
    ell(g, x, by - 14 * s, 8 * s, 2.5 * s, '#8a5a2a');
  }
  // 雾笛卷（瑞士卷，糖粉如雾）：横放，长 len
  function swissRoll(g, q, x, by, len, rad, cut) {
    var top = by - rad * 2;
    g.fillStyle = K.lin(g, 0, top, 0, by, ['#e8c088', '#c88a48', '#8a5a2a']);
    K.rr(g, x, top, len, rad * 2, rad * 0.9); g.fill();
    if (q.model >= 1) {
      g.save(); K.rr(g, x, top, len, rad * 2, rad * 0.9); g.clip();
      var r = K.rng(77);
      for (var i = 0; i < M(q, 0, 30, 60); i++) circle(g, x + r() * len, top + r() * rad * 0.9, 1 + r() * 1.5, 'rgba(255,255,255,0.75)');
      g.fillStyle = K.lin(g, 0, top, 0, top + rad, ['rgba(255,255,255,0.55)', 'rgba(255,255,255,0)']); g.fillRect(x, top, len, rad);
      g.restore();
    }
    if (cut) {
      // 切面：海盐焦糖奶油的漩涡
      var cx = x + len, cy = by - rad;
      ell(g, cx, cy, rad * 0.55, rad, '#f2e4c6');
      g.strokeStyle = '#c88a48'; g.lineWidth = rad * 0.16; g.beginPath();
      for (var a = 0; a < TAU * 2.2; a += 0.2) { var rr = rad * 0.08 + a / (TAU * 2.2) * rad * 0.85; g.lineTo(cx + Math.cos(a) * rr * 0.55, cy + Math.sin(a) * rr); }
      g.stroke();
    }
  }
  // 显像管显示器（正面）
  function crt(g, q, x, y, w, h, o) {
    o = o || {};
    var col = o.col || '#d8d4c8';
    if (q.light >= 1) softRect(g, x + 6, y + 10, w, h, 10, 0.35);
    g.fillStyle = K.lin(g, x, y, x, y + h, [K.shade(col, 0.15), col, K.shade(col, -0.3)]); K.rr(g, x, y, w, h, 10); g.fill();
    var bx = x + w * 0.08, byy = y + h * 0.08, bw = w * 0.84, bh = h * 0.74;
    g.fillStyle = K.shade(col, -0.55); K.rr(g, bx, byy, bw, bh, 8); g.fill();
    var sx = bx + bw * 0.05, sy = byy + bh * 0.06, sw = bw * 0.9, sh = bh * 0.88;
    K.rr(g, sx, sy, sw, sh, 14); g.fillStyle = o.screen || '#0a1410'; g.fill();
    if (o.draw) { g.save(); K.rr(g, sx, sy, sw, sh, 14); g.clip(); o.draw(g, sx, sy, sw, sh); g.restore(); }
    g.save(); K.rr(g, sx, sy, sw, sh, 14); g.clip();
    g.fillStyle = K.rad(g, sx + sw * 0.5, sy + sh * 0.5, sw * 0.2, sw * 0.75, ['rgba(255,255,255,0)', 'rgba(0,0,0,0.45)']); g.fillRect(sx, sy, sw, sh);
    g.fillStyle = K.lin(g, sx, sy, sx + sw * 0.6, sy + sh * 0.6, ['rgba(255,255,255,0.16)', 'rgba(255,255,255,0)']); g.fillRect(sx, sy, sw, sh);
    if (q.model >= 1) for (var l = 0; l < sh; l += 4) rect(g, sx, sy + l, sw, 1.2, 'rgba(0,0,0,0.12)');
    g.restore();
    rect(g, x + w * 0.7, y + h * 0.88, w * 0.1, h * 0.04, '#5a5a56');
    circle(g, x + w * 0.88, y + h * 0.9, 3, o.led || '#40e060');
    return { x: sx, y: sy, w: sw, h: sh };
  }
  // 四分格监控画面
  function quadFeed(g, x, y, w, h, o) {
    o = o || {};
    var hw = w / 2, hh = h / 2;
    var cams = [
      function (a, b, c, d) { // ①玄关
        g.fillStyle = '#4a5a52'; g.fillRect(a, b, c, d); g.fillStyle = '#6a7a70'; g.fillRect(a + c * 0.3, b + d * 0.15, c * 0.4, d * 0.6); g.fillStyle = '#a8b8b0'; g.fillRect(a + c * 0.36, b + d * 0.22, c * 0.12, d * 0.3); g.fillRect(a + c * 0.52, b + d * 0.22, c * 0.12, d * 0.3); g.fillStyle = '#3a4640'; g.fillRect(a, b + d * 0.75, c, d * 0.25); },
      function (a, b, c, d) { // ②二楼走廊
        g.fillStyle = '#3e4a44'; g.fillRect(a, b, c, d);
        g.fillStyle = '#5a6a62'; K.poly(g, [a, b + d, a + c * 0.42, b + d * 0.55, a + c * 0.58, b + d * 0.55, a + c, b + d]); g.fill();
        g.fillStyle = o.eastLit ? '#8a7a58' : '#101614'; g.fillRect(a + c * 0.44, b + d * 0.28, c * 0.12, d * 0.24);
        g.fillStyle = '#2a3430'; for (var i = 0; i < 3; i++) { g.fillRect(a + c * (0.06 + i * 0.1), b + d * (0.2 + i * 0.06), c * 0.05, d * (0.6 - i * 0.12)); g.fillRect(a + c * (0.89 - i * 0.1), b + d * (0.2 + i * 0.06), c * 0.05, d * (0.6 - i * 0.12)); }
      },
      function (a, b, c, d) { // ③月台
        g.fillStyle = '#56645e'; g.fillRect(a, b, c, d); g.fillStyle = '#8a9a92'; K.poly(g, [a, b + d, a + c * 0.48, b + d * 0.45, a + c * 0.56, b + d * 0.45, a + c * 0.7, b + d]); g.fill();
        g.fillStyle = '#2c3632'; g.fillRect(a, b, c, d * 0.2); g.fillStyle = '#b8c8c0'; g.fillRect(a + c * 0.5, b + d * 0.25, 2, d * 0.2);
      },
      function (a, b, c, d) { // ④甜点工房后门
        g.fillStyle = '#4c5652'; g.fillRect(a, b, c, d); g.fillStyle = '#323c38'; g.fillRect(a + c * 0.55, b + d * 0.15, c * 0.28, d * 0.75); g.fillStyle = '#7a8a84'; g.fillRect(a + c * 0.1, b + d * 0.35, c * 0.3, d * 0.08); g.fillRect(a, b + d * 0.85, c, d * 0.15);
      }
    ];
    for (var i = 0; i < 4; i++) {
      var cx = x + (i % 2) * hw, cy = y + Math.floor(i / 2) * hh;
      g.save(); g.beginPath(); g.rect(cx, cy, hw, hh); g.clip(); cams[i](cx, cy, hw, hh);
      g.fillStyle = 'rgba(220,240,230,0.85)'; g.font = Math.max(6, hh * 0.13) + 'px monospace'; g.textBaseline = 'top'; g.fillText(String(i + 1), cx + 4, cy + 3);
      g.restore();
    }
    rect(g, x + hw - 1, y, 2, h, '#0a0e0c'); rect(g, x, y + hh - 1, w, 2, '#0a0e0c');
    g.fillStyle = 'rgba(160,255,200,0.07)'; g.fillRect(x, y, w, h);
  }
  // 录像机（VHS）正面
  function vcr(g, q, x, y, w, h, o) {
    o = o || {};
    if (q.light >= 1) K.contact(g, x + w / 2, y + h, w * 0.55, 5, 0.5);
    g.fillStyle = K.lin(g, 0, y, 0, y + h, [o.col || '#3a3a3e', K.shade(o.col || '#3a3a3e', -0.5)]); K.rr(g, x, y, w, h, 3); g.fill();
    rect(g, x, y, w, 2, hi(0.25));
    rect(g, x + w * 0.08, y + h * 0.3, w * 0.42, h * 0.32, '#101012'); rect(g, x + w * 0.08, y + h * 0.3, w * 0.42, 1.5, lo(0.6));
    rect(g, x + w * 0.56, y + h * 0.25, w * 0.22, h * 0.34, '#0a1a14');
    if (o.counter !== false) { g.fillStyle = o.digits || '#50ffa0'; g.font = 'bold ' + Math.max(6, h * 0.24) + 'px monospace'; g.textBaseline = 'middle'; g.textAlign = 'center'; g.fillText(o.text || '0:00:00', x + w * 0.67, y + h * 0.42); }
    for (var b = 0; b < 6; b++) rect(g, x + w * 0.56 + b * w * 0.055, y + h * 0.7, w * 0.04, h * 0.12, '#6a6a70');
    circle(g, x + w * 0.9, y + h * 0.45, Math.max(2, h * 0.08), o.led || '#ff4030');
    return { x: x, y: y, w: w, h: h };
  }
  // 书脊排
  var BOOK_COLS = ['#5a1a1a', '#2a3a2a', '#3a2a1a', '#1e2a40', '#6a4a2a', '#4a1a2a', '#2a2a30', '#7a5a3a', '#3a1010', '#283828', '#4a3a20', '#20283a'];
  function bookRow(g, q, x, by, w, hMax, rnd, o) {
    o = o || {};
    var xx = x;
    while (xx < x + w - 6) {
      var bw = o.uniform ? o.uniform : rnd.range(12, 26), bh = hMax * (o.uniform ? rnd.range(0.92, 1) : rnd.range(0.7, 1));
      if (xx + bw > x + w) break;
      var col = o.cols ? rnd.pick(o.cols) : rnd.pick(BOOK_COLS);
      g.fillStyle = K.lin(g, xx, 0, xx + bw, 0, [K.shade(col, -0.35), K.shade(col, 0.12), K.shade(col, -0.25)]);
      g.fillRect(xx, by - bh, bw - 1, bh);
      if (q.model >= 1) { rect(g, xx + 1, by - bh + bh * 0.12, bw - 3, 2, 'rgba(220,190,110,0.5)'); rect(g, xx + 1, by - bh * 0.18, bw - 3, 2, 'rgba(220,190,110,0.4)'); }
      if (o.label && q.model >= 1) { rect(g, xx + 2, by - bh * 0.62, bw - 5, bh * 0.2, '#e8e0c8'); }
      xx += bw;
    }
  }
  // 暖炉（铸铁达摩炉）。返回火口位置
  function darumaStove(g, q, cx, by, s) {
    var bw = 120 * s, bh = 230 * s;
    if (q.light >= 1) K.contact(g, cx, by, bw * 1.1, 18 * s, 0.6);
    // 铁皮托盘与砖台
    fillP(g, [cx - bw * 1.05, by, cx + bw * 1.05, by, cx + bw * 0.9, by - 22 * s, cx - bw * 0.9, by - 22 * s], '#5a5654');
    rect(g, cx - bw * 1.05, by - 4 * s, bw * 2.1, 10 * s, '#3a3634');
    // 炉脚
    for (var l = -1; l <= 1; l += 2) { g.fillStyle = '#1a1818'; K.poly(g, [cx + l * bw * 0.45, by - 30 * s, cx + l * bw * 0.6, by - 14 * s, cx + l * bw * 0.52, by - 14 * s, cx + l * bw * 0.36, by - 30 * s]); g.fill(); }
    // 炉身（葫芦形）
    var y0 = by - 30 * s;
    g.beginPath();
    g.moveTo(cx - bw * 0.42, y0);
    g.bezierCurveTo(cx - bw * 0.62, y0 - bh * 0.25, cx - bw * 0.5, y0 - bh * 0.5, cx - bw * 0.36, y0 - bh * 0.6);
    g.bezierCurveTo(cx - bw * 0.46, y0 - bh * 0.72, cx - bw * 0.44, y0 - bh * 0.86, cx - bw * 0.3, y0 - bh * 0.92);
    g.lineTo(cx + bw * 0.3, y0 - bh * 0.92);
    g.bezierCurveTo(cx + bw * 0.44, y0 - bh * 0.86, cx + bw * 0.46, y0 - bh * 0.72, cx + bw * 0.36, y0 - bh * 0.6);
    g.bezierCurveTo(cx + bw * 0.5, y0 - bh * 0.5, cx + bw * 0.62, y0 - bh * 0.25, cx + bw * 0.42, y0);
    g.closePath();
    g.fillStyle = cylGrad(g, cx - bw * 0.6, bw * 1.2, '#2a2826', { spec: 0.22 }); g.fill();
    if (q.tex > 0) texFill(g, q, '#2a2826', TX.iron, 0, 0, 1, 1, 0.35);
    // 腰箍与炉门
    rect(g, cx - bw * 0.5, y0 - bh * 0.6 - 6 * s, bw, 12 * s, '#151414'); rect(g, cx - bw * 0.5, y0 - bh * 0.6 - 6 * s, bw, 2 * s, hi(0.2));
    var fx = cx - bw * 0.2, fy = y0 - bh * 0.4, fw = bw * 0.4, fh = bh * 0.18;
    K.rr(g, fx - 6 * s, fy - 6 * s, fw + 12 * s, fh + 12 * s, 6 * s); g.fillStyle = '#151312'; g.fill();
    g.fillStyle = K.rad(g, fx + fw / 2, fy + fh * 0.7, 2, fw * 0.7, ['#fff0a0', '#ff8a2a', '#a02a0a']); K.rr(g, fx, fy, fw, fh, 4 * s); g.fill();
    for (var gI = 1; gI < 4; gI++) rect(g, fx + fw * gI / 4 - 1.5 * s, fy, 3 * s, fh, '#2a1a10');
    // 炉盖 + 烟囱座
    ell(g, cx, y0 - bh * 0.92, bw * 0.32, 8 * s, '#3a3836');
    return { fire: [fx + fw / 2, fy + fh / 2], top: y0 - bh * 0.92, bw: bw };
  }
  function stoveGlow(g, q, S, a) {
    if (q.light < 1) return;
    K.glow(g, S.fire[0], S.fire[1], S.bw * 1.3, '#ff7a2a', a);
  }
  // 铁水壶（放在炉上）
  function kettle(g, q, x, by, s) {
    g.fillStyle = cylGrad(g, x - 30 * s, 60 * s, '#8a8a8e', { spec: 0.4 });
    K.poly(g, [x - 26 * s, by, x + 26 * s, by, x + 20 * s, by - 34 * s, x - 20 * s, by - 34 * s]); g.fill();
    ell(g, x, by - 34 * s, 20 * s, 5 * s, '#6a6a6e'); circle(g, x, by - 38 * s, 4 * s, '#2a2a2e');
    g.beginPath(); g.moveTo(x + 22 * s, by - 14 * s); g.lineTo(x + 42 * s, by - 34 * s); stroke(g, 6 * s, '#7a7a7e');
    g.beginPath(); g.arc(x, by - 38 * s, 22 * s, PI * 1.1, PI * 1.9); stroke(g, 3 * s, '#2a2a2e');
    return [x + 42 * s, by - 36 * s];
  }

  /* ================================================================
   * 候车室 waiting_room（审判厅，可镜像全景）
   * 引擎把本图与其水平镜像左右拼接：墙脚/墙顶为以 W 为周期的余弦曲线（边缘斜率 0），
   * 地板接缝水平，左右边缘各落在一根壁柱的中心，光照与暗角只在竖直方向变化 → 镜像处连续。
   * ================================================================ */
  function wrCos(x) { return Math.cos(x / W * TAU); }
  function wrSin(x) { return Math.sin(x / W * TAU); }
  function wrBase(x) { return 700 + 22 * wrCos(x); }          // 墙脚：中心 678，边缘 722
  function wrTop(x) { return 56 + 16 * wrCos(x); }            // 墙顶（檐口下沿）：中心 40，边缘 72
  function wrWain(x) { return wrBase(x) - 196; }               // 腰板上沿
  function curveBand(g, f0, f1, n) {
    n = n || 32; g.beginPath();
    for (var i = 0; i <= n; i++) { var x = W * i / n; if (i) g.lineTo(x, f0(x)); else g.moveTo(x, f0(x)); }
    for (i = n; i >= 0; i--) { var x2 = W * i / n; g.lineTo(x2, f1(x2)); }
    g.closePath();
  }
  var WR_PIL = [0, 210, 790, 1410, 1920];

  function drawWaitingRoom(g, q, v) {
    setKey(0);
    var i, rnd = K.rng(4101);
    // ---- 天花：格天井 + 横梁（全部水平，镜像安全）----
    K.vgrad(g, 0, 0, W, 120, ['#1c120a', '#2c1e12']);
    if (q.tex > 0) { g.beginPath(); g.rect(0, 0, W, 120); texFill(g, q, '#2a1c10', TX.teakH, 0, 0, 1, 1, 0.6); }
    for (i = 0; i < 3; i++) { var by0 = 6 + i * 22; rect(g, 0, by0, W, 9, '#140c06'); rect(g, 0, by0 + 9, W, 2, hi(0.05)); }
    // ---- 后墙（灰泥上半 + 腰板下半）----
    g.save(); curveBand(g, wrTop, function (x) { return wrBase(x) + 6; }); g.clip();
    g.beginPath(); g.rect(0, 20, W, 720); texFill(g, q, '#d6ccb4', TX.plaster);
    g.fillStyle = K.lin(g, 0, 30, 0, 720, [lo(0.35), lo(0.05), lo(0.1)]); g.fillRect(0, 20, W, 720);
    // 高窗（左右开间上部，天光）
    var hw1 = [[300, 700], [1470, 1870]];
    for (i = 0; i < hw1.length; i++) {
      var nW = 4, gw = (hw1[i][1] - hw1[i][0]) / nW;
      for (var k = 0; k < nW; k++) {
        var wx = hw1[i][0] + k * gw + 10, ww = gw - 20, wy = i ? 92 : 82, wh = i ? 92 : 64;
        wWindow(g, q, wx, wy, ww, wh, { kind: 'plain', seed: 50 + k, cols: 2, rows: 2, fw: 7, frame: '#5a3a1e', mw: 4, sill: false, sillSnow: true, frost: false, arch: ww * 0.45 });
      }
    }
    // 腰板
    curveBand(g, wrWain, function (x) { return wrBase(x) + 6; });
    texFill(g, q, '#3e2614', TX.wain);
    curveBand(g, wrWain, function (x) { return wrBase(x) + 6; });
    g.fillStyle = K.lin(g, 0, 480, 0, 730, [hi(0.08), lo(0.25)]); g.fill();
    if (q.model >= 1) {
      // 腰板的镶板（每块两边竖直，开间内均分）
      for (var b = 0; b < WR_PIL.length - 1; b++) {
        var x0 = WR_PIL[b] + 30, x1 = WR_PIL[b + 1] - 30, np = Math.max(1, Math.round((x1 - x0) / 150));
        for (var p = 0; p < np; p++) {
          var px0 = lerp(x0, x1, p / np) + 8, px1 = lerp(x0, x1, (p + 1) / np) - 8, pm = (px0 + px1) / 2;
          var pt = wrWain(pm) + 30, pb = wrBase(pm) - 30;
          groove(g, px0, pt, px1 - px0, pb - pt, 5, 0.35);
        }
      }
    }
    // 腰线（压条）
    curveBand(g, function (x) { return wrWain(x) - 8; }, function (x) { return wrWain(x) + 6; });
    g.fillStyle = K.lin(g, 0, 470, 0, 500, ['#5a3a1e', '#2a180a']); g.fill();
    curveBand(g, function (x) { return wrWain(x) - 8; }, function (x) { return wrWain(x) - 5; }); g.fillStyle = hi(0.22); g.fill();
    // 踢脚
    curveBand(g, function (x) { return wrBase(x) - 18; }, function (x) { return wrBase(x) + 6; }); g.fillStyle = '#1a0e06'; g.fill();
    g.restore();
    // 檐口线脚（墙顶）
    curveBand(g, function (x) { return wrTop(x) - 14; }, function (x) { return wrTop(x) + 10; });
    g.fillStyle = K.lin(g, 0, 30, 0, 82, ['#4a2e16', '#2a180a']); g.fill();
    curveBand(g, function (x) { return wrTop(x) + 6; }, function (x) { return wrTop(x) + 10; }); g.fillStyle = lo(0.4); g.fill();
    curveBand(g, function (x) { return wrTop(x) - 14; }, function (x) { return wrTop(x) - 11; }); g.fillStyle = hi(0.15); g.fill();

    // ---- 中央开间：通往月台的玻璃门（检票口后方）----
    var gx0 = 872, gx1 = 1388, gTop = 300, gBot = 684;
    g.beginPath(); g.rect(gx0 - 22, gTop - 22, gx1 - gx0 + 44, gBot - gTop + 22); texFill(g, q, '#3a2210', TX.teak);
    bevel(g, gx0 - 22, gTop - 22, gx1 - gx0 + 44, gBot - gTop + 22, 5, 0.18, 0.4);
    outView(g, q, gx0, gTop, gx1 - gx0, gBot - gTop, { kind: 'platform', seed: 61, horizon: 0.5 });
    var GL = { x: gx0, y: gTop, w: gx1 - gx0, h: gBot - gTop };
    // 门扇框（4 扇）+ 气窗横档
    var nl = 4, lw2 = (gx1 - gx0) / nl;
    rect(g, gx0, gTop + 64, gx1 - gx0, 12, '#3a2210'); rect(g, gx0, gTop + 64, gx1 - gx0, 2, hi(0.2));
    for (i = 0; i <= nl; i++) { var lx = gx0 + i * lw2; rect(g, lx - 7, gTop, 14, gBot - gTop, '#3a2210'); rect(g, lx - 7, gTop, 2, gBot - gTop, hi(0.18)); }
    for (i = 0; i < nl; i++) { var lx2 = gx0 + i * lw2; rect(g, lx2 + 7, gBot - 90, lw2 - 14, 90, '#4a2c16'); groove(g, lx2 + 16, gBot - 80, lw2 - 32, 66, 3, 0.35); if (q.model >= 1) rect(g, lx2 + (i % 2 ? 14 : lw2 - 22), gTop + 250, 6, 40, '#b8913e'); }
    g.fillStyle = K.lin(g, gx0, gTop, gx1, gBot, ['rgba(230,240,255,0.12)', 'rgba(255,255,255,0)', 'rgba(230,240,255,0.08)']); g.fillRect(gx0, gTop, gx1 - gx0, gBot - gTop - 90);
    // 气窗上的「月台」字样（白字搪瓷牌）
    K.rr(g, 1060, gTop + 14, 140, 40, 4); g.fillStyle = '#eeeae0'; g.fill(); g.strokeStyle = '#1e3a6a'; g.lineWidth = 3; g.stroke();
    K.text(g, '月 台', 1130, gTop + 35, 24, '#1e2a4a', { weight: 'bold' });

    // ---- 大挂钟（锚点 856-1064, 88-264）----
    (function () {
      var cx = 960, cy = 176, r = 80;
      if (q.light >= 1) softRect(g, cx - r + 4, cy - r + 8, r * 2, r * 2, 14, 0.35);
      circle(g, cx, cy, r + 8, '#2a180a');
      g.beginPath(); g.arc(cx, cy, r + 8, 0, TAU); texFill(g, q, '#3a2210', TX.teak);
      circle(g, cx, cy, r + 2, '#b8913e');
      g.fillStyle = K.rad(g, cx - 20, cy - 24, 6, r, ['#fbf8ee', '#efe8d6', '#d8cfb8']); circle(g, cx, cy, r - 2, g.fillStyle);
      for (var t = 0; t < 60; t++) {
        var a = t / 60 * TAU, big = t % 5 === 0, r0 = big ? r - 20 : r - 9;
        seg(g, cx + Math.cos(a) * r0, cy + Math.sin(a) * r0, cx + Math.cos(a) * (r - 5), cy + Math.sin(a) * (r - 5), big ? 5 : 1.4, '#1a1a1a');
      }
      // 时针 ≈ 9:57
      var ah = (9 + 57 / 60) / 12 * TAU - PI / 2, am = 57 / 60 * TAU - PI / 2;
      g.save(); K.shadow(g, q, 3, 'rgba(0,0,0,0.35)', 2, 3);
      seg(g, cx, cy, cx + Math.cos(ah) * r * 0.5, cy + Math.sin(ah) * r * 0.5, 8, '#111');
      seg(g, cx, cy, cx + Math.cos(am) * r * 0.78, cy + Math.sin(am) * r * 0.78, 5, '#111');
      K.noShadow(g); g.restore();
      seg(g, cx, cy, cx + Math.cos(PI * 0.62) * r * 0.82, cy + Math.sin(PI * 0.62) * r * 0.82, 1.6, '#b02020');
      circle(g, cx, cy, 6, '#111'); circle(g, cx, cy, 2.5, '#b8913e');
      g.fillStyle = K.lin(g, cx - r, cy - r, cx + r, cy + r, ['rgba(255,255,255,0.28)', 'rgba(255,255,255,0)', 'rgba(255,255,255,0.05)']); circle(g, cx, cy, r - 2, g.fillStyle);
      // 挂钟上方的冬青装饰
      if (q.model >= 1) {
        for (var lf = 0; lf < 6; lf++) { var la = PI * (1.15 + lf * 0.14); ell(g, cx + Math.cos(la) * (r + 14), cy + Math.sin(la) * (r + 14), 14, 6, '#1e4a2a'); }
        circle(g, cx - 8, cy - r - 16, 5, '#c02028'); circle(g, cx + 4, cy - r - 18, 5, '#c02028'); circle(g, cx - 2, cy - r - 10, 5, '#a01820');
      }
    })();
    // ---- 站名牌（雾笛 / 终点）----
    (function () {
      var x = 1092, y = 194, w = 268, h = 70;
      if (q.light >= 1) softRect(g, x + 4, y + 6, w, h, 8, 0.3);
      seg(g, x + 30, y - 20, x + 30, y, 2, '#2a2a2a'); seg(g, x + w - 30, y - 20, x + w - 30, y, 2, '#2a2a2a');
      K.rr(g, x, y, w, h, 4); g.fillStyle = K.lin(g, 0, y, 0, y + h, ['#f8f6f0', '#dcd8cc']); g.fill();
      g.strokeStyle = '#2a2a30'; g.lineWidth = 3; g.stroke();
      K.text(g, '雾　笛', x + w / 2, y + 28, 32, '#141414', { weight: 'bold' });
      rect(g, x + 10, y + 48, w - 20, 7, '#1e5aa0');
      K.text(g, '终 点', x + w - 40, y + 62, 11, '#1e2a4a');
      K.text(g, '◀ 港川', x + 46, y + 62, 11, '#1e2a4a');
    })();
    // ---- 广播喇叭（锚点 1200-1320, 80-160）----
    (function () {
      var x = 1236, y = 112;
      rect(g, 1300, 92, 14, 40, '#4a4a4e'); seg(g, 1300, 112, 1264, 112, 6, '#4a4a4e');
      g.fillStyle = metalGrad(g, 0, y - 40, 0, y + 40, '#8a8e94');
      K.poly(g, [x + 32, y - 10, x + 32, y + 10, x - 36, y + 40, x - 36, y - 40]); g.fill();
      ell(g, x - 36, y, 10, 40, '#2a2c30'); ell(g, x - 34, y, 6, 30, '#121316');
      g.fillStyle = metalGrad(g, 0, y - 16, 0, y + 16, '#6a6e74'); K.rr(g, x + 28, y - 16, 30, 32, 6); g.fill();
      seg(g, x + 58, y, 1320, 70, 2, '#202022');
    })();
    // ---- 老时刻表板（锚点 280-720, 160-440）----
    (function () {
      var x = 288, y = 166, w = 424, h = 268;
      if (q.light >= 1) softRect(g, x + 5, y + 8, w, h, 12, 0.35);
      g.beginPath(); g.rect(x - 12, y - 12, w + 24, h + 24); texFill(g, q, '#3a2210', TX.teakH); bevel(g, x - 12, y - 12, w + 24, h + 24, 6, 0.2, 0.45);
      rect(g, x, y, w, h, '#14181a');
      if (q.tex > 0) { g.beginPath(); g.rect(x, y, w, h); texFill(g, q, '#14181a', TX.concrete, 0, 0, 1, 1, 0.12); }
      K.text(g, '发 车 时 刻', x + w / 2, y + 22, 22, '#f0ecdc', { weight: 'bold' });
      rect(g, x + 14, y + 40, w - 28, 2, '#c8c4b4');
      K.text(g, '雾笛线  港川方面', x + 110, y + 58, 14, '#e8d68a', { align: 'center' });
      K.text(g, '列车', x + 300, y + 58, 13, '#c8c4b4');
      K.text(g, '备注', x + 372, y + 58, 13, '#c8c4b4');
      var rows = [['5', '42', '普通'], ['7', '15', '普通'], ['9', '30', '普通'], ['12', '08', '普通'], ['15', '20', '普通'], ['17', '46', '普通'], ['20', '35', '末班']];
      var nr = M(q, 4, 7, 7);
      for (var r = 0; r < nr; r++) {
        var ry = y + 84 + r * 24;
        rect(g, x + 14, ry + 10, w - 28, 1, 'rgba(200,196,180,0.25)');
        K.text(g, rows[r][0] + ' : ' + rows[r][1], x + 72, ry, 17, '#f4f0e4', { font: 'Georgia,serif' });   // 一段文字，镜像版也不会拆开
        K.text(g, '港川', x + 170, ry, 15, '#f4f0e4');
        K.text(g, rows[r][2], x + 300, ry, 13, r === 6 ? '#ff9a8a' : '#c8c4b4');
      }
      // 贴上去的「废线」告示（红框白纸）
      g.save(); g.translate(x + 330, y + 196); g.rotate(-0.04);
      rect(g, -66, -40, 132, 80, '#f4f0e6'); g.strokeStyle = '#b01818'; g.lineWidth = 3; g.strokeRect(-60, -34, 120, 68);
      K.text(g, '告　示', 0, -18, 14, '#b01818', { weight: 'bold' });
      K.text(g, '本线于', 0, 2, 11, '#222'); K.text(g, '12月25日废止', 0, 18, 12, '#222', { weight: 'bold' });
      if (q.model >= 1) { circle(g, -58, -34, 3, '#c8c0a0'); circle(g, 58, -34, 3, '#c8c0a0'); }
      g.restore();
    })();
    // ---- 留言板（伝言板）（锚点 monitor 后方）----
    (function () {
      var x = 596, y = 492, w = 168, h = 112;
      g.beginPath(); g.rect(x - 8, y - 8, w + 16, h + 16); texFill(g, q, '#4a2c14', TX.teakH); bevel(g, x - 8, y - 8, w + 16, h + 16, 4, 0.2, 0.45);
      rect(g, x, y, w, h, '#1e3428');
      K.text(g, '留 言 板', x + w / 2, y + 14, 12, 'rgba(240,240,230,0.85)');
      if (q.model >= 1) {
        g.strokeStyle = 'rgba(235,235,225,0.6)'; g.lineWidth = 1.6;
        for (var l = 0; l < 4; l++) { var ly = y + 34 + l * 20; g.beginPath(); g.moveTo(x + 14, ly); for (var s = 0; s < 8; s++) g.lineTo(x + 14 + s * 16 + rnd() * 6, ly + rnd.range(-3, 3)); g.stroke(); }
      }
      rect(g, x, y + h - 6, w, 6, '#3a2210'); rect(g, x + 30, y + h - 10, 16, 4, '#f0f0e8');
    })();
    // ---- 左墙玄关（锚点 24-144, 240-840）----
    var EN = { x: 30, y: 250, w: 112, h: wrBase(86) - 250 };
    (function () {
      var x = EN.x, y = EN.y, w = EN.w, h = EN.h;
      g.beginPath(); g.rect(x - 14, y - 16, w + 28, h + 16); texFill(g, q, '#3a2210', TX.teak); bevel(g, x - 14, y - 16, w + 28, h + 16, 5, 0.18, 0.45);
      // 气窗（拱）
      wWindow(g, q, x, y, w, 70, { kind: 'plain', seed: 71, cols: 3, rows: 1, fw: 0, trim: false, frame: '#3a2210', mw: 4, sill: false, sillSnow: false, arch: 40 });
      rect(g, x, y + 70, w, 10, '#3a2210');
      // 两扇玻璃门
      var dy = y + 80, dh = h - 80;
      for (var d = 0; d < 2; d++) {
        var dx = x + d * w / 2;
        rect(g, dx, dy, w / 2, dh, '#4a2c16');
        wWindow(g, q, dx + 10, dy + 14, w / 2 - 20, dh * 0.58, { kind: 'plain', seed: 72 + d, cols: 1, rows: 3, fw: 0, trim: false, frame: '#4a2c16', mw: 4, sill: false });
        groove(g, dx + 10, dy + dh * 0.68, w / 2 - 20, dh * 0.26, 3, 0.35);
        rect(g, dx + (d ? 6 : w / 2 - 10), dy + dh * 0.55, 4, 30, '#c8a24a');
      }
      seg(g, x + w / 2, dy, x + w / 2, dy + dh, 2, '#1a0e06');
    })();
    // ---- 站长室的门（锚点 1440-1640, 280-720）----
    var SD = { x: 1456, y: 300, w: 168, h: wrBase(1540) - 300 };
    (function () {
      var x = SD.x, y = SD.y, w = SD.w, h = SD.h;
      g.beginPath(); g.rect(x - 16, y - 18, w + 32, h + 18); texFill(g, q, '#3a2210', TX.teak); bevel(g, x - 16, y - 18, w + 32, h + 18, 5, 0.2, 0.45);
      rect(g, x - 26, y - 30, w + 52, 14, '#2a180a'); rect(g, x - 26, y - 30, w + 52, 2, hi(0.2));
      g.beginPath(); g.rect(x, y, w, h); texFill(g, q, '#5a3418', TX.oak); g.fillStyle = K.lin(g, x, 0, x + w, 0, [hi(0.06), lo(0.2)]); g.fillRect(x, y, w, h);
      // 磨砂玻璃上写「站长室」
      var px = x + 22, py = y + 24, pw = w - 44, ph = h * 0.42;
      rect(g, px - 4, py - 4, pw + 8, ph + 8, '#2a180a');
      g.fillStyle = K.lin(g, 0, py, 0, py + ph, ['#c8c2b0', '#a8a290']); g.fillRect(px, py, pw, ph);
      if (q.tex > 0) { g.beginPath(); g.rect(px, py, pw, ph); texFill(g, q, '#b8b2a0', TX.paper, 0, 0, 1, 1, 0.35); }
      K.text(g, '站长室', px + pw / 2, py + ph * 0.32, 26, '#2a2420', { weight: 'bold' });
      K.text(g, '非工作人员请勿入内', px + pw / 2, py + ph * 0.62, 10, '#3a3430');
      groove(g, x + 22, y + h * 0.56, w - 44, h * 0.18, 4, 0.4); groove(g, x + 22, y + h * 0.78, w - 44, h * 0.16, 4, 0.4);
      g.fillStyle = metalGrad(g, x + w - 34, 0, x + w - 16, 0, '#c8a24a'); circle(g, x + w - 24, y + h * 0.53, 9, g.fillStyle); rect(g, x + w - 28, y + h * 0.53 + 12, 8, 14, '#6a5020');
    })();
    // ---- 壁柱（边缘两根落在柱心）----
    for (i = 0; i < WR_PIL.length; i++) {
      var pxc = WR_PIL[i], pw2 = 44, pt2 = wrTop(pxc) + 8, pb2 = wrBase(pxc) + 6;
      g.beginPath(); g.rect(pxc - pw2 / 2, pt2, pw2, pb2 - pt2); texFill(g, q, '#3a2210', TX.teak);
      g.fillStyle = K.lin(g, pxc - pw2 / 2, 0, pxc + pw2 / 2, 0, [lo(0.4), hi(0.1), lo(0.05), lo(0.4)]); g.fillRect(pxc - pw2 / 2, pt2, pw2, pb2 - pt2);
      // 柱头/柱础（对称）
      rect(g, pxc - pw2 / 2 - 6, pt2, pw2 + 12, 18, '#2a180a'); rect(g, pxc - pw2 / 2 - 6, pt2 + 18, pw2 + 12, 3, hi(0.15));
      rect(g, pxc - pw2 / 2 - 5, pb2 - 34, pw2 + 10, 34, '#1e1008');
    }
    // ---- 天花与墙交接 AO ----
    if (q.light >= 1) { curveBand(g, wrTop, function (x) { return wrTop(x) + 60; }); g.fillStyle = K.lin(g, 0, 40, 0, 130, [lo(0.35), lo(0)]); g.fill(); }

    // ---- 地板：水平木板，随墙脚余弦弯曲 ----
    g.save();
    g.beginPath(); g.moveTo(0, H); for (i = 0; i <= 32; i++) { var fx = W * i / 32; g.lineTo(fx, wrBase(fx)); } g.lineTo(W, H); g.closePath(); g.clip();
    g.fillStyle = '#3a2414'; g.fillRect(0, 640, W, 440);
    var rows = [0, 14, 30, 50, 76, 108, 148, 198, 260, 336, 420];
    for (var r = 0; r < rows.length - 1; r++) {
      var ya = rows[r], yb = rows[r + 1];
      var fA = function (x) { return wrBase(x) + ya * (1 + 0.1 * wrCos(x)); }, fB = function (x) { return wrBase(x) + yb * (1 + 0.1 * wrCos(x)); };
      curveBand(g, fA, fB, 24);
      if (q.tex > 0) { texFill(g, q, '#3e2816', TX.floorH, r * 97, r * 31, 1, 0.6 + r * 0.05); g.fillStyle = 'rgba(30,16,6,' + (0.18 + (r % 3) * 0.07).toFixed(2) + ')'; g.fill(); }
      else { g.fillStyle = r % 2 ? '#40281a' : '#3a2416'; g.fill(); }
      g.strokeStyle = 'rgba(8,4,2,0.7)'; g.lineWidth = 1.5 + r * 0.15; g.stroke();
      if (q.model > 0) {
        var nj = 4 + r, off = rnd();
        for (var j2 = 0; j2 < nj; j2++) {
          var jx = W * (j2 + off) / nj, jy0 = fA(jx), jy1 = fB(jx);
          g.beginPath(); g.moveTo(jx, jy0); g.lineTo(jx - wrSin(jx) * (yb - ya) * 0.5, jy1); g.stroke();
        }
      }
    }
    // 打蜡地板的反光（门的天光、灯光、炉火）
    if (q.light > 0) {
      g.save(); g.globalCompositeOperation = 'lighter';
      g.fillStyle = K.lin(g, 0, 680, 0, 900, ['rgba(190,205,230,0.12)', 'rgba(190,205,230,0)']);
      K.poly(g, [gx0, 684, gx1, 684, gx1 + 120, 900, gx0 - 120, 900]); g.fill();
      g.restore();
    }
    g.fillStyle = K.lin(g, 0, 660, 0, H, ['rgba(0,0,0,0.4)', 'rgba(0,0,0,0.04)', 'rgba(0,0,0,0.3)']); g.fillRect(0, 640, W, 440);
    g.restore();
    if (q.light > 0) { curveBand(g, function (x) { return wrBase(x) - 30; }, function (x) { return wrBase(x) + 26; }); g.fillStyle = K.lin(g, 0, 650, 0, 750, [lo(0), lo(0.35), lo(0)]); g.fill(); }
    // 玄关前的脚垫
    var MAT = [32, 738, 140, 736, 148, 790, 24, 792];
    if (q.light >= 1) { K.poly(g, [28, 742, 146, 740, 154, 796, 20, 798]); g.fillStyle = lo(0.35); g.fill(); }
    fillP(g, MAT, '#5a1e1e');
    if (q.tex > 0) { K.poly(g, MAT); texFill(g, q, '#5a1e1e', TX.wool, 0, 0, 1, 1, 0.8); }
    if (q.model >= 1) { g.strokeStyle = 'rgba(200,160,90,0.5)'; g.lineWidth = 2; K.poly(g, [40, 744, 132, 742, 138, 784, 34, 786]); g.stroke(); }

    // ---- 检票口（锚点 920-1360, 440-720）+ 茶点台 + 发车铃按钮 ----
    var GT = { top: 510, bot: 720 };
    (function () {
      var x0 = 930, x1 = 1252, top = GT.top, bot = GT.bot, d = 24;
      if (q.light >= 1) K.contact(g, (x0 + x1) / 2, bot, (x1 - x0) * 0.6, 14, 0.65);
      // 主检票台：台面（看得到一点顶面）+ 正面镶板
      fillP(g, [x0 - 8, top, x1 + 8, top, x1 + 8 - 10, top - d * 0.5, x0 - 8 + 10, top - d * 0.5], '#5a3a1e');
      K.poly(g, [x0 - 8, top, x1 + 8, top, x1 - 2, top - d * 0.5, x0 + 2, top - d * 0.5]); texFill(g, q, '#5a3a1e', TX.oakH, 0, 0, 1, 1, 0.8);
      g.beginPath(); g.rect(x0 - 8, top, x1 - x0 + 16, 14); texFill(g, q, '#4a2c14', TX.teakH); rect(g, x0 - 8, top, x1 - x0 + 16, 2, hi(0.3));
      g.beginPath(); g.rect(x0, top + 14, x1 - x0, bot - top - 14); texFill(g, q, '#4a2a12', TX.teak);
      g.fillStyle = K.lin(g, 0, top, 0, bot, [hi(0.04), lo(0.3)]); g.fillRect(x0, top + 14, x1 - x0, bot - top - 14);
      var np = 3;
      for (var p = 0; p < np; p++) { var px = x0 + 14 + p * (x1 - x0 - 28) / np; groove(g, px + 4, top + 32, (x1 - x0 - 28) / np - 8, bot - top - 66, 5, 0.38); }
      rect(g, x0, bot - 16, x1 - x0, 16, '#1e1008');
      // 搪瓷牌「检票口」
      K.rr(g, 1030, top + 40, 120, 34, 3); g.fillStyle = '#f0ece2'; g.fill(); g.strokeStyle = '#1e3a6a'; g.lineWidth = 2.5; g.stroke();
      K.text(g, '检 票 口', 1090, top + 58, 18, '#1e2a4a', { weight: 'bold' });
      if (q.model >= 1) { circle(g, 1036, top + 46, 2, '#888'); circle(g, 1144, top + 46, 2, '#888'); circle(g, 1036, top + 68, 2, '#888'); circle(g, 1144, top + 68, 2, '#888'); }
      // 黄铜扶手（通道两侧）
      g.fillStyle = metalGrad(g, 0, top - 4, 0, top + 4, '#c8a24a'); g.fillRect(1252, top + 24, 48, 6);
      // 通道 + 摆门（低栏）
      var ox = 1272;
      rect(g, ox - 2, top + 30, 6, bot - top - 30, '#2a180a');
      fillP(g, [ox + 4, top + 70, 1296, top + 74, 1296, top + 120, ox + 4, top + 116], '#5a3a1e'); bevel(g, ox + 4, top + 70, 24, 48, 3, 0.15, 0.4);
      // 右侧小台（第二个检票位）
      var rx0 = 1300, rx1 = 1358;
      if (q.light >= 1) K.contact(g, (rx0 + rx1) / 2, bot, 40, 8, 0.6);
      fillP(g, [rx0 - 4, top + 10, rx1 + 4, top + 10, rx1, top - 2, rx0, top - 2], '#5a3a1e');
      g.beginPath(); g.rect(rx0, top + 10, rx1 - rx0, bot - top - 10); texFill(g, q, '#4a2a12', TX.teak);
      g.fillStyle = K.lin(g, rx0, 0, rx1, 0, [hi(0.08), lo(0.35)]); g.fillRect(rx0, top + 10, rx1 - rx0, bot - top - 10);
      rect(g, rx0, top + 10, rx1 - rx0, 3, hi(0.25)); rect(g, rx0, bot - 14, rx1 - rx0, 14, '#1e1008');
      // 检票钳挂钩（铜）
      if (q.model >= 1) { seg(g, rx0 + 16, top + 40, rx0 + 16, top + 70, 2, '#b8913e'); g.beginPath(); g.arc(rx0 + 16, top + 76, 7, 0, TAU); stroke(g, 2, '#b8913e'); }
      // —— 台面上的茶点（锚点 960-1240, 480-600）——
      var ty = top - 6;
      // 托盘
      ell(g, 1010, ty, 56, 9, '#2a1a10'); ell(g, 1010, ty - 2, 52, 7, '#6a4422');
      teapot(g, q, 994, ty - 2, 1.25);
      cup(g, q, 1048, ty - 1, 1); cup(g, q, 1080, ty + 1, 1);
      // 糖罐 + 蛋糕罩（雾笛卷）
      g.fillStyle = cylGrad(g, 1104, 26, '#e8e2d4'); K.rr(g, 1104, ty - 30, 26, 28, 5); g.fill(); ell(g, 1117, ty - 30, 13, 4, '#d8d2c4');
      ell(g, 1172, ty, 40, 7, '#d8d4cc');
      swissRoll(g, q, 1144, ty - 2, 52, 13, true);
      g.save(); g.globalAlpha = 0.5; g.beginPath(); g.moveTo(1134, ty); g.quadraticCurveTo(1134, ty - 64, 1172, ty - 66); g.quadraticCurveTo(1210, ty - 64, 1210, ty); g.closePath();
      g.fillStyle = K.lin(g, 1134, 0, 1210, 0, ['rgba(255,255,255,0.35)', 'rgba(220,230,240,0.06)', 'rgba(255,255,255,0.25)']); g.fill(); g.strokeStyle = 'rgba(255,255,255,0.6)'; g.lineWidth = 1.5; g.stroke(); g.restore();
      circle(g, 1172, ty - 68, 4, '#c8c4bc');
      // 发车铃按钮（锚点 1200-1264, 472-520）：木座 + 黄铜圈 + 红色按钮
      var bx = 1214, byy = ty - 2;
      if (q.light >= 1) K.contact(g, bx + 18, byy + 2, 26, 4, 0.5);
      g.beginPath(); g.rect(bx, byy - 26, 40, 26); texFill(g, q, '#3a2210', TX.teakH); bevel(g, bx, byy - 26, 40, 26, 3, 0.25, 0.45);
      fillP(g, [bx, byy - 26, bx + 40, byy - 26, bx + 36, byy - 32, bx + 4, byy - 32], '#5a3a1e');
      ell(g, bx + 20, byy - 31, 12, 4.5, '#b8913e'); ell(g, bx + 20, byy - 33, 8, 3.2, '#c02020'); ell(g, bx + 19, byy - 34, 3.5, 1.4, 'rgba(255,220,220,0.8)');
      if (q.model >= 1) K.text(g, '发车', bx + 20, byy - 13, 10, '#e8d8a8');
      // 台面下的电线（伏笔：重新接过）
      if (q.model >= 1) { g.beginPath(); g.moveTo(1252, top + 20); g.quadraticCurveTo(1262, top + 120, 1266, bot - 10); stroke(g, 2.5, '#1a1a1a'); }
    })();

    // ---- 圣诞树（锚点 1640-1904, 240-840）----
    var TR = xmasTree(g, q, 1772, 836, 590, 260, 4201);

    // ---- 铸铁达摩炉（锚点 160-400, 560-920）+ 烟囱 + 水壶 ----
    var SV = darumaStove(g, q, 262, 904, 1.02);
    (function () {
      var pw3 = 24, px = 262 - pw3 / 2;
      cyl(g, px, 300, pw3, SV.top - 300, '#2e2c2a', { spec: 0.3 });
      for (var j = 0; j < 4; j++) rect(g, px - 2, 340 + j * 70, pw3 + 4, 5, '#1a1918');
      // 弯头 → 水平穿墙
      g.beginPath(); g.moveTo(px, 300); g.quadraticCurveTo(px, 278, px - 22, 278); g.lineTo(150, 278); g.lineTo(150, 302); g.lineTo(px - 22, 302); g.quadraticCurveTo(px + pw3, 302, px + pw3, 300); g.closePath();
      g.fillStyle = K.lin(g, 0, 278, 0, 302, ['#3e3c3a', '#5a5856', '#1e1d1c']); g.fill();
      rect(g, 140, 262, 22, 56, '#8a8a84'); rect(g, 140, 262, 22, 2, hi(0.3));
    })();
    var KT = kettle(g, q, 262, SV.top - 2, 1);
    // 炉的护栏
    if (q.model >= 1) {
      // 炉前的铁护栏（低矮的弧形）
      g.strokeStyle = '#7a746e'; g.lineWidth = 4;
      g.beginPath(); g.moveTo(150, 906); g.lineTo(150, 862); g.quadraticCurveTo(262, 846, 374, 862); g.lineTo(374, 906); g.stroke();
      for (var gb = 1; gb < 8; gb++) { var gx = 150 + gb * 28, gyt = 862 - Math.sin(gb / 8 * PI) * 12; seg(g, gx, gyt, gx, 906, 2, '#5a5450'); }
      g.strokeStyle = 'rgba(255,220,180,0.25)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(150, 860); g.quadraticCurveTo(262, 844, 374, 860); g.stroke();
    }

    // ---- 监视器变体（第四章：剧组的监视器 + 录放机 + 连接线），立在长椅前方 ----
    var MON = null;
    if (v === 'monitor') MON = drawMonitorCart(g, q, rnd);
    // ---- 长椅（锚点 520-1400, 720-960），从背后看 ----
    function bench(x0, x1, y, s) {
      var seatY = y + 50 * s, legB = y + 96 * s;
      if (q.light >= 1) K.contact(g, (x0 + x1) / 2, legB, (x1 - x0) * 0.55, 10 * s, 0.6);
      // 座面（背后可见的一条）
      fillP(g, [x0 + 6, seatY - 6 * s, x1 - 6, seatY - 6 * s, x1 - 14, seatY - 16 * s, x0 + 14, seatY - 16 * s], '#4a2c14');
      // 腿
      for (var l = 0; l < 4; l++) { var lx = lerp(x0 + 20, x1 - 20, l / 3); g.fillStyle = cylGrad(g, lx - 6 * s, 12 * s, '#2a1a0c'); g.fillRect(lx - 6 * s, seatY - 4, 12 * s, legB - seatY + 4); }
      // 靠背：三条横板 + 扶手立柱
      for (var sl = 0; sl < 3; sl++) {
        var sy = y + sl * 17 * s;
        g.beginPath(); g.rect(x0, sy, x1 - x0, 12 * s); texFill(g, q, '#5a3418', TX.oakH);
        g.fillStyle = K.lin(g, 0, sy, 0, sy + 12 * s, [hi(0.18), lo(0.35)]); g.fillRect(x0, sy, x1 - x0, 12 * s);
      }
      for (var a = 0; a < 2; a++) { var ax = a ? x1 - 10 * s : x0; g.fillStyle = cylGrad(g, ax, 10 * s, '#2e1c0e'); g.fillRect(ax, y - 6 * s, 10 * s, seatY - y + 10 * s); }
      rect(g, x0 - 2, y - 8 * s, x1 - x0 + 4, 6 * s, '#3a2210'); rect(g, x0 - 2, y - 8 * s, x1 - x0 + 4, 1.5, hi(0.3));
    }
    bench(600, 1320, 736, 0.9);
    // 长椅上的东西（围巾、坐垫）
    if (q.model >= 1) { ell(g, 760, 728, 46, 10, '#2a3a5a'); ell(g, 1180, 728, 40, 9, '#6a2a2a'); }
    bench(520, 1400, 856, 1.1);

    // ---- 吊灯 ----
    var L1 = globeLamp(g, q, 790, 250, 30, 0), L2 = globeLamp(g, q, 1410, 250, 30, 0);
    var L3 = globeLamp(g, q, 500, 120, 22, 0);

    // ================= 光照 =================
    var Lm = [
      { lin: [0, 0, 0, H], stops: [[0, 'rgba(40,30,24,0.2)'], [0.6, 'rgba(60,54,52,0.1)'], [1, 'rgba(90,80,80,0.2)']] },
      { x: 1130, y: 470, r: 520, ry: 420, c: '#b8c8e4', i: 0.55, fall: 0.35 },
      { x: 86, y: 520, r: 220, ry: 360, c: '#b8c8e4', i: 0.4 },
      { x: 790, y: 300, r: 640, ry: 520, c: '#ffcf96', i: 0.55, fall: 0.3 },
      { x: 1410, y: 300, r: 620, ry: 500, c: '#ffcf96', i: 0.5, fall: 0.3 },
      { x: 262, y: 780, r: 380, ry: 300, c: '#ff8a3a', i: 0.55, q: 0 },
      { x: 1772, y: 560, r: 300, ry: 380, c: '#ffc8a0', i: 0.35, q: 1 },
      { x: 500, y: 110, r: 300, ry: 200, c: '#d8d0c4', i: 0.25, q: 1 },
      { x: 1670, y: 120, r: 300, ry: 200, c: '#d8d0c4', i: 0.25, q: 1 },
      { x: 960, y: 1000, r: 1100, ry: 220, c: '#a89890', i: 0.25 }
    ];
    if (MON) Lm.push({ x: MON.cx, y: MON.cy, r: 260, ry: 220, c: '#a8e0d0', i: 0.35, q: 1 });
    lightMap(g, q, '#4e4650', Lm);
    windowGlow(g, q, GL, 0.16);
    shaft(g, q, [gx0, gTop + 80, gx1, gTop + 80, gx1 + 220, 1000, gx0 - 160, 1000], '#c8d8f4', 0.05, 0, gTop, 0, 1000);
    globeGlow(g, q, L1, 0.6); globeGlow(g, q, L2, 0.6); globeGlow(g, q, L3, 0.45);
    stoveGlow(g, q, SV, 0.4); steam(g, q, KT[0], KT[1], 110, 0.22, 4111);
    treeGlow(g, q, TR);
    if (MON) monitorGlow(g, q, MON);
    if (q.light >= 2) { K.motes(g, K.rng(4121), 34, 900, 320, 520, 500, '#e8f0ff', 0.25); K.motes(g, K.rng(4122), 18, 180, 500, 200, 300, '#ffc890', 0.3); }
    finish(g, q, { vig: 0.42, vOnly: true });
  }
  // 监视器推车（锚点 600-840, 440-624），线一路拖到站长室门口
  function drawMonitorCart(g, q, rnd) {
    var x = 606, top = 440, w = 228, fb = 720;
    // 地上的连接线：推车 → 站长室门（1500,707）
    g.save(); g.lineCap = 'round';
    var cables = [['#1a1a1a', 5, 0], ['#2a2a30', 4, 14], ['#d8d0b8', 3, -10]];
    for (var c = 0; c < cables.length; c++) {
      g.strokeStyle = cables[c][0]; g.lineWidth = cables[c][1];
      g.beginPath(); g.moveTo(x + w - 20, fb - 8); g.bezierCurveTo(960, 760 + cables[c][2], 1300, 750 + cables[c][2], 1500 + cables[c][2], 708); g.stroke();
    }
    g.restore();
    // 一卷卷的线（地上）
    for (var k = 0; k < 2; k++) {
      var cx = k ? 560 : 880, cy = k ? 722 : 736;
      for (var r = 0; r < 5; r++) { K.ellipse(g, cx + r, cy, 34 - r * 2.5, 11 - r * 0.6); stroke(g, 3, k ? '#1e1e22' : '#2a2a2e'); }
    }
    if (q.light >= 1) K.contact(g, x + w / 2, fb, w * 0.6, 10, 0.7);
    // 推车（金属架）
    var pole = function (px) { g.fillStyle = metalGrad(g, px, 0, px + 8, 0, '#8a8e94'); g.fillRect(px, top + 100, 8, fb - top - 108); };
    pole(x + 8); pole(x + w - 16);
    for (var s = 0; s < 3; s++) { var sy = [top + 132, top + 200, fb - 26][s]; fillP(g, [x, sy, x + w, sy, x + w - 10, sy - 10, x + 10, sy - 10], '#5a5e64'); rect(g, x, sy, w, 5, '#3a3e44'); }
    for (var wI = 0; wI < 2; wI++) { circle(g, x + 14 + wI * (w - 28), fb - 6, 8, '#1a1a1a'); circle(g, x + 14 + wI * (w - 28), fb - 6, 3, '#6a6a6a'); }
    // 显示器（四分格）
    var S = crt(g, q, x + 4, top, w - 8, 126, { col: '#3a3a3e', draw: function (g2, sx, sy, sw, sh) { quadFeed(g2, sx, sy, sw, sh, { eastLit: true }); } });
    // 录放机两台
    vcr(g, q, x + 16, top + 154, w - 32, 36, { text: '0:41:07' });
    vcr(g, q, x + 16, top + 222, w - 32, 34, { col: '#2a2a2e', text: '-:--:--', led: '#30d050' });
    void rnd;
    return { scr: S, cx: x + w / 2, cy: top + 60 };
  }
  function monitorGlow(g, q, M2) {
    var S = M2.scr;
    glowRect(g, S.x, S.y, S.w, S.h, '#a0ffd0', 0.08);
    if (q.light >= 1) K.glow(g, S.x + S.w / 2, S.y + S.h / 2, 170, '#90d8c0', 0.22);
  }
  DM.HDBG.def('waiting_room', {
    draw: function (g, q, v) { drawWaitingRoom(g, q, v); },
    lights: function (v) {
      var L = [LT(790, 250, 200, '#ffcf96', 0.55, 0.03, 'lamp'), LT(1410, 250, 200, '#ffcf96', 0.55, 0.03, 'lamp'),
        LT(262, 790, 170, '#ff8a3a', 0.55, 0.35, 'fire'), LT(1130, 470, 240, '#c8d8f0', 0.35, 0, 'window'),
        LT(1772, 520, 160, '#ffd890', 0.4, 0.2, 'glow')];
      if (v === 'monitor') L.push(LT(720, 506, 140, '#90e0c8', 0.45, 0.08, 'screen'));
      return L;
    },
    key: { x: 0, color: '#ffd8b0', amb: '#3a3442', rim: 0.5 },
    outdoor: false
  });

  /* ================================================================
   * 共用：房间外壳（后墙铺满画面：灰泥上半 + 腰板下半 + 踢脚 + 天花）
   * ================================================================ */
  function shell(g, q, R, o) {
    o = o || {};
    var ceil = o.ceil || 40, wain = o.wain === undefined ? R.base - 170 : o.wain;
    // 天花
    rect(g, 0, 0, W, ceil, o.ceilCol || '#3a3028');
    if (o.ceilT && q.tex > 0) { g.beginPath(); g.rect(0, 0, W, ceil); texFill(g, q, o.ceilCol, o.ceilT, 0, 0, 1, 1, 0.7); }
    g.fillStyle = K.lin(g, 0, 0, 0, ceil, [lo(0.45), lo(0.15)]); g.fillRect(0, 0, W, ceil);
    // 墙
    g.beginPath(); g.rect(0, ceil, W, R.base - ceil); texFill(g, q, o.wallCol || '#d0c6ae', o.wallT || TX.plaster);
    g.fillStyle = K.lin(g, 0, ceil, 0, R.base, [[0, lo(0.3)], [0.35, lo(0.04)], [1, lo(0.12)]]); g.fillRect(0, ceil, W, R.base - ceil);
    // 檐口
    rect(g, 0, ceil, W, 16, o.trim || '#3a2412'); rect(g, 0, ceil + 16, W, 4, lo(0.35)); rect(g, 0, ceil + 1, W, 2, hi(0.18));
    if (o.picRail) { rect(g, 0, o.picRail, W, 8, o.trim || '#3a2412'); rect(g, 0, o.picRail, W, 2, hi(0.2)); }
    // 腰板
    if (wain) {
      g.beginPath(); g.rect(0, wain, W, R.base - wain); texFill(g, q, o.wainCol || '#4a2c16', o.wainT || TX.wain);
      g.fillStyle = K.lin(g, 0, wain, 0, R.base, [hi(0.06), lo(0.28)]); g.fillRect(0, wain, W, R.base - wain);
      if (q.model >= 1 && o.panels !== false) { var pw = o.pw || 180; for (var x = 20; x < W; x += pw) groove(g, x, wain + 24, pw - 30, R.base - wain - 56, 4, 0.32); }
      rect(g, 0, wain - 8, W, 14, o.trim || '#3a2412'); rect(g, 0, wain - 8, W, 2, hi(0.22));
    }
    rect(g, 0, R.base - 20, W, 20, '#1a0e06'); rect(g, 0, R.base - 20, W, 2, hi(0.1));
    if (q.light >= 1) K.ao(g, 0, ceil, W, 120, 90, 0.35, 't');
    return { ceil: ceil, wain: wain };
  }
  function wallShadowObj(g, q, x, y, w, h, a) { if (q.light >= 1) softRect(g, x + 6, y + 10, w, h, 12, a === undefined ? 0.35 : a); }
  // 挂历
  function calendar(g, q, x, y, w, h, title) {
    wallShadowObj(g, q, x, y, w, h, 0.25);
    rect(g, x, y, w, h, '#f2eee4'); rect(g, x, y, w, h * 0.38, '#7a9ab8');
    if (q.model >= 1) { fillP(g, [x, y + h * 0.38, x + w * 0.4, y + h * 0.2, x + w * 0.7, y + h * 0.3, x + w, y + h * 0.16, x + w, y + h * 0.38], '#e8eef4'); }
    K.text(g, title || '12', x + w * 0.2, y + h * 0.48, h * 0.1, '#b02020', { weight: 'bold', font: 'Georgia,serif' });
    K.text(g, '2005', x + w * 0.75, y + h * 0.48, h * 0.06, '#333', { font: 'Georgia,serif' });
    for (var r = 0; r < 5; r++) for (var c = 0; c < 7; c++) rect(g, x + w * 0.08 + c * w * 0.122, y + h * 0.58 + r * h * 0.075, w * 0.07, h * 0.035, c === 0 ? 'rgba(180,30,30,0.6)' : 'rgba(40,40,40,0.5)');
    circle(g, x + w / 2, y - 4, 3, '#888');
  }
  function wallClock(g, q, cx, cy, r, hh, mm) {
    wallShadowObj(g, q, cx - r, cy - r, r * 2, r * 2, 0.3);
    circle(g, cx, cy, r + 5, '#3a2a1a'); circle(g, cx, cy, r, '#f4efe2');
    for (var t = 0; t < 12; t++) { var a = t / 12 * TAU; seg(g, cx + Math.cos(a) * r * 0.8, cy + Math.sin(a) * r * 0.8, cx + Math.cos(a) * r * 0.92, cy + Math.sin(a) * r * 0.92, t % 3 ? 1.5 : 3, '#222'); }
    var ah = (hh + mm / 60) / 12 * TAU - PI / 2, am = mm / 60 * TAU - PI / 2;
    seg(g, cx, cy, cx + Math.cos(ah) * r * 0.5, cy + Math.sin(ah) * r * 0.5, 3.5, '#111'); seg(g, cx, cy, cx + Math.cos(am) * r * 0.76, cy + Math.sin(am) * r * 0.76, 2.2, '#111');
    circle(g, cx, cy, 3, '#111');
    g.fillStyle = K.lin(g, cx - r, cy - r, cx + r, cy + r, ['rgba(255,255,255,0.3)', 'rgba(255,255,255,0)']); circle(g, cx, cy, r, g.fillStyle);
  }
  // 木门（正面）。o: { glass, label, col, knobRight }
  function woodDoor(g, q, x, y, w, h, o) {
    o = o || {};
    var fc = o.frame || '#3a2210';
    g.beginPath(); g.rect(x - 14, y - 16, w + 28, h + 16); texFill(g, q, fc, TX.teak); bevel(g, x - 14, y - 16, w + 28, h + 16, 4, 0.18, 0.45);
    g.beginPath(); g.rect(x, y, w, h); texFill(g, q, o.col || '#5a3418', o.t || TX.oak);
    g.fillStyle = K.lin(g, x, 0, x + w, 0, [hi(0.05), lo(0.22)]); g.fillRect(x, y, w, h);
    if (o.glass) {
      var px = x + w * 0.16, py = y + h * 0.08, pw = w * 0.68, ph = h * 0.36;
      rect(g, px - 4, py - 4, pw + 8, ph + 8, K.shade(o.col || '#5a3418', -0.4));
      if (o.glass === 'view') outView(g, q, px, py, pw, ph, { kind: o.view || 'plain', seed: o.seed });
      else { g.fillStyle = K.lin(g, 0, py, 0, py + ph, ['#c8c2b0', '#a09a88']); g.fillRect(px, py, pw, ph); }
      if (o.label) K.text(g, o.label, px + pw / 2, py + ph * 0.4, Math.min(26, pw * 0.22), '#2a2420', { weight: 'bold' });
      groove(g, x + w * 0.16, y + h * 0.52, w * 0.68, h * 0.4, 4, 0.38);
    } else {
      groove(g, x + w * 0.16, y + h * 0.07, w * 0.68, h * 0.38, 4, 0.38); groove(g, x + w * 0.16, y + h * 0.52, w * 0.68, h * 0.4, 4, 0.38);
      if (o.label) { K.rr(g, x + w * 0.3, y + h * 0.2, w * 0.4, 30, 3); g.fillStyle = '#e8e2d0'; g.fill(); K.text(g, o.label, x + w * 0.5, y + h * 0.2 + 15, 14, '#2a2420', { weight: 'bold' }); }
    }
    var kx = o.knobLeft ? x + 22 : x + w - 22;
    g.fillStyle = metalGrad(g, kx - 9, 0, kx + 9, 0, '#c8a24a'); circle(g, kx, y + h * 0.5, 9, g.fillStyle); rect(g, kx - 3, y + h * 0.5 + 12, 6, 12, '#5a4420');
    return { x: x, y: y, w: w, h: h };
  }
  // 台灯（绿罩银行灯）
  function bankLamp(g, q, x, by) {
    ell(g, x, by, 26, 7, '#8a6a30'); ell(g, x, by - 3, 22, 5, '#c8a24a');
    seg(g, x, by - 4, x, by - 54, 4, '#b8913e');
    g.beginPath(); g.moveTo(x - 48, by - 50); g.quadraticCurveTo(x, by - 82, x + 48, by - 50); g.lineTo(x + 44, by - 44); g.lineTo(x - 44, by - 44); g.closePath();
    g.fillStyle = K.lin(g, 0, by - 82, 0, by - 44, ['#2a6a3a', '#1a4a28', '#0e2a16']); g.fill();
    rect(g, x - 44, by - 46, 88, 3, '#c8a24a');
    return { x: x, y: by - 44 };
  }
  function bankLampGlow(g, q, L) {
    if (q.light < 1) return;
    g.save(); g.globalCompositeOperation = 'lighter'; g.translate(L.x, L.y + 50); g.scale(1, 0.32);
    g.fillStyle = K.rad(g, 0, 0, 0, 140, [[0, 'rgba(255,220,150,0.35)'], [1, 'rgba(255,220,150,0)']]); g.fillRect(-140, -140, 280, 280); g.restore();
    glowRect(g, L.x - 40, L.y - 2, 80, 3, '#fff0c0', 0.6);
  }
  // 椅背（从前方看，椅子在桌后）
  function chairBack(g, q, x, y, w, h, col) {
    col = col || '#4a2c16';
    g.fillStyle = cylGrad(g, x, 12, col); g.fillRect(x, y, 12, h); g.fillStyle = cylGrad(g, x + w - 12, 12, col); g.fillRect(x + w - 12, y, 12, h);
    g.beginPath(); g.rect(x + 6, y, w - 12, 22); texFill(g, q, col, TX.oakH); rect(g, x + 6, y + 20, w - 12, 3, lo(0.4));
    rect(g, x + 6, y + h * 0.45, w - 12, 10, K.shade(col, -0.1));
    for (var i = 1; i < 4; i++) rect(g, x + w * i / 4 - 3, y + 22, 6, h * 0.45 - 22, K.shade(col, -0.15));
  }

  // 煤油暖炉（圆筒形，顶上放水壶）
  function keroStove(g, q, cx, by, s) {
    var w = 74 * s, h = 150 * s;
    if (q.light >= 1) K.contact(g, cx, by, w * 1.2, 12 * s, 0.6);
    g.fillStyle = cylGrad(g, cx - w / 2, w, '#7a7a74'); g.fillRect(cx - w / 2, by - h * 0.28, w, h * 0.28);
    g.fillStyle = cylGrad(g, cx - w * 0.44, w * 0.88, '#3a3a3a'); g.fillRect(cx - w * 0.44, by - h * 0.86, w * 0.88, h * 0.58);
    for (var i = 0; i < 6; i++) rect(g, cx - w * 0.44, by - h * 0.86 + i * h * 0.1, w * 0.88, 2.5 * s, '#1a1a1a');
    g.fillStyle = K.lin(g, 0, by - h * 0.78, 0, by - h * 0.32, ['#ff7a2a', '#ffcc60', '#ff5a1a']); g.fillRect(cx - w * 0.3, by - h * 0.74, w * 0.6, h * 0.4);
    for (var j = 0; j < 5; j++) rect(g, cx - w * 0.3 + j * w * 0.15, by - h * 0.74, 2.5 * s, h * 0.4, '#3a1a0a');
    ell(g, cx, by - h * 0.88, w * 0.52, 7 * s, '#5a5a56'); ell(g, cx, by - h * 0.9, w * 0.46, 5 * s, '#8a8a84');
    rect(g, cx - w / 2, by - h * 0.3, w, 4 * s, '#5a5a54');
    var sp = kettle(g, q, cx, by - h * 0.9, 0.8 * s);
    return { x: cx, y: by - h * 0.55, w: w, spout: sp };
  }
  function keroGlow(g, q, Hh) {
    if (q.light < 1) return;
    K.glow(g, Hh.x, Hh.y, Hh.w * 2.2, '#ff8a3a', 0.35);
  }

  /* ================================================================
   * 站长室 stationmaster
   * ================================================================ */
  function drawStationmaster(g, q) {
    setKey(0.5);
    var R = Room(960, 450, 760, 1400), rnd = K.rng(4301);
    shell(g, q, R, { ceil: 44, wain: 590, wallCol: '#c6c4b0', wallT: TX.plasterG, wainCol: '#3a2a1a', pw: 200 });
    // 窗（朝月台，锚点 1520-1880, 160-480）
    var Wn = wWindow(g, q, 1600, 176, 268, 288, { kind: 'platform', seed: 4302, cols: 2, rows: 3, frame: '#3a2a1a', fw: 14, horizon: 0.5 });
    // 窗下的暖气片
    (function () {
      var x = 1610, y = 560, w = 250, h = 150;
      if (q.light >= 1) K.contact(g, x + w / 2, R.base, w * 0.6, 8, 0.5);
      rect(g, x, y, w, h, '#8a8c84');
      for (var f = 0; f < 12; f++) { var fx = x + 6 + f * (w - 12) / 12; g.fillStyle = cylGrad(g, fx, (w - 12) / 12 - 3, '#a8aaa0'); g.fillRect(fx, y + 4, (w - 12) / 12 - 3, h - 8); }
      rect(g, x - 4, y - 6, w + 8, 8, '#6a6c64'); rect(g, x + 20, y + h, 10, R.base - y - h, '#5a5c54'); rect(g, x + w - 30, y + h, 10, R.base - y - h, '#5a5c54');
    })();
    // 窗边：信号旗与手提信号灯
    if (q.model >= 1) {
      rect(g, 1568, 300, 6, 160, '#3a2a1a');
      fillP(g, [1574, 304, 1590, 312, 1588, 350, 1574, 344], '#c02020'); fillP(g, [1574, 350, 1590, 356, 1588, 396, 1574, 392], '#20802a');
    }
    // 挂钟、挂历
    wallClock(g, q, 690, 170, 46, 10, 2);
    calendar(g, q, 1210, 120, 110, 140, '12');
    // ---- 放送机（锚点 160-600, 320-680）+ 卡带槽（240-560, 240-320）----
    var BX = 176, BY = 230, BW = 408, BB = R.base;
    (function () {
      if (q.light >= 1) { softRect(g, BX + 8, BY + 8, BW, BB - BY, 14, 0.4); K.contact(g, BX + BW / 2, BB, BW * 0.6, 12, 0.6); }
      g.beginPath(); g.rect(BX, BY, BW, BB - BY); texFill(g, q, '#5a6a60', TX.green);
      g.fillStyle = K.lin(g, BX, 0, BX + BW, 0, [hi(0.1), lo(0.05), lo(0.3)]); g.fillRect(BX, BY, BW, BB - BY);
      bevel(g, BX, BY, BW, BB - BY, 6, 0.2, 0.45);
      // 顶部卡槽区（2 排 × 5）
      var cx0 = 240, cy0 = 244, cw = 64, ch = 34;
      rect(g, cx0 - 8, cy0 - 8, cw * 5 + 16, ch * 2 + 22, '#2a3430');
      for (var r = 0; r < 2; r++) for (var c = 0; c < 5; c++) {
        var sx = cx0 + c * cw, sy = cy0 + r * (ch + 6), n = r * 5 + c + 1;
        rect(g, sx + 2, sy, cw - 4, ch, '#121614'); rect(g, sx + 2, sy, cw - 4, 2, lo(0.6));
        // 插着的卡带（无限循环卡带，略突出）
        var has = n !== 7;
        if (has) {
          var cc = ['#d8d0b8', '#c8b890', '#e0dccc'][n % 3];
          g.fillStyle = K.lin(g, 0, sy + 4, 0, sy + ch - 2, [K.shade(cc, 0.1), K.shade(cc, -0.25)]); g.fillRect(sx + 6, sy + 4, cw - 12, ch - 8);
          rect(g, sx + 10, sy + 8, cw - 20, 10, '#f4f0e4');
          if (q.model >= 1) K.text(g, String(n), sx + 16, sy + 13, 9, '#a01818', { weight: 'bold', font: 'Georgia,serif' });
          if (q.model >= 1) for (var tl = 0; tl < 3; tl++) rect(g, sx + 22 + tl * 8, sy + 11, 6, 1.2, '#555');
        }
        circle(g, sx + cw - 10, sy + ch - 7, 2.5, n === 3 ? '#ff5030' : '#3a2a20');
      }
      // 铭牌
      rect(g, BX + 30, 336, BW - 60, 24, '#1e2622');
      K.text(g, '自动放送装置  MODEL AB-10  1978', BX + BW / 2, 348, 12, '#d8d0b0');
      // 定时器（24 小时转盘，插着定时销）
      var tx = 270, ty = 430, tr = 54;
      circle(g, tx, ty, tr + 8, '#2a3430'); circle(g, tx, ty, tr, '#e8e2d0');
      for (var t = 0; t < 24; t++) { var a = t / 24 * TAU - PI / 2; seg(g, tx + Math.cos(a) * tr * 0.78, ty + Math.sin(a) * tr * 0.78, tx + Math.cos(a) * tr * 0.95, ty + Math.sin(a) * tr * 0.95, t % 6 ? 1.2 : 2.5, '#222'); }
      var pins = [21, 22];
      for (var pI = 0; pI < pins.length; pI++) { var pa = pins[pI] / 24 * TAU - PI / 2; circle(g, tx + Math.cos(pa) * tr * 0.66, ty + Math.sin(pa) * tr * 0.66, 5, '#c02020'); }
      var ha = 10.2 / 24 * TAU - PI / 2; seg(g, tx, ty, tx + Math.cos(ha) * tr * 0.7, ty + Math.sin(ha) * tr * 0.7, 3, '#111'); circle(g, tx, ty, 6, '#333');
      K.text(g, '定时', tx, ty + tr + 20, 12, '#e8e0c8');
      // VU 表 ×2
      for (var vI = 0; vI < 2; vI++) {
        var vx = 360 + vI * 104, vy = 392;
        rect(g, vx, vy, 90, 58, '#1a201c'); g.fillStyle = K.lin(g, 0, vy + 4, 0, vy + 54, ['#f4e8b8', '#e0cc88']); g.fillRect(vx + 5, vy + 5, 80, 48);
        g.beginPath(); g.arc(vx + 45, vy + 54, 38, PI * 1.2, PI * 1.8); stroke(g, 1.5, '#333');
        g.beginPath(); g.arc(vx + 45, vy + 54, 38, PI * 1.62, PI * 1.8); stroke(g, 3, '#c02020');
        seg(g, vx + 45, vy + 52, vx + 45 + Math.cos(PI * 1.3) * 40, vy + 52 + Math.sin(PI * 1.3) * 40, 1.5, '#111');
        K.text(g, 'VU', vx + 45, vy + 40, 10, '#333');
      }
      // 选择按钮 1～10
      for (var bI = 0; bI < 10; bI++) {
        var bx = 352 + (bI % 5) * 40, by = 476 + Math.floor(bI / 5) * 34;
        K.rr(g, bx, by, 30, 24, 3); g.fillStyle = bI === 2 ? '#e8d070' : '#d8d4c4'; g.fill(); rect(g, bx, by + 21, 30, 3, lo(0.4));
        K.text(g, String(bI + 1), bx + 15, by + 12, 11, '#222', { font: 'Georgia,serif' });
      }
      // 旋钮与拨动开关
      for (var kI = 0; kI < 4; kI++) { var kx = 224 + kI * 44, ky = 520; circle(g, kx, ky, 15, '#1a1a1a'); circle(g, kx - 3, ky - 3, 5, 'rgba(255,255,255,0.25)'); seg(g, kx, ky, kx + 8, ky - 10, 2, '#ddd'); }
      for (var sI = 0; sI < 6; sI++) { var sx2 = 214 + sI * 30; rect(g, sx2, 558, 16, 26, '#2a2e2c'); rect(g, sx2 + 6, sI % 2 ? 548 : 570, 4, 14, '#ccc'); }
      // 扬声器格栅
      rect(g, 390, 560, 170, 100, '#2a302c');
      for (var gI = 0; gI < 10; gI++) rect(g, 396, 566 + gI * 9, 158, 5, '#121614');
      // 底部检修门
      groove(g, BX + 20, 672, BW - 40, BB - 700, 4, 0.4);
      // 放送机背后连到墙里的线
      if (q.model >= 1) { g.beginPath(); g.moveTo(BX + BW - 16, 232); g.quadraticCurveTo(BX + BW - 10, 160, BX + BW + 6, 60); stroke(g, 5, '#1a1a1a'); }
    })();
    // ---- 铁路专用电话（锚点 720-920, 360-520）+ 振铃码表 ----
    (function () {
      var x = 730, y = 362, w = 104, h = 150;
      wallShadowObj(g, q, x, y, w, h, 0.4);
      g.beginPath(); g.rect(x, y, w, h); texFill(g, q, '#3a2210', TX.teak); bevel(g, x, y, w, h, 4, 0.22, 0.45);
      // 两只铃碗
      for (var b = 0; b < 2; b++) { var bx = x + 30 + b * 44; g.fillStyle = K.rad(g, bx - 5, y + 22, 2, 18, ['#f0e0a0', '#c8a040', '#7a5a20']); circle(g, bx, y + 26, 16, g.fillStyle); }
      circle(g, x + w / 2, y + 26, 4, '#2a2a2a');
      // 话筒（挂在左侧钩上）
      rect(g, x - 10, y + 50, 14, 8, '#222');
      g.fillStyle = '#141414'; K.rr(g, x - 22, y + 40, 16, 64, 6); g.fill(); ell(g, x - 14, y + 40, 12, 6, '#1a1a1a'); ell(g, x - 14, y + 104, 10, 5, '#1a1a1a');
      g.beginPath(); g.moveTo(x - 14, y + 104); g.bezierCurveTo(x - 30, y + 140, x + 10, y + 150, x + 20, y + 130); stroke(g, 3, '#222');
      // 送话口
      circle(g, x + w / 2, y + 82, 18, '#1a1a1a'); circle(g, x + w / 2, y + 82, 10, '#333');
      for (var hI = 0; hI < 6; hI++) { var ha = hI / 6 * TAU; circle(g, x + w / 2 + Math.cos(ha) * 5, y + 82 + Math.sin(ha) * 5, 1.3, '#111'); }
      // 摇柄（右）
      rect(g, x + w, y + 64, 12, 8, '#5a5a5a'); seg(g, x + w + 12, y + 68, x + w + 16, y + 96, 4, '#7a7a7a'); ell(g, x + w + 18, y + 100, 5, 9, '#2a1a10');
      K.text(g, '铁道电话', x + w / 2, y + 128, 11, '#e8d8a8');
      // 振铃码表（卡片）
      var cx = 856, cy = 372, cw = 62, ch = 96;
      g.save(); g.translate(cx + cw / 2, cy + ch / 2); g.rotate(0.03);
      rect(g, -cw / 2 + 3, -ch / 2 + 4, cw, ch, lo(0.3)); rect(g, -cw / 2, -ch / 2, cw, ch, '#f2ecd8');
      K.text(g, '振铃码', 0, -ch / 2 + 12, 10, '#a01818', { weight: 'bold' });
      K.text(g, '信号所', 0, -ch / 2 + 30, 9, '#222'); rect(g, -20, -ch / 2 + 40, 16, 3, '#222'); rect(g, 2, -ch / 2 + 40, 16, 3, '#222');
      K.text(g, '灯塔', 0, -ch / 2 + 58, 9, '#222'); rect(g, -24, -ch / 2 + 68, 16, 3, '#222'); circle(g, 2, -ch / 2 + 69.5, 2, '#222'); circle(g, 12, -ch / 2 + 69.5, 2, '#222');
      circle(g, 0, -ch / 2 + 3, 2.5, '#c02020');
      g.restore();
    })();
    // ---- 交换板（锚点 960-1200, 280-520）：一盏来电灯 ----
    (function () {
      var x = 966, y = 286, w = 226, h = 226;
      wallShadowObj(g, q, x, y, w, h, 0.4);
      g.beginPath(); g.rect(x, y, w, h); texFill(g, q, '#3a2210', TX.teak); bevel(g, x, y, w, h, 6, 0.2, 0.5);
      rect(g, x + 14, y + 14, w - 28, h - 28, '#1e1a16');
      K.text(g, '交 换 板', x + w / 2, y + 30, 13, '#e8d8a8');
      // 来电灯（琥珀色玻璃）
      circle(g, x + w / 2, y + 66, 20, '#5a4a20'); g.fillStyle = K.rad(g, x + w / 2 - 6, y + 60, 2, 18, ['#ffe8a0', '#d8902a', '#7a4010']); circle(g, x + w / 2, y + 66, 15, g.fillStyle);
      K.text(g, '来电', x + w / 2, y + 96, 11, '#d8c8a0');
      // 插孔排
      for (var r = 0; r < 2; r++) for (var c = 0; c < 5; c++) { var jx = x + 36 + c * 38, jy = y + 122 + r * 34; circle(g, jx, jy, 7, '#b8913e'); circle(g, jx, jy, 3.5, '#0a0a0a'); }
      // 拨动键
      for (var kI = 0; kI < 3; kI++) { var kx = x + 60 + kI * 52, ky = y + 186; rect(g, kx - 10, ky - 4, 20, 10, '#3a3a3a'); seg(g, kx, ky, kx + (kI === 1 ? 8 : -8), ky - 18, 4, '#d8d8d8'); }
      // 垂下的插头线
      g.lineCap = 'round';
      g.beginPath(); g.moveTo(x + 74, y + 156); g.bezierCurveTo(x + 70, y + 250, x + 130, y + 250, x + 112, y + 156); stroke(g, 3, '#5a2020');
      g.beginPath(); g.moveTo(x + 150, y + 156); g.quadraticCurveTo(x + 160, y + 240, x + 186, y + 190); stroke(g, 3, '#202a5a');
    })();
    // ---- 站务日志书架（锚点 1280-1640, 160-600）----
    (function () {
      var x = 1284, y = 150, w = 276, bot = R.base;
      if (q.light >= 1) { softRect(g, x + 8, y + 8, w, bot - y, 12, 0.4); K.contact(g, x + w / 2, bot, w * 0.6, 10, 0.6); }
      g.beginPath(); g.rect(x, y, w, bot - y); texFill(g, q, '#3a2210', TX.teak);
      g.fillStyle = K.lin(g, x, 0, x + w, 0, [hi(0.08), lo(0.3)]); g.fillRect(x, y, w, bot - y);
      rect(g, x + 10, y + 12, w - 20, 440, '#1e1208');
      var shelves = 4, sh = 440 / shelves;
      for (var s = 0; s < shelves; s++) {
        var sb = y + 12 + (s + 1) * sh;
        var r2 = K.rng(4310 + s);
        bookRow(g, q, x + 14, sb - 6, w - 28, sh - 14, r2, { uniform: 15, cols: ['#2a3a2a', '#3a2a1a', '#1e2a40', '#4a3a28', '#2a2420'], label: true });
        if (s === 3) { fillP(g, [x + w - 70, sb - 6, x + w - 54, sb - 6, x + w - 30, sb - sh + 20, x + w - 46, sb - sh + 20], '#3a1a10'); }
        rect(g, x + 10, sb - 6, w - 20, 8, '#4a2c14'); rect(g, x + 10, sb - 6, w - 20, 2, hi(0.2));
        if (q.light >= 1) { g.fillStyle = K.lin(g, 0, sb - sh + 4, 0, sb - sh + 30, [lo(0.5), lo(0)]); g.fillRect(x + 10, sb - sh + 2, w - 20, 26); }
      }
      // 下柜
      groove(g, x + 14, y + 470, w / 2 - 20, bot - y - 490, 4, 0.4); groove(g, x + w / 2 + 6, y + 470, w / 2 - 20, bot - y - 490, 4, 0.4);
      // 顶上的站长帽
      ell(g, x + 70, y - 4, 44, 8, '#141a2a'); g.fillStyle = K.lin(g, 0, y - 40, 0, y - 4, ['#2a3450', '#141a2a']); K.rr(g, x + 34, y - 40, 72, 36, 8); g.fill();
      rect(g, x + 34, y - 14, 72, 6, '#c8a24a'); fillP(g, [x + 40, y - 4, x + 100, y - 4, x + 112, y + 4, x + 30, y + 4], '#0a0a0a');
    })();
    // 地面：油毡（亚麻地板）+ 木条
    plankFloor(g, q, R, { pw: 90, seed: 4321, far: '#2a2018', near: '#4a3a2a', t: TX.floorL, ta: 0.7 });
    if (q.light >= 1) K.ao(g, 0, R.base - 2, W, 30, 24, 0.4, 't');
    floorSheen(g, q, R, 1700, 300, '#c8d4f0', 0.1);
    // ---- 写字台（锚点 720-1280, 560-720）+ 抽屉 + 录像机 ----
    var DX = 716, DW = 568, DT = 626, DB = 800;
    // 桌前的旧地毯
    (function () {
      var pts = floorQuad(R, 560, 1360, 1.06, 1.42);
      K.poly(g, pts); texFill(g, q, '#3a1a1a', TX.carpet); K.poly(g, pts); g.fillStyle = lo(0.25); g.fill();
      if (q.model >= 1) { var p2 = floorQuad(R, 590, 1330, 1.08, 1.39); K.poly(g, p2); stroke(g, 3, 'rgba(200,160,90,0.35)'); }
    })();
    (function () {
      if (q.light >= 1) K.contact(g, DX + DW / 2, DB, DW * 0.6, 16, 0.65);
      // 桌后的椅背
      chairBack(g, q, 880, 496, 130, 140, '#3a2412');
      var b = box(g, q, R, DX, DT, DW, 22, 0.86, { col: '#4a2c14', t: TX.oakH, topHi: 0.18 });
      // 桌腿 / 抽屉柜
      g.beginPath(); g.rect(DX + 10, DT + 22, DW - 20, 74); texFill(g, q, '#4a2a12', TX.teakH); g.fillStyle = K.lin(g, 0, DT + 22, 0, DT + 96, [lo(0.1), lo(0.35)]); g.fillRect(DX + 10, DT + 22, DW - 20, 74);
      // 抽屉（锚点 800-960, 640-696）：微微拉开，里面露出铝制剪接台与红色胶带
      var dx = 804, dw = 152, dy = DT + 28, dh = 54;
      rect(g, dx - 2, dy - 2, dw + 4, dh + 4, '#1a0e06');
      fillP(g, [dx - 6, dy - 10, dx + dw + 6, dy - 10, dx + dw, dy, dx, dy], '#140a04');
      // 抽屉里的东西（从缝里看到一角）
      fillP(g, [dx + 20, dy - 8, dx + 80, dy - 8, dx + 76, dy - 2, dx + 22, dy - 2], '#a8acb4');
      seg(g, dx + 30, dy - 6, dx + 70, dy - 6, 1.5, '#e8ecf0');
      ell(g, dx + 106, dy - 5, 14, 4, '#c02020'); ell(g, dx + 106, dy - 5, 6, 2, '#5a1010');
      g.beginPath(); g.rect(dx, dy, dw, dh); texFill(g, q, '#5a3418', TX.oakH); bevel(g, dx, dy, dw, dh, 3, 0.2, 0.45);
      g.fillStyle = metalGrad(g, dx + dw / 2 - 20, 0, dx + dw / 2 + 20, 0, '#c8a24a'); K.rr(g, dx + dw / 2 - 20, dy + dh / 2 - 4, 40, 8, 4); g.fill();
      for (var d2 = 0; d2 < 2; d2++) { var ox = d2 ? 1000 : 980 + 0; void ox; }
      var dx2 = 1000, dw2 = 152; groove(g, dx2, dy, dw2, dh, 3, 0.4); g.fillStyle = metalGrad(g, dx2 + dw2 / 2 - 20, 0, dx2 + dw2 / 2 + 20, 0, '#c8a24a'); K.rr(g, dx2 + dw2 / 2 - 20, dy + dh / 2 - 4, 40, 8, 4); g.fill();
      for (var lg = 0; lg < 2; lg++) { var lx = lg ? DX + DW - 40 : DX + 12; g.beginPath(); g.rect(lx, DT + 96, 28, DB - DT - 96); texFill(g, q, '#3a2210', TX.teak); g.fillStyle = K.lin(g, lx, 0, lx + 28, 0, [hi(0.08), lo(0.4)]); g.fillRect(lx, DT + 96, 28, DB - DT - 96); }
      void b;
      // —— 桌面上 ——
      var ty = DT - 2;
      // 站务日志（摊开）与钢笔
      fillP(g, [740, ty - 2, 870, ty - 2, 862, ty - 30, 748, ty - 30], '#efe6d0'); seg(g, 805, ty - 2, 805, ty - 30, 1.2, 'rgba(90,70,50,0.6)');
      if (q.model >= 1) for (var l = 0; l < 4; l++) { var ly = ty - 8 - l * 6; seg(g, 756, ly, 798, ly, 0.8, 'rgba(40,40,70,0.5)'); seg(g, 812, ly, 856, ly, 0.8, 'rgba(40,40,70,0.5)'); }
      seg(g, 830, ty - 10, 880, ty - 22, 3, '#111');
      // 剪接台（铝块，带 45° 斜槽）+ 单面刀片 + 红色胶带卷（锚点外，桌面左缘）
      g.fillStyle = metalGrad(g, 0, ty - 14, 0, ty, '#b8bcc4'); g.fillRect(890, ty - 12, 70, 12); fillP(g, [890, ty - 12, 960, ty - 12, 954, ty - 18, 896, ty - 18], '#d8dce2');
      seg(g, 916, ty - 18, 926, ty - 12, 1.2, '#4a4e54'); rect(g, 896, ty - 16, 58, 1.5, '#6a6e74');
      // 监控录像机（锚点 1000-1240, 600-696）+ 小屏
      var vx = 1012, vy = ty - 40;
      vcr(g, q, vx, vy, 216, 38, { col: '#2a2a2e', text: '--:--', digits: '#ff7040' });
      if (q.model >= 1) K.text(g, 'TIME LAPSE', vx + 40, vy + 32, 8, '#9a9aa0');
      var S = crt(g, q, 1060, vy - 92, 126, 92, { col: '#3a3a3e', draw: function (g2, sx, sy, sw, sh) { quadFeed(g2, sx, sy, sw, sh, {}); } });
      // 台灯
      var BL = bankLamp(g, q, 1250, ty - 2);
      MON2 = { scr: S, lamp: BL };
      // 茶杯
      cup(g, q, 976, ty - 4, 1.1, '#e8e0d0');
    })();
    // 煤油暖炉（左前）
    var HT = keroStove(g, q, 640, 930, 1.15);
    // 吊灯（白色珐琅罩）
    seg(g, 960, 0, 960, 120, 2, '#1a1a1a');
    g.fillStyle = K.lin(g, 0, 120, 0, 160, ['#e8e8e0', '#a8a8a0']); g.beginPath(); g.moveTo(920, 160); g.quadraticCurveTo(960, 104, 1000, 160); g.closePath(); g.fill();
    g.fillStyle = K.rad(g, 960, 162, 2, 30, ['#fffbe8', '#ffd890']); ell(g, 960, 160, 30, 6, g.fillStyle);
    // ---- 光照 ----
    var Lm = [
      { lin: [0, 0, W, 0], stops: [[0, 'rgba(70,60,52,0.12)'], [0.7, 'rgba(90,100,120,0.18)'], [1, 'rgba(120,130,160,0.3)']] },
      { x: 1700, y: 320, r: 620, ry: 520, c: '#c0cce8', i: 0.6, fall: 0.3 },
      { pts: [1536, 464, 1864, 464, 1920, 1080, 1300, 1080], c: '#a8b8e0', i: 0.28, fx0: 0, fy0: 464, fx1: 0, fy1: 1080, q: 1 },
      { x: 960, y: 200, r: 760, ry: 560, c: '#ffd8a8', i: 0.5, fall: 0.3 },
      { x: 1250, y: 680, r: 260, ry: 160, c: '#ffdca0', i: 0.35, q: 1 },
      { x: 380, y: 450, r: 360, ry: 380, c: '#e0d8c8', i: 0.18, q: 1 },
      { x: 640, y: 860, r: 260, ry: 160, c: '#ff9a50', i: 0.4 }
    ];
    lightMap(g, q, '#545260', Lm);
    windowGlow(g, q, Wn, 0.14);
    shaft(g, q, [1610, 190, 1860, 190, 1700, 1000, 1200, 1000], '#d0dcf8', 0.05, 0, 190, 0, 1000);
    glowRect(g, MON2.scr.x, MON2.scr.y, MON2.scr.w, MON2.scr.h, '#a0ffd0', 0.08);
    if (q.light >= 1) K.glow(g, MON2.scr.x + MON2.scr.w / 2, MON2.scr.y + MON2.scr.h / 2, 110, '#90d8c0', 0.18);
    bankLampGlow(g, q, MON2.lamp); keroGlow(g, q, HT); steam(g, q, HT.spout[0], HT.spout[1], 90, 0.2, 4341);
    if (q.light >= 1) { K.glow(g, 960, 166, 160, '#ffd890', 0.3); K.glow(g, 1079, 366, 26, '#ffb040', 0.25); }
    if (q.light >= 2) K.motes(g, K.rng(4331), 36, 1300, 200, 500, 600, '#e0e8ff', 0.3);
    finish(g, q, { vig: 0.5 });
  }
  var MON2 = null;
  DM.HDBG.def('stationmaster', {
    draw: function (g, q) { drawStationmaster(g, q); },
    lights: [LT(1700, 320, 240, '#c0cce8', 0.45, 0, 'window'), LT(960, 160, 200, '#ffd8a8', 0.5, 0.03, 'lamp'), LT(1250, 640, 110, '#ffdca0', 0.45, 0.02, 'lamp'), LT(1123, 560, 90, '#90e0c8', 0.35, 0.08, 'screen'), LT(1079, 352, 40, '#ffb040', 0.3, 0, 'glow')],
    key: { x: 0.5, color: '#e4e4e0', amb: '#363444', rim: 0.45 },
    outdoor: false
  });


  /* ================================================================
   * 餐厅 dining（原一等候车室）；party = 第二章圣诞告别派对
   * ================================================================ */
  // 水晶吊灯
  function chandelier(g, q, cx, y0, w) {
    var bulbs = [], drops = M(q, 6, 14, 24), r = K.rng(4401);
    seg(g, cx, 0, cx, y0 + 30, 3, '#5a4420');
    g.fillStyle = metalGrad(g, cx - 12, 0, cx + 12, 0, '#c8a24a'); K.rr(g, cx - 10, y0 + 24, 20, 60, 8); g.fill();
    ell(g, cx, y0 + 90, 26, 10, '#a8822e');
    var tiers = [[w * 0.5, y0 + 104, 8], [w * 0.3, y0 + 66, 6]];
    for (var t = 0; t < tiers.length; t++) {
      var rx = tiers[t][0], yy = tiers[t][1], n = tiers[t][2];
      // 臂（前后两半，用椭圆排布）
      for (var i = 0; i < n; i++) {
        var a = i / n * TAU, bx = cx + Math.cos(a) * rx, by = yy + Math.sin(a) * rx * 0.18;
        g.beginPath(); g.moveTo(cx, yy - 6); g.quadraticCurveTo((cx + bx) / 2, by + 26, bx, by); stroke(g, 3, '#b8913e');
        rect(g, bx - 4, by - 14, 8, 14, '#f4ecd8');
        bulbs.push([bx, by - 20]);
        g.fillStyle = K.rad(g, bx, by - 20, 1, 7, ['#fffbe8', '#ffd890']); K.ellipse(g, bx, by - 20, 4.5, 7); g.fill();
        ell(g, bx, by, 8, 3, '#c8a24a');
      }
      // 水晶垂饰
      for (var d = 0; d < drops; d++) {
        var a2 = d / drops * TAU, dx = cx + Math.cos(a2) * rx * 0.92, dy = yy + Math.sin(a2) * rx * 0.16 + 10, len = 10 + (d % 3) * 8;
        seg(g, dx, dy, dx, dy + len, 1, 'rgba(230,240,255,0.6)');
        fillP(g, [dx, dy + len, dx + 3.5, dy + len + 6, dx, dy + len + 13, dx - 3.5, dy + len + 6], 'rgba(235,245,255,0.85)');
      }
    }
    // 下部的水晶球
    fillP(g, [cx - 12, y0 + 120, cx + 12, y0 + 120, cx, y0 + 150], 'rgba(230,240,255,0.8)');
    void r;
    return { bulbs: bulbs, cx: cx, cy: y0 + 96 };
  }
  function chandelierGlow(g, q, C) {
    g.save(); g.globalCompositeOperation = 'lighter';
    for (var i = 0; i < C.bulbs.length; i++) { var b = C.bulbs[i]; g.fillStyle = K.rad(g, b[0], b[1], 0, 18, ['rgba(255,240,200,0.7)', 'rgba(255,200,120,0)']); g.fillRect(b[0] - 18, b[1] - 18, 36, 36); }
    g.restore();
    if (q.light >= 1) K.glow(g, C.cx, C.cy, 300, '#ffd090', 0.3);
  }
  // 窗帘（束起）
  function drape(g, q, x, y, w, h, col, side) {
    var r = K.rng(4410 + x);
    g.beginPath(); g.moveTo(x, y);
    g.lineTo(x + w, y);
    var tie = y + h * 0.55, pinch = side < 0 ? x + w * 0.35 : x + w * 0.65;
    g.quadraticCurveTo(x + w * (side < 0 ? 0.9 : 1.05), tie - h * 0.2, pinch + w * 0.15, tie);
    g.quadraticCurveTo(x + w * (side < 0 ? 0.75 : 1.1), y + h * 0.8, x + w * (side < 0 ? 0.9 : 1.0), y + h);
    g.lineTo(x + w * (side < 0 ? 0 : 0.1), y + h);
    g.quadraticCurveTo(x - w * 0.1, y + h * 0.8, pinch - w * 0.2, tie);
    g.quadraticCurveTo(x - w * 0.05, tie - h * 0.2, x, y);
    g.closePath();
    texFill(g, q, col, TX.wool);
    g.save(); g.clip();
    for (var f = 0; f < 6; f++) { var fx = x + w * (f + 0.5) / 6; g.fillStyle = K.lin(g, fx - 10, 0, fx + 10, 0, [lo(0), lo(0.35), hi(0.08), lo(0)]); g.fillRect(fx - 10, y, 20, h); }
    g.fillStyle = K.lin(g, 0, y, 0, y + h, [lo(0.1), lo(0.4)]); g.fillRect(x - w, y, w * 3, h);
    g.restore();
    ell(g, pinch, tie, w * 0.4, 7, '#c8a24a');
    void r;
  }
  // 立式钢琴
  function uprightPiano(g, q, R, x, y, w, bot) {
    if (q.light >= 1) { softRect(g, x + 6, y + 6, w, bot - y, 10, 0.35); K.contact(g, x + w / 2, bot, w * 0.6, 12, 0.65); }
    var kb = y + (bot - y) * 0.52;
    g.beginPath(); g.rect(x, y, w, kb - y - 6); texFill(g, q, '#1a0e08', TX.teak);
    g.fillStyle = K.lin(g, x, y, x + w, kb, ['rgba(255,230,200,0.14)', 'rgba(0,0,0,0)', 'rgba(255,230,200,0.06)', 'rgba(0,0,0,0.3)']); g.fillRect(x, y, w, kb - y - 6);
    rect(g, x - 6, y - 10, w + 12, 12, '#120804'); rect(g, x - 6, y - 10, w + 12, 2, hi(0.25));
    groove(g, x + 20, y + 26, w * 0.42, (kb - y) * 0.55, 3, 0.4); groove(g, x + w * 0.54, y + 26, w * 0.42, (kb - y) * 0.55, 3, 0.4);
    if (q.model >= 1) { g.strokeStyle = 'rgba(200,160,90,0.35)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(x + w * 0.5 - 30, y + 60); g.bezierCurveTo(x + w * 0.5 - 10, y + 40, x + w * 0.5 + 10, y + 80, x + w * 0.5 + 30, y + 60); g.stroke(); }
    // 谱架 + 乐谱
    rect(g, x + w * 0.28, kb - 84, w * 0.44, 6, '#0e0604');
    fillP(g, [x + w * 0.32, kb - 80, x + w * 0.5, kb - 84, x + w * 0.5, kb - 140, x + w * 0.33, kb - 134], '#efe6cc');
    fillP(g, [x + w * 0.5, kb - 84, x + w * 0.68, kb - 80, x + w * 0.67, kb - 134, x + w * 0.5, kb - 140], '#e6dcc0');
    if (q.model >= 1) for (var st = 0; st < 4; st++) { seg(g, x + w * 0.34, kb - 128 + st * 12, x + w * 0.49, kb - 130 + st * 12, 0.8, 'rgba(30,30,30,0.6)'); seg(g, x + w * 0.51, kb - 130 + st * 12, x + w * 0.66, kb - 128 + st * 12, 0.8, 'rgba(30,30,30,0.6)'); }
    // 键盘（透视向内收）
    var kd = 0.93, a = R.p(x + 10, kb, kd), b = R.p(x + w - 10, kb, kd);
    fillP(g, [x + 4, kb + 22, x + w - 4, kb + 22, b[0], b[1] + 12, a[0], a[1] + 12], '#f4f0e6');
    var nk = M(q, 20, 40, 52);
    for (var k = 1; k < nk; k++) { var t = k / nk; seg(g, lerp(x + 4, x + w - 4, t), kb + 22, lerp(a[0], b[0], t), a[1] + 12, 1, 'rgba(60,50,40,0.5)'); }
    for (var bk = 0; bk < nk; bk++) { if ([1, 2, 4, 5, 6][bk % 7 < 5 ? bk % 7 : 0] && bk % 7 !== 3 && bk % 7 !== 0) { var t2 = (bk + 0.7) / nk; var bx0 = lerp(a[0], b[0], t2), bx1 = lerp(x + 4, x + w - 4, t2); fillP(g, [bx0 - 2, a[1] + 12, bx0 + 3, a[1] + 12, bx1 + 3, kb + 12, bx1 - 3, kb + 12], '#111'); } }
    rect(g, x - 4, kb + 22, w + 8, 18, '#120804'); rect(g, x - 4, kb + 22, w + 8, 2, hi(0.3));
    // 下半身 + 踏板
    g.beginPath(); g.rect(x + 8, kb + 40, w - 16, bot - kb - 40); texFill(g, q, '#160a06', TX.teak);
    g.fillStyle = K.lin(g, 0, kb + 40, 0, bot, [lo(0.1), lo(0.45)]); g.fillRect(x + 8, kb + 40, w - 16, bot - kb - 40);
    groove(g, x + 30, kb + 60, w - 60, bot - kb - 110, 3, 0.35);
    for (var p = 0; p < 3; p++) rect(g, x + w / 2 - 34 + p * 26, bot - 22, 14, 8, '#c8a24a');
    for (var lg = 0; lg < 2; lg++) { var lx = lg ? x + w - 34 : x + 8; g.fillStyle = cylGrad(g, lx, 26, '#1a0e08'); g.fillRect(lx, kb + 40, 26, bot - kb - 40); }
    return { kb: kb };
  }
  // 烛台（三枝）
  function candelabra(g, q, x, by, s, lit) {
    var fl = [];
    ell(g, x, by, 22 * s, 6 * s, '#8a6a2a');
    g.fillStyle = metalGrad(g, x - 5 * s, 0, x + 5 * s, 0, '#d8b860'); g.fillRect(x - 4 * s, by - 70 * s, 8 * s, 70 * s);
    g.beginPath(); g.moveTo(x - 36 * s, by - 74 * s); g.quadraticCurveTo(x, by - 40 * s, x + 36 * s, by - 74 * s); stroke(g, 4 * s, '#c8a24a');
    var xs = [x - 36 * s, x, x + 36 * s];
    for (var i = 0; i < 3; i++) {
      var cy = by - (i === 1 ? 90 : 74) * s;
      ell(g, xs[i], cy, 9 * s, 3 * s, '#c8a24a');
      g.fillStyle = cylGrad(g, xs[i] - 5 * s, 10 * s, '#f4ecd8'); g.fillRect(xs[i] - 5 * s, cy - 44 * s, 10 * s, 44 * s);
      seg(g, xs[i], cy - 44 * s, xs[i], cy - 49 * s, 1.2, '#222');
      if (lit) { K.flame(g, q, xs[i], cy - 47 * s, 18 * s, { glow: 3, a: 0.4 }); fl.push([xs[i], cy - 56 * s]); }
    }
    return fl;
  }
  // 气球（一束）
  function balloons(g, q, x, by, n, seed) {
    var r = K.rng(seed), cols = ['#c8202a', '#e8c040', '#2a6ac0', '#e8e8f0', '#2a9a4a', '#d86aa0'];
    for (var i = 0; i < n; i++) {
      var bx = x + r.range(-60, 60), byy = by - r.range(200, 330), rr = r.range(26, 34), c = cols[i % cols.length];
      g.beginPath(); g.moveTo(x + r.range(-6, 6), by); g.bezierCurveTo(x, by - 80, bx + r.range(-20, 20), byy + rr + 60, bx, byy + rr + 6); stroke(g, 1.2, 'rgba(230,230,230,0.7)');
      g.fillStyle = K.rad(g, bx - rr * 0.35, byy - rr * 0.35, 2, rr * 1.2, [K.shade(c, 0.45), c, K.shade(c, -0.45)]);
      K.ellipse(g, bx, byy, rr, rr * 1.15); g.fill();
      fillP(g, [bx - 4, byy + rr * 1.15 + 4, bx + 4, byy + rr * 1.15 + 4, bx, byy + rr * 1.15 - 2], K.shade(c, -0.2));
      ell(g, bx - rr * 0.35, byy - rr * 0.45, rr * 0.2, rr * 0.3, 'rgba(255,255,255,0.45)');
    }
    // 压在地上的小沙袋
    K.rr(g, x - 12, by - 14, 24, 16, 4); g.fillStyle = '#c8a24a'; g.fill();
  }
  // 三角旗串
  function pennants(g, q, x0, y0, x1, y1, sag, n, seed) {
    var r = K.rng(seed), cols = ['#c8202a', '#f0e8d8', '#2a6a3a', '#e8c040', '#2a4a8a'];
    var cx = (x0 + x1) / 2, cy = (y0 + y1) / 2 + sag;
    g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo(cx, cy, x1, y1); stroke(g, 1.5, 'rgba(60,40,20,0.8)');
    for (var i = 0; i < n; i++) {
      var t = (i + 0.5) / n, bx = (1 - t) * (1 - t) * x0 + 2 * t * (1 - t) * cx + t * t * x1, by = (1 - t) * (1 - t) * y0 + 2 * t * (1 - t) * cy + t * t * y1;
      fillP(g, [bx - 14, by, bx + 14, by, bx + r.range(-2, 2), by + 34], cols[i % cols.length]);
      fillP(g, [bx - 14, by, bx + 14, by, bx + 10, by + 6, bx - 10, by + 6], lo(0.15));
    }
  }
  // 摄像机三脚架（电视台的肩扛摄像机）
  function tvCamera(g, q, x, by, h, faceLeft) {
    var top = by - h, sgn = faceLeft ? 1 : -1;
    if (q.light >= 1) K.contact(g, x, by, 90, 10, 0.5);
    g.lineCap = 'round';
    seg(g, x, top + 40, x - 70, by, 6, '#2a2a2e'); seg(g, x, top + 40, x + 70, by, 6, '#2a2a2e'); seg(g, x, top + 40, x + 8, by + 6, 6, '#1e1e22');
    seg(g, x - 36, top + h * 0.6, x + 38, top + h * 0.6, 3, '#3a3a3e');
    rect(g, x - 14, top + 20, 28, 24, '#2a2a2e');
    // 机身
    g.save(); g.translate(x, top); g.scale(sgn, 1);
    g.fillStyle = K.lin(g, 0, -40, 0, 20, ['#5a5a60', '#2a2a2e']); K.rr(g, -60, -36, 120, 54, 8); g.fill();
    g.fillStyle = K.lin(g, 0, -30, 0, 10, ['#2a2a2e', '#0a0a0c']); K.rr(g, -110, -30, 56, 40, 6); g.fill();
    ell(g, -112, -10, 8, 20, '#14141a'); ell(g, -112, -10, 5, 14, '#3a4a6a'); ell(g, -114, -16, 2, 5, 'rgba(200,220,255,0.6)');
    rect(g, -20, -60, 70, 22, '#3a3a40'); rect(g, 52, -32, 26, 34, '#1e1e22');
    circle(g, 40, -48, 3, '#ff3020');
    g.restore();
  }

  function drawDining(g, q, v) {
    setKey(-0.1);
    var party = v === 'party', R = Room(960, 470, 772, 1500), rnd = K.rng(4420);
    shell(g, q, R, { ceil: 30, wain: 612, wallCol: '#2e3c32', wallT: TX.paperD, wainCol: '#3a2412', pw: 160, trim: '#2a180a', picRail: 120 });
    // 天花的线脚（双层）
    rect(g, 0, 46, W, 8, '#4a3018'); rect(g, 0, 46, W, 2, hi(0.2));
    // ---- 拱窗三联（锚点 560-1360, 160-480）----
    var wins = [[592, 196, 132, 336, 66], [770, 172, 380, 360, 190], [1196, 196, 132, 336, 66]], WN = [];
    for (var i = 0; i < wins.length; i++) { var w0 = wins[i]; WN.push(wWindow(g, q, w0[0], w0[1], w0[2], w0[3], { kind: party ? 'night' : 'sea', seed: 4421 + i, cols: i === 1 ? 3 : 1, rows: 3, frame: '#e8e0cc', ft: null, fw: 16, arch: w0[4], horizon: 0.5, muntin: '#e4dcc8' })); }
    drape(g, q, 488, 140, 112, 480, '#8a2430', -1); drape(g, q, 1320, 140, 112, 480, '#8a2430', 1);
    rect(g, 500, 132, 920, 10, '#b8913e'); circle(g, 500, 137, 9, '#c8a24a'); circle(g, 1420, 137, 9, '#c8a24a');
    // 墙上的老照片（蒸汽机车，1932）
    (function () {
      var x = 1430, y = 230, w = 90, h = 70;
      wallShadowObj(g, q, x, y, w, h, 0.4);
      rect(g, x - 8, y - 8, w + 16, h + 16, '#b8913e'); rect(g, x, y, w, h, '#c8bca0');
      g.fillStyle = 'rgba(60,50,40,0.85)'; K.poly(g, [x + 10, y + 52, x + 70, y + 52, x + 70, y + 30, x + 56, y + 30, x + 56, y + 22, x + 30, y + 22, x + 30, y + 34, x + 10, y + 36]); g.fill();
      circle(g, x + 24, y + 54, 7, 'rgba(40,30,20,0.9)'); circle(g, x + 44, y + 54, 7, 'rgba(40,30,20,0.9)'); circle(g, x + 62, y + 54, 7, 'rgba(40,30,20,0.9)');
      K.blob(g, x + 38, y + 14, 14, '#ffffff', 0.4);
    })();
    // ---- 立式钢琴（锚点 1520-1880, 440-800）----
    var PI2 = uprightPiano(g, q, R, 1546, 452, 314, R.base);
    // 钢琴上：小烛台、相框
    var pianoFl = candelabra(g, q, 1600, 440, 0.7, party);
    (function () { var x = 1740, y = 382, w = 70, h = 56; rect(g, x, y, w, h, '#c8a24a'); rect(g, x + 6, y + 6, w - 12, h - 12, '#8a8070'); K.blob(g, x + w / 2, y + h / 2, 18, '#e8dcc0', 0.5); fillP(g, [x + 14, y + h, x + w - 14, y + h, x + w / 2, y + h + 6], '#8a6a2a'); })();
    // 钢琴凳
    (function () { var x = 1610, y = 760, w = 180; box(g, q, R, x, y, w, 24, 0.94, { col: '#1a0e08', t: TX.teakH }); for (var l = 0; l < 2; l++) { var lx = l ? x + w - 20 : x + 6; g.fillStyle = cylGrad(g, lx, 14, '#1a0e08'); g.fillRect(lx, y + 24, 14, 64); } if (q.light >= 1) K.contact(g, x + w / 2, y + 90, w * 0.6, 8, 0.6); })();
    // 地板：人字拼 → 用木地板 + 大地毯
    plankFloor(g, q, R, { pw: 56, seed: 4431, far: '#2a180c', near: '#5a3a20', t: TX.floor });
    if (q.light >= 1) K.ao(g, 0, R.base - 2, W, 30, 24, 0.4, 't');
    var CP = floorQuad(R, 380, 1540, 1.03, 1.9);
    K.poly(g, CP); texFill(g, q, '#4a141c', TX.carpet); K.poly(g, CP); g.fillStyle = lo(0.18); g.fill();
    if (q.model >= 1) { var CP2 = floorQuad(R, 420, 1500, 1.05, 1.8); K.poly(g, CP2); stroke(g, 4, 'rgba(201,162,90,0.45)'); }
    floorSheen(g, q, R, 960, 360, '#c8d4f0', 0.08);
    // ---- 圣诞树（锚点 80-400, 200-880）----
    var TRd = xmasTree(g, q, 240, 872, 650, 300, 4441);
    // 派对装饰：三角旗、彩灯、气球
    var FL = null;
    if (party) {
      pennants(g, q, 60, 70, 760, 90, 70, 12, 4451); pennants(g, q, 1160, 90, 1880, 70, 70, 12, 4452);
      FL = fairyLights(g, q, [520, 150, 960, 156, 1400, 150], 16, 30, 4453, { r: 4 });
    }
    // ---- 长桌（锚点 480-1520, 600-840）----
    var TX0 = 470, TX1 = 1530, TT = 690, TB = 870;
    // 桌后的椅背
    for (var c = 0; c < 5; c++) chairBack(g, q, 560 + c * 190, 560, 110, 150, '#3a1e10');
    if (q.light >= 1) K.contact(g, (TX0 + TX1) / 2, TB, (TX1 - TX0) * 0.55, 18, 0.65);
    var tb = boxGeo(R, TX0, TT, TX1 - TX0, 24, 0.84);
    if (party) {
      // 白桌布（顶面 + 垂下的布）
      K.poly(g, tb.top); texFill(g, q, '#ece8e0', TX.linen); K.poly(g, tb.top); g.fillStyle = K.lin(g, 0, tb.tl[1], 0, TT, [lo(0.06), hi(0.08)]); g.fill();
      g.beginPath(); g.moveTo(TX0 - 6, TT); g.lineTo(TX1 + 6, TT);
      for (var f = 0; f <= 16; f++) { var fx = TX1 + 6 - (TX1 - TX0 + 12) * f / 16; g.lineTo(fx, TT + 112 + (f % 2 ? 8 : 0)); }
      g.closePath(); texFill(g, q, '#ece8e0', TX.linen);
      g.save(); g.clip();
      for (var fo = 0; fo < 16; fo++) { var fx2 = TX0 + (TX1 - TX0) * (fo + 0.5) / 16; g.fillStyle = K.lin(g, fx2 - 30, 0, fx2 + 30, 0, [lo(0), lo(0.18), hi(0.06), lo(0)]); g.fillRect(fx2 - 30, TT, 60, 130); }
      g.fillStyle = K.lin(g, 0, TT, 0, TT + 120, [hi(0.05), lo(0.2)]); g.fillRect(TX0 - 10, TT, TX1 - TX0 + 20, 130);
      g.restore();
      for (var lg = 0; lg < 2; lg++) { var lx = lg ? TX1 - 50 : TX0 + 24; g.fillStyle = cylGrad(g, lx, 26, '#2a160a'); g.fillRect(lx, TT + 116, 26, TB - TT - 116); }
    } else {
      K.poly(g, tb.top); texFill(g, q, '#3a2010', TX.teakH); K.poly(g, tb.top); g.fillStyle = K.lin(g, 0, tb.tl[1], 0, TT, [hi(0.02), hi(0.16)]); g.fill();
      // 桌面倒影（窗光）
      if (q.light >= 1) { g.save(); g.globalCompositeOperation = 'lighter'; K.poly(g, tb.top); g.clip(); g.fillStyle = K.lin(g, 0, tb.tl[1], 0, TT, ['rgba(200,214,240,0.18)', 'rgba(200,214,240,0.02)']); g.fillRect(770, tb.tl[1], 380, TT - tb.tl[1]); g.restore(); }
      g.beginPath(); g.rect(TX0, TT, TX1 - TX0, 24); texFill(g, q, '#2a160a', TX.teakH); rect(g, TX0, TT, TX1 - TX0, 2, hi(0.3));
      g.beginPath(); g.rect(TX0 + 20, TT + 24, TX1 - TX0 - 40, 40); texFill(g, q, '#2a160a', TX.teakH); g.fillStyle = lo(0.35); g.fillRect(TX0 + 20, TT + 24, TX1 - TX0 - 40, 40);
      for (var lg2 = 0; lg2 < 4; lg2++) { var lx2 = [TX0 + 24, TX0 + 330, TX1 - 356, TX1 - 50][lg2]; g.fillStyle = cylGrad(g, lx2, 26, '#2a160a'); g.fillRect(lx2, TT + 24, 26, TB - TT - 24); rect(g, lx2 - 3, TT + 100, 32, 10, '#1e1008'); }
      // 蕾丝桌旗
      var rn = boxGeo(R, 600, TT, 720, 24, 0.84);
      K.poly(g, [600, TT, 1320, TT, rn.tr[0], rn.tr[1], rn.tl[0], rn.tl[1]]); g.fillStyle = 'rgba(240,234,220,0.9)'; g.fill();
      fillP(g, [600, TT, 640, TT, 640, TT + 34, 600, TT + 34], 'rgba(240,234,220,0.85)'); fillP(g, [1280, TT, 1320, TT, 1320, TT + 34, 1280, TT + 34], 'rgba(240,234,220,0.85)');
      if (q.model >= 1) for (var sc = 0; sc < 2; sc++) { circle(g, 620 + sc * 680, TT + 36, 8, 'rgba(240,234,220,0.85)'); }
    }
    // —— 桌上 ——
    var ty = TT - 10, flames = [];
    if (party) {
      // 盘子、酒杯沿桌排开
      for (var pl = 0; pl < 8; pl++) {
        var px = 540 + pl * 124; if (px > 840 && px < 1120) continue;
        ell(g, px, ty + 2, 34, 8, '#d8d4cc'); ell(g, px, ty + 1, 28, 6, '#f4f2ee');
        // 盘里的一块蛋糕
        if (pl % 2 === 0) { g.fillStyle = '#f2e4c6'; K.ellipse(g, px - 4, ty - 4, 10, 8); g.fill(); g.strokeStyle = '#c88a48'; g.lineWidth = 2; g.beginPath(); g.arc(px - 4, ty - 4, 5, 0, TAU * 0.8); g.stroke(); }
        // 高脚杯
        var gx = px + 40; seg(g, gx, ty, gx, ty - 22, 2, 'rgba(230,240,250,0.7)'); ell(g, gx, ty, 8, 2.5, 'rgba(230,240,250,0.5)');
        g.beginPath(); g.moveTo(gx - 10, ty - 44); g.quadraticCurveTo(gx - 10, ty - 22, gx, ty - 22); g.quadraticCurveTo(gx + 10, ty - 22, gx + 10, ty - 44); g.closePath(); g.fillStyle = 'rgba(220,235,250,0.3)'; g.fill(); g.strokeStyle = 'rgba(240,248,255,0.6)'; g.lineWidth = 1.2; g.stroke();
        g.fillStyle = 'rgba(230,200,120,0.55)'; g.fillRect(gx - 8, ty - 36, 16, 12);
      }
      flames = flames.concat(candelabra(g, q, 700, ty + 4, 1, true), candelabra(g, q, 1240, ty + 4, 1, true));
      // 切开的长条雾笛卷（锚点 880-1080, 560-640）：长木板 + 切块
      var bx0 = 830, bx1 = 1110;
      fillP(g, [bx0, ty + 4, bx1, ty + 4, bx1 - 10, ty - 14, bx0 + 10, ty - 14], '#8a6036'); rect(g, bx0, ty + 4, bx1 - bx0, 8, '#5a3a1e');
      var nS = 7, sw = (bx1 - bx0 - 40) / nS;
      for (var sl = 0; sl < nS; sl++) {
        var sx = bx0 + 20 + sl * sw + (sl > 3 ? 8 : 0);
        swissRoll(g, q, sx, ty - 2, sw - 6, 22, true);
      }
      // 砂糖夜枭 + 刀
      ell(g, 1010, ty - 50, 9, 12, '#f8f4ec'); circle(g, 1006, ty - 54, 3, '#3a2a1a'); circle(g, 1014, ty - 54, 3, '#3a2a1a'); fillP(g, [1003, ty - 62, 1006, ty - 70, 1009, ty - 61], '#f8f4ec'); fillP(g, [1011, ty - 61, 1014, ty - 70, 1017, ty - 62], '#f8f4ec');
      g.fillStyle = metalGrad(g, 0, ty + 10, 0, ty + 18, '#d8dce4'); K.poly(g, [870, ty + 12, 980, ty + 8, 990, ty + 12, 870, ty + 18]); g.fill(); rect(g, 840, ty + 10, 34, 9, '#2a1a10');
    } else {
      // 烛台（未点）+ 玻璃罩蛋糕台（锚点 880-1080, 560-640）
      candelabra(g, q, 700, ty + 4, 1, false); candelabra(g, q, 1240, ty + 4, 1, false);
      var sx2 = 980;
      ell(g, sx2, ty + 2, 60, 10, 'rgba(0,0,0,0.3)');
      g.fillStyle = metalGrad(g, sx2 - 10, 0, sx2 + 10, 0, '#d8d8dc'); g.fillRect(sx2 - 6, ty - 36, 12, 36); ell(g, sx2, ty, 30, 6, '#c8c8cc');
      ell(g, sx2, ty - 38, 74, 10, '#e8e8ec'); ell(g, sx2, ty - 40, 70, 8, '#f8f8fa');
      swissRoll(g, q, sx2 - 56, ty - 42, 104, 16, true);
      g.save(); g.beginPath(); g.moveTo(sx2 - 70, ty - 40); g.quadraticCurveTo(sx2 - 72, ty - 118, sx2, ty - 122); g.quadraticCurveTo(sx2 + 72, ty - 118, sx2 + 70, ty - 40); g.closePath();
      g.fillStyle = K.lin(g, sx2 - 70, 0, sx2 + 70, 0, ['rgba(255,255,255,0.3)', 'rgba(220,230,240,0.05)', 'rgba(255,255,255,0.22)']); g.fill(); g.strokeStyle = 'rgba(255,255,255,0.55)'; g.lineWidth = 1.5; g.stroke(); g.restore();
      circle(g, sx2, ty - 126, 5, '#d8d8dc');
      // 花瓶（一品红）
      g.fillStyle = cylGrad(g, 1360, 40, '#e8e4dc'); K.rr(g, 1360, ty - 40, 40, 44, 8); g.fill();
      for (var pf = 0; pf < 6; pf++) { var a = pf / 6 * TAU; ell(g, 1380 + Math.cos(a) * 26, ty - 56 + Math.sin(a) * 12, 16, 8, '#b01828'); }
      circle(g, 1380, ty - 56, 6, '#e8c040');
      for (var nap = 0; nap < 4; nap++) { var nx = [560, 820, 1120, 1460][nap]; fillP(g, [nx - 18, ty + 2, nx + 18, ty + 2, nx + 10, ty - 30, nx - 10, ty - 30], '#e8e0d0'); }
    }
    // 派对：气球、摄像机三脚架
    if (party) {
      balloons(g, q, 470, 900, 5, 4461); balloons(g, q, 1500, 860, 4, 4462);
      tvCamera(g, q, 1700, 990, 300, true);
      // 散落的彩带
      if (q.model >= 1) for (var cf = 0; cf < 40; cf++) { var cx = 300 + rnd() * 1400, cy = 900 + rnd() * 170; rect(g, cx, cy, 8, 3, ['#c8202a', '#e8c040', '#2a6ac0', '#2a9a4a'][cf % 4]); }
    }
    // ---- 水晶吊灯（锚点 800-1120, 24-184）----
    var CH = chandelier(g, q, 960, 26, 300);
    // ---- 光照 ----
    var Lm = [
      { lin: [0, 0, 0, H], stops: [[0, 'rgba(60,50,40,0.15)'], [1, 'rgba(70,60,60,0.2)']] },
      { x: 960, y: 330, r: 640, ry: 460, c: party ? '#6a78a0' : '#c0cce4', i: party ? 0.3 : 0.55, fall: 0.35 },
      { pts: [770, 540, 1150, 540, 1320, 1080, 600, 1080], c: '#a8b8e0', i: party ? 0.12 : 0.22, fx0: 0, fy0: 540, fx1: 0, fy1: 1080, q: 1 },
      { x: 960, y: 140, r: 900, ry: 640, c: '#ffd09a', i: party ? 0.7 : 0.55, fall: 0.3 },
      { x: 240, y: 560, r: 300, ry: 400, c: '#ffc890', i: 0.35, q: 1 },
      { x: 1700, y: 480, r: 320, ry: 340, c: '#ffd8b0', i: party ? 0.35 : 0.15, q: 1 }
    ];
    if (party) { Lm.push({ x: 700, y: 580, r: 300, ry: 220, c: '#ffb060', i: 0.45 }); Lm.push({ x: 1240, y: 580, r: 300, ry: 220, c: '#ffb060', i: 0.45 }); }
    lightMap(g, q, party ? '#4a3c44' : '#4c4652', Lm);
    for (i = 0; i < WN.length; i++) windowGlow(g, q, WN[i], party ? 0.08 : 0.14);
    shaft(g, q, [780, 200, 1140, 200, 1300, 1000, 640, 1000], '#d0dcf8', party ? 0.02 : 0.05, 0, 200, 0, 1000);
    chandelierGlow(g, q, CH);
    treeGlow(g, q, TRd);
    if (FL) bulbsGlow(g, q, FL, 4, 0.55);
    if (q.light >= 1) for (var fI = 0; fI < flames.length; fI++) K.glow(g, flames[fI][0], flames[fI][1], 60, '#ffb050', 0.25);
    if (party && q.light >= 1) for (var pf2 = 0; pf2 < pianoFl.length; pf2++) K.glow(g, pianoFl[pf2][0], pianoFl[pf2][1], 50, '#ffb050', 0.25);
    if (q.light >= 2) K.motes(g, K.rng(4471), 40, 760, 220, 400, 600, '#e8f0ff', 0.25);
    void PI2;
    finish(g, q, { vig: 0.5 });
  }
  DM.HDBG.def('dining', {
    draw: function (g, q, v) { drawDining(g, q, v); },
    lights: function (v) {
      var L = [LT(960, 120, 260, '#ffd09a', 0.6, 0.03, 'lamp'), LT(960, 330, 260, '#c0cce4', v === 'party' ? 0.25 : 0.45, 0, 'window'), LT(240, 520, 150, '#ffd890', 0.4, 0.2, 'glow')];
      if (v === 'party') L.push(LT(700, 590, 120, '#ffb050', 0.55, 0.4, 'candle'), LT(1240, 590, 120, '#ffb050', 0.55, 0.4, 'candle'), LT(960, 156, 300, '#ffd0e0', 0.3, 0.15, 'glow'), LT(1600, 380, 80, '#ffb050', 0.45, 0.4, 'candle'));
      return L;
    },
    key: function (v) { return v === 'party' ? { x: 0, color: '#ffc890', amb: '#34283a', rim: 0.6 } : { x: -0.1, color: '#f0e0c8', amb: '#363444', rim: 0.5 }; },
    outdoor: false
  });

  /* ================================================================
   * 甜点工房 patisserie（原小卖部和行李房）
   * ================================================================ */
  // 白瓷砖墙（错缝小方砖）
  function tileWall(g, q, x, y, w, h, o) {
    o = o || {};
    var tw = o.tw || 44, th = o.th || 22;
    g.beginPath(); g.rect(x, y, w, h); texFill(g, q, o.col || '#e4e2dc', o.t || TX.plasterW);
    g.fillStyle = K.lin(g, 0, y, 0, y + h, [hi(0.08), lo(0.06)]); g.fillRect(x, y, w, h);
    if (q.model >= 1 || o.force) {
      g.beginPath();
      for (var yy = y; yy <= y + h; yy += th) { g.moveTo(x, yy); g.lineTo(x + w, yy); }
      for (var r = 0; r * th < h; r++) { var off = (r % 2) * tw / 2; for (var xx = x + off; xx < x + w; xx += tw) { g.moveTo(xx, y + r * th); g.lineTo(xx, y + Math.min(h, (r + 1) * th)); } }
      g.strokeStyle = o.grout || 'rgba(120,118,110,0.55)'; g.lineWidth = 1.4; g.stroke();
      if (q.light >= 2) { g.beginPath(); for (var y2 = y + 2; y2 <= y + h; y2 += th) { g.moveTo(x, y2); g.lineTo(x + w, y2); } g.strokeStyle = 'rgba(255,255,255,0.35)'; g.lineWidth = 1; g.stroke(); }
    }
  }
  // 不锈钢面板
  function steelPanel(g, q, x, y, w, h, o) {
    o = o || {};
    g.beginPath(); g.rect(x, y, w, h); texFill(g, q, '#a8aeb4', o.v ? TX.steelV : TX.steel);
    g.fillStyle = K.lin(g, x, y, x + w, y + h, [hi(0.16), lo(0.04), lo(0.2)]); g.fillRect(x, y, w, h);
    if (o.bevel !== false) bevel(g, x, y, w, h, o.b || 3, 0.3, 0.4);
  }
  // 立式搅拌机（带打蛋头）
  function standMixer(g, q, x, by, s, col) {
    col = col || '#e8e4dc';
    ell(g, x + 6 * s, by, 52 * s, 8 * s, 'rgba(0,0,0,0.3)');
    g.fillStyle = K.lin(g, x - 40 * s, 0, x + 50 * s, 0, [K.shade(col, -0.3), K.shade(col, 0.2), K.shade(col, -0.25)]);
    K.rr(g, x - 44 * s, by - 14 * s, 100 * s, 14 * s, 5 * s); g.fill();
    K.rr(g, x + 22 * s, by - 120 * s, 30 * s, 110 * s, 10 * s); g.fill();
    K.rr(g, x - 50 * s, by - 136 * s, 104 * s, 40 * s, 18 * s); g.fill();
    // 碗 + 打蛋头
    g.fillStyle = metalGrad(g, x - 34 * s, 0, x + 22 * s, 0, '#c8ccd2');
    K.poly(g, [x - 36 * s, by - 70 * s, x + 20 * s, by - 70 * s, x + 12 * s, by - 16 * s, x - 28 * s, by - 16 * s]); g.fill();
    ell(g, x - 8 * s, by - 70 * s, 28 * s, 6 * s, '#f6f0e4');
    seg(g, x - 10 * s, by - 96 * s, x - 10 * s, by - 74 * s, 3 * s, '#888');
    for (var w2 = -1; w2 <= 1; w2++) { g.beginPath(); g.moveTo(x - 10 * s, by - 80 * s); g.quadraticCurveTo(x - 10 * s + w2 * 14 * s, by - 60 * s, x - 10 * s, by - 52 * s); stroke(g, 1.4, '#b8bcc4'); }
  }
  // 打蛋器（手持）
  function whisk(g, q, x, y, len, ang) {
    g.save(); g.translate(x, y); g.rotate(ang);
    g.fillStyle = '#5a3a1e'; K.rr(g, 0, -4, len * 0.42, 8, 4); g.fill();
    for (var i = -2; i <= 2; i++) { g.beginPath(); g.moveTo(len * 0.42, 0); g.bezierCurveTo(len * 0.6, i * 7, len * 0.95, i * 10, len, 0); stroke(g, 1.3, '#d0d4da'); }
    g.restore();
  }
  // 裱花袋（三角锥形）
  function pipingBag(g, q, x, y, len, ang, col) {
    g.save(); g.translate(x, y); g.rotate(ang);
    g.beginPath(); g.moveTo(0, -len * 0.22); g.quadraticCurveTo(len * 0.5, -len * 0.16, len, -3); g.lineTo(len, 3); g.quadraticCurveTo(len * 0.5, len * 0.16, 0, len * 0.22); g.closePath();
    g.fillStyle = K.lin(g, 0, -len * 0.2, 0, len * 0.2, ['rgba(240,244,248,0.85)', 'rgba(200,210,220,0.7)']); g.fill();
    g.beginPath(); g.moveTo(len * 0.2, -len * 0.14); g.quadraticCurveTo(len * 0.6, -len * 0.08, len * 0.9, -2); g.lineTo(len * 0.9, 2); g.quadraticCurveTo(len * 0.6, len * 0.1, len * 0.2, len * 0.14); g.closePath(); g.fillStyle = col || '#f4ead4'; g.fill();
    g.fillStyle = metalGrad(g, len, -5, len, 5, '#c8ccd2'); K.poly(g, [len - 2, -4, len + 12, -2, len + 12, 2, len - 2, 4]); g.fill();
    g.restore();
  }

  function drawPatisserie(g, q) {
    setKey(0.1);
    var R = Room(960, 440, 800, 1400), rnd = K.rng(4501);
    // 天花 + 墙（上半灰泥，下半白瓷砖）
    rect(g, 0, 0, W, 40, '#c8c4bc'); g.fillStyle = K.lin(g, 0, 0, 0, 40, [lo(0.35), lo(0.12)]); g.fillRect(0, 0, W, 40);
    g.beginPath(); g.rect(0, 40, W, 200); texFill(g, q, '#dcd8ce', TX.plasterW); g.fillStyle = K.lin(g, 0, 40, 0, 240, [lo(0.28), lo(0.05)]); g.fillRect(0, 40, W, 200);
    tileWall(g, q, 0, 240, W, R.base - 240, { tw: 46, th: 23 });
    rect(g, 0, 236, W, 8, '#b8b4aa'); rect(g, 0, 236, W, 2, hi(0.4));
    rect(g, 0, R.base - 16, W, 16, '#6a6862');
    if (q.light >= 1) K.ao(g, 0, 40, W, 100, 80, 0.3, 't');
    // ---- 墙上：搁板（模具、罐子、铜锅）----
    (function () {
      var y1 = 250, y2 = 360;
      for (var s = 0; s < 2; s++) {
        var sy = s ? y2 : y1, x0 = 640, x1 = 1290;
        if (q.light >= 1) { g.fillStyle = K.lin(g, 0, sy + 8, 0, sy + 40, [lo(0.3), lo(0)]); g.fillRect(x0, sy + 8, x1 - x0, 32); }
        rect(g, x0, sy, x1 - x0, 10, '#8a6a44'); rect(g, x0, sy, x1 - x0, 2, hi(0.3));
        for (var b = 0; b < 3; b++) { var bx = x0 + 40 + b * 260; fillP(g, [bx, sy + 10, bx + 6, sy + 10, bx + 6, sy + 34, bx - 14, sy + 10], '#6a6a6a'); }
        var xx = x0 + 14;
        while (xx < x1 - 60) {
          var kind = rnd.int(0, 3), w = 0;
          if (kind === 0) { w = 52; g.fillStyle = cylGrad(g, xx, w, '#e8e0cc'); K.rr(g, xx, sy - 70, w, 70, 6); g.fill(); g.fillStyle = cylGrad(g, xx, w, '#a87a48'); g.fillRect(xx - 2, sy - 76, w + 4, 10); rect(g, xx + 8, sy - 50, w - 16, 18, '#f8f4ea'); if (q.model >= 1) K.text(g, ['砂糖', '面粉', '杏仁', '盐'][rnd.int(0, 3)], xx + w / 2, sy - 41, 10, '#5a3a1e'); }
          else if (kind === 1) { w = 70; g.fillStyle = metalGrad(g, xx, 0, xx + w, 0, '#c87a48'); K.poly(g, [xx, sy - 36, xx + w, sy - 36, xx + w - 6, sy, xx + 6, sy]); g.fill(); ell(g, xx + w / 2, sy - 36, w / 2, 5, '#8a4a2a'); seg(g, xx + w, sy - 30, xx + w + 30, sy - 34, 4, '#6a3a1e'); w += 30; }
          else if (kind === 2) { w = 60; for (var m = 0; m < 3; m++) { ell(g, xx + w / 2, sy - 6 - m * 12, w / 2 - m * 3, 6, m % 2 ? '#a8acb2' : '#c8ccd2'); rect(g, xx + 2 + m * 3, sy - 12 - m * 12, w - 4 - m * 6, 6, '#b8bcc2'); } }
          else { w = 44; g.fillStyle = cylGrad(g, xx, w, '#c8ccd2'); g.fillRect(xx, sy - 56, w, 56); for (var r2 = 0; r2 < 3; r2++) rect(g, xx, sy - 50 + r2 * 16, w, 2, '#8a8e94'); }
          xx += w + rnd.range(14, 30);
        }
      }
      // 挂钩杆：长柄勺、打蛋器、刮刀
      var ry = 430; rect(g, 660, ry, 600, 6, '#a8acb2'); rect(g, 660, ry, 600, 1.5, hi(0.4));
      for (var u = 0; u < 9; u++) {
        var ux = 690 + u * 64; seg(g, ux, ry + 4, ux, ry + 14, 2, '#888');
        if (u % 3 === 0) { seg(g, ux, ry + 14, ux, ry + 80, 3, '#b8bcc2'); ell(g, ux, ry + 88, 12, 9, '#a8acb2'); }
        else if (u % 3 === 1) whisk(g, q, ux, ry + 12, 86, PI / 2);
        else { seg(g, ux, ry + 14, ux, ry + 70, 4, '#5a3a1e'); K.rr(g, ux - 10, ry + 68, 20, 26, 6); g.fillStyle = '#d8d0c0'; g.fill(); }
      }
    })();
    // ---- 排风罩 + 烤炉（锚点 80-440, 320-760）----
    (function () {
      // 排风罩
      g.beginPath(); g.moveTo(60, 120); g.lineTo(420, 120); g.lineTo(450, 250); g.lineTo(40, 250); g.closePath(); texFill(g, q, '#a8aeb4', TX.steel);
      g.beginPath(); g.moveTo(60, 120); g.lineTo(420, 120); g.lineTo(450, 250); g.lineTo(40, 250); g.closePath(); g.fillStyle = K.lin(g, 0, 120, 0, 250, [lo(0.15), hi(0.12)]); g.fill();
      rect(g, 40, 246, 410, 10, '#8a9096'); rect(g, 150, 40, 180, 82, '#9aa0a6');
      var x = 84, y = 316, w = 352, bot = R.base;
      if (q.light >= 1) { softRect(g, x + 8, y + 6, w, bot - y, 12, 0.4); K.contact(g, x + w / 2, bot, w * 0.6, 14, 0.65); }
      steelPanel(g, q, x, y, w, 360, { b: 5 });
      // 控制面板
      rect(g, x + 10, y + 10, w - 20, 60, '#2a2c30');
      for (var d = 0; d < 3; d++) {
        var lx = x + 40 + d * 104;
        rect(g, lx, y + 20, 56, 22, '#100808'); g.fillStyle = '#ff4020'; g.font = 'bold 15px monospace'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(['180', '200', '160'][d], lx + 28, y + 31);
        circle(g, lx + 76, y + 40, 10, '#d8d8d8'); seg(g, lx + 76, y + 40, lx + 82, y + 33, 2, '#222');
        circle(g, lx + 28, y + 54, 4, d === 1 ? '#50ff60' : '#ff9020');
      }
      // 三层炉门
      for (var k = 0; k < 3; k++) {
        var dy = y + 82 + k * 92, lit = k === 1;
        rect(g, x + 14, dy, w - 28, 84, '#8a9096'); bevel(g, x + 14, dy, w - 28, 84, 3, 0.3, 0.4);
        var gx = x + 60, gyy = dy + 14, gw = w - 120, gh = 44;
        rect(g, gx - 4, gyy - 4, gw + 8, gh + 8, '#2a2c30');
        g.fillStyle = lit ? K.lin(g, 0, gyy, 0, gyy + gh, ['#5a2a10', '#ff9a40', '#c85a1a']) : K.lin(g, 0, gyy, 0, gyy + gh, ['#1a1410', '#3a2418']); g.fillRect(gx, gyy, gw, gh);
        if (lit && q.model >= 1) { for (var c = 0; c < 4; c++) { g.fillStyle = '#c88a48'; K.rr(g, gx + 14 + c * 56, gyy + 24, 44, 14, 6); g.fill(); } }
        g.fillStyle = 'rgba(255,255,255,0.12)'; K.poly(g, [gx, gyy, gx + gw * 0.3, gyy, gx + gw * 0.1, gyy + gh, gx, gyy + gh]); g.fill();
        g.fillStyle = metalGrad(g, 0, dy + 66, 0, dy + 76, '#e0e4ea'); K.rr(g, x + 40, dy + 66, w - 80, 9, 4); g.fill();
      }
      // 台架 + 烤盘架
      rect(g, x + 10, y + 360, w - 20, 10, '#6a7076');
      for (var l = 0; l < 2; l++) { var lx2 = l ? x + w - 30 : x + 10; g.fillStyle = cylGrad(g, lx2, 20, '#9aa0a6'); g.fillRect(lx2, y + 370, 20, bot - y - 370); }
      for (var tr = 0; tr < 4; tr++) { var ty = y + 392 + tr * 22; rect(g, x + 40, ty, w - 80, 4, '#b8bec4'); rect(g, x + 44, ty - 4, w - 88, 4, '#5a5e62'); }
      MON3.oven = { x: x + w / 2, y: y + 82 + 92 + 36 };
    })();
    // ---- 钥匙挂板（锚点 400-520, 240-344）----
    (function () {
      var x = 466, y = 250, w = 96, h = 88;
      wallShadowObj(g, q, x, y, w, h, 0.35);
      g.beginPath(); g.rect(x, y, w, h); texFill(g, q, '#6a4a2a', TX.oakH); bevel(g, x, y, w, h, 3, 0.25, 0.4);
      var tags = ['冷库', '后门', '仓库', ''];
      for (var i = 0; i < 4; i++) {
        var hx = x + 16 + (i % 2) * 46, hy = y + 16 + Math.floor(i / 2) * 40;
        circle(g, hx, hy, 3, '#c8a24a'); if (!tags[i]) continue;
        seg(g, hx, hy, hx, hy + 8, 1.5, '#c8a24a'); circle(g, hx, hy + 11, 4, '#b8913e'); seg(g, hx, hy + 13, hx + 2, hy + 26, 3, '#b8913e');
        rect(g, hx + 6, hy + 4, 24, 14, '#f0e8d0'); K.text(g, tags[i], hx + 18, hy + 11, 8, '#3a2a1a');
      }
    })();
    // ---- 地下冷库的门（锚点 440-600, 360-800）----
    var CD = woodDoor(g, q, 476, 384, 124, R.base - 384, { col: '#4a3a2c', label: '', knobLeft: true });
    (function () {
      // 铁合页、门闩、告示牌
      for (var hI = 0; hI < 2; hI++) { var hy = 420 + hI * 270; rect(g, 588, hy, 26, 14, '#2a2a2a'); rect(g, 588, hy, 26, 3, hi(0.2)); }
      rect(g, 486, 560, 40, 14, '#3a3a3a'); circle(g, 506, 590, 8, '#4a4a4a'); rect(g, 502, 590, 8, 16, '#3a3a3a');
      K.rr(g, 496, 410, 84, 34, 3); g.fillStyle = '#2a4a7a'; g.fill(); K.text(g, '地下冷库', 538, 427, 13, '#f0f0f0', { weight: 'bold' });
      K.text(g, '随手关门', 538, 462, 10, 'rgba(240,230,210,0.8)');
    })();
    // ---- 墙边的水槽台（锚点 1320-1480, 560-680）+ 沥水架（1360-1520, 440-544）----
    (function () {
      // 沥水架（挂墙不锈钢）
      var rx = 1356, ry = 440, rw = 144;
      for (var t = 0; t < 2; t++) { var yy = ry + 40 + t * 56; rect(g, rx, yy, rw, 4, '#b8bec4'); for (var b = 0; b < 12; b++) seg(g, rx + 6 + b * 12, yy, rx + 6 + b * 12, yy - 24, 1.4, '#a8aeb4'); }
      seg(g, rx, ry + 10, rx, ry + 100, 3, '#a8aeb4'); seg(g, rx + rw, ry + 10, rx + rw, ry + 100, 3, '#a8aeb4');
      // 倒扣的保温瓶 + 碗 + 打蛋盆
      var tx = rx + 30; g.fillStyle = cylGrad(g, tx, 26, '#b8301e'); K.rr(g, tx, ry + 2, 26, 70, 6); g.fill(); g.fillStyle = cylGrad(g, tx + 2, 22, '#c8ccd2'); g.fillRect(tx + 2, ry + 66, 22, 10);
      for (var bw = 0; bw < 3; bw++) { var bx = rx + 70 + bw * 22; g.fillStyle = metalGrad(g, bx - 4, 0, bx + 26, 0, '#d0d4da'); K.ellipse(g, bx + 10, ry + 30, 9, 26); g.fill(); }
      for (var p = 0; p < 4; p++) { var px = rx + 20 + p * 32; ell(g, px, ry + 84, 14, 10, ['#f0ece4', '#e8e4dc'][p % 2]); }
      // 水槽柜
      var sx = 1316, sw = 196, st = 604;
      if (q.light >= 1) K.contact(g, sx + sw / 2, 818, sw * 0.6, 10, 0.55);
      var b2 = boxGeo(R, sx, st, sw, 214, 0.9);
      K.poly(g, b2.top); texFill(g, q, '#b8bec4', TX.steel); K.poly(g, b2.top); g.fillStyle = hi(0.14); g.fill();
      // 水槽凹
      fillP(g, [sx + 26, st - 4, sx + sw - 26, st - 4, sx + sw - 34, b2.tl[1] + 8, sx + 34, b2.tl[1] + 8], '#5a6068');
      fillP(g, [sx + 30, st - 6, sx + sw - 30, st - 6, sx + sw - 30, st - 12, sx + 30, st - 12], '#8a9096');
      steelPanel(g, q, sx, st, sw, 214, { v: true });
      groove(g, sx + 12, st + 30, sw / 2 - 18, 160, 3, 0.3); groove(g, sx + sw / 2 + 6, st + 30, sw / 2 - 18, 160, 3, 0.3);
      // 鹅颈龙头
      g.beginPath(); g.moveTo(sx + sw / 2, b2.tl[1] + 2); g.lineTo(sx + sw / 2, 520); g.quadraticCurveTo(sx + sw / 2, 498, sx + sw / 2 - 26, 500); g.lineTo(sx + sw / 2 - 30, 520); stroke(g, 7, '#c8ccd2');
      g.beginPath(); g.moveTo(sx + sw / 2 + 2, 520); g.quadraticCurveTo(sx + sw / 2 + 2, 502, sx + sw / 2 - 24, 503); stroke(g, 2, 'rgba(255,255,255,0.6)');
      ell(g, sx + sw / 2 + 22, b2.tl[1] + 4, 8, 3, '#d8dce2'); seg(g, sx + sw / 2 + 22, b2.tl[1] + 2, sx + sw / 2 + 30, b2.tl[1] - 12, 3, '#d8dce2');
    })();
    // ---- 冷藏柜（锚点 1440-1720, 240-800）----
    (function () {
      var x = 1514, y = 244, w = 206, bot = R.base;
      if (q.light >= 1) { softRect(g, x + 8, y + 6, w, bot - y, 12, 0.4); K.contact(g, x + w / 2, bot, w * 0.6, 12, 0.65); }
      steelPanel(g, q, x, y, w, bot - y - 30, { v: true, b: 4 });
      rect(g, x, bot - 30, w, 30, '#3a3e42');
      for (var v = 0; v < 6; v++) rect(g, x + 20 + v * 28, bot - 22, 18, 4, '#1a1c1e');
      rect(g, x + 12, y + 10, w - 24, 30, '#2a2e32'); g.fillStyle = '#40e0ff'; g.font = 'bold 15px monospace'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('3°C', x + 50, y + 25);
      for (var d = 0; d < 2; d++) {
        var dx = x + 8 + d * (w / 2 - 4), dw = w / 2 - 12, dy = y + 48, dh = bot - y - 90;
        rect(g, dx, dy, dw, dh, 'rgba(0,0,0,0.08)'); g.strokeStyle = '#6a7076'; g.lineWidth = 2; g.strokeRect(dx, dy, dw, dh);
        var hx = d ? dx + 10 : dx + dw - 18; g.fillStyle = metalGrad(g, hx, 0, hx + 8, 0, '#d8dce2'); g.fillRect(hx, dy + dh * 0.35, 8, 120);
      }
      // 门上的便条与磁铁（配方、班表）
      if (q.model >= 1) {
        var notes = [[x + 26, y + 90, '#f8f0c8', -0.06], [x + 40, y + 160, '#f0f0ec', 0.05], [x + 124, y + 110, '#f8e0e0', 0.04]];
        for (var n = 0; n < notes.length; n++) { var N = notes[n]; g.save(); g.translate(N[0] + 28, N[1] + 30); g.rotate(N[3]); rect(g, -28, -30, 56, 60, N[2]); for (var l = 0; l < 5; l++) rect(g, -20, -18 + l * 9, 40 - (l % 2) * 10, 1.5, 'rgba(60,60,80,0.5)'); circle(g, 0, -28, 4, ['#c02020', '#2060c0', '#20a040'][n]); g.restore(); }
      }
      // 柜顶纸箱
      g.fillStyle = K.lin(g, 0, y - 60, 0, y, ['#c8a070', '#9a7448']); g.fillRect(x + 20, y - 58, 110, 58); rect(g, x + 20, y - 34, 110, 6, '#d8c090');
      if (q.model >= 1) K.text(g, '黄油', x + 75, y - 16, 12, '#5a3a1e');
    })();
    // ---- 后门（锚点 1760-1904, 280-840）----
    var BD = woodDoor(g, q, 1768, 300, 132, R.base - 300, { col: '#5a5a52', t: TX.green, glass: 'view', view: 'night', seed: 4511, frame: '#4a4a44' });
    (function () { var x = 1786, y = 606; rect(g, x, y, 96, 10, '#b8bcc2'); K.rr(g, 1792, 270, 84, 22, 3); g.fillStyle = '#2a8a3a'; g.fill(); K.text(g, '后 门', 1834, 281, 13, '#f0f0f0', { weight: 'bold' }); })();
    // 墙上挂钟
    wallClock(g, q, 1420, 130, 40, 21, 15);
    // 地面：方砖
    tileFloor(g, q, R, { tile: 120, cols: ['#8a5a44', '#7a4e3a'], mortar: '#3a2a22', gap: 3, seed: 4521, t: null });
    if (q.light >= 1) K.ao(g, 0, R.base - 2, W, 30, 24, 0.4, 't');
    floorSheen(g, q, R, 960, 520, '#f0f6ff', 0.08);
    // ---- 大理石台（锚点 600-1320, 560-720）----
    var MX = 600, MW = 720, MT = 646, MB = 892;
    (function () {
      if (q.light >= 1) K.contact(g, MX + MW / 2, MB, MW * 0.6, 18, 0.7);
      var b = boxGeo(R, MX, MT, MW, 30, 0.8);
      K.poly(g, b.top); texFill(g, q, '#e8e6e0', TX.marble); K.poly(g, b.top); g.fillStyle = K.lin(g, 0, b.tl[1], 0, MT, [lo(0.06), hi(0.18)]); g.fill();
      if (q.model >= 1) { g.save(); K.poly(g, b.top); g.clip(); g.strokeStyle = 'rgba(120,120,130,0.4)'; g.lineWidth = 1.5; for (var v = 0; v < 6; v++) { var vx = MX + rnd() * MW; g.beginPath(); g.moveTo(vx, MT); g.bezierCurveTo(vx + 40, MT - 20, vx - 30, b.tl[1] + 20, vx + 60, b.tl[1]); g.stroke(); } g.restore(); }
      g.beginPath(); g.rect(MX, MT, MW, 30); texFill(g, q, '#dcdad4', TX.marble); g.fillStyle = K.lin(g, 0, MT, 0, MT + 30, [hi(0.2), lo(0.15)]); g.fillRect(MX, MT, MW, 30);
      // 下部：木柜 + 面粉桶
      g.beginPath(); g.rect(MX + 10, MT + 30, MW - 20, MB - MT - 30); texFill(g, q, '#6a4a2a', TX.oak);
      g.fillStyle = K.lin(g, 0, MT + 30, 0, MB, [lo(0.25), lo(0.45)]); g.fillRect(MX + 10, MT + 30, MW - 20, MB - MT - 30);
      for (var d = 0; d < 4; d++) { var dx = MX + 26 + d * (MW - 52) / 4; groove(g, dx + 4, MT + 46, (MW - 52) / 4 - 8, 56, 3, 0.35); g.fillStyle = metalGrad(g, dx + (MW - 52) / 8 - 16, 0, dx + (MW - 52) / 8 + 16, 0, '#c8ccd2'); g.fillRect(dx + (MW - 52) / 8 - 16, MT + 70, 32, 6); }
      rect(g, MX + 20, MT + 116, MW - 40, 6, '#4a3018');
      for (var bk = 0; bk < 3; bk++) { var bx = MX + 60 + bk * 220; g.fillStyle = cylGrad(g, bx, 110, '#e8e4da'); K.rr(g, bx, MT + 132, 110, MB - MT - 146, 8); g.fill(); rect(g, bx + 20, MT + 150, 70, 24, '#f8f4ea'); if (q.model >= 1) K.text(g, ['低筋面粉', '砂糖', '海盐'][bk], bx + 55, MT + 162, 11, '#5a3a1e'); }
      // —— 台面上 ——
      var ty = MT - 4;
      standMixer(g, q, 680, ty - 4, 0.95);
      // 碗 + 手持打蛋器
      g.fillStyle = metalGrad(g, 770, 0, 860, 0, '#d0d4da'); K.poly(g, [770, ty - 36, 860, ty - 36, 848, ty - 6, 782, ty - 6]); g.fill(); ell(g, 815, ty - 36, 45, 9, '#f8f4ee');
      if (q.model >= 1) for (var pk = 0; pk < 5; pk++) fillP(g, [800 + pk * 7, ty - 38, 804 + pk * 7, ty - 48 - (pk % 2) * 6, 808 + pk * 7, ty - 38], '#ffffff');
      whisk(g, q, 846, ty - 40, 80, -0.5);
      // 裱花台（锚点 800-1040, 480-560）：转台 + 蛋糕 + 裱花袋杯
      var cx = 940;
      g.fillStyle = metalGrad(g, cx - 10, 0, cx + 10, 0, '#c8ccd2'); g.fillRect(cx - 8, ty - 30, 16, 26); ell(g, cx, ty - 4, 30, 6, '#a8acb2'); ell(g, cx, ty - 32, 62, 10, '#d8dce2');
      g.fillStyle = K.lin(g, 0, ty - 86, 0, ty - 34, ['#fbf6ea', '#e8dcc4']); K.rr(g, cx - 52, ty - 84, 104, 50, 8); g.fill(); ell(g, cx, ty - 84, 52, 9, '#fffaf0');
      if (q.model >= 1) { for (var rs = 0; rs < 9; rs++) { var rx2 = cx - 44 + rs * 11; circle(g, rx2, ty - 86, 5, '#fffaf2'); circle(g, rx2, ty - 87, 2.5, '#f0e0c0'); } for (var st = 0; st < 5; st++) circle(g, cx - 30 + st * 15, ty - 94, 4, '#c02030'); }
      // 裱花袋杯
      g.fillStyle = 'rgba(220,235,245,0.5)'; K.rr(g, 1006, ty - 60, 30, 56, 4); g.fill(); g.strokeStyle = 'rgba(240,248,255,0.7)'; g.lineWidth = 1.5; g.stroke();
      pipingBag(g, q, 1014, ty - 30, 70, -1.9, '#f4ead4'); pipingBag(g, q, 1026, ty - 30, 66, -1.3, '#e8b890');
      pipingBag(g, q, 870, ty - 6, 84, 0.05, '#f4ead4');
      // 雾笛卷（在烤盘上，撒糖粉）+ 筛子 + 擀面杖
      var tx0 = 1066; fillP(g, [tx0, ty - 2, tx0 + 220, ty - 2, tx0 + 210, ty - 22, tx0 + 10, ty - 22], '#9aa0a6'); rect(g, tx0, ty - 2, 220, 5, '#6a7076');
      swissRoll(g, q, tx0 + 18, ty - 8, 184, 22, true);
      g.fillStyle = metalGrad(g, 1150, 0, 1210, 0, '#c8ccd2'); K.ellipse(g, 1180, ty - 84, 30, 8); g.fill(); g.fillStyle = '#e8e8e8'; K.ellipse(g, 1180, ty - 84, 24, 5); g.fill(); seg(g, 1210, ty - 84, 1240, ty - 92, 4, '#5a3a1e');
      if (q.light >= 1) for (var sg = 0; sg < M(q, 0, 12, 24); sg++) circle(g, 1160 + rnd() * 40, ty - 76 + rnd() * 40, 1.2, 'rgba(255,255,255,0.7)');
      g.fillStyle = cylGrad(g, 0, 1, '#c89a68'); g.fillStyle = K.lin(g, 0, ty - 12, 0, ty, ['#d8aa78', '#9a6a3a']); K.rr(g, 640, ty - 12, 120, 12, 6); g.fill();
      ell(g, 1280, ty - 6, 26, 6, '#f8f8f8');
      for (var e = 0; e < 3; e++) ell(g, 1268 + e * 12, ty - 12, 7, 9, '#f4ecd8');
    })();
    // 日光灯（吊管）
    var F1 = fluoLamp(g, q, 560, 60, 260), F2 = fluoLamp(g, q, 1120, 60, 260);
    seg(g, 580, 40, 580, 56, 2, '#888'); seg(g, 800, 40, 800, 56, 2, '#888'); seg(g, 1140, 40, 1140, 56, 2, '#888'); seg(g, 1360, 40, 1360, 56, 2, '#888');
    // ---- 光照 ----
    var Lm = [
      { lin: [0, 0, 0, H], stops: [[0, 'rgba(90,96,104,0.1)'], [1, 'rgba(70,70,76,0.2)']] },
      { x: 690, y: 120, r: 760, ry: 560, c: '#eef4fa', i: 0.6, fall: 0.3 },
      { x: 1250, y: 120, r: 760, ry: 560, c: '#eef4fa', i: 0.6, fall: 0.3 },
      { x: 260, y: 520, r: 300, ry: 280, c: '#ff9a50', i: 0.4, q: 1 },
      { x: 960, y: 700, r: 600, ry: 200, c: '#ffffff', i: 0.2, q: 1 },
      { x: 1834, y: 420, r: 200, ry: 260, c: '#6a7aa0', i: 0.15, q: 1 }
    ];
    lightMap(g, q, '#56545c', Lm);
    fluoGlow(g, q, F1, 0.55); fluoGlow(g, q, F2, 0.55);
    if (q.light >= 1) K.glow(g, MON3.oven.x, MON3.oven.y, 220, '#ff8a30', 0.3);
    if (q.light >= 2) K.motes(g, K.rng(4531), 50, 600, 300, 760, 360, '#ffffff', 0.25);
    void CD; void BD;
    finish(g, q, { vig: 0.42 });
  }
  var MON3 = {};
  DM.HDBG.def('patisserie', {
    draw: function (g, q) { drawPatisserie(g, q); },
    lights: [LT(690, 80, 260, '#eef4fa', 0.45, 0.02, 'lamp'), LT(1250, 80, 260, '#eef4fa', 0.45, 0.02, 'lamp'), LT(260, 530, 150, '#ff9040', 0.45, 0.15, 'fire')],
    key: { x: 0.1, color: '#f4f6f8', amb: '#40404c', rim: 0.4 },
    outdoor: false
  });

  /* ================================================================
   * 酒店办公室 office
   * ================================================================ */
  function drawOffice(g, q) {
    setKey(0.2);
    var R = Room(960, 460, 790, 1400), rnd = K.rng(4601);
    shell(g, q, R, { ceil: 36, wain: 680, wallCol: '#d4d0c4', wallT: TX.plasterW, wainCol: '#4a3420', pw: 220, trim: '#3a2614' });
    // 窗（锚点 560-1120, 120-360）+ 百叶帘
    var Wn = wWindow(g, q, 586, 138, 508, 212, { kind: 'yard', seed: 4602, cols: 3, rows: 2, frame: '#e4ddcc', fw: 14, horizon: 0.4 });
    (function () {
      var x = 586, y = 138, w = 508, n = M(q, 5, 8, 11);
      rect(g, x - 10, y - 18, w + 20, 14, '#e8e4da');
      for (var i = 0; i < n; i++) { var yy = y + i * 7; rect(g, x, yy, w, 5, '#e8e4da'); rect(g, x, yy + 5, w, 1.5, lo(0.25)); }
      rect(g, x, y + n * 7, w, 6, '#d8d4ca');
      seg(g, x + 40, y - 4, x + 40, y + 120, 1, '#bbb'); circle(g, x + 40, y + 124, 3, '#ccc');
    })();
    // 挂钟、挂历、告示板
    wallClock(g, q, 1250, 150, 40, 4, 48);
    calendar(g, q, 1400, 110, 110, 140, '12');
    (function () {
      var x = 1180, y = 270, w = 300, h = 200;
      wallShadowObj(g, q, x, y, w, h, 0.3);
      g.beginPath(); g.rect(x, y, w, h); texFill(g, q, '#a87a4a', TX.cork); rect(g, x - 6, y - 6, w + 12, 6, '#5a3a1e'); rect(g, x - 6, y + h, w + 12, 6, '#5a3a1e'); rect(g, x - 6, y, 6, h, '#5a3a1e'); rect(g, x + w, y, 6, h, '#5a3a1e');
      var papers = [[20, 16, 110, 80, '#f4f0e4', '客房一览'], [146, 14, 130, 60, '#f8f4d8', '交班'], [150, 90, 80, 90, '#eef0f4', ''], [26, 110, 100, 74, '#f0e8e8', '']];
      for (var p = 0; p < papers.length; p++) {
        var P = papers[p]; g.save(); g.translate(x + P[0] + P[2] / 2, y + P[1] + P[3] / 2); g.rotate((rnd() - 0.5) * 0.06);
        rect(g, -P[2] / 2 + 2, -P[3] / 2 + 3, P[2], P[3], lo(0.25)); rect(g, -P[2] / 2, -P[3] / 2, P[2], P[3], P[4]);
        if (P[5]) K.text(g, P[5], 0, -P[3] / 2 + 12, 10, '#2a2a2a', { weight: 'bold' });
        if (q.model >= 1) for (var l = 0; l < 5; l++) rect(g, -P[2] / 2 + 8, -P[3] / 2 + 24 + l * 9, P[2] - 16 - (l % 2) * 14, 1.5, 'rgba(40,40,60,0.45)');
        circle(g, 0, -P[3] / 2 + 3, 3.5, ['#c02020', '#2050c0', '#20a040', '#d0a020'][p]); g.restore();
      }
    })();
    // ---- 钥匙挂板（锚点 160-320, 240-440）：东 1～6 / 西 1～6 ----
    (function () {
      var x = 168, y = 244, w = 146, h = 192;
      wallShadowObj(g, q, x, y, w, h, 0.4);
      g.beginPath(); g.rect(x, y, w, h); texFill(g, q, '#4a2c14', TX.teak); bevel(g, x, y, w, h, 5, 0.22, 0.45);
      rect(g, x + 10, y + 10, w - 20, h - 20, '#3a2210');
      K.text(g, '东', x + w * 0.3, y + 22, 12, '#e8d8a8', { weight: 'bold' }); K.text(g, '西', x + w * 0.7, y + 22, 12, '#e8d8a8', { weight: 'bold' });
      var missing = { 2: 1, 9: 1 };
      for (var i = 0; i < 12; i++) {
        var col = Math.floor(i / 6), row = i % 6, hx = x + w * (0.3 + col * 0.4) - 16, hy = y + 40 + row * 24;
        K.text(g, String(row + 1), hx - 8, hy + 4, 9, '#d8c898', { font: 'Georgia,serif' });
        circle(g, hx + 4, hy, 2.5, '#c8a24a');
        if (missing[i]) continue;
        seg(g, hx + 4, hy, hx + 6, hy + 8, 1.5, '#c8a24a');
        g.fillStyle = metalGrad(g, hx, 0, hx + 30, 0, '#c8a24a'); K.rr(g, hx + 8, hy + 2, 26, 12, 5); g.fill();
        seg(g, hx + 6, hy + 8, hx + 10, hy + 18, 2.5, '#b8913e');
      }
    })();
    // 左墙边：文件柜
    (function () {
      var x = 20, y = 470, w = 120, bot = R.base;
      if (q.light >= 1) K.contact(g, x + w / 2, bot, w * 0.6, 8, 0.55);
      g.beginPath(); g.rect(x, y, w, bot - y); texFill(g, q, '#8a8e88', TX.steelV); g.fillStyle = K.lin(g, x, 0, x + w, 0, [hi(0.1), lo(0.25)]); g.fillRect(x, y, w, bot - y);
      for (var d = 0; d < 4; d++) { var dy = y + 12 + d * 76; groove(g, x + 8, dy, w - 16, 68, 3, 0.3); rect(g, x + 40, dy + 10, 40, 14, '#f0ece0'); rect(g, x + 44, dy + 30, 32, 6, '#c8ccd2'); }
      // 柜上：文件夹
      for (var f = 0; f < 5; f++) { g.fillStyle = ['#2a4a7a', '#7a2a2a', '#2a5a3a', '#c8a040', '#3a3a3a'][f]; g.fillRect(x + 10 + f * 20, y - 80, 18, 80); rect(g, x + 13 + f * 20, y - 60, 12, 20, '#f0ece0'); }
    })();
    // 地面：灰蓝色的地毯砖
    tileFloor(g, q, R, { tile: 130, cols: ['#4a5058', '#424850'], mortar: '#2a2e34', gap: 1.2, seed: 4611, t: null, vr: 0.04 });
    if (q.light >= 1) K.ao(g, 0, R.base - 2, W, 30, 24, 0.4, 't');
    // ---- 金库（锚点 1520-1760, 480-800）----
    (function () {
      var x = 1530, y = 492, w = 222, h = 330;
      if (q.light >= 1) K.contact(g, x + w / 2, y + h, w * 0.65, 14, 0.7);
      box(g, q, R, x, y, w, h, 0.9, { col: '#1e3a2c', t: TX.green, topHi: 0.2 });
      rect(g, x + 14, y + 14, w - 28, h - 50, '#244232'); bevel(g, x + 14, y + 14, w - 28, h - 50, 4, 0.2, 0.5);
      // 转盘锁
      var cx = x + 84, cy = y + 120;
      circle(g, cx, cy, 34, '#1a1a1a'); g.fillStyle = metalGrad(g, cx - 30, 0, cx + 30, 0, '#c8c8c0'); circle(g, cx, cy, 28, g.fillStyle);
      for (var t = 0; t < 20; t++) { var a = t / 20 * TAU; seg(g, cx + Math.cos(a) * 22, cy + Math.sin(a) * 22, cx + Math.cos(a) * 27, cy + Math.sin(a) * 27, 1, '#333'); }
      circle(g, cx, cy, 9, '#2a2a2a');
      // 把手 + 铭牌
      g.fillStyle = metalGrad(g, x + 150, 0, x + 180, 0, '#c8a24a'); K.rr(g, x + 156, y + 90, 14, 70, 7); g.fill();
      rect(g, x + 50, y + 200, 120, 30, '#c8a24a'); K.text(g, 'SAFE', x + 110, y + 215, 14, '#3a2a10', { weight: 'bold', font: 'Georgia,serif' });
      rect(g, x + 4, y + h - 30, w - 8, 30, '#142a1e');
    })();
    // 观叶植物
    (function () { var x = 1840, by = 840; if (q.light >= 1) K.contact(g, x, by, 50, 8, 0.6); g.fillStyle = cylGrad(g, x - 34, 68, '#c8bca8'); K.poly(g, [x - 34, by - 70, x + 34, by - 70, x + 26, by, x - 26, by]); g.fill(); for (var l = 0; l < M(q, 6, 12, 16); l++) { var a = -PI / 2 + (l / 12 - 0.5) * 2.2; g.save(); g.translate(x, by - 70); g.rotate(a); ell(g, 60, 0, 60, 12, l % 2 ? '#2a5a30' : '#3a7a40'); g.restore(); } })();
    // ---- 写字台（锚点 560-1360, 600-760）----
    var DX = 560, DW = 800, DT = 664, DB = 846;
    // 椅背（桌后）
    (function () { var x = 820, y = 470; g.fillStyle = K.lin(g, 0, y, 0, y + 170, ['#2a2a30', '#141418']); K.rr(g, x, y, 170, 180, 24); g.fill(); rect(g, x + 80, y + 170, 10, 30, '#222'); })();
    // 侧柜（打印机下）
    (function () { var x = 1370, y = 664; if (q.light >= 1) K.contact(g, x + 50, 846, 70, 8, 0.6); box(g, q, R, x, y, 104, 182, 0.86, { col: '#8a8e88', t: TX.steelV }); groove(g, x + 8, y + 20, 88, 70, 3, 0.3); groove(g, x + 8, y + 98, 88, 70, 3, 0.3); })();
    (function () {
      if (q.light >= 1) K.contact(g, DX + DW / 2, DB, DW * 0.6, 16, 0.65);
      var b = box(g, q, R, DX, DT, DW, 24, 0.84, { col: '#5a3a1e', t: TX.oakH, topHi: 0.16 });
      for (var pd = 0; pd < 2; pd++) {
        var px = pd ? DX + DW - 220 : DX + 10;
        g.beginPath(); g.rect(px, DT + 24, 210, DB - DT - 24); texFill(g, q, '#4a2e16', TX.oak); g.fillStyle = K.lin(g, px, 0, px + 210, 0, [hi(0.06), lo(0.3)]); g.fillRect(px, DT + 24, 210, DB - DT - 24);
        for (var d = 0; d < 3; d++) { var dy = DT + 36 + d * 50; groove(g, px + 10, dy, 190, 42, 3, 0.35); g.fillStyle = metalGrad(g, px + 85, 0, px + 125, 0, '#c8a24a'); g.fillRect(px + 85, dy + 18, 40, 6); }
      }
      rect(g, DX + 220, DT + 24, DW - 440, 26, '#3a2412');
      void b;
      // —— 桌面 ——
      var ty = DT - 2;
      // 显像管显示器（锚点 640-880, 440-640）+ 键盘 + 鼠标
      var S = crt(g, q, 654, 446, 214, 176, { col: '#d8d2c0', screen: '#1e3a5a', led: '#40e060', draw: function (g2, sx, sy, sw, sh) {
        g2.fillStyle = K.lin(g2, 0, sy, 0, sy + sh, ['#2a5a8a', '#3a7aa8']); g2.fillRect(sx, sy, sw, sh);
        // 浏览器窗口（论坛页面）
        var wx = sx + 10, wy = sy + 10, ww = sw - 20, wh = sh - 34;
        rect(g2, wx, wy, ww, wh, '#efefe8'); rect(g2, wx, wy, ww, 12, '#2a50a0'); rect(g2, wx + ww - 10, wy + 2, 8, 8, '#d04030');
        rect(g2, wx + 4, wy + 16, ww - 8, 8, '#d8d8d0');
        for (var l = 0; l < 10; l++) { var c = l % 3 === 0 ? '#208020' : '#303030'; rect(g2, wx + 6, wy + 30 + l * 9, (ww - 12) * (0.4 + ((l * 37) % 50) / 100), 3, c); }
        rect(g2, sx, sy + sh - 14, sw, 14, '#2a4a9a'); rect(g2, sx + 2, sy + sh - 12, 34, 10, '#3a9a3a');
      } });
      fillP(g, [672, ty - 2, 852, ty - 2, 840, ty - 20, 684, ty - 20], '#d8d2c0'); if (q.model >= 1) for (var k = 0; k < 4; k++) seg(g, 680 + k * 3, ty - 6 - k * 4, 846 - k * 3, ty - 6 - k * 4, 1.5, 'rgba(90,90,80,0.6)');
      ell(g, 890, ty - 8, 12, 7, '#d8d2c0');
      // ISDN 终端（锚点 920-1040, 520-600）：DSU + TA
      g.fillStyle = K.lin(g, 0, ty - 34, 0, ty, ['#f0ece4', '#c8c4bc']); K.rr(g, 934, ty - 34, 96, 32, 3); g.fill();
      g.fillStyle = K.lin(g, 0, ty - 74, 0, ty - 36, ['#4a4e54', '#2a2e34']); K.rr(g, 940, ty - 72, 86, 38, 3); g.fill();
      K.text(g, 'ISDN TA', 972, ty - 60, 9, '#d8dce2'); K.text(g, 'DSU', 960, ty - 18, 9, '#5a5a5a');
      var leds = ['#40ff60', '#40ff60', '#ffb020', '#40ff60'];
      for (var li = 0; li < 4; li++) circle(g, 996 + li * 8, ty - 46, 2.5, leds[li]);
      g.beginPath(); g.moveTo(1030, ty - 50); g.bezierCurveTo(1060, ty - 50, 1060, ty + 40, 1080, ty + 120); stroke(g, 2.5, '#202020');
      // 传真机（锚点 1080-1240, 520-616）
      (function () {
        var x = 1090, y = ty - 54, w = 144, h = 52;
        g.fillStyle = K.lin(g, 0, y, 0, y + h, ['#eae6dc', '#bcb8ae']); K.rr(g, x, y, w, h, 6); g.fill();
        fillP(g, [x + 40, y, x + 120, y, x + 110, y - 40, x + 50, y - 40], '#f8f8f4'); rect(g, x + 50, y - 40, 60, 2, '#ddd');
        g.fillStyle = '#2a2a2a'; K.rr(g, x + 6, y + 6, 26, h - 12, 8); g.fill();
        for (var kk = 0; kk < 12; kk++) rect(g, x + 44 + (kk % 4) * 12, y + 10 + Math.floor(kk / 4) * 11, 9, 8, '#c8c4bc');
        rect(g, x + 100, y + 10, 36, 14, '#5a7a5a'); circle(g, x + 130, y + 36, 3, '#40e060');
      })();
      // 打印机（锚点 1280-1440, 520-640）
      (function () {
        var x = 1290, y = ty - 66, w = 150, h = 60;
        g.fillStyle = K.lin(g, 0, y, 0, y + h, ['#5a5e66', '#2a2e34']); K.rr(g, x, y, w, h, 8); g.fill();
        fillP(g, [x + 20, y, x + w - 20, y, x + w - 28, y - 44, x + 28, y - 44], '#f4f4f0');
        rect(g, x + 14, y + h - 18, w - 28, 8, '#1a1a1e'); fillP(g, [x + 24, y + h - 12, x + w - 24, y + h - 12, x + w - 16, y + h + 6, x + 16, y + h + 6], '#f8f8f4');
        circle(g, x + w - 16, y + 14, 3, '#40e060');
      })();
      // 文件、笔筒、台灯
      fillP(g, [1000, ty, 1070, ty, 1064, ty - 10, 1006, ty - 10], '#f4f0e4');
      g.fillStyle = cylGrad(g, 1240, 24, '#3a3a3e'); g.fillRect(1240, ty - 34, 24, 32); seg(g, 1246, ty - 34, 1240, ty - 54, 2, '#c02020'); seg(g, 1256, ty - 34, 1262, ty - 52, 2, '#222');
      MON4 = { scr: S };
    })();
    // ---- 旧打字机（锚点 320-520, 560-656）+ 小桌 ----
    (function () {
      var x = 300, w = 236, t = 664, bot = 850;
      if (q.light >= 1) K.contact(g, x + w / 2, bot, w * 0.6, 10, 0.6);
      box(g, q, R, x, t, w, 20, 0.86, { col: '#4a2c14', t: TX.oakH });
      for (var l = 0; l < 2; l++) { var lx = l ? x + w - 22 : x + 4; g.fillStyle = cylGrad(g, lx, 18, '#3a2210'); g.fillRect(lx, t + 20, 18, bot - t - 20); }
      rect(g, x + 10, t + 120, w - 20, 8, '#3a2210');
      // 打字机本体
      var cx = x + w / 2, by = t - 4;
      g.fillStyle = K.lin(g, 0, by - 70, 0, by, ['#3a3a3a', '#141414']);
      K.poly(g, [cx - 92, by, cx + 92, by, cx + 80, by - 46, cx - 80, by - 46]); g.fill();
      for (var r = 0; r < 4; r++) for (var k = 0; k < 10 - (r % 2); k++) { var kx = cx - 72 + k * 15 + (r % 2) * 7 + r * 2, ky = by - 10 - r * 9; circle(g, kx, ky, 4.5, '#1a1a1a'); circle(g, kx, ky - 0.8, 3.4, '#e8e4d8'); }
      g.fillStyle = cylGrad(g, 0, 1, '#222'); g.fillStyle = K.lin(g, 0, by - 74, 0, by - 52, ['#4a4a4a', '#0a0a0a']); K.rr(g, cx - 100, by - 74, 200, 22, 10); g.fill();
      rect(g, cx - 110, by - 66, 12, 6, '#c8c8c8'); seg(g, cx - 104, by - 66, cx - 124, by - 80, 3, '#c8c8c8');
      fillP(g, [cx - 60, by - 72, cx + 60, by - 72, cx + 54, by - 120, cx - 54, by - 120], '#f4f0e6');
      if (q.model >= 1) for (var tl = 0; tl < 3; tl++) rect(g, cx - 44, by - 112 + tl * 8, 70 - tl * 10, 1.5, 'rgba(30,30,30,0.6)');
      K.text(g, 'ROYAL', cx, by - 30, 9, '#c8a24a', { font: 'Georgia,serif' });
    })();
    // 垃圾桶
    (function () { var x = 1260, by = 900; if (q.light >= 1) K.contact(g, x, by, 40, 6, 0.6); g.fillStyle = cylGrad(g, x - 30, 60, '#5a5e66'); K.poly(g, [x - 30, by - 76, x + 30, by - 76, x + 24, by, x - 24, by]); g.fill(); ell(g, x, by - 76, 30, 7, '#2a2e34'); ell(g, x - 6, by - 80, 10, 6, '#f0ece0'); })();
    // 日光灯
    var F1 = fluoLamp(g, q, 520, 52, 300), F2 = fluoLamp(g, q, 1100, 52, 300);
    // ---- 光照 ----
    var Lm = [
      { lin: [0, 0, 0, H], stops: [[0, 'rgba(80,84,90,0.12)'], [1, 'rgba(60,60,70,0.2)']] },
      { x: 840, y: 250, r: 600, ry: 460, c: '#c8d2ea', i: 0.45, fall: 0.3 },
      { x: 670, y: 110, r: 700, ry: 520, c: '#eef4fa', i: 0.55, fall: 0.3 },
      { x: 1250, y: 110, r: 700, ry: 520, c: '#eef4fa', i: 0.5, fall: 0.3 },
      { x: 760, y: 560, r: 240, ry: 200, c: '#a0c0f0', i: 0.25, q: 1 }
    ];
    lightMap(g, q, '#4e4e58', Lm);
    windowGlow(g, q, Wn, 0.1);
    fluoGlow(g, q, F1, 0.5); fluoGlow(g, q, F2, 0.5);
    glowRect(g, MON4.scr.x, MON4.scr.y, MON4.scr.w, MON4.scr.h, '#90b8ff', 0.1);
    if (q.light >= 1) K.glow(g, MON4.scr.x + MON4.scr.w / 2, MON4.scr.y + MON4.scr.h / 2, 180, '#80a8e0', 0.2);
    if (q.light >= 2) K.motes(g, K.rng(4621), 30, 600, 200, 500, 500, '#e8f0ff', 0.25);
    finish(g, q, { vig: 0.45 });
  }
  var MON4 = null;
  DM.HDBG.def('office', {
    draw: function (g, q) { drawOffice(g, q); },
    lights: [LT(670, 70, 260, '#eef4fa', 0.45, 0.02, 'lamp'), LT(1250, 70, 260, '#eef4fa', 0.45, 0.02, 'lamp'), LT(840, 250, 230, '#c8d2ea', 0.35, 0, 'window'), LT(761, 520, 120, '#90b8ff', 0.4, 0.06, 'screen')],
    key: { x: 0.2, color: '#eef0f4', amb: '#3a3a48', rim: 0.4 },
    outdoor: false
  });

  /* ================================================================
   * 纵深通道（走廊 / 车厢）：近平面坐标 (X,Y) + 深度系数 k（1=近，越小越远）
   * ================================================================ */
  function Tun(vx, vy) {
    var T = { vx: vx, vy: vy };
    T.P = function (X, Y, k) { return [vx + (X - vx) * k, vy + (Y - vy) * k]; };
    // 透视正确的深度插值（按 1/k 线性）
    T.kf = function (k0, k1, f) { return 1 / ((1 - f) / k0 + f / k1); };
    // 竖直面（X 固定）上的四边形
    T.wq = function (X, k0, k1, Y0, Y1) { var a = T.P(X, Y0, k0), b = T.P(X, Y0, k1), c = T.P(X, Y1, k1), d = T.P(X, Y1, k0); return [a[0], a[1], b[0], b[1], c[0], c[1], d[0], d[1]]; };
    // 水平面（Y 固定）上的四边形
    T.hq = function (Y, X0, X1, k0, k1) { var a = T.P(X0, Y, k0), b = T.P(X1, Y, k0), c = T.P(X1, Y, k1), d = T.P(X0, Y, k1); return [a[0], a[1], b[0], b[1], c[0], c[1], d[0], d[1]]; };
    // 竖直面上 (f 沿深度, t 沿高度) 的子矩形
    T.sub = function (X, k0, k1, Y0, Y1, f0, f1, t0, t1) { return T.wq(X, T.kf(k0, k1, f0), T.kf(k0, k1, f1), lerp(Y0, Y1, t0), lerp(Y0, Y1, t1)); };
    // 横截面（k 固定）上的矩形
    T.cq = function (k, X0, X1, Y0, Y1) { var a = T.P(X0, Y0, k), c = T.P(X1, Y1, k); return [a[0], a[1], c[0] - a[0], c[1] - a[1]]; };
    return T;
  }
  function polyGrad(g, pts, st) { K.poly(g, pts); g.fillStyle = st; g.fill(); }

  /* ================================================================
   * 二楼走廊 corridor（东西向长走廊，望向东端）
   * ================================================================ */
  function sideDoor(g, q, T, X, k0, k1, Yt, YF, o) {
    o = o || {};
    var fr = T.sub(X, k0, k1, Yt - 60, YF, -0.08, 1.08, 0, 1);
    polyGrad(g, fr, o.frame || '#3a2210');
    var d = T.wq(X, k0, k1, Yt, YF);
    K.poly(g, d); texFill(g, q, o.col || '#5a3418', TX.oak);
    var a = T.P(X, Yt, k0), b = T.P(X, Yt, k1);
    K.poly(g, d); g.fillStyle = K.lin(g, a[0], 0, b[0], 0, [lo(0.05), lo(0.35)]); g.fill();
    if (q.model >= 1) {
      var pn = [[0.15, 0.85, 0.07, 0.42], [0.15, 0.85, 0.5, 0.92]];
      for (var i = 0; i < pn.length; i++) { var P = pn[i], s = T.sub(X, k0, k1, Yt, YF, P[0], P[1], P[2], P[3]); polyGrad(g, s, lo(0.22)); var s2 = T.sub(X, k0, k1, Yt, YF, P[0] + 0.03, P[1] - 0.02, P[2] + 0.015, P[3] - 0.01); polyGrad(g, s2, hi(0.05)); }
    }
    // 门牌（黄铜椭圆）+ 门把
    var pl = T.sub(X, k0, k1, Yt, YF, 0.32, 0.68, 0.02, 0.06); polyGrad(g, pl, '#c8a24a');
    var kn = T.P(X, lerp(Yt, YF, 0.5), T.kf(k0, k1, o.knobF === undefined ? 0.86 : o.knobF)), kr = 9 * T.kf(k0, k1, 0.86);
    g.fillStyle = metalGrad(g, kn[0] - kr, 0, kn[0] + kr, 0, '#c8a24a'); circle(g, kn[0], kn[1], kr, g.fillStyle);
    if (o.light && q.light >= 1) { var gap = T.sub(X, k0, k1, Yt, YF, 0, 1, 0.985, 1); polyGrad(g, gap, 'rgba(255,200,120,0.7)'); }
    return d;
  }
  function sconce(g, q, x, y, s) {
    rect(g, x - 8 * s, y + 4 * s, 16 * s, 26 * s, '#8a6a3a');
    g.beginPath(); g.moveTo(x - 20 * s, y - 24 * s); g.lineTo(x + 20 * s, y - 24 * s); g.lineTo(x + 12 * s, y + 6 * s); g.lineTo(x - 12 * s, y + 6 * s); g.closePath();
    g.fillStyle = K.lin(g, 0, y - 24 * s, 0, y + 6 * s, ['#fff4d8', '#f0c880']); g.fill();
    return { x: x, y: y - 8 * s, r: 22 * s };
  }
  function drawCorridor(g, q) {
    setKey(0);
    var T = Tun(955, 450), kE = 0.16, XL = -14, XR = 1924, YC = -737, YF = 1637, YW = 760, rnd = K.rng(4701);
    var P = T.P;
    // 天花
    var cT = [P(XL, YC, 1)[0], P(XL, YC, 1)[1], P(XR, YC, 1)[0], P(XR, YC, 1)[1], P(XR, YC, kE)[0], P(XR, YC, kE)[1], P(XL, YC, kE)[0], P(XL, YC, kE)[1]];
    polyGrad(g, cT, K.lin(g, 0, 0, 0, 260, ['#1e1814', '#3a322a']));
    // 天花横梁
    for (var bI = 0; bI < 6; bI++) { var kb = [0.95, 0.6, 0.42, 0.31, 0.24, 0.19][bI]; var q1 = T.hq(YC, XL, XR, kb, kb * 0.94); polyGrad(g, q1, '#2a2018'); var e = P(XL, YC, kb), f = P(XR, YC, kb); seg(g, e[0], e[1], f[0], f[1], 2, hi(0.08)); }
    // 左右墙：上半墙纸、下半护墙板
    var sides = [XL, XR];
    for (var sI = 0; sI < 2; sI++) {
      var X = sides[sI];
      var up = T.wq(X, 1, kE, YC, YW); K.poly(g, up); texFill(g, q, '#c8bca0', TX.paperR);
      polyGrad(g, up, K.lin(g, sI ? W : 0, 0, sI ? 1110 : 800, 0, [lo(0.45), lo(0.3)]));
      var dn = T.wq(X, 1, kE, YW, YF); K.poly(g, dn); texFill(g, q, '#4a2c16', TX.wain);
      polyGrad(g, dn, K.lin(g, sI ? W : 0, 0, sI ? 1110 : 800, 0, [lo(0.35), lo(0.1)]));
      // 护墙板压条、踢脚、画镜线
      polyGrad(g, T.wq(X, 1, kE, YW - 30, YW + 10), '#3a2412');
      polyGrad(g, T.wq(X, 1, kE, YF - 90, YF), '#1a0e06');
      polyGrad(g, T.wq(X, 1, kE, YC + 70, YC + 100), '#3a2412');
      polyGrad(g, T.wq(X, 1, kE, YC, YC + 50), lo(0.35));
    }
    // 尽头的墙 + 东窗
    var ex0 = P(XL, 0, kE)[0], ex1 = P(XR, 0, kE)[0], ey0 = P(0, YC, kE)[1], ey1 = P(0, YF, kE)[1];
    g.beginPath(); g.rect(ex0, ey0, ex1 - ex0, ey1 - ey0); texFill(g, q, '#c8bca0', TX.paperR);
    rect(g, ex0, ey0, ex1 - ex0, ey1 - ey0, lo(0.45));
    rect(g, ex0, ey1 - 60, ex1 - ex0, 60, '#3a2412'); rect(g, ex0, ey1 - 15, ex1 - ex0, 15, '#1a0e06');
    var EW = { x: 846, y: 286, w: 228, h: 306 };
    (function () {
      var x = EW.x, y = EW.y, w = EW.w, h = EW.h;
      rect(g, x - 12, y - 12, w + 24, h + 24, '#e0d8c4'); rect(g, x - 12, y - 12, w + 24, h + 24, lo(0.35));
      g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip();
      g.fillStyle = K.lin(g, 0, y, 0, y + h, ['#070a14', '#111a2c', '#1a2236']); g.fillRect(x, y, w, h);
      // 调车场方向远景：雪原、远处的扇形车库轮廓
      fillP(g, [x, y + h * 0.5, x + w * 0.4, y + h * 0.46, x + w, y + h * 0.52, x + w, y + h, x, y + h], '#1e2638');
      fillP(g, [x + w * 0.1, y + h * 0.5, x + w * 0.5, y + h * 0.42, x + w * 0.5, y + h * 0.5], '#121826');
      // 月台雨棚的屋顶（近处，积雪）+ 檐下的彩灯
      var ry = y + h * 0.7;
      fillP(g, [x, ry, x + w, ry - h * 0.06, x + w, ry + h * 0.08, x, ry + h * 0.12], '#cfd6e2');
      fillP(g, [x, ry + h * 0.12, x + w, ry + h * 0.08, x + w, y + h, x, y + h], '#1a1e28');
      MON5.east = fairyLights(g, q, [x - 10, ry + h * 0.12, x + w * 0.5, ry + h * 0.1, x + w + 10, ry + h * 0.08], 6, 8, 4711, { cols: ['#ff3a2a', '#3ad05a'], r: 3.2 });
      if (q.model >= 1) for (var s = 0; s < M(q, 6, 12, 20); s++) { var sx = x + rnd() * w, sy = y + rnd() * h * 0.7; seg(g, sx, sy, sx - 3, sy + 8, 1, 'rgba(220,230,250,0.45)'); }
      // 玻璃反光 + 窗棂
      g.fillStyle = 'rgba(200,190,170,0.07)'; g.fillRect(x, y, w, h);
      g.restore();
      rect(g, x + w / 2 - 4, y, 8, h, '#d8d0bc'); rect(g, x, y + h * 0.45 - 4, w, 8, '#d8d0bc');
      rect(g, x - 18, y + h + 10, w + 36, 12, '#cfc6b0');
      // 窗台上的小盆栽
      g.fillStyle = cylGrad(g, x + w - 50, 30, '#a85a3a'); K.poly(g, [x + w - 50, y + h - 18, x + w - 20, y + h - 18, x + w - 24, y + h + 10, x + w - 46, y + h + 10]); g.fill();
      for (var l = 0; l < 5; l++) ell(g, x + w - 35 + (l - 2) * 7, y + h - 26 - (l % 2) * 6, 6, 10, '#2a4a2a');
    })();
    // 地板：木条 + 长地毯
    var fl = T.hq(YF, XL, XR, 1, kE); K.poly(g, fl); texFill(g, q, '#4a2e18', TX.floorH); polyGrad(g, fl, lo(0.25));
    if (q.model >= 1) for (var bX = XL; bX < XR; bX += 120) { var a1 = P(bX, YF, 1), a2 = P(bX, YF, kE); seg(g, a1[0], a1[1], a2[0], a2[1], 1.2, lo(0.5)); }
    var RX0 = 250, RX1 = 1660;
    var run = T.hq(YF, RX0, RX1, 1, kE + 0.004); K.poly(g, run); texFill(g, q, '#4a141c', TX.carpet);
    polyGrad(g, run, K.lin(g, 0, ey1, 0, H, [lo(0.4), lo(0.05)]));
    // 地毯边饰
    var bd = [[RX0, RX0 + 60], [RX1 - 60, RX1]];
    for (var bI2 = 0; bI2 < 2; bI2++) { polyGrad(g, T.hq(YF, bd[bI2][0], bd[bI2][1], 1, kE + 0.004), 'rgba(200,160,80,0.35)'); polyGrad(g, T.hq(YF, bd[bI2][0] + 16, bd[bI2][1] - 16, 1, kE + 0.004), 'rgba(60,10,14,0.6)'); }
    if (q.model >= 1) for (var mI = 0; mI < 14; mI++) { var km = T.kf(1, kE, mI / 14); var c1 = P(RX0 + 60, YF, km), c2 = P(RX1 - 60, YF, km); seg(g, c1[0], c1[1], c2[0], c2[1], Math.max(1, 3 * km), 'rgba(190,150,80,0.25)'); }
    // 门：左侧 西/东 两扇，右侧两扇
    var Yt = -186;
    var D1 = sideDoor(g, q, T, XL, 0.95, 0.66, Yt, YF, { knobF: 0.86 });
    var D2 = sideDoor(g, q, T, XL, 0.43, 0.33, Yt, YF, { knobF: 0.86, light: true });
    var D3 = sideDoor(g, q, T, XR, 0.95, 0.68, Yt, YF, { knobF: 0.14 });
    var D4 = sideDoor(g, q, T, XR, 0.47, 0.35, Yt, YF, { knobF: 0.14 });
    void D1; void D2; void D3; void D4;
    // 员工楼梯口（右墙东端拐角）
    (function () {
      var k0 = 0.29, k1 = 0.175, top = -120;
      var op = T.wq(XR, k0, k1, top, YF); polyGrad(g, op, '#16100c');
      // 楼梯间内侧墙（朝我们，微弱的灯光从楼下照上来）
      var a0 = P(XR, top, k0), a1 = P(XR, YF, k1);
      var ix0 = a0[0] + 8, ix1 = a1[0] - 2, iy0 = a0[1] + 10, iy1 = P(XR, YF, k0)[1];
      g.fillStyle = K.lin(g, 0, iy0, 0, iy1 + 200, ['#120c08', '#2a1e14', '#5a3e26']); g.fillRect(ix0, iy0, ix1 - ix0, iy1 - iy0 + 10);
      // 台阶：从走廊地面一级一级往下
      var fy = P(XR, YF, k1)[1];
      for (var s2 = 0; s2 < 6; s2++) {
        var sy = fy + 4 + s2 * 13, sx0 = ix0 + 6 + s2 * 9, sx1 = ix1;
        if (sy > iy1) break;
        rect(g, sx0, sy, sx1 - sx0, 4, 'rgba(150,110,70,' + (0.75 - s2 * 0.1) + ')');
        rect(g, sx0, sy + 4, sx1 - sx0, 9, 'rgba(40,26,16,0.8)');
      }
      // 墙上的下行箭头
      K.text(g, '↓', ix0 + 30, iy0 + 70, 22, 'rgba(230,220,200,0.5)');
      // 扶手
      var h0 = P(XR, YW - 140, k0 - 0.01), h1 = P(XR, YW + 360, k1 + 0.02);
      seg(g, h0[0] - 4, h0[1], h1[0] - 4, h1[1], 7 * k0, '#6a4626'); seg(g, h0[0] - 4, h0[1] - 2, h1[0] - 4, h1[1] - 2, 1.5, hi(0.25));
      polyGrad(g, T.wq(XR, k0 + 0.012, k0, top - 40, YF), '#3a2210');
      polyGrad(g, T.wq(XR, k1, k1 - 0.008, top - 40, YF), '#3a2210');
      polyGrad(g, T.wq(XR, k0 + 0.012, k1 - 0.008, top - 60, top), '#3a2210');
      // 告示牌「员工楼梯」（吊在楼梯口上方，朝向走廊）
      var sp = P(XR, top - 210, (k0 + k1) / 2), sw = 112, sh = 34;
      seg(g, sp[0] - 34, sp[1] - 30, sp[0] - 34, sp[1], 1.5, '#555'); seg(g, sp[0] + 20, sp[1] - 30, sp[0] + 20, sp[1], 1.5, '#555');
      rect(g, sp[0] - sw / 2 - 8, sp[1], sw, sh, '#2a6a3a'); rect(g, sp[0] - sw / 2 - 6, sp[1] + 2, sw - 4, sh - 4, '#2f7a42');
      K.text(g, '员工楼梯', sp[0] - 8, sp[1] + sh / 2, 17, '#f4f4f0', { weight: 'bold' });
    })();
    // 墙上的小画框 + 壁灯
    var SC = [];
    (function () {
      var frames = [[XL, 0.6, 0.47], [XR, 0.62, 0.5]];
      for (var i = 0; i < frames.length; i++) {
        var F = frames[i], o = T.wq(F[0], F[1], F[2], 0, 300); polyGrad(g, o, '#3a2210');
        var o2 = T.sub(F[0], F[1], F[2], 0, 300, 0.12, 0.88, 0.1, 0.9); polyGrad(g, o2, ['#4a5a6a', '#6a5a3a'][i]);
        var o3 = T.sub(F[0], F[1], F[2], 0, 300, 0.12, 0.88, 0.6, 0.9); polyGrad(g, o3, ['#c8d0d8', '#3a4a2a'][i]);
      }
      var sc = [[XL, 0.55], [XL, 0.29], [XR, 0.56], [XR, 0.3]];
      for (var j = 0; j < sc.length; j++) { var p = P(sc[j][0], -200, sc[j][1]); SC.push(sconce(g, q, p[0], p[1], sc[j][1] * 1.4)); }
    })();
    // 灭火器（左墙尽头附近）
    (function () { var p = P(XL, YF, 0.25), s = 0.25 / 0.33; g.fillStyle = cylGrad(g, p[0] + 2, 30 * s, '#c02020'); K.rr(g, p[0] + 2, p[1] - 110 * s, 30 * s, 106 * s, 8 * s); g.fill(); rect(g, p[0] + 8 * s, p[1] - 126 * s, 16 * s, 16 * s, '#222'); })();
    // 天花吸顶灯
    var CL = [];
    for (var cI = 0; cI < 3; cI++) {
      var kc = [0.33, 0.24, 0.19][cI], cp = P(955, YC, kc), r = 36 * kc / 0.33;
      ell(g, cp[0], cp[1] + 3 * kc, r * 1.15, r * 0.3, '#8a6a3a');
      g.fillStyle = K.rad(g, cp[0], cp[1] + r * 0.2, 0, r, ['#fff8e4', '#f0d6a0']); K.ellipse(g, cp[0], cp[1] + r * 0.3, r, r * 0.42); g.fill();
      CL.push({ x: cp[0], y: cp[1] + r * 0.3, r: r });
    }
    // 监控摄像头（锚点 880-1000, 40-120）
    (function () {
      var x = 940, y = 46;
      rect(g, x - 26, 36, 52, 10, '#d8d8d4'); seg(g, x, 46, x, 70, 6, '#c8c8c4');
      g.save(); g.translate(x, 80); g.rotate(0.22);
      g.fillStyle = K.lin(g, 0, -20, 0, 20, ['#f0f0ec', '#b0b0aa']); K.rr(g, -50, -18, 100, 36, 6); g.fill();
      rect(g, -56, -22, 112, 8, '#e8e8e4');
      g.fillStyle = '#141418'; K.rr(g, -64, -14, 18, 28, 4); g.fill(); circle(g, -58, 0, 9, '#20242c'); circle(g, -60, -3, 3, 'rgba(140,170,220,0.7)');
      circle(g, 34, 8, 3, '#ff2a1a');
      g.restore();
      g.beginPath(); g.moveTo(x + 20, 46); g.quadraticCurveTo(x + 80, 40, x + 160, 38); stroke(g, 3, '#222');
      MON5.cam = { x: x + 34 * Math.cos(0.22) - 8 * Math.sin(0.22), y: 80 + 34 * Math.sin(0.22) + 8 * Math.cos(0.22) };
    })();
    // ---- 光照 ----
    var Lm = [
      { lin: [0, 0, 0, H], stops: [[0, 'rgba(40,30,30,0.1)'], [0.6, 'rgba(0,0,0,0)'], [1, 'rgba(30,20,20,0.1)']] },
      { x: 955, y: 400, r: 520, ry: 420, c: '#ffd6a0', i: 0.5, fall: 0.3 },
      { x: 955, y: 900, r: 760, ry: 300, c: '#ffcc90', i: 0.35 },
      { x: SC[0].x, y: SC[0].y, r: 360, ry: 420, c: '#ffcc88', i: 0.55, fall: 0.25 },
      { x: SC[1].x, y: SC[1].y, r: 200, ry: 260, c: '#ffcc88', i: 0.45 },
      { x: SC[2].x, y: SC[2].y, r: 360, ry: 420, c: '#ffcc88', i: 0.55, fall: 0.25 },
      { x: SC[3].x, y: SC[3].y, r: 200, ry: 260, c: '#ffcc88', i: 0.45 },
      { x: 1180, y: 640, r: 90, ry: 160, c: '#ffb070', i: 0.35 },
      { x: 960, y: 440, r: 160, ry: 200, c: '#ff6a6a', i: 0.12, q: 1 },
      { x: 960, y: 440, r: 160, ry: 200, c: '#6aff8a', i: 0.08, q: 1 }
    ];
    lightMap(g, q, '#3a3036', Lm);
    for (var gI = 0; gI < CL.length; gI++) globeGlow(g, q, CL[gI], 0.5);
    for (var sI2 = 0; sI2 < SC.length; sI2++) { if (q.light >= 1) K.glow(g, SC[sI2].x, SC[sI2].y, SC[sI2].r * 4, '#ffc880', 0.3); glowRect(g, SC[sI2].x - SC[sI2].r * 0.9, SC[sI2].y - SC[sI2].r * 0.7, SC[sI2].r * 1.8, SC[sI2].r * 1.3, '#fff0d0', 0.25); }
    bulbsGlow(g, q, MON5.east, 3.2, 0.5);
    if (q.light >= 1) { K.glow(g, 960, 520, 140, '#ff5a4a', 0.1); K.glow(g, MON5.cam.x, MON5.cam.y, 14, '#ff2a1a', 0.6); }
    if (q.light >= 2) K.motes(g, K.rng(4721), 30, 700, 200, 500, 500, '#ffe8c8', 0.25);
    finish(g, q, { vig: 0.5 });
  }
  var MON5 = {};
  DM.HDBG.def('corridor', {
    draw: function (g, q) { drawCorridor(g, q); },
    lights: [LT(955, 106, 120, '#ffd6a0', 0.45, 0.02, 'lamp'), LT(955, 245, 90, '#ffd6a0', 0.4, 0.02, 'lamp'), LT(400, 520, 160, '#ffc880', 0.4, 0.03, 'lamp'), LT(1500, 520, 160, '#ffc880', 0.4, 0.03, 'lamp'), LT(960, 520, 110, '#ff5a4a', 0.2, 0.15, 'glow')],
    key: { x: 0, color: '#ffd8b0', amb: '#3a3038', rim: 0.45 },
    outdoor: false
  });

  /* ================================================================
   * 客房 guest_room（原站员宿舍）
   * ================================================================ */
  function drawGuestRoom(g, q) {
    setKey(0.15);
    var R = Room(960, 460, 820, 1400), rnd = K.rng(4801);
    var BW0 = 186;               // 后墙左端（左侧是透视的侧墙）
    shell(g, q, R, { ceil: 40, wain: 640, wallCol: '#c8b89a', wallT: TX.paperR, wainCol: '#5a3a20', pw: 200, trim: '#3a2412' });
    // ---- 左侧墙（透视）+ 门（锚点 40-160, 240-840）----
    function yb(x) { return 460 + (960 - x) * (820 - 460) / (960 - BW0); }
    function yc(x) { return 460 - (960 - x) * (460 - 40) / (960 - BW0); }
    (function () {
      var pts = [0, yc(0), BW0, 40, BW0, 820, 0, yb(0)];
      K.poly(g, pts); texFill(g, q, '#b8a888', TX.paperR); polyGrad(g, pts, K.lin(g, 0, 0, BW0, 0, [lo(0.28), lo(0.12)]));
      var wy = function (x) { return yc(x) + (yb(x) - yc(x)) * (640 - 40) / 780; };
      polyGrad(g, [0, wy(0), BW0, 640, BW0, 820, 0, yb(0)], '#4a2e18'); polyGrad(g, [0, wy(0), BW0, 640, BW0, 652, 0, wy(0) + 14], '#3a2412');
      seg(g, BW0, 40, BW0, 820, 3, lo(0.4));
      // 门
      var x0 = 34, x1 = 160;
      function dt(x) { return yc(x) + (yb(x) - yc(x)) * 0.25; }
      polyGrad(g, [x0 - 10, dt(x0 - 10) - 16, x1 + 8, dt(x1 + 8) - 14, x1 + 8, yb(x1 + 8), x0 - 10, yb(x0 - 10)], '#2a180a');
      var d = [x0, dt(x0), x1, dt(x1), x1, yb(x1), x0, yb(x0)];
      K.poly(g, d); texFill(g, q, '#5a3418', TX.oak); polyGrad(g, d, K.lin(g, x0, 0, x1, 0, [lo(0.35), lo(0.12)]));
      var pf = function (fx, fy) { var x = lerp(x0, x1, fx); return [x, lerp(dt(x), yb(x), fy)]; };
      var pn = [[0.18, 0.82, 0.07, 0.42], [0.18, 0.82, 0.5, 0.93]];
      for (var i = 0; i < 2; i++) { var a = pf(pn[i][0], pn[i][2]), b = pf(pn[i][1], pn[i][2]), c = pf(pn[i][1], pn[i][3]), e = pf(pn[i][0], pn[i][3]); polyGrad(g, [a[0], a[1], b[0], b[1], c[0], c[1], e[0], e[1]], lo(0.2)); }
      var kn = pf(0.86, 0.52); g.fillStyle = metalGrad(g, kn[0] - 6, 0, kn[0] + 6, 0, '#c8a24a'); ell(g, kn[0], kn[1], 6, 8, g.fillStyle);
      var ch = pf(0.86, 0.47); seg(g, ch[0], ch[1], ch[0] + 4, ch[1] - 10, 3, '#a8a8a0');
      // 门后挂的告示（退房时间）
      var nt = pf(0.5, 0.2); rect(g, nt[0] - 18, nt[1] - 14, 36, 30, '#efe8d8');
      var hk = pf(0.5, 0.33); rect(g, x0 + 10, hk[1], x1 - x0 - 20, 6, '#3a2412');
    })();
    // ---- 窗（锚点 800-1280, 160-520）：调车场方向，雪夜 ----
    var Wn = wWindow(g, q, 830, 180, 420, 318, { kind: 'yard', seed: 4802, cols: 2, rows: 2, frame: '#e4ddcc', fw: 16, horizon: 0.5 });
    (function () {
      // 暮色压暗窗景
      g.fillStyle = 'rgba(30,40,70,0.45)'; g.fillRect(830, 180, 420, 318);
      // 窗帘（拉向两边）
      rect(g, 790, 150, 500, 10, '#8a6a3a');
      drape(g, q, 770, 154, 90, 400, '#4a2222', -1); drape(g, q, 1220, 154, 90, 400, '#4a2222', 1);
    })();
    // 墙面：小镜子、裱框的站舍旧照、挂衣钩
    (function () {
      var x = 560, y = 230, w = 170, h = 120;
      wallShadowObj(g, q, x, y, w, h, 0.35); rect(g, x - 8, y - 8, w + 16, h + 16, '#3a2412'); rect(g, x, y, w, h, '#d8cdb4');
      fillP(g, [x + 10, y + h - 30, x + 60, y + 50, x + 100, y + 70, x + 160, y + 40, x + 160, y + h - 10, x + 10, y + h - 10], '#7a6a54');
      rect(g, x + 40, y + 60, 70, 30, '#4a3a2c'); fillP(g, [x + 34, y + 60, x + 75, y + 40, x + 116, y + 60], '#3a2a1e');
      K.text(g, '1958', x + w - 26, y + h - 14, 10, '#4a3a2a', { font: 'Georgia,serif' });
      for (var hk = 0; hk < 3; hk++) { var hx = 1400 + hk * 40; circle(g, hx, 220, 5, '#c8a24a'); seg(g, hx, 220, hx + 6, 236, 3, '#c8a24a'); }
      // 挂钩上的围巾
      g.beginPath(); g.moveTo(1438, 230); g.quadraticCurveTo(1430, 300, 1446, 380); g.lineTo(1470, 380); g.quadraticCurveTo(1460, 300, 1452, 230); g.closePath(); g.fillStyle = '#5a6a7a'; g.fill();
    })();
    // 暖气片（窗下）
    (function () { var x = 880, y = 586, w = 320, h = 110; if (q.light >= 1) softRect(g, x + 4, y + 6, w, h, 8, 0.3); rect(g, x, y, w, h, '#d8d4c8'); for (var f = 0; f < 16; f++) { var fx = x + 8 + f * 19.4; g.fillStyle = cylGrad(g, fx, 14, '#e8e4d8'); g.fillRect(fx, y + 6, 14, h - 12); } rect(g, x, y + h, 10, 120, '#c8c4b8'); rect(g, x + w - 10, y + h, 10, 120, '#c8c4b8'); })();
    // 地面：木地板 + 小地毯
    plankFloor(g, q, R, { far: '#2c1a0e', near: '#5a3a20', pw: 80, seed: 4811, ta: 0.85 });
    if (q.light >= 1) K.ao(g, BW0, R.base - 2, W - BW0, 30, 24, 0.4, 't');
    (function () { var fq = floorQuad(R, 760, 1380, 1.12, 1.5); K.poly(g, fq); texFill(g, q, '#26342a', TX.carpetG); polyGrad(g, fq, lo(0.2)); var fi = floorQuad(R, 790, 1350, 1.15, 1.45); K.poly(g, fi); g.strokeStyle = 'rgba(200,170,110,0.35)'; g.lineWidth = 3; g.stroke(); })();
    // ---- 衣柜（锚点 1600-1880, 200-840）----
    (function () {
      var x = 1612, y = 210, w = 262, h = 626;
      if (q.light >= 1) { softRect(g, x + 8, y + 6, w, h, 14, 0.4); K.contact(g, x + w / 2, y + h, w * 0.65, 12, 0.7); }
      box(g, q, R, x, y, w, h, 0.9, { col: '#4a2c16', t: TX.oak, topHi: 0.12 });
      rect(g, x - 6, y - 10, w + 12, 16, '#3a2210'); rect(g, x, y + h - 40, w, 40, '#2a180a');
      for (var d = 0; d < 2; d++) {
        var dx = x + 12 + d * (w / 2 - 6), dw = w / 2 - 18;
        groove(g, dx, y + 24, dw, 330, 4, 0.35); groove(g, dx, y + 372, dw, 200, 4, 0.35);
        var hx = d ? dx + 10 : dx + dw - 16; g.fillStyle = metalGrad(g, hx, 0, hx + 6, 0, '#c8a24a'); g.fillRect(hx, y + 300, 6, 60);
      }
      // 门缝里夹出的一角衣物
      fillP(g, [x + w / 2 - 2, y + 420, x + w / 2 + 3, y + 418, x + w / 2 + 5, y + 470, x + w / 2 - 2, y + 466], '#7a2a2a');
      // 柜顶的旧皮箱
      g.fillStyle = K.lin(g, 0, y - 80, 0, y - 10, ['#8a5a30', '#5a3418']); K.rr(g, x + 30, y - 84, 180, 74, 6); g.fill(); rect(g, x + 30, y - 52, 180, 4, '#3a2210'); rect(g, x + 110, y - 92, 24, 10, '#3a2210');
    })();
    // ---- 书桌（锚点 1200-1600, 520-720）+ 椅子 ----
    (function () {
      var x = 1206, t = 600, w = 388, bot = 830;
      if (q.light >= 1) K.contact(g, x + w / 2, bot, w * 0.6, 12, 0.65);
      var b = box(g, q, R, x, t, w, 22, 0.88, { col: '#5a3418', t: TX.oakH, topHi: 0.16 });
      void b;
      rect(g, x + 8, t + 22, w - 16, 54, '#4a2c14'); groove(g, x + 20, t + 30, w / 2 - 30, 40, 3, 0.35); groove(g, x + w / 2 + 10, t + 30, w / 2 - 30, 40, 3, 0.35);
      for (var l = 0; l < 2; l++) { var lx = l ? x + w - 26 : x + 8; g.fillStyle = cylGrad(g, lx, 18, '#3a2210'); g.fillRect(lx, t + 76, 18, bot - t - 76); }
      // 桌面：台灯、信纸、钢笔、茶杯、文库本
      var ty = t - 2;
      (function () { var lx = 1530; ell(g, lx, ty, 22, 6, '#3a3a3a'); seg(g, lx, ty - 2, lx - 10, ty - 70, 4, '#4a4a4a'); fillP(g, [lx - 46, ty - 64, lx + 20, ty - 90, lx + 26, ty - 76, lx - 34, ty - 48], '#e8dcc0'); MON6.lamp = { x: lx - 16, y: ty - 58 }; })();
      fillP(g, [1280, ty, 1400, ty, 1392, ty - 14, 1288, ty - 14], '#f4efe2');
      if (q.model >= 1) for (var r = 0; r < 3; r++) seg(g, 1296, ty - 4 - r * 3.5, 1380 - r * 10, ty - 4 - r * 3.5, 1, 'rgba(40,40,80,0.5)');
      seg(g, 1410, ty - 4, 1460, ty - 10, 3, '#1a1a1a');
      cup(g, q, 1240, ty, 0.8, '#f0ece0');
      g.fillStyle = '#7a2a2a'; K.rr(g, 1470, ty - 16, 40, 14, 2); g.fill(); rect(g, 1470, ty - 16, 40, 3, '#e8e0cc');
      // 椅子（桌前，侧对）
      var cx = 1330, cy = 650;
      g.fillStyle = K.lin(g, 0, cy, 0, cy + 30, ['#5a3418', '#3a2210']); K.rr(g, cx - 70, cy + 70, 150, 24, 4); g.fill();
      for (var cl = 0; cl < 2; cl++) { var lx2 = cl ? cx + 64 : cx - 64; g.fillStyle = cylGrad(g, lx2, 12, '#3a2210'); g.fillRect(lx2, cy + 94, 12, 140); }
      g.fillStyle = K.lin(g, cx - 70, 0, cx + 80, 0, ['#4a2c14', '#6a4426']); K.rr(g, cx - 60, cy - 40, 130, 26, 6); g.fill();
      rect(g, cx - 54, cy - 14, 12, 90, '#4a2c14'); rect(g, cx + 50, cy - 14, 12, 90, '#4a2c14'); rect(g, cx - 4, cy - 14, 10, 84, '#4a2c14');
    })();
    // ---- 床（锚点 160-880, 560-880）+ 枕头（200-400, 560-640）----
    (function () {
      var x = 176, t = 652, w = 696, h = 210;
      if (q.light >= 1) K.contact(g, x + w / 2, t + h, w * 0.6, 18, 0.75);
      // 床头板（左）
      g.beginPath(); g.moveTo(166, 880); g.lineTo(166, 520); g.quadraticCurveTo(196, 496, 226, 520); g.lineTo(226, 860); g.closePath(); texFill(g, q, '#4a2c16', TX.oak);
      g.fillStyle = K.lin(g, 166, 0, 226, 0, [hi(0.1), lo(0.3)]); g.fill();
      // 床架 + 床垫
      var b = box(g, q, R, x + 40, t, w - 40, h, 0.9, { col: '#4a2c16', t: TX.oakH, topFace: false });
      void b;
      var mt = boxGeo(R, x + 40, t - 50, w - 40, 60, 0.9);
      K.poly(g, mt.top); g.fillStyle = '#efe9dc'; g.fill();
      if (mt.right) { K.poly(g, mt.right); g.fillStyle = '#c8c0b0'; g.fill(); }
      rect(g, x + 40, t - 50, w - 40, 60, '#e4ddcc');
      // 被子（格纹，垂下床沿）
      var qx0 = 380, qx1 = 872;
      var qt = boxGeo(R, qx0, t - 60, qx1 - qx0, 10, 0.9);
      K.poly(g, qt.top); texFill(g, q, '#4a2020', TX.wool); polyGrad(g, qt.top, hi(0.08));
      g.beginPath(); g.moveTo(qx0, t - 60); g.lineTo(qx1, t - 60); g.lineTo(qx1 + 4, t + 70); g.quadraticCurveTo((qx0 + qx1) / 2, t + 82, qx0 - 4, t + 66); g.closePath(); texFill(g, q, '#4a2020', TX.wool);
      g.beginPath(); g.moveTo(qx0, t - 60); g.lineTo(qx1, t - 60); g.lineTo(qx1 + 4, t + 70); g.quadraticCurveTo((qx0 + qx1) / 2, t + 82, qx0 - 4, t + 66); g.closePath(); g.fillStyle = K.lin(g, 0, t - 60, 0, t + 80, [hi(0.08), lo(0.25)]); g.fill();
      if (q.model >= 1) { for (var s = 0; s < 6; s++) { var sx = qx0 + 30 + s * 80; seg(g, sx, t - 58, sx + 2, t + 72, 3, 'rgba(230,200,160,0.25)'); } for (var r = 0; r < 3; r++) seg(g, qx0, t - 30 + r * 36, qx1 + 2, t - 30 + r * 36, 3, 'rgba(230,200,160,0.2)'); }
      // 被子翻折（白色被头）
      fillP(g, [qx0 - 10, t - 64, qx0 + 30, t - 66, qx0 + 34, t + 66, qx0 - 6, t + 70], '#f2ede2'); fillP(g, [qx0 - 10, t - 64, qx0 + 30, t - 66, qx0 + 34, t + 66, qx0 - 6, t + 70], lo(0.08));
      // 枕头
      g.fillStyle = K.rad(g, 290, 600, 10, 120, ['#ffffff', '#ddd6c8']);
      g.beginPath(); g.moveTo(216, 628); g.bezierCurveTo(210, 590, 236, 574, 300, 576); g.bezierCurveTo(360, 574, 392, 586, 390, 612); g.bezierCurveTo(394, 636, 370, 648, 300, 646); g.bezierCurveTo(240, 648, 214, 644, 216, 628); g.fill();
      g.beginPath(); g.moveTo(240, 610); g.quadraticCurveTo(300, 600, 360, 612); stroke(g, 2, 'rgba(160,150,130,0.4)');
      // 枕下露出的一角（信封）
      fillP(g, [356, 640, 404, 636, 406, 650, 358, 654], '#e8e0cc');
    })();
    // ---- 旅行包（锚点 960-1160, 720-880）----
    (function () {
      var x = 970, by = 872, w = 184, h = 120;
      if (q.light >= 1) K.contact(g, x + w / 2, by, w * 0.6, 10, 0.7);
      g.fillStyle = K.lin(g, 0, by - h, 0, by, ['#4a5a3a', '#2a3420']);
      g.beginPath(); g.moveTo(x, by); g.lineTo(x + 6, by - h + 30); g.quadraticCurveTo(x + w / 2, by - h - 8, x + w - 6, by - h + 30); g.lineTo(x + w, by); g.closePath(); g.fill();
      if (q.tex > 0) { g.save(); g.clip(); texFill(g, q, '#4a5a3a', TX.linen, 0, 0, 1, 1, 0.4); g.restore(); }
      seg(g, x + 14, by - h + 34, x + w - 14, by - h + 34, 3, '#c8a24a');
      g.beginPath(); g.moveTo(x + 50, by - h + 22); g.quadraticCurveTo(x + w / 2, by - h - 50, x + w - 50, by - h + 22); stroke(g, 8, '#3a2210');
      rect(g, x + 20, by - 60, 40, 46, '#3a4a2a'); rect(g, x + w - 60, by - 60, 40, 46, '#3a4a2a');
      // 拉链半开，露出毛衣
      fillP(g, [x + 60, by - h + 30, x + 120, by - h + 28, x + 116, by - h + 40, x + 64, by - h + 40], '#b8a07a');
      // 行李牌
      seg(g, x + w - 30, by - h + 36, x + w - 20, by - h + 70, 1.5, '#888'); rect(g, x + w - 30, by - h + 66, 22, 30, '#e8dcc0');
    })();
    // 吸顶灯
    var CLp = globeLamp(g, q, 700, 90, 34, 40);
    // ---- 光照 ----
    var Lm = [
      { lin: [0, 0, 0, H], stops: [[0, 'rgba(40,30,30,0.1)'], [1, 'rgba(20,16,20,0.15)']] },
      { x: 700, y: 200, r: 820, ry: 600, c: '#ffd8a8', i: 0.55, fall: 0.3 },
      { x: MON6.lamp.x, y: MON6.lamp.y + 40, r: 340, ry: 240, c: '#ffcc88', i: 0.5, fall: 0.3 },
      { x: 1040, y: 340, r: 360, ry: 300, c: '#8aa0d0', i: 0.25, q: 1 },
      { x: 1040, y: 800, r: 300, ry: 120, c: '#8aa0d0', i: 0.1, q: 1 }
    ];
    lightMap(g, q, '#423a46', Lm);
    windowGlow(g, q, Wn, 0.06, '160,180,220');
    globeGlow(g, q, CLp, 0.5);
    if (q.light >= 1) K.glow(g, MON6.lamp.x, MON6.lamp.y, 90, '#ffcc88', 0.4);
    if (q.light >= 2) K.motes(g, K.rng(4821), 30, 500, 200, 700, 500, '#ffe8c8', 0.22);
    void rnd;
    finish(g, q, { vig: 0.48 });
  }
  var MON6 = {};
  DM.HDBG.def('guest_room', {
    draw: function (g, q) { drawGuestRoom(g, q); },
    lights: [LT(700, 90, 140, '#ffd8a8', 0.45, 0.02, 'lamp'), LT(1514, 542, 90, '#ffcc88', 0.45, 0.03, 'lamp'), LT(1040, 340, 200, '#8aa0d0', 0.25, 0, 'window')],
    key: { x: 0.15, color: '#ffd8b0', amb: '#3a3440', rim: 0.45 },
    outdoor: false
  });

  /* ================================================================
   * 小卖部 kiosk（站在顾客一侧看柜台）
   * ================================================================ */
  function pennant(g, x, y, w, h, col, txt) {
    fillP(g, [x, y, x + w, y + h / 2, x, y + h], col); rect(g, x - 3, y - 4, 3, h + 8, '#5a3a1e');
    if (txt) { g.save(); g.translate(x + w * 0.36, y + h / 2); K.text(g, txt, 0, 0, Math.min(13, h * 0.32), '#fff6e0', { weight: 'bold' }); g.restore(); }
  }
  function drawKiosk(g, q) {
    setKey(0);
    var R = Room(960, 430, 820, 1400), rnd = K.rng(4901);
    shell(g, q, R, { ceil: 36, wain: 0, wallCol: '#c8bca0', wallT: TX.paperR, trim: '#3a2412' });
    // 招牌
    (function () { var x = 760, y = 66, w = 400, h = 70; wallShadowObj(g, q, x, y, w, h, 0.4); g.beginPath(); g.rect(x, y, w, h); texFill(g, q, '#3a2412', TX.teakH); bevel(g, x, y, w, h, 4, 0.2, 0.4); K.text(g, '雾笛站　小卖部', x + w / 2, y + h / 2, 34, '#e8c870', { weight: 'bold' }); })();
    // ---- 朝月台的小窗（锚点 720-1200, 240-480）----
    var Wn = wWindow(g, q, 748, 254, 424, 212, { kind: 'platform', seed: 4902, cols: 2, rows: 1, frame: '#5a3a1e', fw: 14, horizon: 0.5, sillSnow: false });
    (function () { rect(g, 748 + 212 - 4, 254, 8, 212, '#4a2c14'); K.rr(g, 860, 430, 200, 30, 3); g.fillStyle = 'rgba(250,246,230,0.9)'; g.fill(); K.text(g, '月台一侧也可购买', 960, 445, 14, '#7a2020', { weight: 'bold' }); })();
    // ---- 货架（锚点 240-1680, 160-520）----
    function shelfUnit(x0, x1, y0, y1, n) {
      if (q.light >= 1) softRect(g, x0 + 6, y0 + 8, x1 - x0, y1 - y0, 10, 0.35);
      g.beginPath(); g.rect(x0, y0, x1 - x0, y1 - y0); texFill(g, q, '#4a2c16', TX.oak); rect(g, x0, y0, x1 - x0, y1 - y0, lo(0.45));
      var ys = []; for (var i = 0; i <= n; i++) ys.push(lerp(y0, y1, i / n));
      for (var j = 0; j <= n; j++) { rect(g, x0 - 6, ys[j] - 6, x1 - x0 + 12, 12, '#6a4426'); rect(g, x0 - 6, ys[j] - 6, x1 - x0 + 12, 2, hi(0.25)); }
      rect(g, x0 - 10, y0 - 10, 14, y1 - y0 + 20, '#5a3418'); rect(g, x1 - 4, y0 - 10, 14, y1 - y0 + 20, '#5a3418');
      return ys;
    }
    var LS = shelfUnit(250, 700, 160, 530, 3), RS = shelfUnit(1220, 1670, 160, 530, 3);
    // 左：明信片架（插袋）+ 零食
    (function () {
      // 第一层：明信片（倾斜插袋）
      for (var c = 0; c < 8; c++) {
        var x = 262 + c * 54, y = LS[0] + 14;
        rect(g, x, y + 50, 48, 54, '#e8e0cc');
        var hue = ['#6a8aa8', '#c8d4e0', '#8a6a4a', '#5a7a5a', '#a8b8c8', '#3a4a6a', '#d8c8a8', '#7a8a9a'][c];
        g.fillStyle = hue; g.fillRect(x + 3, y + 6, 42, 60); rect(g, x + 3, y + 40, 42, 26, K.shade(hue, 0.25));
        if (q.model >= 1) { fillP(g, [x + 8, y + 40, x + 24, y + 26, x + 40, y + 40], K.shade(hue, -0.3)); }
        rect(g, x, y + 66, 48, 36, '#f0e8d4'); rect(g, x, y + 66, 48, 2, lo(0.25));
      }
      // 第二层：零食盒（彩色）
      var xx = 262;
      while (xx < 680) {
        var w = rnd.range(36, 64), h = rnd.range(60, 100), col = ['#c83a2a', '#e8a030', '#2a6aa8', '#e8d8b0', '#4a8a4a', '#a83a6a'][rnd.int(0, 5)], by = LS[2] - 6;
        if (xx + w > 690) break;
        rect(g, xx, by - h, w, h, col); rect(g, xx, by - h, w, h * 0.22, K.shade(col, 0.3)); rect(g, xx + w * 0.15, by - h * 0.6, w * 0.7, h * 0.2, '#fff8e8'); rect(g, xx + w - 6, by - h, 6, h, lo(0.25));
        xx += w + 4;
      }
      // 第三层：瓶装牛奶糖、铁皮饼干罐
      for (var t = 0; t < 4; t++) { var tx = 270 + t * 108; g.fillStyle = cylGrad(g, tx, 92, ['#b82a2a', '#2a5a9a', '#c8a040', '#2a7a5a'][t]); K.rr(g, tx, LS[3] - 86, 92, 80, 6); g.fill(); ell(g, tx + 46, LS[3] - 86, 46, 8, '#d8d8d0'); if (q.model >= 1) K.text(g, ['饼干', '牛奶糖', '仙贝', '羊羹'][t], tx + 46, LS[3] - 46, 14, '#fff6e0', { weight: 'bold' }); }
    })();
    // 右：铁道纪念品（模型列车、纪念章、手巾）
    (function () {
      // 第一层：模型列车（蓝色卧铺车厢 + 柴油机车）在小展台上
      var y = LS[1] - 8, cols = ['#a83020', '#2a3a7a', '#2a3a7a', '#2a3a7a'];
      rect(g, 1236, y - 6, 420, 8, '#c8c0a8'); for (var r2 = 0; r2 < 14; r2++) rect(g, 1240 + r2 * 30, y - 4, 4, 4, '#5a4a3a');
      for (var c = 0; c < 4; c++) {
        var cx = 1244 + c * 104, cw = c ? 98 : 84;
        g.fillStyle = K.lin(g, 0, y - 46, 0, y - 8, [K.shade(cols[c], 0.25), cols[c]]); K.rr(g, cx, y - 46, cw, 38, 5); g.fill();
        if (c) { rect(g, cx, y - 26, cw, 3, '#e8e0c8'); for (var wI = 0; wI < 5; wI++) rect(g, cx + 8 + wI * 18, y - 40, 12, 10, '#e8d090'); }
        else { rect(g, cx + 30, y - 58, 26, 12, cols[c]); rect(g, cx + 6, y - 40, 18, 12, '#e8e0c8'); circle(g, cx + 4, y - 18, 4, '#fff0b0'); }
        circle(g, cx + 16, y - 6, 5, '#222'); circle(g, cx + cw - 16, y - 6, 5, '#222');
      }
      // 第二层：纪念章卡 + 纪念入场券
      for (var b = 0; b < 6; b++) { var bx = 1236 + b * 70, by2 = LS[2] - 100; rect(g, bx, by2, 60, 88, '#efe8d8'); circle(g, bx + 30, by2 + 34, 18, ['#c8a24a', '#b8b8b0', '#c8a24a', '#a8502a', '#c8a24a', '#b8b8b0'][b]); circle(g, bx + 30, by2 + 34, 12, '#2a3a7a'); if (q.model >= 1) rect(g, bx + 12, by2 + 64, 36, 4, 'rgba(60,40,20,0.5)'); }
      // 第三层：叠好的手巾 + 雾笛卷礼盒
      for (var tw = 0; tw < 3; tw++) { var tx = 1236 + tw * 80; for (var s = 0; s < 4; s++) rect(g, tx, LS[3] - 22 - s * 18, 70, 16, s % 2 ? '#e8e4dc' : '#3a4a8a'); }
      for (var bx2 = 0; bx2 < 2; bx2++) { var gx = 1490 + bx2 * 86; g.fillStyle = K.lin(g, 0, LS[3] - 60, 0, LS[3], ['#f4eee0', '#d8ccb0']); g.fillRect(gx, LS[3] - 60, 78, 54); rect(g, gx + 34, LS[3] - 60, 10, 54, '#b82a2a'); rect(g, gx, LS[3] - 38, 78, 8, '#b82a2a'); }
      if (q.model >= 1) K.text(g, '雾笛卷', 1574, LS[3] - 72, 14, '#7a2020', { weight: 'bold' });
    })();
    // 窗上方：小三角旗（纪念品）挂在横杆上
    (function () {
      seg(g, 720, 176, 1200, 176, 4, '#5a3a1e');
      var txt = ['雾笛', '末班', '1952', '雾笛', '纪念', '雾笛'];
      for (var p = 0; p < 6; p++) pennant(g, 736 + p * 78, 180, 66, 52, ['#2a3a7a', '#b82a2a', '#2a6a4a', '#b82a2a', '#2a3a7a', '#7a2a5a'][p], q.model >= 1 ? txt[p] : '');
    })();
    // 左墙：海报 + 公用电话
    (function () {
      var x = 40, y = 160, w = 170, h = 236;
      wallShadowObj(g, q, x, y, w, h, 0.35); rect(g, x, y, w, h, '#1e2a44');
      g.fillStyle = K.lin(g, 0, y, 0, y + h, ['#2a3a64', '#0e1426']); g.fillRect(x + 8, y + 8, w - 16, h - 60);
      // 海报上的列车（前照灯）
      fillP(g, [x + 30, y + 150, x + 140, y + 130, x + 140, y + 170, x + 30, y + 176], '#3a4a8a'); circle(g, x + 132, y + 150, 6, '#fff4c0');
      for (var s = 0; s < 14; s++) circle(g, x + 16 + rnd() * (w - 32), y + 16 + rnd() * 140, 1.5, 'rgba(255,255,255,0.7)');
      K.text(g, '夜行列车', x + w / 2, y + h - 40, 18, '#e8d090', { weight: 'bold' }); K.text(g, '雾笛号', x + w / 2, y + h - 18, 16, '#e8e8e0');
      // 公用电话（粉红色，放在小台上）
      var px = 60, py = 600;
      rect(g, 30, py, 200, 14, '#5a3418'); rect(g, 40, py + 14, 12, 200, '#3a2210'); rect(g, 210, py + 14, 12, 200, '#3a2210');
      g.fillStyle = K.lin(g, 0, py - 90, 0, py, ['#f08aa0', '#c05a70']); K.rr(g, px, py - 90, 130, 90, 10); g.fill();
      g.fillStyle = '#e07a90'; K.rr(g, px + 6, py - 114, 118, 30, 14); g.fill();
      circle(g, px + 65, py - 46, 26, '#f4f0e8'); for (var d = 0; d < 10; d++) { var a = d / 10 * TAU; circle(g, px + 65 + Math.cos(a) * 17, py - 46 + Math.sin(a) * 17, 3.5, '#5a4a4a'); }
      rect(g, px + 96, py - 80, 26, 8, '#5a3a3a');
    })();
    // 右侧：饮料冷柜
    (function () {
      var x = 1730, y = 260, w = 176, bot = 840;
      if (q.light >= 1) { softRect(g, x + 8, y + 6, w, bot - y, 12, 0.4); K.contact(g, x + w / 2, bot, w * 0.6, 10, 0.6); }
      g.fillStyle = K.lin(g, x, 0, x + w, 0, ['#c02a2a', '#8a1a1a']); g.fillRect(x, y, w, bot - y);
      rect(g, x + 10, y + 10, w - 20, 48, '#f4f0e8'); K.text(g, '冷饮', x + w / 2, y + 34, 22, '#c02a2a', { weight: 'bold' });
      var gx = x + 14, gy = y + 70, gw = w - 28, gh = bot - y - 140;
      rect(g, gx, gy, gw, gh, '#1a2028');
      for (var s = 0; s < 4; s++) { var sy = gy + 20 + s * (gh / 4); rect(g, gx, sy + gh / 4 - 22, gw, 3, '#8a9aa8'); for (var b = 0; b < 5; b++) { var bx = gx + 8 + b * (gw - 16) / 5, col = ['#e8e0c8', '#3a7a3a', '#c88a2a', '#e8e8f0', '#8a2a2a'][(b + s) % 5]; g.fillStyle = cylGrad(g, bx, 20, col); K.rr(g, bx, sy + 8, 20, gh / 4 - 32, 4); g.fill(); } }
      g.fillStyle = 'rgba(200,230,255,0.12)'; g.fillRect(gx, gy, gw, gh); fillP(g, [gx, gy, gx + 30, gy, gx + 10, gy + gh, gx, gy + gh], 'rgba(255,255,255,0.12)');
      rect(g, x, bot - 50, w, 50, '#5a1010');
      MON7.fridge = { x: gx, y: gy, w: gw, h: gh };
    })();
    // 地面：方砖
    tileFloor(g, q, R, { tile: 110, cols: ['#8a8070', '#6a6254'], mortar: '#2a2620', gap: 2.4, seed: 4911, t: null });
    if (q.light >= 1) K.ao(g, 0, R.base - 2, W, 30, 24, 0.4, 't');
    floorSheen(g, q, R, 960, 600, '#fff0d8', 0.08);
    // ---- 柜台（锚点 400-1520, 560-760）----
    var CX = 396, CW = 1128, CT = 600, CB = 880;
    (function () {
      if (q.light >= 1) K.contact(g, CX + CW / 2, CB, CW * 0.6, 20, 0.75);
      var b = box(g, q, R, CX, CT, CW, CB - CT, 0.88, { col: '#4a2c16', t: TX.oak, topCol: '#6a4426', tt: TX.oakH, topHi: 0.2 });
      // 台面前沿（厚木）
      rect(g, CX - 8, CT - 4, CW + 16, 22, '#5a3418'); rect(g, CX - 8, CT - 4, CW + 16, 3, hi(0.3));
      // 正面：玻璃陈列柜（纪念车票、硬币）
      var gx = CX + 40, gy = CT + 40, gw = CW - 80, gh = 140;
      rect(g, gx - 6, gy - 6, gw + 12, gh + 12, '#3a2210');
      g.fillStyle = K.lin(g, 0, gy, 0, gy + gh, ['#2a2a30', '#3a3a40']); g.fillRect(gx, gy, gw, gh);
      rect(g, gx, gy + gh - 30, gw, 30, '#5a1a2a');
      for (var t = 0; t < 12; t++) {
        var tx = gx + 20 + t * (gw - 40) / 12, ty = gy + 30 + (t % 2) * 26;
        g.save(); g.translate(tx + 30, ty + 20); g.rotate((t % 3 - 1) * 0.06);
        rect(g, -30, -18, 60, 36, ['#e8d8a8', '#c8e0d0', '#e8c8c0'][t % 3]); rect(g, -30, -18, 60, 8, ['#b84a2a', '#2a6a4a', '#2a3a7a'][t % 3]);
        if (q.model >= 1) { rect(g, -22, -2, 30, 3, 'rgba(40,30,20,0.55)'); rect(g, -22, 6, 40, 3, 'rgba(40,30,20,0.45)'); }
        g.restore();
      }
      g.fillStyle = 'rgba(220,235,250,0.1)'; g.fillRect(gx, gy, gw, gh);
      if (q.light >= 1) { fillP(g, [gx + 40, gy, gx + 120, gy, gx + 60, gy + gh, gx - 20 > gx ? gx : gx, gy + gh], 'rgba(255,255,255,0.08)'); }
      K.rr(g, CX + CW / 2 - 170, gy + gh + 24, 340, 32, 3); g.fillStyle = '#e8dcc0'; g.fill();
      K.text(g, '废线纪念入场券　发售中', CX + CW / 2, gy + gh + 40, 17, '#7a2020', { weight: 'bold' });
      // 踢脚
      rect(g, CX, CB - 26, CW, 26, '#2a180a');
      void b;
    })();
    // —— 柜台上 ——
    (function () {
      var ty = CT - 4;
      // 糖果罐（玻璃）
      for (var j = 0; j < 3; j++) {
        var jx = 460 + j * 92, jw = 74, jh = 96 - j * 8;
        g.fillStyle = 'rgba(210,225,235,0.3)'; K.rr(g, jx, ty - jh, jw, jh, 12); g.fill(); g.strokeStyle = 'rgba(240,248,255,0.6)'; g.lineWidth = 2; g.stroke();
        for (var c = 0; c < M(q, 8, 18, 26); c++) circle(g, jx + 10 + rnd() * (jw - 20), ty - 8 - rnd() * (jh * 0.6), 5, ['#e84a4a', '#f0c030', '#4ac06a', '#4a8ae8', '#f08ac0'][c % 5]);
        g.fillStyle = cylGrad(g, jx + 6, jw - 12, '#c83a2a'); K.rr(g, jx + 6, ty - jh - 16, jw - 12, 18, 6); g.fill();
        rect(g, jx + jw - 18, ty - jh * 0.6, 6, jh * 0.4, 'rgba(255,255,255,0.35)');
      }
      // 明信片旋转架
      (function () { var x = 790, top = ty - 230; seg(g, x, ty - 4, x, top, 5, '#8a8e94'); ell(g, x, ty - 4, 40, 8, '#6a6e74'); for (var r = 0; r < 3; r++) for (var c2 = 0; c2 < 3; c2++) { var cx = x - 66 + c2 * 46, cy = top + 10 + r * 68; rect(g, cx, cy, 40, 58, ['#7a9ab8', '#c8b898', '#5a7a6a', '#d8d0c0', '#8a6a5a', '#6a8aa8', '#a8b8c0', '#7a6a8a', '#c8a878'][r * 3 + c2]); rect(g, cx, cy + 40, 40, 18, '#f0e8d8'); rect(g, cx - 2, cy + 52, 44, 5, '#9a9ea4'); } })();
      // 报纸堆 + 呼叫铃
      for (var n = 0; n < 4; n++) fillP(g, [900 + n, ty - n * 4, 1060 + n, ty - n * 4, 1050, ty - 6 - n * 4, 910, ty - 6 - n * 4], n % 2 ? '#e8e4d8' : '#d8d4c8');
      if (q.model >= 1) K.text(g, '北海新报', 980, ty - 26, 14, '#2a2a2a', { weight: 'bold' });
      ell(g, 1110, ty - 2, 22, 5, '#3a3a3a'); g.fillStyle = metalGrad(g, 1092, 0, 1128, 0, '#c8c8c0'); g.beginPath(); g.arc(1110, ty - 4, 18, PI, TAU); g.fill(); circle(g, 1110, ty - 24, 4, '#a8a8a0');
      // 收银机（锚点 1200-1360, 520-624）
      (function () {
        var x = 1206, w = 150, by = ty;
        g.fillStyle = K.lin(g, 0, by - 52, 0, by, ['#c8a050', '#8a6a2a']); K.rr(g, x, by - 52, w, 52, 6); g.fill();
        fillP(g, [x + 8, by - 52, x + w - 8, by - 52, x + w - 20, by - 86, x + 20, by - 86], '#a8823a');
        for (var r = 0; r < 3; r++) for (var c3 = 0; c3 < 6; c3++) { circle(g, x + 30 + c3 * 18 + r * 2, by - 58 - r * 9, 4.5, '#f0ece0'); circle(g, x + 30 + c3 * 18 + r * 2, by - 59 - r * 9, 3, '#2a2a2a'); }
        g.fillStyle = K.lin(g, 0, by - 108, 0, by - 84, ['#3a2a18', '#1a120a']); K.rr(g, x + 40, by - 108, 70, 24, 3); g.fill();
        rect(g, x + 46, by - 104, 58, 14, '#f8f0d8'); g.fillStyle = '#2a2a2a'; g.font = 'bold 12px monospace'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('¥ 300', x + 75, by - 97);
        seg(g, x + w - 6, by - 30, x + w + 18, by - 50, 4, '#b8913e'); circle(g, x + w + 20, by - 52, 6, '#2a2a2a');
        rect(g, x + 10, by - 16, w - 20, 10, '#6a4a1a');
      })();
      // 价签板
      K.rr(g, 1380, ty - 70, 110, 64, 3); g.fillStyle = '#f4ecd8'; g.fill(); g.strokeStyle = '#5a3a1e'; g.lineWidth = 2; g.stroke();
      if (q.model >= 1) { K.text(g, '明信片 50', 1435, ty - 52, 12, '#2a2a2a'); K.text(g, '入场券 160', 1435, ty - 32, 12, '#2a2a2a'); }
      seg(g, 1435, ty - 6, 1435, ty, 3, '#5a3a1e');
    })();
    // ---- 圆凳（锚点 1600-1760, 720-880）----
    (function () {
      var x = 1680, by = 900;
      if (q.light >= 1) K.contact(g, x, by, 70, 10, 0.7);
      ell(g, x, by - 4, 52, 10, '#8a8e94'); ell(g, x, by - 6, 44, 7, '#b8bcc2');
      g.fillStyle = cylGrad(g, x - 8, 16, '#c8ccd2'); g.fillRect(x - 8, by - 150, 16, 146);
      ell(g, x, by - 80, 40, 8, 'rgba(0,0,0,0)'); g.beginPath(); K.ellipse(g, x, by - 74, 40, 8); stroke(g, 3, '#a8acb2');
      g.fillStyle = K.lin(g, 0, by - 186, 0, by - 150, ['#c83a3a', '#7a1a1a']); K.rr(g, x - 70, by - 178, 140, 30, 12); g.fill();
      ell(g, x, by - 178, 70, 13, '#d84a4a'); ell(g, x - 16, by - 182, 30, 5, 'rgba(255,255,255,0.25)');
    })();
    // 吊灯：乳白灯罩 ×2 + 日光灯
    var L1 = globeLamp(g, q, 560, 120, 30, 36), L2 = globeLamp(g, q, 1360, 120, 30, 36);
    // ---- 光照 ----
    var Lm = [
      { lin: [0, 0, 0, H], stops: [[0, 'rgba(60,50,40,0.1)'], [1, 'rgba(30,24,20,0.12)']] },
      { x: 560, y: 220, r: 620, ry: 520, c: '#ffd8a0', i: 0.55, fall: 0.3 },
      { x: 1360, y: 220, r: 620, ry: 520, c: '#ffd8a0', i: 0.55, fall: 0.3 },
      { x: 960, y: 360, r: 340, ry: 240, c: '#c8d4ea', i: 0.35 },
      { x: 960, y: 700, r: 700, ry: 180, c: '#fff0d8', i: 0.2, q: 1 },
      { x: 1818, y: 560, r: 160, ry: 300, c: '#d0e8ff', i: 0.25, q: 1 }
    ];
    lightMap(g, q, '#4e4650', Lm);
    windowGlow(g, q, Wn, 0.12);
    globeGlow(g, q, L1, 0.55); globeGlow(g, q, L2, 0.55);
    glowRect(g, MON7.fridge.x, MON7.fridge.y, MON7.fridge.w, MON7.fridge.h, '#c8e4ff', 0.12);
    if (q.light >= 2) K.motes(g, K.rng(4921), 40, 500, 200, 900, 500, '#ffe8c8', 0.25);
    finish(g, q, { vig: 0.45 });
  }
  var MON7 = {};
  DM.HDBG.def('kiosk', {
    draw: function (g, q) { drawKiosk(g, q); },
    lights: [LT(560, 120, 130, '#ffd8a0', 0.45, 0.02, 'lamp'), LT(1360, 120, 130, '#ffd8a0', 0.45, 0.02, 'lamp'), LT(960, 360, 200, '#c8d4ea', 0.3, 0, 'window'), LT(1818, 560, 110, '#c8e4ff', 0.25, 0.03, 'glow')],
    key: { x: 0, color: '#ffe0c0', amb: '#3e3842', rim: 0.4 },
    outdoor: false
  });

  /* ================================================================
   * 夜行列车「雾笛号」卧铺车厢 train_int（左：上下铺帘；右：车窗雪夜）
   * ================================================================ */
  function drawTrainInt(g, q) {
    setKey(0.3);
    var T = Tun(1000, 430), P = T.P, rnd = K.rng(5001);
    var XL = 200, XR = 2000, YC = -700, YF = 1466, kE = 0.12;
    function kz(z) { return 1 / z; }              // z = 1/k（与距离成正比）
    // 天花（弧形：两侧压暗）
    var ce = T.hq(YC, XL, XR, 1.2, kE); polyGrad(g, ce, '#c8c0aa');
    polyGrad(g, ce, K.lin(g, 0, 0, 0, P(0, YC, kE)[1], [lo(0.55), lo(0.25)]));
    // 天花中线的长灯带（夜间灯：暗）
    var lb = T.hq(YC, 1010, 1190, 1.2, kE); polyGrad(g, lb, '#cfcab8');
    for (var vI = 0; vI < 14; vI++) { var vk = kz(0.9 + vI * 0.55); if (vk < kE) break; var a = P(940, YC, vk), b = P(1260, YC, vk); seg(g, a[0], a[1], b[0], b[1], 2, lo(0.3)); }
    // ---- 尽头墙 + 车厢连接门 ----
    var ex0 = P(XL, 0, kE)[0], ex1 = P(XR, 0, kE)[0], ey0 = P(0, YC, kE)[1], ey1 = P(0, YF, kE)[1];
    rect(g, ex0, ey0, ex1 - ex0, ey1 - ey0, '#a89c84'); rect(g, ex0, ey0, ex1 - ex0, ey1 - ey0, lo(0.3));
    (function () {
      var dx = 980, dw = 84, dy = ey0 + 40, dh = ey1 - dy;
      rect(g, dx - 6, dy - 6, dw + 12, dh + 6, '#5a5a56'); g.fillStyle = K.lin(g, dx, 0, dx + dw, 0, ['#8a8a82', '#6a6a64']); g.fillRect(dx, dy, dw, dh);
      rect(g, dx + 14, dy + 16, dw - 28, 70, '#1a2238'); rect(g, dx + 14, dy + 16, dw - 28, 70, 'rgba(255,220,160,0.15)');
      rect(g, dx + dw - 14, dy + dh * 0.5, 6, 30, '#c8ccd2');
      // 门上方的车号灯箱
      rect(g, dx - 4, ey0 + 8, dw + 8, 24, '#1a1a1a'); K.text(g, '4号车　卧铺', dx + dw / 2, ey0 + 20, 12, '#ffd080', { weight: 'bold' });
      MON8.endSign = { x: dx + dw / 2, y: ey0 + 20 };
    })();
    // ---- 地面：走道地毯 ----
    var fl = T.hq(YF, XL, XR, 1.2, kE); K.poly(g, fl); texFill(g, q, '#2a3048', TX.carpetG); polyGrad(g, fl, 'rgba(40,50,90,0.35)'); polyGrad(g, fl, K.lin(g, 0, ey1, 0, H, [lo(0.3), lo(0)]));
    if (q.model >= 1) for (var sI = 0; sI < 2; sI++) { var sx = [XL + 160, XR - 160][sI]; var a1 = P(sx, YF, 1.2), a2 = P(sx, YF, kE); seg(g, a1[0], a1[1], a2[0], a2[1], 3, 'rgba(200,170,110,0.25)'); }
    // ---- 右侧车窗墙 ----
    var rw = T.wq(XR, 1.2, kE, YC, YF); K.poly(g, rw); texFill(g, q, '#d8d0b8', TX.plasterW); polyGrad(g, rw, K.lin(g, W, 0, 1120, 0, [lo(0.25), lo(0.15)]));
    polyGrad(g, T.wq(XR, 1.2, kE, 640, YF), 'rgba(60,70,100,0.4)');           // 下半墙板（蓝灰）
    polyGrad(g, T.wq(XR, 1.2, kE, 630, 660), '#8a8270');                       // 腰线
    polyGrad(g, T.wq(XR, 1.2, kE, YF - 110, YF), '#2a2a30');                   // 暖气风道
    if (q.model >= 1) for (var gI = 0; gI < 30; gI++) { var gk = kz(1 + gI * 0.25); if (gk < kE) break; var p1 = P(XR, YF - 90, gk), p2 = P(XR, YF - 30, gk); seg(g, p1[0], p1[1], p2[0], p2[1], Math.max(1, 3 * gk), 'rgba(120,120,130,0.4)'); }
    polyGrad(g, T.wq(XR, 1.2, kE, YC, YC + 160), lo(0.3));
    // 车窗（锚点 1040-1760, 160-560）
    var WINS = [], wz = [[1.62, 2.62], [3.04, 4.04], [4.46, 5.46], [5.88, 6.88], [7.3, 8.1]];
    var snowR = K.rng(5011);
    for (var wI = 0; wI < wz.length; wI++) {
      var k0 = kz(wz[wI][0]), k1 = kz(wz[wI][1]), Y0 = 70, Y1 = 600;
      var fr = T.wq(XR, kz(wz[wI][0] - 0.08), kz(wz[wI][1] + 0.08), Y0 - 50, Y1 + 50); polyGrad(g, fr, '#8a8474');
      var gl = T.wq(XR, k0, k1, Y0, Y1);
      g.save(); K.poly(g, gl); g.clip();
      var bb = [Math.min(gl[0], gl[6]), gl[1], Math.max(gl[2], gl[4]), gl[7]];
      g.fillStyle = K.lin(g, 0, Math.min(gl[1], gl[3]), 0, Math.max(gl[5], gl[7]), ['#060a16', '#0e1628', '#1c2640']); g.fillRect(bb[0] - 10, 0, bb[2] - bb[0] + 20, H);
      // 雪原 + 远处的电线杆
      var hy = P(XR, 420, (k0 + k1) / 2)[1];
      g.fillStyle = K.lin(g, 0, hy, 0, hy + 200, ['#2a3450', '#3e4a6c']); g.fillRect(bb[0] - 10, hy, bb[2] - bb[0] + 20, 400);
      // 车窗灯光投在雪上的暖色光斑
      if (q.light >= 1) { g.fillStyle = K.rgba('#ffc880', 0.18); var pa = P(XR, 560, k0), pb = P(XR, 560, k1); fillP(g, [pa[0], pa[1] - 20 * k0, pb[0], pb[1] - 20 * k1, pb[0], pb[1] + 30 * k1, pa[0], pa[1] + 40 * k0], g.fillStyle); }
      // 飞雪（斜向流线）
      var ns = M(q, 10, 26, 44) * (wI ? 0.6 : 1);
      for (var s = 0; s < ns; s++) { var x0 = bb[0] + snowR() * (bb[2] - bb[0]), y0 = Math.min(gl[1], gl[3]) + snowR() * (Math.max(gl[5], gl[7]) - Math.min(gl[1], gl[3])), ln = (10 + snowR() * 30) * (wI ? 0.5 : 1); seg(g, x0, y0, x0 - ln, y0 + ln * 0.25, 1.4, 'rgba(230,236,250,' + (0.3 + snowR() * 0.5) + ')'); }
      // 车内倒影
      g.fillStyle = 'rgba(255,210,150,0.06)'; g.fillRect(bb[0] - 10, 0, bb[2] - bb[0] + 20, H);
      g.restore();
      // 半拉下的遮光帘
      var bl = T.wq(XR, k0, k1, Y0, Y0 + 150); polyGrad(g, bl, '#d8ccb0'); polyGrad(g, T.wq(XR, k0, k1, Y0 + 140, Y0 + 156), '#a89878');
      if (q.model >= 1) for (var bL = 0; bL < 4; bL++) polyGrad(g, T.wq(XR, k0, k1, Y0 + 20 + bL * 32, Y0 + 22 + bL * 32), lo(0.15));
      // 窗台（小桌板）
      polyGrad(g, T.wq(XR, k0, k1, Y1 + 40, Y1 + 60), '#6a6250');
      WINS.push({ k0: k0, k1: k1 });
    }
    // 折叠小凳（锚点 1120-1280, 600-720），每个窗下各一，近处那张放下，其余收起
    for (var fI = 0; fI + 1 < wz.length; fI++) {
      var fz = (wz[fI][1] + wz[fI + 1][0]) / 2, fk0 = kz(fz - 0.17), fk1 = kz(fz + 0.17), down = fI === 0;
      if (down) {
        var SY = 1010, SD = 620;
        polyGrad(g, T.wq(XR, fk0, fk1, 700, SY), '#34426e');                 // 靠背板
        polyGrad(g, T.wq(XR, fk0, fk1, 700, 730), hi(0.12));
        var st = T.hq(SY, XR - SD, XR, fk0, fk1); polyGrad(g, st, '#4a5a8e'); polyGrad(g, st, hi(0.12));
        var fr2 = [P(XR - SD, SY, fk0), P(XR - SD, SY, fk1)]; seg(g, fr2[0][0], fr2[0][1], fr2[1][0], fr2[1][1], 3, '#6a7aaa');
        var sl = T.cq(fk0, XR - SD, XR, SY, SY + 60); rect(g, sl[0], sl[1], sl[2], sl[3], '#2a3458');
        var lg = P(XR - SD * 0.5, SY + 60, fk0), lg2 = P(XR - 40, YF - 110, fk0); seg(g, lg[0], lg[1], lg2[0], lg2[1], 4, '#9a9a9a');
        MON8.seat = P(XR - SD / 2, SY, (fk0 + fk1) / 2);
      } else {
        var up = T.wq(XR, fk0, fk1, 760, 1100); polyGrad(g, up, '#3a4a7a'); polyGrad(g, T.wq(XR, fk0, fk1, 760, 790), lo(0.3));
      }
    }
    // 近处右侧：通往连接处的拉门（锚点 1680-1880, 160-840）
    (function () {
      var k0 = kz(1.1), k1 = kz(1.48);
      polyGrad(g, T.wq(XR, kz(1.05), kz(1.53), 0, YF), '#6a665c');
      var d = T.wq(XR, k0, k1, 40, YF); K.poly(g, d); texFill(g, q, '#8a8474', TX.steelV); polyGrad(g, d, K.lin(g, d[0], 0, d[2], 0, [lo(0.1), lo(0.35)]));
      var wn = T.sub(XR, k0, k1, 40, YF, 0.2, 0.8, 0.12, 0.34); polyGrad(g, wn, '#141a28'); polyGrad(g, wn, 'rgba(255,220,160,0.12)');
      var hd = T.sub(XR, k0, k1, 40, YF, 0.06, 0.12, 0.45, 0.6); polyGrad(g, hd, '#c8ccd2');
      var sg = T.sub(XR, k0, k1, 40, YF, 0.2, 0.8, 0.02, 0.08); polyGrad(g, sg, '#2a6a3a');
      var sc = P(XR, lerp(40, YF, 0.05), kz(1.29)); K.text(g, '连接处 →', sc[0] - 10, sc[1], 14, '#f0f0f0', { weight: 'bold' });
    })();
    // ---- 左侧：上下铺（帘子）----
    var BERTHS = [], secZ = [0.78, 1.6, 2.42, 3.24, 4.06, 4.88, 5.7, 6.52, 7.34, 8.16];
    var Y_U0 = -560, Y_U1 = 300, Y_L0 = 560, Y_L1 = 1270;
    var bw = T.wq(XL, 1.4, kE, YC, YF); polyGrad(g, bw, '#5a5244');
    for (var bI = 0; bI + 1 < secZ.length; bI++) {
      var z0 = secZ[bI] + 0.06, z1 = secZ[bI + 1] - 0.06, k0b = kz(z0), k1b = kz(z1);
      if (k1b < kE) break;
      var cols = ['#2a3a6a', '#2e4070'][bI % 2];
      // 铺位框
      polyGrad(g, T.wq(XL, k0b, k1b, Y_U0 - 60, Y_U1 + 60), '#3a3428');
      polyGrad(g, T.wq(XL, k0b, k1b, Y_L0 - 60, Y_L1 + 40), '#3a3428');
      polyGrad(g, T.wq(XL, k0b, k1b, Y_L1 + 40, YF), '#2a2620');
      // 帘子（上下）
      var lit = (bI === 1) || (bI === 4);
      for (var tier = 0; tier < 2; tier++) {
        var Y0b = tier ? Y_L0 : Y_U0, Y1b = tier ? Y_L1 : Y_U1;
        var open = tier === 1 && bI === 3 ? 0.55 : 0;
        var cp = T.sub(XL, k0b, k1b, Y0b, Y1b, open, 1, 0, 1);
        if (open) {
          // 拉开的一张：露出铺好的被褥
          var inn = T.sub(XL, k0b, k1b, Y0b, Y1b, 0, open, 0, 1); polyGrad(g, inn, '#1a1610');
          var bed = T.sub(XL, k0b, k1b, Y0b, Y1b, 0, open, 0.62, 1); polyGrad(g, bed, '#e8e2d4'); polyGrad(g, T.sub(XL, k0b, k1b, Y0b, Y1b, 0, open, 0.62, 0.72), '#c8c0b0');
          var bl2 = T.sub(XL, k0b, k1b, Y0b, Y1b, 0.05, open, 0.7, 0.95); polyGrad(g, bl2, '#5a7aa8');
        }
        K.poly(g, cp); texFill(g, q, cols, TX.blueF); polyGrad(g, cp, lo(0.15));
        if (q.model >= 1) {
          var nf = 9;
          for (var f = 0; f < nf; f++) { var ff = lerp(open, 1, (f + 0.5) / nf); var fa = T.P(XL, Y0b, T.kf(k0b, k1b, ff)), fb = T.P(XL, Y1b, T.kf(k0b, k1b, ff)); seg(g, fa[0], fa[1], fb[0], fb[1], Math.max(1.2, 6 * T.kf(k0b, k1b, ff)), f % 2 ? lo(0.28) : hi(0.06)); }
        }
        // 帘杆
        polyGrad(g, T.wq(XL, k0b, k1b, Y0b - 20, Y0b), '#c8c0a8');
        // 帘缝透出的阅读灯
        if (lit && tier === (bI === 1 ? 1 : 0)) { var gap = T.sub(XL, k0b, k1b, Y0b, Y1b, 0.48, 0.52, 0.02, 0.98); polyGrad(g, gap, 'rgba(255,214,150,0.85)'); BERTHS.push(P(XL, (Y0b + Y1b) / 2, T.kf(k0b, k1b, 0.5))); }
      }
      // 铺位号牌
      var np = T.sub(XL, k0b, k1b, Y_U0 - 60, Y_U1, 0.38, 0.62, -0.12, -0.04); polyGrad(g, np, '#e8e0c8');
      if (k0b > 0.3) { var nc = P(XL, Y_U0 - 128, T.kf(k0b, k1b, 0.5)); K.text(g, String(bI + 1), nc[0], nc[1], Math.max(8, 30 * k0b), '#2a2a2a', { weight: 'bold', font: 'Georgia,serif' }); }
      // 梯子（每格靠近处）
      var lk = T.kf(k0b, k1b, 0.04), la = P(XL + 60, Y_U1 + 40, lk), lb2 = P(XL + 60, YF, lk);
      seg(g, la[0], la[1], lb2[0], lb2[1], Math.max(1.5, 8 * lk), '#a8a8a0');
      for (var rg = 0; rg < 4; rg++) { var ry = lerp(Y_U1 + 120, YF - 80, rg / 3), r1 = P(XL, ry, lk), r2 = P(XL + 60, ry, lk); seg(g, r1[0], r1[1], r2[0], r2[1], Math.max(1.2, 5 * lk), '#a8a8a0'); }
      // 隔板（凸出到走道）
      var pz = secZ[bI + 1], pk = kz(pz);
      var pl = [P(XL, YC + 120, pk), P(XL + 70, YC + 120, pk), P(XL + 70, YF, pk), P(XL, YF, pk)];
      fillP(g, [pl[0][0], pl[0][1], pl[1][0], pl[1][1], pl[2][0], pl[2][1], pl[3][0], pl[3][1]], '#6a604c');
    }
    // 近处左：一双拖鞋、行李
    (function () { var p = P(XL + 240, YF, 0.95); fillP(g, [p[0] - 60, p[1] - 70, p[0] + 10, p[1] - 76, p[0] + 16, p[1] - 56, p[0] - 56, p[1] - 50], '#3a4a7a'); fillP(g, [p[0] + 20, p[1] - 46, p[0] + 90, p[1] - 52, p[0] + 96, p[1] - 32, p[0] + 24, p[1] - 26], '#3a4a7a'); })();
    // ---- 光照（夜：天花的暗灯 + 帘缝灯 + 窗外冷光）----
    var Lm = [
      { lin: [0, 0, 0, H], stops: [[0, 'rgba(40,40,60,0.1)'], [1, 'rgba(10,10,20,0.15)']] },
      { x: 1100, y: 120, r: 900, ry: 520, c: '#ffd8a8', i: 0.35, fall: 0.3 },
      { x: 1040, y: 500, r: 500, ry: 360, c: '#ffd8a8', i: 0.3 },
      { x: 380, y: 300, r: 520, ry: 600, c: '#ffd0a0', i: 0.18 },
      { x: 1500, y: 360, r: 520, ry: 420, c: '#6a7ab0', i: 0.3 },
      { x: 1500, y: 900, r: 600, ry: 260, c: '#3a4a7a', i: 0.15, q: 1 },
      { x: 1000, y: 820, r: 520, ry: 220, c: '#ffd0a0', i: 0.25 }
    ];
    for (var lI = 0; lI < BERTHS.length; lI++) Lm.push({ x: BERTHS[lI][0] + 40, y: BERTHS[lI][1], r: 260, ry: 300, c: '#ffc880', i: 0.4 });
    lightMap(g, q, '#3a3848', Lm);
    (function () { g.save(); g.globalCompositeOperation = 'lighter'; K.poly(g, lb); g.fillStyle = K.lin(g, 0, 0, 0, P(0, YC, kE)[1], ['rgba(255,236,200,0.14)', 'rgba(255,236,200,0.05)']); g.fill(); g.restore(); })();
    for (var bJ = 0; bJ < BERTHS.length; bJ++) if (q.light >= 1) K.glow(g, BERTHS[bJ][0], BERTHS[bJ][1], 120, '#ffc880', 0.3);
    if (q.light >= 1) K.glow(g, MON8.endSign.x, MON8.endSign.y, 50, '#ffc060', 0.3);
    if (q.light >= 2) K.motes(g, K.rng(5021), 30, 600, 200, 800, 500, '#ffe8c8', 0.2);
    void rnd; void WINS;
    finish(g, q, { vig: 0.55 });
  }
  var MON8 = {};
  DM.HDBG.def('train_int', {
    draw: function (g, q) { drawTrainInt(g, q); },
    lights: [LT(1100, 60, 260, '#ffd8a8', 0.35, 0.02, 'lamp'), LT(1500, 360, 220, '#6a7ab0', 0.3, 0, 'moon'), LT(560, 240, 120, '#ffc880', 0.35, 0.04, 'lamp')],
    key: { x: 0.3, color: '#ffd8b0', amb: '#2e2c3c', rim: 0.55 },
    outdoor: false
  });

})(typeof window !== 'undefined' ? window : globalThis);
