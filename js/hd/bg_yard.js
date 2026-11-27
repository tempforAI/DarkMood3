/* DARK MOOD Ⅲ HD 背景 —— 调车场建筑与其他室内（DM.HDBG）
 * ------------------------------------------------------------------
 * cabin（转车台操纵小屋）roundhouse（扇形车库 K12-7）maint_hut（保线小屋）maint_car（保线车·关押处）
 * warehouse（货物仓库·剧组器材间）signal_box（信号所）keeper_hut（灯塔值守小屋）shop（冰见洋果子店，变体 open）
 * 设计坐标 1920x1080；锚点 = locations.js × 4。2005 年 12 月，北海道东部雾笛半岛，废线前夕，大雪。
 * 光照流程：固有色 → AO/接触阴影 → 低分辨率光照贴图 multiply → 自发光（灯、炉火、雪光、屏幕、浮尘）→ 暗角/颗粒。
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
  function fillP(g, pts, st) { K.poly(g, pts); g.fillStyle = st; g.fill(); }
  function rect(g, x, y, w, h, st) { g.fillStyle = st; g.fillRect(x, y, w, h); }
  function hi(a) { return 'rgba(255,240,220,' + a + ')'; }
  function lo(a) { return 'rgba(0,0,0,' + a + ')'; }
  function circle(g, x, y, r, st) { g.beginPath(); g.arc(x, y, r, 0, TAU); g.fillStyle = st; g.fill(); }
  function ell(g, x, y, rx, ry, st) { K.ellipse(g, x, y, rx, ry); g.fillStyle = st; g.fill(); }
  function stroke(g, w, st) { g.lineWidth = w; g.strokeStyle = st; g.stroke(); }
  function seg(g, x0, y0, x1, y1, w, st) { g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); stroke(g, w, st); }
  function M(q, a, b, c) { return K.byModel(q, a, b, c); }
  function txt(g, s, x, y, size, col, o) { o = o || {}; if (!o.font) o.font = '"Hiragino Sans","Noto Sans CJK SC","Microsoft YaHei",sans-serif'; K.text(g, s, x, y, size, col, o); }
  // 水平方向的圆柱明暗（腿、柱、管子、罐子）
  function cylGrad(g, x, w, col, o) {
    o = o || {};
    var h0 = KX <= 0 ? 0.32 : 0.68;
    return K.lin(g, x, 0, x + w, 0, [
      [0, K.shade(col, -0.55)], [Math.max(0.05, h0 - 0.22), K.shade(col, -0.05)],
      [h0, K.shade(col, o.spec || 0.3)], [Math.min(0.95, h0 + 0.2), col], [1, K.shade(col, -0.62)]]);
  }
  function cyl(g, x, y, w, h, col, o) { g.fillStyle = cylGrad(g, x, w, col, o); g.fillRect(x, y, w, h); }
  // 竖直方向的圆柱明暗（锅炉、横管）：上亮下暗
  function vcylGrad(g, y, h, col, o) {
    o = o || {};
    return K.lin(g, 0, y, 0, y + h, [[0, K.shade(col, -0.35)], [0.16, K.shade(col, o.spec || 0.42)], [0.3, K.shade(col, 0.08)],
      [0.62, col], [0.88, K.shade(col, -0.45)], [1, K.shade(col, -0.7)]]);
  }
  function metalGrad(g, x0, y0, x1, y1, base) {
    return K.lin(g, x0, y0, x1, y1, [[0, K.shade(base, -0.6)], [0.3, K.shade(base, -0.1)], [0.45, K.shade(base, 0.45)],
      [0.55, K.shade(base, 0.1)], [0.8, K.shade(base, -0.35)], [1, K.shade(base, -0.65)]]);
  }
  function brassGrad(g, x0, y0, x1, y1) {
    return K.lin(g, x0, y0, x1, y1, [[0, '#4a3418'], [0.25, '#a8823e'], [0.42, '#f0d690'], [0.58, '#9a7434'], [1, '#33240c']]);
  }
  // 纹理填充（非等比缩放）；tex=0 时回退纯色
  function texFill(g, q, fallback, t, ox, oy, sx, sy, alpha) {
    if (!t || q.tex <= 0) { if (alpha !== undefined) { g.save(); g.globalAlpha *= alpha; } g.fillStyle = fallback; g.fill(); if (alpha !== undefined) g.restore(); return; }
    var size = K.tileSize(q, t[2]), tile = K.tex(t[0], t[1], size);
    var pat = g.createPattern(tile, 'repeat');
    g.save(); if (alpha !== undefined) g.globalAlpha *= alpha;
    g.translate(ox || 0, oy || 0); var m = t[2] / tile.width; g.scale(m * (sx || 1), m * (sy || 1));
    g.fillStyle = pat; g.fill(); g.restore();
  }
  // 纹理叠加（multiply/overlay 着色在已有颜色上）：先建立路径
  function texOver(g, q, t, mode, a, ox, oy) {
    if (q.tex <= 0) return;
    g.save(); g.globalCompositeOperation = mode || 'multiply'; texFill(g, q, '#808080', t, ox, oy, 1, 1, a); g.restore();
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
  // 柔和矩形阴影（多层叠加近似模糊）
  function softRect(g, x, y, w, h, r, a, col) {
    col = col || '#000';
    for (var i = 0; i < 4; i++) { var e = r * (1 - i / 4); K.rr(g, x - e, y - e, w + e * 2, h + e * 2, e + 2); g.fillStyle = K.rgba(col, a / 4); g.fill(); }
  }
  function rivet(g, x, y, r) {
    g.beginPath(); g.arc(x, y, r, 0, TAU);
    g.fillStyle = K.rad(g, x - r * 0.35, y - r * 0.35, 0, r * 1.2, [[0, '#a8a8b0'], [0.5, '#46464e'], [1, '#141418']]); g.fill();
  }
  function cobweb(g, cx, cy, r, a0, a1, a) {
    var n = 7, rings = 6, i, j;
    g.save(); g.strokeStyle = 'rgba(225,225,232,' + (a || 0.18) + ')'; g.lineWidth = 1;
    for (i = 0; i < n; i++) { var an = lerp(a0, a1, i / (n - 1)); g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.cos(an) * r, cy + Math.sin(an) * r); g.stroke(); }
    for (j = 1; j <= rings; j++) {
      var rr = r * j / rings; g.beginPath();
      for (i = 0; i < n; i++) { var an2 = lerp(a0, a1, i / (n - 1)), px = cx + Math.cos(an2) * rr, py = cy + Math.sin(an2) * rr; if (i) { var am = lerp(a0, a1, (i - 0.5) / (n - 1)); g.quadraticCurveTo(cx + Math.cos(am) * rr * 0.86, cy + Math.sin(am) * rr * 0.86, px, py); } else g.moveTo(px, py); }
      g.stroke();
    }
    g.restore();
  }
  function LT(x, y, r, color, i, flicker, kind) { return { x: x, y: y, r: r, color: color, i: i, flicker: flicker || 0, kind: kind }; }

  /* ================================================================
   * 单点透视房间：后墙铺满画面（第二部同源）
   * ================================================================ */
  function Room(vx, vy, base, top, f) {
    var R = { vx: vx, vy: vy, base: base, top: top, f: f || 1500 };
    R.dB = (H - vy) / (base - vy);
    R.p = function (x, y, k) { return [vx + (x - vx) * k, vy + (y - vy) * k]; };
    R.dAt = function (y) { return (y - vy) / (base - vy); };
    R.yAt = function (d) { return vy + (base - vy) * d; };
    R.kWall = function (yf) { return (base - vy) / (yf - vy); };
    R.fp = function (X, d) { return [vx + (X - vx) * d, vy + (base - vy) * d]; };
    return R;
  }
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
  // 透视盒子：正面 (x,y,w,h)，背面缩放 k（<1 往里）。o: { col, t, tt, topCol, sideCol, front:false, frontLo, topHi }
  function box(g, q, R, x, y, w, h, k, o) {
    o = o || {};
    var b = boxGeo(R, x, y, w, h, k), col = o.col || '#4a2c1a';
    var sL = KX < 0 ? 0.06 : -0.3, sR = KX < 0 ? -0.32 : 0.04;
    if (b.left && o.sides !== false) { K.poly(g, b.left); texFill(g, q, o.sideCol || col, o.st || o.t); fillP(g, b.left, sL >= 0 ? hi(sL) : lo(-sL)); }
    if (b.right && o.sides !== false) { K.poly(g, b.right); texFill(g, q, o.sideCol || col, o.st || o.t); fillP(g, b.right, sR >= 0 ? hi(sR) : lo(-sR)); }
    if (b.bottom && o.bottomFace !== false) fillP(g, b.bottom, K.shade(col, -0.6));
    if (b.top && o.topFace !== false) {
      K.poly(g, b.top); texFill(g, q, o.topCol || K.shade(col, 0.1), o.tt || o.t);
      K.poly(g, b.top); g.fillStyle = K.lin(g, 0, b.tl[1], 0, y, [hi(0.02), hi(o.topHi === undefined ? 0.14 : o.topHi)]); g.fill();
    }
    if (o.front !== false) {
      g.beginPath(); g.rect(x, y, w, h); texFill(g, q, col, o.t);
      g.fillStyle = K.lin(g, 0, y, 0, y + h, [hi(0.05), lo(o.frontLo === undefined ? 0.22 : o.frontLo)]); g.fillRect(x, y, w, h);
    }
    if (o.edge !== false && q.light >= 1 && b.top) rect(g, x, y, w, Math.max(1.2, h * 0.01), hi(0.22));
    return b;
  }
  // 透视木地板（木板朝消失点汇聚，逐板仿射纹理）
  function plankFloor(g, q, R, o) {
    o = o || {};
    var vx = R.vx, base = R.base, dB = R.dB, pw = o.pw || 70, rnd = K.rng(o.seed || 7);
    var t = o.t || TX.floor;
    K.poly(g, [0, base, W, base, W, H, 0, H]);
    g.fillStyle = K.lin(g, 0, base, 0, H, [o.far || '#2c1e14', o.near || '#5a4028']); g.fill();
    var pat = null, N = 0;
    if (q.tex > 0) { N = K.tileSize(q, t[2]); pat = g.createPattern(K.tex(t[0], t[1], N), 'repeat'); }
    var Lz = (o.len || 7) * pw / R.f, zF = 1 / dB;
    for (var X = -pw * 4; X < W + pw * 4; X += pw) {
      var a0 = X, a1 = X + pw, f0 = vx + (a0 - vx) * dB, f1 = vx + (a1 - vx) * dB;
      if (f1 < -50 && a1 < 0) continue;
      if (f0 > W + 50 && a0 > W) continue;
      var pts = [a0, base, a1, base, f1, H, f0, H];
      if (pat) {
        g.save(); K.poly(g, pts); g.clip();
        var wf = f1 - f0, bx = f0 - a0, by = H - base, rep = 2 + rnd() * 1.5;
        g.globalAlpha = o.ta || 0.9;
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
    for (var X2 = -pw * 4; X2 < W + 4 * pw; X2 += pw) {
      var fx = vx + (X2 - vx) * dB;
      fillP(g, [X2 - 0.7, base, X2 + 0.7, base, fx + 0.7 * dB, H, fx - 0.7 * dB, H], lo(0.55));
    }
    K.poly(g, [0, base, W, base, W, H, 0, H]);
    g.fillStyle = K.lin(g, 0, base, 0, H, [[0, lo(0.4)], [0.25, lo(0.1)], [1, lo(0)]]); g.fill();
  }
  // 透视地面（混凝土 / 土间）：整块纹理 + 污渍
  function slabFloor(g, q, R, o) {
    o = o || {};
    K.poly(g, [0, R.base, W, R.base, W, H, 0, H]);
    g.fillStyle = K.lin(g, 0, R.base, 0, H, [o.far || '#3a3a3e', o.near || '#6a6a6e']); g.fill();
    if (q.tex > 0 && o.t) {
      var N = K.tileSize(q, o.t[2]), pat = g.createPattern(K.tex(o.t[0], o.t[1], N), 'repeat');
      g.save(); K.poly(g, [0, R.base, W, R.base, W, H, 0, H]); g.clip();
      g.globalCompositeOperation = 'multiply'; g.globalAlpha = o.ta || 0.8;
      // 按深度分条贴图（近大远小）
      var bands = M(q, 4, 8, 12);
      for (var i = 0; i < bands; i++) {
        var d0 = 1 + (R.dB - 1) * Math.pow(i / bands, 1.5), d1 = 1 + (R.dB - 1) * Math.pow((i + 1) / bands, 1.5);
        var y0 = R.yAt(d0), y1 = R.yAt(d1), sc = (d0 + d1) / 2;
        g.save(); g.beginPath(); g.rect(0, y0, W, y1 - y0 + 1); g.clip();
        g.translate(R.vx, y0); g.scale(sc * o.t[2] / N, sc * o.t[2] / N * 0.45); g.fillStyle = pat; g.fillRect(-W / sc * 2, -10, W / sc * 4, (y1 - y0) / (sc * o.t[2] / N * 0.45) + 20);
        g.restore();
      }
      g.restore();
    }
    K.poly(g, [0, R.base, W, R.base, W, H, 0, H]);
    g.fillStyle = K.lin(g, 0, R.base, 0, H, [[0, lo(0.45)], [0.3, lo(0.12)], [1, lo(0)]]); g.fill();
  }
  function floorQuad(R, X0, X1, d0, d1) {
    var a = R.fp(X0, d0), b = R.fp(X1, d0), c = R.fp(X1, d1), e = R.fp(X0, d1);
    return [a[0], a[1], b[0], b[1], c[0], c[1], e[0], e[1]];
  }
  function Xat(R, x, d) { return R.vx + (x - R.vx) / d; }
  // 低分辨率光照贴图 → multiply
  //   {x,y,r,ry,c,i,fall,q}  椭圆光   {pts,c,i,fx0,fy0,fx1,fy1,q}  多边形   {lin:[..],stops,q}  整屏渐变   {dark:pts, a}  遮光
  function lightMap(g, q, amb, list) {
    var f = q.light >= 2 ? 0.25 : q.light === 1 ? 0.2 : 0.125;
    var lw = Math.max(32, Math.round(W * q.s * f)), lh = Math.max(18, Math.round(H * q.s * f));
    var c = K.canvas(lw, lh), x = c.getContext('2d');
    x.setTransform(lw / W, 0, 0, lh / H, 0, 0);
    x.fillStyle = K.mix(amb, '#ffffff', 0.07); x.fillRect(0, 0, W, H);
    for (var i = 0; i < list.length; i++) {
      var L = list[i];
      if ((L.q || 0) > q.light) continue;
      if (L.dark) { x.globalCompositeOperation = 'source-over'; K.poly(x, L.dark); x.fillStyle = K.rgba(amb, L.a || 0.5); x.fill(); continue; }
      x.globalCompositeOperation = 'lighter';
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
    K.vignette(g, W, H, o.vig === undefined ? 0.55 : o.vig, o.inner || 0.4);
    if (q.tex >= 2 && o.grain !== false) {
      g.save(); g.globalCompositeOperation = 'overlay'; g.beginPath(); g.rect(0, 0, W, H);
      texFill(g, q, '#808080', TX.grain, 0, 0, 1, 1, 0.07); g.restore();
    }
  }
  function glowOn(g, fn) { g.save(); g.globalCompositeOperation = 'lighter'; fn(); g.restore(); }
  // 浮尘
  function dust(g, q, seed, n, x, y, w, h, col, a) { if (q.light >= 2) K.motes(g, K.rng(seed), n, x, y, w, h, col || '#dfe6f4', a || 0.3); }
  // 蒸汽 / 呼气（加色白雾）
  function steam(g, q, x, y, h, a, seed) {
    if (q.light < 1) return;
    var rnd = K.rng(seed || 3), n = M(q, 3, 5, 9);
    g.save(); g.globalCompositeOperation = 'screen';
    for (var i = 0; i < n; i++) { var t = i / n; K.blob(g, x + Math.sin(t * 6 + rnd()) * h * 0.12, y - t * h, h * (0.08 + t * 0.12), '#e8eef6', a * (1 - t * 0.7)); }
    g.restore();
  }
  // 灰尘层（覆在物体顶面）：在当前路径上加一层浅灰
  function dustCoat(g, q, a) { g.save(); g.fillStyle = 'rgba(196,192,182,' + a + ')'; g.fill(); g.restore(); }

  /* ================================================================
   * 材质预设（参数固定以共享缓存；各场景尽量共用）
   * ================================================================ */
  var TX = {
    board:   ['wood', { c1: '#3a2a1c', c2: '#6a5038', gap: '#1c140c', planks: 3, dir: 'v', seed: 301, ring: 2.4 }, 300],     // 竖板墙
    boardH:  ['wood', { c1: '#3a2a1c', c2: '#6a5038', gap: '#1c140c', planks: 3, dir: 'h', seed: 302, ring: 2.4 }, 300],     // 横板
    teak:    ['wood', { c1: '#4a2a16', c2: '#8a5630', gap: '#26140a', planks: 4, dir: 'v', seed: 303, ring: 3 }, 280],       // 车厢清漆木
    teakH:   ['wood', { c1: '#4a2a16', c2: '#8a5630', gap: '#4a2a16', planks: 1, dir: 'h', seed: 304, ring: 3 }, 220],
    grey:    ['wood', { c1: '#4a4640', c2: '#7a746a', gap: '#2a2622', planks: 3, dir: 'v', seed: 305, ring: 2 }, 300],       // 风化的灰木
    floor:   ['wood', { c1: '#2a1e14', c2: '#56402a', gap: '#2a1e14', planks: 1, dir: 'v', seed: 306, ring: 2.4 }, 128],
    plaster: ['plaster', { c1: '#a8a296', c2: '#c8c2b4', seed: 307, stain: 0.45 }, 320],
    concrete: ['noise', { c1: '#5a5a5c', c2: '#8a8a88', scale: 7, oct: 5, seed: 308, contrast: 1.4 }, 260],
    iron:    ['metal', { c1: '#1c1c20', c2: '#46464c', seed: 309 }, 140],
    rust:    ['rock', { c1: '#3a2216', c2: '#8a5634', seed: 310 }, 200],
    brick:   ['brick', { c1: '#5a2e22', c2: '#8a4a36', mortar: '#3a2e28', seed: 311 }, 260],
    tarp:    ['fabric', { c1: '#2a2c22', c2: '#4a4c3a', threads: 40, seed: 312 }, 90],
    snow:    ['snow', { c1: '#b8c4da', c2: '#f2f6fc', seed: 313 }, 240],
    grain:   ['noise', { c1: '#000000', c2: '#ffffff', scale: 32, oct: 2, seed: 314, contrast: 1.2 }, 96],
    mottle:  ['noise', { c1: '#606060', c2: '#ffffff', scale: 4, oct: 4, seed: 315, contrast: 1.5 }, 360],
    wallpaper: ['wallpaper', { c1: '#c8b898', c2: '#bca888', line: 'rgba(150,120,90,0.35)', seed: 316 }, 160]
  };

  /* ================================================================
   * 窗外：雪中的调车场 / 海岸（阴天的常态光）
   * o: { hz 地平线(0..1), seed, sea, hills, items:[{k,x,y,s}], rails:{n,vx}, snowFall, fog }
   * ================================================================ */
  function yardView(g, q, x, y, w, h, o) {
    o = o || {};
    var rnd = K.rng(o.seed || 7), hz = y + h * (o.hz === undefined ? 0.5 : o.hz);
    g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip();
    g.fillStyle = K.lin(g, 0, y, 0, hz, o.sky || ['#7e8a9e', '#a6aebd', '#c6cbd4']); g.fillRect(x, y, w, hz - y + 2);
    for (var c = 0; c < M(q, 2, 4, 7); c++) K.blob(g, x + rnd() * w, y + rnd() * (hz - y) * 0.6, w * (0.18 + rnd() * 0.25), rnd() < 0.5 ? '#6e788c' : '#d4d8e0', 0.35);
    if (o.sea) {
      g.fillStyle = K.lin(g, 0, hz - 2, 0, hz + h * 0.14, ['#8a96a4', '#5a6878']); g.fillRect(x, hz - 2, w, h * 0.16);
      if (q.model >= 1) for (var wv = 0; wv < M(q, 0, 8, 16); wv++) { var wx = x + rnd() * w, wy = hz + rnd() * h * 0.12; seg(g, wx, wy, wx + 10 + rnd() * 24, wy, 1, 'rgba(220,228,236,0.4)'); }
    }
    if (o.hills !== false) {
      g.beginPath(); g.moveTo(x, hz + 1);
      for (var i = 0; i <= 10; i++) g.lineTo(x + w * i / 10, hz - h * (0.04 + 0.05 * Math.sin(i * 1.4 + (o.seed || 3)) + rnd() * 0.02));
      g.lineTo(x + w, hz + 2); g.closePath(); g.fillStyle = o.sea ? '#7a8494' : '#9aa4b4'; g.fill();
    }
    var items = o.items || [];
    for (var k = 0; k < items.length; k++) viewItem(g, q, items[k], x, y, w, h, hz, rnd);
    // 雪地
    var gy = hz + (o.sea ? h * 0.14 : 0);
    if (!o.noGround) {
      g.fillStyle = K.lin(g, 0, gy, 0, y + h, ['#d6dce6', '#eef2f8']); g.fillRect(x, gy, w, y + h - gy);
      if (o.rails) {
        var rv = x + w * (o.rails.vx === undefined ? 0.5 : o.rails.vx);
        for (var r = 0; r < o.rails.n; r++) {
          var bx = x + w * (r + 0.5) / o.rails.n * 1.6 - w * 0.3, sp = w * 0.05;
          seg(g, rv + (r - o.rails.n / 2) * 6, gy + 2, bx - sp, y + h, 1.6, 'rgba(50,52,60,0.6)');
          seg(g, rv + (r - o.rails.n / 2) * 6 + 2, gy + 2, bx + sp, y + h, 1.6, 'rgba(50,52,60,0.6)');
        }
      }
      if (q.model >= 1) for (var s = 0; s < 4; s++) ell(g, x + rnd() * w, gy + (y + h - gy) * (0.3 + rnd() * 0.6), 20 + rnd() * 40, 3 + rnd() * 3, 'rgba(130,140,170,0.22)');
    }
    if (o.fog) { g.fillStyle = K.lin(g, 0, y, 0, y + h, ['rgba(214,220,228,0.55)', 'rgba(214,220,228,0.25)', 'rgba(214,220,228,0.4)']); g.fillRect(x, y, w, h); }
    if (q.model >= 1 && o.snowFall !== false) { g.fillStyle = 'rgba(255,255,255,0.8)'; for (var f = 0; f < M(q, 0, 14, 30) * w / 300; f++) { g.beginPath(); g.arc(x + rnd() * w, y + rnd() * h, 0.8 + rnd() * 1.6, 0, TAU); g.fill(); } }
    g.restore();
  }
  function snowCap(g, x0, x1, y, th, rnd) {
    g.beginPath(); g.moveTo(x0 - th * 0.4, y + th * 0.3);
    g.quadraticCurveTo(x0, y - th, (x0 + x1) / 2, y - th * (0.8 + rnd() * 0.3));
    g.quadraticCurveTo(x1, y - th, x1 + th * 0.4, y + th * 0.3); g.closePath();
    g.fillStyle = '#eef2f8'; g.fill();
  }
  function viewItem(g, q, it, x, y, w, h, hz, rnd) {
    var cx = x + w * it.x, by = it.y === undefined ? hz + 2 : y + h * it.y, s = (it.s || 1) * h / 200;
    if (it.k === 'station') {       // 木造洋风二层站舍（米黄墙、深绿屋顶）
      var bw = 150 * s, bh = 60 * s;
      fillP(g, [cx - bw / 2 - 6 * s, by - bh, cx + bw / 2 + 6 * s, by - bh, cx + bw / 2 - 16 * s, by - bh - 26 * s, cx - bw / 2 + 16 * s, by - bh - 26 * s], '#4a5650');
      snowCap(g, cx - bw / 2 + 4 * s, cx + bw / 2 - 4 * s, by - bh - 22 * s, 8 * s, rnd);
      rect(g, cx - bw / 2, by - bh, bw, bh, '#c8bca4');
      for (var wi = 0; wi < 7; wi++) for (var wj = 0; wj < 2; wj++) rect(g, cx - bw / 2 + 10 * s + wi * 19 * s, by - bh + 9 * s + wj * 26 * s, 9 * s, 13 * s, it.lit ? '#f0c070' : '#5a6270');
      rect(g, cx - 8 * s, by - bh - 40 * s, 16 * s, 16 * s, '#c8bca4'); fillP(g, [cx - 11 * s, by - bh - 40 * s, cx + 11 * s, by - bh - 40 * s, cx, by - bh - 54 * s], '#4a5650');
    } else if (it.k === 'signal') { // 路堤上的信号所
      fillP(g, [cx - 60 * s, by, cx + 60 * s, by, cx + 30 * s, by - 16 * s, cx - 30 * s, by - 16 * s], '#b8c0cc');
      rect(g, cx - 16 * s, by - 44 * s, 32 * s, 28 * s, '#6a5444'); rect(g, cx - 14 * s, by - 40 * s, 28 * s, 9 * s, it.lit ? '#f0c070' : '#4a5260');
      fillP(g, [cx - 20 * s, by - 44 * s, cx + 20 * s, by - 44 * s, cx, by - 56 * s], '#3a3634'); snowCap(g, cx - 18 * s, cx + 18 * s, by - 46 * s, 5 * s, rnd);
      seg(g, cx + 36 * s, by - 16 * s, cx + 36 * s, by - 70 * s, 2 * s, '#2a2a30'); rect(g, cx + 32 * s, by - 72 * s, 8 * s, 12 * s, '#2a2a30');
    } else if (it.k === 'roundhouse') {
      var rw = 220 * s, rh = 40 * s;
      rect(g, cx - rw / 2, by - rh, rw, rh, '#5a4034');
      fillP(g, [cx - rw / 2 - 6 * s, by - rh, cx + rw / 2 + 6 * s, by - rh, cx + rw / 2, by - rh - 14 * s, cx - rw / 2, by - rh - 14 * s], '#3a3634');
      snowCap(g, cx - rw / 2, cx + rw / 2, by - rh - 10 * s, 7 * s, rnd);
      for (var d = 0; d < 6; d++) rect(g, cx - rw / 2 + 10 * s + d * 35 * s, by - rh + 8 * s, 26 * s, rh - 8 * s, '#2a2220');
    } else if (it.k === 'lighthouse') {
      var tw = 34 * s, th = 170 * s;
      fillP(g, [cx - tw / 2, by, cx + tw / 2, by, cx + tw * 0.34, by - th, cx - tw * 0.34, by - th], '#e8ecf0');
      fillP(g, [cx, by, cx + tw / 2, by, cx + tw * 0.34, by - th, cx, by - th], 'rgba(120,130,150,0.25)');
      rect(g, cx - tw * 0.5, by - th - 4 * s, tw, 5 * s, '#2a2a30');
      rect(g, cx - tw * 0.28, by - th - 24 * s, tw * 0.56, 20 * s, '#3a3e48'); fillP(g, [cx - tw * 0.32, by - th - 24 * s, cx + tw * 0.32, by - th - 24 * s, cx, by - th - 36 * s], '#2a2a30');
    } else if (it.k === 'pole') {
      seg(g, cx, by + 6 * s, cx, by - 90 * s, 3 * s, '#3a3430'); seg(g, cx - 14 * s, by - 80 * s, cx + 14 * s, by - 80 * s, 2.5 * s, '#3a3430');
    } else if (it.k === 'wires') {
      g.strokeStyle = 'rgba(40,40,48,0.5)'; g.lineWidth = 1;
      for (var wl = 0; wl < 2; wl++) { g.beginPath(); g.moveTo(x, y + h * (it.y0 + wl * 0.03)); g.quadraticCurveTo(x + w / 2, y + h * (it.y0 + 0.08 + wl * 0.03), x + w, y + h * (it.y1 + wl * 0.03)); g.stroke(); }
    } else if (it.k === 'tree') {
      var tth = 60 * s, ttw = 20 * s;
      fillP(g, [cx - ttw, by, cx + ttw, by, cx, by - tth], '#3e4a4e');
      fillP(g, [cx - ttw * 0.6, by - tth * 0.4, cx + ttw * 0.6, by - tth * 0.4, cx, by - tth * 0.95], 'rgba(236,240,246,0.85)');
    } else if (it.k === 'shed') {
      var sw = 70 * s, sh = 34 * s;
      rect(g, cx - sw / 2, by - sh, sw, sh, it.col || '#5a4a3e');
      fillP(g, [cx - sw / 2 - 4 * s, by - sh, cx + sw / 2 + 4 * s, by - sh, cx, by - sh - 18 * s], '#3a3634'); snowCap(g, cx - sw / 2, cx + sw / 2, by - sh - 8 * s, 6 * s, rnd);
    } else if (it.k === 'car') {    // 侧线上的车（保线车/货车）
      var cw = 110 * s, ch = 34 * s;
      rect(g, cx - cw / 2, by - ch - 8 * s, cw, ch, it.col || '#4a3a2e'); rect(g, cx - cw / 2, by - ch - 12 * s, cw, 5 * s, '#eef2f8');
      for (var wh = 0; wh < 2; wh++) circle(g, cx - cw * 0.3 + wh * cw * 0.6, by - 6 * s, 6 * s, '#1a1a1e');
    } else if (it.k === 'embank') {
      fillP(g, [x, hz + 4, x + w * it.x0, hz - h * it.hh, x + w * it.x1, hz - h * it.hh, x + w, hz + 4], '#c8d0dc');
    } else if (it.k === 'pit') {    // 转车台的坑沿（从小屋窗口往下看）
      g.beginPath(); g.moveTo(x - 10, y + h); g.quadraticCurveTo(x + w * 0.5, by - h * 0.05, x + w + 10, y + h * it.y2); g.lineTo(x + w + 10, y + h); g.closePath();
      g.fillStyle = '#5a5e68'; g.fill();
      g.beginPath(); g.moveTo(x - 10, y + h + 2); g.quadraticCurveTo(x + w * 0.5, by - h * 0.05 + 4, x + w + 10, y + h * it.y2 + 4); stroke(g, 3, '#e8ecf2');
    }
  }
  // 木框上下推拉窗（洋式），内侧霜、外侧窗台积雪、玻璃反光。返回玻璃区域
  function sashWindow(g, q, x, y, w, h, o) {
    o = o || {};
    var fc = o.frame || '#3a2a1c', fw = o.fw || 16, cols = o.cols || 2, rows = o.rows || 2;
    // 外框（窗套）
    g.beginPath(); g.rect(x - fw, y - fw, w + fw * 2, h + fw * 2); texFill(g, q, fc, o.ft || TX.boardH);
    if (o.paint) { g.save(); g.globalCompositeOperation = 'multiply'; rect(g, x - fw, y - fw, w + fw * 2, h + fw * 2, o.paint); g.restore(); }
    bevel(g, x - fw, y - fw, w + fw * 2, h + fw * 2, fw * 0.4, 0.15, 0.45);
    // 窗洞的进深（上与一侧）
    var dp = o.depth || 18;
    rect(g, x, y, w, h, '#1e1a18');
    var gx = x + (KX <= 0 ? dp * 0.5 : 0), gy = y + dp * 0.6, gw = w - dp * 0.5, gh = h - dp * 0.6;
    fillP(g, [x, y, x + w, y, gx + gw, gy, gx, gy], K.shade(fc, -0.3));
    if (o.view) o.view(gx, gy, gw, gh); else yardView(g, q, gx, gy, gw, gh, o.vo || {});
    // 外窗台积雪（玻璃底部）
    if (o.sillSnow !== false) {
      g.save(); g.beginPath(); g.rect(gx, gy, gw, gh); g.clip();
      var sh = o.sillSnow || 22;
      g.beginPath(); g.moveTo(gx, gy + gh); g.lineTo(gx, gy + gh - sh * 0.7); g.quadraticCurveTo(gx + gw * 0.3, gy + gh - sh * 1.3, gx + gw * 0.55, gy + gh - sh); g.quadraticCurveTo(gx + gw * 0.8, gy + gh - sh * 0.8, gx + gw, gy + gh - sh * 1.2); g.lineTo(gx + gw, gy + gh); g.closePath();
      g.fillStyle = K.lin(g, 0, gy + gh - sh * 1.4, 0, gy + gh, ['#f6f9fd', '#c4cede']); g.fill();
      g.restore();
    }
    // 玻璃反光 + 霜
    g.fillStyle = K.lin(g, gx, gy, gx + gw, gy + gh, ['rgba(220,230,245,0.12)', 'rgba(150,170,190,0.02)', 'rgba(220,230,245,0.1)']); g.fillRect(gx, gy, gw, gh);
    if (q.model >= 1 && o.frost !== false) {
      var fr = o.frostA || 0.5;
      g.fillStyle = K.rad(g, gx, gy + gh, 4, gw * 0.4, ['rgba(238,244,252,' + fr + ')', 'rgba(238,244,252,0)']); g.fillRect(gx, gy, gw, gh);
      g.fillStyle = K.rad(g, gx + gw, gy + gh, 4, gw * 0.34, ['rgba(238,244,252,' + (fr * 0.9) + ')', 'rgba(238,244,252,0)']); g.fillRect(gx, gy, gw, gh);
      if (o.frostTop) { g.fillStyle = K.rad(g, gx, gy, 4, gw * 0.3, ['rgba(238,244,252,' + (fr * 0.7) + ')', 'rgba(238,244,252,0)']); g.fillRect(gx, gy, gw, gh); }
      if (q.model >= 2) { var rf = K.rng(o.seed || 5); g.strokeStyle = 'rgba(240,246,255,0.35)'; g.lineWidth = 1; for (var fi = 0; fi < 14; fi++) { var fx = gx + (rf() < 0.5 ? rf() * gw * 0.25 : gw - rf() * gw * 0.25), fy = gy + gh - rf() * gh * 0.3, fa = -PI / 2 + rf.range(-1, 1); g.beginPath(); g.moveTo(fx, fy); g.lineTo(fx + Math.cos(fa) * 18, fy + Math.sin(fa) * 18); g.stroke(); } }
    }
    if (q.light >= 1) {
      g.save(); g.beginPath(); g.rect(gx, gy, gw, gh); g.clip(); g.globalCompositeOperation = 'lighter'; g.fillStyle = 'rgba(210,220,240,0.08)';
      K.poly(g, [gx + gw * 0.15, gy, gx + gw * 0.32, gy, gx + gw * 0.02, gy + gh, gx - gw * 0.15, gy + gh]); g.fill();
      K.poly(g, [gx + gw * 0.62, gy, gx + gw * 0.69, gy, gx + gw * 0.5, gy + gh, gx + gw * 0.43, gy + gh]); g.fill();
      g.restore();
    }
    // 窗棂
    var mc = o.muntin || K.shade(fc, 0.05), mw = o.mw || 10;
    for (var ci = 1; ci < cols; ci++) { var mx = gx + gw * ci / cols; rect(g, mx - mw / 2, gy, mw, gh, mc); rect(g, mx - mw / 2, gy, 2, gh, hi(0.14)); }
    for (var ri = 1; ri < rows; ri++) { var my = gy + gh * ri / rows; rect(g, gx, my - mw * 0.45, gw, mw * (ri === Math.floor(rows / 2) && o.meet ? 1.6 : 0.9), mc); rect(g, gx, my - mw * 0.45, gw, 1.5, hi(0.16)); }
    g.strokeStyle = mc; g.lineWidth = mw; g.strokeRect(gx + mw / 2, gy + mw / 2, gw - mw, gh - mw);
    if (o.lock) { rect(g, gx + gw / 2 - 12, gy + gh / 2 - 6, 24, 10, '#8a8a92'); }
    // 内窗台
    if (o.sill !== false) {
      var sy = y + h + fw;
      fillP(g, [x - fw - 10, sy, x + w + fw + 10, sy, x + w + fw + 4, sy - 10, x - fw - 4, sy - 10], K.shade(fc, 0.2));
      rect(g, x - fw - 10, sy, w + fw * 2 + 20, 12, K.shade(fc, -0.1)); rect(g, x - fw - 10, sy + 12, w + fw * 2 + 20, 4, lo(0.4));
    }
    return { gx: gx, gy: gy, gw: gw, gh: gh };
  }
  function windowGlow(g, q, Wn, a, col) {
    if (!Wn || q.light < 1) return;
    glowOn(g, function () { g.fillStyle = K.lin(g, 0, Wn.gy, 0, Wn.gy + Wn.gh, [K.rgba(col || '#c8d6ee', a), K.rgba(col || '#c8d6ee', a * 0.5)]); g.fillRect(Wn.gx, Wn.gy, Wn.gw, Wn.gh); });
  }

  /* ================================================================
   * 灯具
   * ================================================================ */
  function bareBulb(g, q, x, y, o) {
    o = o || {};
    seg(g, x, o.top || 0, x, y - 14, 2, '#141416');
    g.fillStyle = metalGrad(g, x - 7, 0, x + 7, 0, '#3a3a3e'); K.rr(g, x - 7, y - 18, 14, 12, 2); g.fill();
    g.fillStyle = K.rad(g, x - 3, y + 2, 1, 12, o.off ? ['#e8e8e0', '#a8a8a0', '#6a6a64'] : ['#fff8e0', '#ffd890', '#c88a40']); K.ellipse(g, x, y + 4, 10, 13); g.fill();
  }
  function bulbGlow(g, q, x, y, r, a, col) {
    if (q.light >= 1) K.glow(g, x, y + 4, r, col || '#ffb860', a);
    glowOn(g, function () { g.fillStyle = K.rad(g, x, y + 4, 1, 22, ['rgba(255,250,225,0.95)', 'rgba(255,200,120,0)']); g.fillRect(x - 22, y - 18, 44, 44); });
  }
  // 搪瓷灯罩吊灯（工厂/铁路用）：外绿内白
  function enamelLamp(g, q, x, y, r, o) {
    o = o || {};
    seg(g, x, o.top || 0, x, y - r * 0.4, 2.5, '#18181a');
    if (o.chain && q.model >= 1) for (var c = o.top || 0; c < y - r * 0.4; c += 12) ell(g, x, c + 6, 3, 6, '#2a2a2e');
    rect(g, x - 9, y - r * 0.46, 18, 16, '#2a2a2e');
    g.beginPath(); g.moveTo(x - 10, y - r * 0.32); g.quadraticCurveTo(x - r * 0.9, y - r * 0.15, x - r, y + r * 0.22); g.lineTo(x + r, y + r * 0.22); g.quadraticCurveTo(x + r * 0.9, y - r * 0.15, x + 10, y - r * 0.32); g.closePath();
    g.fillStyle = K.lin(g, x - r, 0, x + r, 0, [K.shade(o.col || '#3a5a48', -0.4), K.shade(o.col || '#3a5a48', 0.25), o.col || '#3a5a48', K.shade(o.col || '#3a5a48', -0.5)]); g.fill();
    ell(g, x, y + r * 0.22, r, r * 0.16, o.off ? '#8a8a84' : '#f4f0e4');
    if (!o.off) ell(g, x, y + r * 0.2, r * 0.32, r * 0.12, '#fffbe8');
    return { x: x, y: y + r * 0.22, r: r };
  }
  function lampGlow(g, q, L, a, col) {
    col = col || '#ffd090';
    if (q.light >= 1) K.glow(g, L.x, L.y + 8, L.r * 3.2, col, a);
    glowOn(g, function () { K.ellipse(g, L.x, L.y, L.r * 0.9, L.r * 0.14); g.fillStyle = K.rgba('#fff6dc', 0.5); g.fill(); });
  }
  // 铁路马灯（手提信号灯）：o.glass 玻璃色, o.lit
  function railLantern(g, q, cx, top, s, o) {
    o = o || {};
    var col = o.col || '#3a3a3a', w = 46 * s, h = 70 * s;
    // 提手
    g.beginPath(); g.arc(cx, top + 10 * s, 18 * s, PI, TAU); stroke(g, 3 * s, '#1a1a1e');
    // 顶盖
    fillP(g, [cx - w * 0.36, top + 18 * s, cx + w * 0.36, top + 18 * s, cx + w * 0.2, top + 6 * s, cx - w * 0.2, top + 6 * s], K.shade(col, 0.1));
    rect(g, cx - 6 * s, top, 12 * s, 8 * s, K.shade(col, -0.2));
    g.fillStyle = cylGrad(g, cx - w / 2, w, col); g.fillRect(cx - w / 2, top + 18 * s, w, h * 0.55);
    // 玻璃罩
    var gy = top + 26 * s, gh = h * 0.38;
    g.fillStyle = K.lin(g, cx - w * 0.36, 0, cx + w * 0.36, 0, [K.shade(o.glass || '#d8dcd0', -0.4), K.shade(o.glass || '#d8dcd0', 0.2), K.shade(o.glass || '#d8dcd0', -0.3)]);
    K.rr(g, cx - w * 0.36, gy, w * 0.72, gh, 6 * s); g.fill();
    for (var b = -1; b <= 1; b += 2) rect(g, cx + b * w * 0.2 - 1.5 * s, gy, 3 * s, gh, K.shade(col, -0.3));
    // 底座 / 油壶
    g.fillStyle = cylGrad(g, cx - w * 0.55, w * 1.1, K.shade(col, -0.1)); g.fillRect(cx - w * 0.55, top + 18 * s + h * 0.55, w * 1.1, h * 0.28);
    rect(g, cx - w * 0.55, top + 18 * s + h * 0.55, w * 1.1, 3 * s, hi(0.2));
    if (q.light >= 1) seg(g, cx - w * 0.3, gy + 4 * s, cx - w * 0.3, gy + gh - 4 * s, 2 * s, 'rgba(255,255,255,0.35)');
    return { x: cx, y: gy + gh / 2, r: w * 0.4 };
  }

  /* ================================================================
   * 铸铁小火炉（圆肚炉）
   * o: { col, lit, wood:摆好的柴, doorOpen, kettle, pipe:{toY, wall:true}, plate:地面铁板 }
   * ================================================================ */
  function ironStove(g, q, R, cx, by, w, h, o) {
    o = o || {};
    var col = o.col || '#24242a', top = by - h, legH = h * 0.14;
    if (q.light >= 1) K.contact(g, cx, by, w * 0.85, 14, 0.7);
    if (o.plate) {      // 防火铁板 / 砖台
      var pk = 0.86, pq = [cx - w * 0.9, by + 16, cx + w * 0.9, by + 16, R.vx + (cx + w * 0.82 - R.vx) * pk, R.vy + (by - 6 - R.vy) * pk, R.vx + (cx - w * 0.82 - R.vx) * pk, R.vy + (by - 6 - R.vy) * pk];
      K.poly(g, pq); texFill(g, q, '#3a3634', TX.iron); fillP(g, pq, lo(0.2));
      rect(g, cx - w * 0.9, by + 16, w * 1.8, 6, '#1a1a1c');
      if (q.light >= 1) K.contact(g, cx, by + 4, w * 0.75, 10, 0.6);
    }
    // 烟囱管
    var pt = o.pipe || {};
    var pw = w * 0.22, px = cx - pw / 2;
    if (pt.wall) {   // 往上，经弯头接进后墙的套管
      circle(g, cx, pt.toY, pw * 1.05, '#4a4a50'); circle(g, cx, pt.toY, pw * 0.95, K.shade('#4a4a50', -0.2));
      if (q.model >= 1) for (var rv = 0; rv < 6; rv++) { var ra = rv / 6 * TAU; rivet(g, cx + Math.cos(ra) * pw * 0.82, pt.toY + Math.sin(ra) * pw * 0.82, 2.5); }
      g.fillStyle = cylGrad(g, px, pw, '#2a2a30'); g.fillRect(px, pt.toY, pw, top - pt.toY);
      ell(g, cx, pt.toY, pw * 0.62, pw * 0.62, '#2a2a30');
      g.fillStyle = K.rad(g, cx - pw * 0.15, pt.toY - pw * 0.15, 1, pw * 0.6, ['#4a4a52', '#1a1a1e']); K.ellipse(g, cx, pt.toY, pw * 0.56, pw * 0.56); g.fill();
      rect(g, px - 3, pt.toY + pw * 0.9, pw + 6, 8, '#3a3a42');
    } else {
      g.fillStyle = cylGrad(g, px, pw, '#2a2a30'); g.fillRect(px, pt.toY === undefined ? -10 : pt.toY, pw, top - (pt.toY === undefined ? -10 : pt.toY));
      if (q.model >= 1) for (var j = 0; j < 3; j++) { var jy = top - 80 - j * 200; if (jy > (pt.toY || 0)) rect(g, px - 3, jy, pw + 6, 8, '#3a3a42'); }
      if (q.model >= 1) { rect(g, px + pw * 0.3, top - 110, pw * 0.4, 8, '#5a5a62'); circle(g, px + pw * 0.5, top - 106, 5, '#6a6a72'); }   // 风门
    }
    // 腿
    for (var l = -1; l <= 1; l += 2) { fillP(g, [cx + l * w * 0.32 - 7, by - legH, cx + l * w * 0.32 + 7, by - legH, cx + l * w * 0.4 + 6, by, cx + l * w * 0.4 - 6, by], '#18181c'); }
    // 底座（灰室）
    var bh = h * 0.2, b0 = by - legH - bh;
    g.fillStyle = cylGrad(g, cx - w * 0.42, w * 0.84, col); g.fillRect(cx - w * 0.42, b0, w * 0.84, bh);
    rect(g, cx - w * 0.46, b0 - 6, w * 0.92, 10, K.shade(col, 0.1)); rect(g, cx - w * 0.46, by - legH - 6, w * 0.92, 8, K.shade(col, -0.2));
    rect(g, cx - w * 0.14, b0 + bh * 0.25, w * 0.28, bh * 0.5, '#0e0e10');   // 灰门
    // 炉肚（圆肚）
    var y0 = top + h * 0.12, y1 = b0 - 6;
    g.beginPath(); g.moveTo(cx - w * 0.38, y1); g.bezierCurveTo(cx - w * 0.58, y1 - (y1 - y0) * 0.3, cx - w * 0.56, y0 + (y1 - y0) * 0.2, cx - w * 0.36, y0);
    g.lineTo(cx + w * 0.36, y0); g.bezierCurveTo(cx + w * 0.56, y0 + (y1 - y0) * 0.2, cx + w * 0.58, y1 - (y1 - y0) * 0.3, cx + w * 0.38, y1); g.closePath();
    g.fillStyle = cylGrad(g, cx - w * 0.56, w * 1.12, col, { spec: 0.22 }); g.fill();
    if (q.tex > 0) { g.save(); g.clip(); texOver(g, q, TX.iron, 'overlay', 0.5); g.restore(); }
    if (q.model >= 1) for (var bd = 0; bd < 3; bd++) { var yy = y0 + (y1 - y0) * (0.25 + bd * 0.25); rect(g, cx - w * 0.52, yy - 3, w * 1.04, 6, K.shade(col, -0.25)); rect(g, cx - w * 0.52, yy - 3, w * 1.04, 1.5, hi(0.1)); }
    // 炉门
    var dw = w * 0.42, dh = (y1 - y0) * 0.42, dx = cx - dw / 2, dy = y0 + (y1 - y0) * 0.3;
    rect(g, dx - 5, dy - 5, dw + 10, dh + 10, '#0c0c0e');
    var fire = [dx, dy, dw, dh];
    if (o.doorOpen) {
      rect(g, dx, dy, dw, dh, o.lit ? '#3a1408' : '#0a0806');
      if (o.wood) { for (var lg = 0; lg < 3; lg++) { g.save(); g.translate(dx + dw / 2, dy + dh * 0.7 - lg * 9); g.rotate(-0.25 + lg * 0.25); g.fillStyle = K.lin(g, 0, -7, 0, 7, ['#8a6a44', '#4a3420']); K.rr(g, -dw * 0.38, -7, dw * 0.76, 14, 6); g.fill(); ell(g, dw * 0.38, 0, 4, 7, '#c8a878'); g.restore(); } }
      // 打开的门扇（向左）
      fillP(g, [dx, dy, dx - dw * 0.5, dy - 8, dx - dw * 0.5, dy + dh + 8, dx, dy + dh], K.shade(col, 0.15));
      if (q.model >= 1) for (var gr = 1; gr < 4; gr++) seg(g, dx - dw * 0.5 * gr / 4, dy - 2 * gr, dx - dw * 0.5 * gr / 4, dy + dh + 2 * gr, 2, lo(0.4));
    } else {
      g.fillStyle = metalGrad(g, dx, dy, dx + dw, dy + dh, K.shade(col, 0.1)); g.fillRect(dx, dy, dw, dh);
      for (var gs = 1; gs < 5; gs++) rect(g, dx + dw * gs / 5 - 2, dy + dh * 0.2, 4, dh * 0.4, o.lit ? '#ff7a2a' : '#0a0a0c');
      rect(g, dx + dw - 12, dy + dh * 0.45, 18, 8, '#7a7a82');
    }
    // 顶板 + 炉口盖
    ell(g, cx, y0, w * 0.4, 12, K.shade(col, 0.15));
    g.fillStyle = cylGrad(g, cx - w * 0.44, w * 0.88, K.shade(col, 0.05)); g.fillRect(cx - w * 0.44, top + h * 0.06, w * 0.88, h * 0.06);
    ell(g, cx, top + h * 0.06, w * 0.44, 11, K.shade(col, 0.25));
    if (q.light >= 1) ell(g, cx - w * 0.1, top + h * 0.06 - 2, w * 0.22, 4, 'rgba(255,255,255,0.08)');
    return { top: top + h * 0.06, fire: fire, cx: cx };
  }
  function fireGlow(g, q, f, a) {
    glowOn(g, function () { g.fillStyle = K.lin(g, 0, f[1], 0, f[1] + f[3], ['rgba(255,110,30,0.25)', 'rgba(255,190,80,' + a + ')']); g.fillRect(f[0], f[1], f[2], f[3]); });
    if (q.light >= 1) K.glow(g, f[0] + f[2] / 2, f[1] + f[3] / 2, f[2] * 3, '#ff8a3a', 0.35 * a);
  }
  // 铝水壶（o.frozen：结霜、壶嘴挂冰）
  function kettle(g, q, cx, by, s, o) {
    o = o || {};
    var w = 52 * s, h = 46 * s, col = o.col || '#a8acb4';
    g.fillStyle = metalGrad(g, cx - w, 0, cx + w, 0, col);
    g.beginPath(); g.moveTo(cx - w, by); g.quadraticCurveTo(cx - w * 1.04, by - h * 0.85, cx - w * 0.3, by - h); g.lineTo(cx + w * 0.3, by - h); g.quadraticCurveTo(cx + w * 1.04, by - h * 0.85, cx + w, by); g.closePath(); g.fill();
    ell(g, cx, by - h, w * 0.32, 5 * s, K.shade(col, 0.2)); circle(g, cx, by - h - 5 * s, 5 * s, '#2a2a2e');
    // 壶嘴
    g.beginPath(); g.moveTo(cx + w * 0.8, by - h * 0.3); g.quadraticCurveTo(cx + w * 1.4, by - h * 0.5, cx + w * 1.55, by - h * 1.0); g.lineTo(cx + w * 1.42, by - h * 1.02); g.quadraticCurveTo(cx + w * 1.2, by - h * 0.6, cx + w * 0.72, by - h * 0.52); g.closePath();
    g.fillStyle = metalGrad(g, cx + w * 0.7, by - h, cx + w * 1.5, by, col); g.fill();
    // 提梁
    g.beginPath(); g.moveTo(cx - w * 0.72, by - h * 0.8); g.quadraticCurveTo(cx, by - h * 2.05, cx + w * 0.72, by - h * 0.8); stroke(g, 4 * s, '#3a3a40');
    rect(g, cx - w * 0.3, by - h * 1.46 - 4 * s, w * 0.6, 9 * s, '#1a1a1c');
    if (q.model >= 1) { ell(g, cx - w * 0.4, by - h * 0.4, w * 0.12, h * 0.14, lo(0.12)); }   // 凹痕
    if (q.light >= 1) { g.fillStyle = 'rgba(255,255,255,0.22)'; K.ellipse(g, cx - w * 0.45, by - h * 0.62, w * 0.12, h * 0.22, 0.3); g.fill(); }
    if (o.frozen) {
      // 白霜（细颗粒 + 整体发白）
      g.save(); g.beginPath(); g.moveTo(cx - w, by); g.quadraticCurveTo(cx - w * 1.04, by - h * 0.85, cx - w * 0.3, by - h); g.lineTo(cx + w * 0.3, by - h); g.quadraticCurveTo(cx + w * 1.04, by - h * 0.85, cx + w, by); g.closePath(); g.clip();
      g.fillStyle = K.lin(g, 0, by - h, 0, by, ['rgba(236,242,250,0.35)', 'rgba(236,242,250,0.12)']); g.fillRect(cx - w * 1.1, by - h * 1.1, w * 2.2, h * 1.2);
      if (q.model >= 1) { var rf = K.rng(91); for (var i = 0; i < M(q, 0, 16, 34); i++) { var fy = by - Math.pow(rf(), 0.6) * h; circle(g, cx + rf.range(-w, w), fy, 0.6 + rf() * 1, 'rgba(250,252,255,0.55)'); } }
      g.fillStyle = 'rgba(240,246,252,0.5)'; K.ellipse(g, cx, by - 3 * s, w * 0.9, 5 * s); g.fill();
      g.restore();
      // 壶嘴口的冰
      fillP(g, [cx + w * 1.42, by - h * 1.02, cx + w * 1.58, by - h * 1.0, cx + w * 1.52, by - h * 0.7], 'rgba(220,236,250,0.85)');
      ell(g, cx + w * 1.5, by - h * 1.02, 6 * s, 3 * s, 'rgba(240,248,255,0.9)');
    }
  }
  // 壁挂磁石式铁路电话（木箱、双铃、手摇曲柄、听筒）。o.off：听筒放歪/拿起
  function wallPhone(g, q, x, y, w, h, o) {
    o = o || {};
    var col = o.col || '#5a3a22';
    if (q.light >= 1) softRect(g, x + 6, y + 8, w, h, 10, 0.45);
    // 背板
    g.beginPath(); g.rect(x, y, w, h); texFill(g, q, col, TX.teak); g.fillStyle = K.lin(g, 0, y, 0, y + h, [hi(0.08), lo(0.3)]); g.fillRect(x, y, w, h);
    bevel(g, x, y, w, h, 5, 0.18, 0.45);
    // 双铃
    for (var b = -1; b <= 1; b += 2) {
      var bx = x + w / 2 + b * w * 0.2, byy = y + h * 0.16;
      g.beginPath(); g.arc(bx, byy, w * 0.15, PI, TAU); g.lineTo(bx + w * 0.15, byy + 3); g.lineTo(bx - w * 0.15, byy + 3); g.closePath();
      g.fillStyle = K.rad(g, bx - w * 0.05, byy - w * 0.08, 1, w * 0.18, ['#fff4c8', '#c8a050', '#5a4018']); g.fill();
    }
    circle(g, x + w / 2, y + h * 0.18, 4, '#2a2a2e');
    // 话筒（喇叭口）
    var mx = x + w / 2, my = y + h * 0.48;
    seg(g, mx, my - 18, mx, my + 6, 7, '#1a1a1c');
    g.beginPath(); g.moveTo(mx - 20, my + 6); g.lineTo(mx + 20, my + 6); g.lineTo(mx + 10, my + 28); g.lineTo(mx - 10, my + 28); g.closePath(); g.fillStyle = metalGrad(g, mx - 20, 0, mx + 20, 0, '#2a2a2e'); g.fill();
    ell(g, mx, my + 6, 20, 6, '#0e0e10');
    if (o.frostMouth && q.model >= 1) { ell(g, mx, my + 6, 16, 4.5, 'rgba(236,244,252,0.75)'); }
    // 曲柄（右侧）
    var kx = x + w + 4, ky = y + h * 0.5;
    circle(g, kx, ky, 8, '#3a3a40'); seg(g, kx, ky, kx + 16, ky + 18, 5, '#2a2a2e'); rect(g, kx + 12, ky + 16, 8, 18, '#1a1a1c');
    // 听筒（左侧挂钩）
    var hx = x - 6, hy = y + h * 0.34;
    rect(g, hx - 4, hy - 4, 12, 18, '#2a2a2e');
    if (o.off) {   // 放歪
      g.save(); g.translate(hx - 12, hy + 26); g.rotate(0.5);
      g.fillStyle = cylGrad(g, -9, 18, '#1a1a1c'); K.rr(g, -9, -30, 18, 60, 6); g.fill(); ell(g, 0, 30, 14, 6, '#141416'); g.restore();
    } else {
      g.fillStyle = cylGrad(g, hx - 18, 18, '#1a1a1c'); K.rr(g, hx - 18, hy - 4, 18, 64, 6); g.fill(); ell(g, hx - 9, hy + 62, 14, 6, '#141416');
    }
    // 电线
    g.beginPath(); g.moveTo(hx - 9, hy + 66); g.bezierCurveTo(hx - 20, hy + 120, x + 10, y + h + 30, x + 14, y + h - 6); stroke(g, 3, '#1a1a1c');
    // 底部书写台
    fillP(g, [x - 4, y + h - 34, x + w + 4, y + h - 34, x + w + 12, y + h - 22, x - 12, y + h - 22], K.shade(col, 0.15));
    rect(g, x - 12, y + h - 22, w + 24, 8, K.shade(col, -0.25));
    // 铭牌
    rect(g, x + w * 0.3, y + h * 0.74, w * 0.4, 12, '#c8b070'); if (q.model >= 1) rect(g, x + w * 0.34, y + h * 0.74 + 4, w * 0.32, 3, '#5a4a20');
    // 进墙的线
    seg(g, x + w * 0.8, y, x + w * 0.8, o.wireTop === undefined ? y - 120 : o.wireTop, 3, '#1a1a1c');
  }
  // 门（木板门 / 带上部玻璃的门）。o: { glass:{rows,cols,h}, frame, col, t, knob:'left'|'right', latch, lock, gap, view, brace }
  function plankDoor(g, q, x, y, w, h, o) {
    o = o || {};
    var col = o.col || '#4a3624', fc = o.frame || '#2e2016';
    g.beginPath(); g.rect(x - 18, y - 20, w + 36, h + 20); texFill(g, q, fc, TX.board);
    bevel(g, x - 18, y - 20, w + 36, h + 20, 6, 0.12, 0.4);
    g.beginPath(); g.rect(x, y, w, h); texFill(g, q, col, o.t || TX.board);
    if (o.paint) { g.save(); g.globalCompositeOperation = 'multiply'; rect(g, x, y, w, h, o.paint); g.restore(); }
    g.fillStyle = K.lin(g, x, 0, x + w, 0, [hi(0.06), lo(0.28)]); g.fillRect(x, y, w, h);
    if (o.glass) {
      var gl = o.glass, gx = x + w * 0.12, gy = y + h * 0.07, gw = w * 0.76, gh = h * (gl.h || 0.36);
      rect(g, gx - 4, gy - 4, gw + 8, gh + 8, lo(0.5));
      if (o.view) o.view(gx, gy, gw, gh); else { g.fillStyle = K.lin(g, 0, gy, 0, gy + gh, ['#b8c2d0', '#dfe4ec']); g.fillRect(gx, gy, gw, gh); }
      if (q.model >= 1) { g.fillStyle = K.rad(g, gx + gw / 2, gy + gh, 4, gw * 0.7, ['rgba(236,242,252,0.55)', 'rgba(236,242,252,0)']); g.fillRect(gx, gy, gw, gh); }
      var cc = gl.cols || 2, rr = gl.rows || 2;
      for (var i = 1; i < cc; i++) rect(g, gx + gw * i / cc - 4, gy, 8, gh, K.shade(col, -0.1));
      for (var j = 1; j < rr; j++) rect(g, gx, gy + gh * j / rr - 4, gw, 8, K.shade(col, -0.1));
      if (gl.bars) for (var bb = 1; bb < gl.bars; bb++) { var bx = gx + gw * bb / gl.bars; g.fillStyle = cylGrad(g, bx - 5, 10, '#2a2a2e'); g.fillRect(bx - 5, gy - 6, 10, gh + 12); }
      g.strokeStyle = K.shade(col, -0.2); g.lineWidth = 8; g.strokeRect(gx, gy, gw, gh);
    }
    if (o.brace) {   // Z 字撑
      var b1 = y + h * 0.15, b2 = y + h * 0.82;
      rect(g, x, b1, w, 26, K.shade(col, -0.12)); rect(g, x, b2, w, 26, K.shade(col, -0.12)); rect(g, x, b1, w, 3, hi(0.12)); rect(g, x, b2, w, 3, hi(0.12));
      fillP(g, [x + 6, b2, x + 30, b2, x + w - 6, b1 + 26, x + w - 30, b1 + 26], K.shade(col, -0.1));
      if (q.model >= 1) for (var nb = 0; nb < 6; nb++) { rivet(g, x + 14 + nb * (w - 28) / 5, b1 + 13, 3.5); rivet(g, x + 14 + nb * (w - 28) / 5, b2 + 13, 3.5); }
    }
    // 门把 / 门闩
    var kx = o.knob === 'left' ? x + 26 : x + w - 26, ky = y + h * 0.52;
    if (o.latch) {
      rect(g, kx - 40, ky - 8, 60, 16, '#2a2a2e'); rect(g, kx - 40, ky - 8, 60, 3, hi(0.15)); circle(g, kx + 10, ky, 7, '#4a4a50');
      seg(g, kx - 24, ky, kx - 24, ky + 34, 6, '#1e1e22');
    } else {
      g.fillStyle = metalGrad(g, kx - 10, 0, kx + 10, 0, '#6a6a70'); K.rr(g, kx - 8, ky - 30, 16, 60, 4); g.fill();
      circle(g, kx, ky, 9, '#8a8a90'); if (q.light >= 1) circle(g, kx - 3, ky - 3, 3, 'rgba(255,255,255,0.5)');
      if (o.frostKnob && q.model >= 1) { circle(g, kx, ky, 9, 'rgba(236,244,252,0.6)'); }
    }
    if (o.lock) {   // 搭扣 + 挂锁
      var lx = o.knob === 'left' ? x - 10 : x + w - 10, ly = ky - 90;
      rect(g, lx - 30, ly - 10, 60, 20, '#2a2a2e'); rect(g, lx - 30, ly - 10, 60, 3, hi(0.18)); rivet(g, lx - 22, ly, 3); rivet(g, lx + 22, ly, 3);
      g.beginPath(); g.arc(lx, ly + 18, 12, PI, TAU); stroke(g, 5, '#8a8a92');
      g.fillStyle = brassGrad(g, lx - 18, 0, lx + 18, 0); K.rr(g, lx - 18, ly + 16, 36, 38, 5); g.fill(); circle(g, lx, ly + 32, 4, '#2a1e0a'); rect(g, lx - 1.5, ly + 32, 3, 10, '#2a1e0a');
    }
    // 门下的缝（光或雪）
    if (o.gap) { rect(g, x + 4, y + h - 4, w - 8, 4, o.gap); if (o.snowIn && q.model >= 1) { K.ellipse(g, x + w * 0.5, y + h + 10, w * 0.42, 12); g.fillStyle = 'rgba(232,238,246,0.85)'; g.fill(); } }
    if (q.light >= 1) K.ao(g, x, y, w, h, 18, 0.35, 'tlr');
    return { x: x, y: y, w: w, h: h };
  }
  // 挂历 / 告示（贴在墙上的纸）
  function paperSheet(g, q, x, y, w, h, rot, fn, color) {
    g.save(); g.translate(x + w / 2, y + h / 2); g.rotate(rot || 0);
    if (q.light >= 1) { g.fillStyle = lo(0.3); g.fillRect(-w / 2 + 4, -h / 2 + 5, w, h); }
    g.fillStyle = color || '#e4ded0'; g.fillRect(-w / 2, -h / 2, w, h);
    if (fn) fn(-w / 2, -h / 2, w, h);
    circle(g, 0, -h / 2 + 7, 3.5, '#8a8a90');
    g.restore();
  }
  function textLines(g, x, y, w, n, step, color) {
    g.fillStyle = color || 'rgba(40,40,50,0.5)';
    for (var i = 0; i < n; i++) g.fillRect(x, y + i * step, w * (i === n - 1 ? 0.55 : 0.82 + (i * 7 % 3) * 0.06), Math.max(2, step * 0.32));
  }
  // 温度计（木板上的玻璃管）
  function thermometer(g, q, x, y, h, val) {
    if (q.light >= 1) softRect(g, x + 4, y + 6, 26, h, 5, 0.35);
    K.rr(g, x, y, 26, h, 5); g.fillStyle = '#d8d0b8'; g.fill();
    rect(g, x + 11, y + 12, 4, h - 34, '#f0f0f0'); circle(g, x + 13, y + h - 16, 7, '#c02020');
    var lv = y + 12 + (h - 34) * (1 - val); rect(g, x + 11.5, lv, 3, y + h - 22 - lv, '#c02020');
    if (q.model >= 1) for (var t = 0; t < 9; t++) seg(g, x + 4, y + 16 + t * (h - 40) / 8, x + 9, y + 16 + t * (h - 40) / 8, 1, '#3a3a3a');
  }
  // 挂钩（铸铁双钩）
  function wallHook(g, q, x, y, s) {
    rect(g, x - 14 * s, y - 20 * s, 28 * s, 40 * s, '#2a2624'); if (q.light >= 1) rect(g, x - 14 * s, y - 20 * s, 28 * s, 3, hi(0.15));
    rivet(g, x, y - 12 * s, 3 * s); rivet(g, x, y + 12 * s, 3 * s);
    g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + 4 * s, y + 40 * s, x + 26 * s, y + 46 * s); g.quadraticCurveTo(x + 36 * s, y + 46 * s, x + 34 * s, y + 32 * s); stroke(g, 6 * s, '#1e1c1c');
    g.beginPath(); g.moveTo(x, y - 4 * s); g.quadraticCurveTo(x - 4 * s, y + 26 * s, x - 18 * s, y + 26 * s); g.quadraticCurveTo(x - 26 * s, y + 24 * s, x - 24 * s, y + 14 * s); stroke(g, 5 * s, '#1e1c1c');
    if (q.light >= 1) { g.beginPath(); g.moveTo(x - 2, y); g.quadraticCurveTo(x + 2 * s, y + 38 * s, x + 24 * s, y + 43 * s); stroke(g, 1.5, 'rgba(255,255,255,0.18)'); }
  }
  // 绳子挂着的电缆 / 导线（悬垂曲线）
  function sagWire(g, x0, y0, x1, y1, sag, w, col) { g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo((x0 + x1) / 2, Math.max(y0, y1) + sag, x1, y1); stroke(g, w, col); }

  /* ================================================================
   * 操纵小屋 cabin（转车台北端，约 2×2 米的木造小屋）
   * 火炉未点燃（柴火摆好，地上一根划过的火柴）、水壶冻实、操纵台上一杯热可可、墙上曲柄挂架空着
   * ================================================================ */
  function consoleDesk(g, q, R, x, y, w, by) {
    var col = '#56685e', top = 556;
    // 机柜主体（落地）
    var b = box(g, q, R, x, top, w, by - top, 0.9, { col: col, t: TX.iron, topFace: false, frontLo: 0.4 });
    // 台面（钢板，略伸出）
    var tp = [x - 14, top, x + w + 14, top, R.p(x + w + 14, top, 0.86)[0], R.p(x + w + 14, top, 0.86)[1], R.p(x - 14, top, 0.86)[0], R.p(x - 14, top, 0.86)[1]];
    fillP(g, tp, '#6a7a70'); K.poly(g, tp); texOver(g, q, TX.iron, 'overlay', 0.45);
    fillP(g, tp, K.lin(g, 0, tp[5], 0, top, [lo(0.15), hi(0.08)]));
    rect(g, x - 14, top, w + 28, 10, '#4a5a52'); rect(g, x - 14, top, w + 28, 2, hi(0.25));
    // 后部的斜面仪表板（贴墙）
    var py0 = 470, py1 = tp[5] + 2, pk = 0.86;
    var pl = R.p(x + 10, py0, 0.84), pr = R.p(x + w - 10, py0, 0.84);
    fillP(g, [pl[0], pl[1], pr[0], pr[1], R.p(x + w, py1, 0.86)[0], py1, R.p(x, py1, 0.86)[0], py1], '#4a5c54');
    fillP(g, [pl[0], pl[1], pr[0], pr[1], pr[0], pl[1] + 6, pl[0], pl[1] + 6], hi(0.2));
    // 仪表：电流表、电压表
    var gx = [R.p(x + w * 0.42, 0, pk)[0], R.p(x + w * 0.58, 0, pk)[0]];
    for (var m = 0; m < 2; m++) {
      var mx = gx[m], my = 500;
      circle(g, mx, my, 24, '#1e2420'); circle(g, mx, my, 19, '#e8e2d0');
      if (q.model >= 1) for (var t = 0; t < 9; t++) { var a = PI * 1.15 + t / 8 * PI * 0.7; seg(g, mx + Math.cos(a) * 13, my + Math.sin(a) * 13 + 4, mx + Math.cos(a) * 17, my + Math.sin(a) * 17 + 4, 1, '#3a3a3a'); }
      seg(g, mx, my + 6, mx - 12 + m * 4, my - 10, 1.5, '#a01818');
      if (q.light >= 1) { g.fillStyle = 'rgba(255,255,255,0.3)'; K.ellipse(g, mx - 7, my - 8, 9, 4, -0.4); g.fill(); }
    }
    // 指示灯（红/绿/白）与按钮
    var lx0 = R.p(x + w * 0.2, 0, pk)[0];
    var lamps = ['#3a7a3a', '#a02020', '#c8c0a0', '#c8a020'];
    for (var li = 0; li < 4; li++) { circle(g, lx0 + li * 34, 496, 10, '#1a1a1a'); circle(g, lx0 + li * 34, 496, 7, lamps[li]); if (q.light >= 1) circle(g, lx0 + li * 34 - 2, 494, 2.5, 'rgba(255,255,255,0.5)'); }
    for (var bi = 0; bi < 3; bi++) { var bx = lx0 + 10 + bi * 46; ell(g, bx, 528, 14, 7, '#2a2a2a'); ell(g, bx, 525, 11, 5.5, ['#c02a20', '#2a6a3a', '#e0dcd0'][bi]); }
    // 钥匙开关 + 铭牌
    var kx = R.p(x + w * 0.78, 0, pk)[0];
    circle(g, kx, 500, 14, '#8a8a8a'); circle(g, kx, 500, 9, '#3a3a3a'); rect(g, kx - 2, 488, 4, 12, '#c8c8c8');
    rect(g, kx + 30, 488, 80, 24, '#d8d0b0'); if (q.model >= 1) txt(g, '旋转台', kx + 70, 500, 14, '#2a2a2a');
    rect(g, lx0 - 10, 512, 170, 4, lo(0.25));
    // 正面板：检修门、通风百叶、铭牌
    rect(g, x + w * 0.55, top + 40, w * 0.36, by - top - 70, lo(0.12));
    g.strokeStyle = lo(0.45); g.lineWidth = 3; g.strokeRect(x + w * 0.55, top + 40, w * 0.36, by - top - 70);
    if (q.model >= 1) for (var v = 0; v < 6; v++) rect(g, x + w * 0.6, top + 58 + v * 14, w * 0.26, 5, lo(0.35));
    rect(g, x + w * 0.85, top + 100, 10, 30, '#2a2a2a');
    rect(g, x + w * 0.56, top + 20, 120, 16, '#c8c0a0');
    if (q.light >= 1) K.ao(g, x, by - 40, w, 40, 40, 0.4, 'b');
    return { top: top, b: b };
  }
  // 控制器手柄（扇形导槽 + 长杆 + 黑球）
  function controlLever(g, q, cx, cy) {
    // 扇形导板
    g.beginPath(); g.moveTo(cx, cy + 40); g.arc(cx, cy + 40, 90, PI * 1.12, PI * 1.88); g.closePath();
    g.fillStyle = metalGrad(g, cx - 90, 0, cx + 90, 0, '#5a5e5a'); g.fill();
    g.beginPath(); g.arc(cx, cy + 40, 74, PI * 1.18, PI * 1.82); stroke(g, 8, '#141414');
    if (true) for (var n = 0; n < 7; n++) { var a = PI * 1.2 + n / 6 * PI * 0.6; seg(g, cx + Math.cos(a) * 82, cy + 40 + Math.sin(a) * 82, cx + Math.cos(a) * 92, cy + 40 + Math.sin(a) * 92, 3, '#e8e0c8'); }
    // 杆（停在「停」的位置，略偏左）
    var a0 = -PI / 2 - 0.22, L = 210, tx = cx + Math.cos(a0) * L, ty = cy + 40 + Math.sin(a0) * L;
    g.save(); g.translate(cx, cy + 40); g.rotate(a0 + PI / 2);
    g.fillStyle = cylGrad(g, -8, 16, '#a8acae', { spec: 0.5 }); g.fillRect(-8, -L, 16, L);
    rect(g, -12, -L * 0.38, 24, 18, '#3a3a3c');                   // 握把锁扣
    g.restore();
    g.fillStyle = K.rad(g, tx - 8, ty - 8, 1, 28, ['#8a8a90', '#2a2a2e', '#08080a']); g.beginPath(); g.arc(tx, ty, 26, 0, TAU); g.fill();
    if (q.light >= 1) { circle(g, tx - 9, ty - 10, 6, 'rgba(255,255,255,0.45)'); g.beginPath(); g.arc(tx, ty, 26, PI * 1.1, PI * 1.6); stroke(g, 2, 'rgba(255,240,220,0.3)'); }
    circle(g, cx, cy + 40, 16, '#2a2a2c'); circle(g, cx, cy + 40, 6, '#8a8a8a');
  }
  // 定时开关盒（圆盘 + 拨销 + 玻璃窗）
  function timerBox(g, q, x, y, w, h) {
    if (q.light >= 1) softRect(g, x + 6, y + 8, w, h, 10, 0.45);
    g.fillStyle = K.lin(g, x, y, x + w, y + h, ['#8a8e88', '#6a6e68', '#4a4e48']); K.rr(g, x, y, w, h, 6); g.fill();
    bevel(g, x, y, w, h, 4, 0.2, 0.4);
    var cx = x + w / 2, cy = y + h * 0.5, r = Math.min(w, h) * 0.36;
    circle(g, cx, cy, r + 6, '#2a2c2a'); circle(g, cx, cy, r, '#e8e4d4');
    for (var i = 0; i < 24; i++) { var a = i / 24 * TAU; seg(g, cx + Math.cos(a) * r * 0.78, cy + Math.sin(a) * r * 0.78, cx + Math.cos(a) * r * 0.95, cy + Math.sin(a) * r * 0.95, i % 6 ? 1 : 2, '#3a3a3a'); }
    // 拨销（22:00 开、22:40 关）
    var pins = [[22, '#c02020'], [22.67, '#203a90']];
    for (var p = 0; p < 2; p++) { var pa = pins[p][0] / 24 * TAU - PI / 2; rect(g, cx + Math.cos(pa) * r * 0.86 - 4, cy + Math.sin(pa) * r * 0.86 - 4, 8, 8, pins[p][1]); }
    seg(g, cx, cy, cx + Math.cos(-PI / 2 + 21.2 / 24 * TAU) * r * 0.7, cy + Math.sin(-PI / 2 + 21.2 / 24 * TAU) * r * 0.7, 2.5, '#1a1a1a');
    circle(g, cx, cy, 5, '#3a3a3a');
    if (q.light >= 1) { g.fillStyle = 'rgba(255,255,255,0.22)'; K.ellipse(g, cx - r * 0.35, cy - r * 0.4, r * 0.45, r * 0.18, -0.5); g.fill(); }
    // 拨钮与标签
    rect(g, x + w - 26, y + h - 22, 16, 12, '#2a2a2a'); rect(g, x + 10, y + h - 20, 40, 10, '#d0c8a8');
    // 导线管
    rect(g, cx - 6, y + h, 12, 70, '#5a5e58'); rect(g, cx - 6, y + h, 3, 70, hi(0.15));
  }
  function stool(g, q, cx, seatY, by, r, o) {
    o = o || {};
    var col = o.col || '#6a4a30';
    if (q.light >= 1) K.contact(g, cx, by, r * 1.2, 14, 0.6);
    var legs = [[-0.8, 1], [0.8, 1], [-0.45, 0.7], [0.45, 0.7]];
    for (var i = 0; i < legs.length; i++) {
      var lx = cx + legs[i][0] * r, ly = by - (1 - legs[i][1]) * 26;
      g.fillStyle = cylGrad(g, lx - 6, 12, i < 2 ? col : K.shade(col, -0.35));
      K.poly(g, [cx + legs[i][0] * r * 0.62 - 6, seatY + 14, cx + legs[i][0] * r * 0.62 + 6, seatY + 14, lx + 6, ly, lx - 6, ly]); g.fill();
    }
    rect(g, cx - r * 0.72, seatY + (by - seatY) * 0.55, r * 1.44, 8, K.shade(col, -0.3));
    // 座面
    ell(g, cx, seatY + 12, r, r * 0.26, K.shade(col, -0.35));
    g.fillStyle = K.rad(g, cx - r * 0.2, seatY - 4, 2, r, [K.shade(col, 0.2), col, K.shade(col, -0.2)]); K.ellipse(g, cx, seatY, r, r * 0.24); g.fill();
    if (q.tex > 0) { K.ellipse(g, cx, seatY, r, r * 0.24); texOver(g, q, TX.teakH, 'overlay', 0.4); }
    if (q.light >= 1) { K.ellipse(g, cx - r * 0.2, seatY - 3, r * 0.5, r * 0.08); g.fillStyle = 'rgba(255,240,220,0.12)'; g.fill(); }
  }
  function drawCabin(g, q) {
    setKey(0.1);
    var R = Room(960, 430, 724, 64, 900), rnd = K.rng(1201);
    // 天花板（窄条，木板向消失点汇聚）
    rect(g, 0, 0, W, 64, '#3a2e24');
    if (q.model >= 1) for (var cb = -10; cb < 20; cb++) { var X = cb * 110, t = -64 / (64 - R.vy); seg(g, X, 64, X + (X - R.vx) * t, 0, 2, 'rgba(20,14,8,0.6)'); }
    // 后墙：上半奶油色油漆的竖板，下半深色清漆护墙板
    g.beginPath(); g.rect(0, 64, W, R.base - 64); texFill(g, q, '#c4b898', TX.grey);
    g.save(); g.globalCompositeOperation = 'multiply'; rect(g, 0, 64, W, R.base - 64, '#e8dcb8'); g.restore();
    if (q.tex > 0) { g.beginPath(); g.rect(0, 64, W, R.base - 64); texOver(g, q, TX.mottle, 'multiply', 0.25); }
    g.beginPath(); g.rect(0, 600, W, R.base - 600); texFill(g, q, '#4a3220', TX.board);
    rect(g, 0, 590, W, 14, '#3a2818'); rect(g, 0, 590, W, 3, hi(0.18)); rect(g, 0, 604, W, 4, lo(0.4));
    g.fillStyle = K.lin(g, 0, 64, 0, R.base, [lo(0.35), lo(0.05), lo(0.25)]); g.fillRect(0, 64, W, R.base - 64);
    // 屋角立柱 + 顶梁
    rect(g, 0, 64, W, 22, '#3a2a1c'); rect(g, 0, 84, W, 4, lo(0.4));
    for (var ps = 0; ps < 2; ps++) { var px = ps ? W - 46 : 0; g.beginPath(); g.rect(px, 64, 46, R.base - 64); texFill(g, q, '#3a2a1c', TX.board); rect(g, ps ? px : px + 40, 64, 6, R.base - 64, lo(0.35)); }
    // 两扇窗（左：望向扇形车库；右：望向路堤上的信号所）
    var WL = sashWindow(g, q, 96, 176, 328, 248, { cols: 2, rows: 2, frame: '#3a2a1c', seed: 11, vo: { seed: 21, hz: 0.5, items: [{ k: 'roundhouse', x: 0.42, s: 0.85 }, { k: 'tree', x: 0.9, s: 0.8 }, { k: 'pit', y: 0.78, y2: 0.62 }], rails: { n: 2, vx: 0.4 } } });
    var WR = sashWindow(g, q, 1536, 176, 328, 248, { cols: 2, rows: 2, frame: '#3a2a1c', seed: 13, vo: { seed: 23, hz: 0.52, items: [{ k: 'embank', x0: 0.15, x1: 0.85, hh: 0.08 }, { k: 'signal', x: 0.55, s: 0.9 }, { k: 'pole', x: 0.2, s: 0.7 }, { k: 'pole', x: 0.88, s: 0.6 }, { k: 'pit', y: 0.66, y2: 0.82 }] } });
    // 墙上：温度计、作业告示、挂历
    if (q.model >= 1) {
      thermometer(g, q, 470, 210, 150, 0.18);
      paperSheet(g, q, 1190, 140, 130, 170, 0.02, function (x0, y0, w0, h0) { rect(g, x0, y0, w0, 26, '#3a6a4a'); textLines(g, x0 + 10, y0 + 40, w0 - 20, 8, 15); rect(g, x0 + 10, y0 + h0 - 26, 40, 14, '#a02020'); });
      paperSheet(g, q, 560, 150, 120, 150, -0.03, function (x0, y0, w0, h0) { rect(g, x0, y0, w0, h0 * 0.42, '#6a7a8a'); txt(g, '12', x0 + 26, y0 + h0 * 0.55, 22, '#a02020', { weight: 'bold', font: 'Arial,sans-serif' }); for (var r0 = 0; r0 < 5; r0++) for (var c0 = 0; c0 < 7; c0++) rect(g, x0 + 8 + c0 * 15, y0 + h0 * 0.64 + r0 * 10, 8, 4, 'rgba(40,40,50,0.55)'); g.strokeStyle = 'rgba(200,30,30,0.8)'; g.lineWidth = 2; K.ellipse(g, x0 + 8 + 6 * 15 + 4, y0 + h0 * 0.64 + 3 * 10 + 2, 8, 6); g.stroke(); });
    }
    // 定时开关（墙上，操纵台上方）
    timerBox(g, q, 966, 362, 150, 112);
    // 后壁的挂钩（空着——曾挂过大衣领子）
    wallHook(g, q, 1420, 304, 1.4);
    // 墙上曲柄挂架（空）：两只托架 + 墙上留下的曲柄形浅色印子
    (function () {
      var mx = 1610, my = 488;
      if (q.light >= 1) {   // 印子：周围是旧灰与油烟，曲柄挂过的地方颜色更浅
        g.save(); g.globalAlpha = 0.5;
        g.beginPath(); g.moveTo(mx + 20, my + 40); g.lineTo(mx + 120, my + 40); g.lineTo(mx + 124, my + 60); g.lineTo(mx + 106, my + 60); g.lineTo(mx + 106, my + 130); g.lineTo(mx + 92, my + 130); g.lineTo(mx + 92, my + 60); g.lineTo(mx + 20, my + 60); g.closePath();
        g.fillStyle = 'rgba(240,232,210,0.55)'; g.fill(); g.restore();
        K.ao(g, mx, my + 20, 150, 130, 30, 0.15);
      }
      for (var k = 0; k < 2; k++) {
        var bx = mx + 30 + k * 70, byy = my + 30;
        rect(g, bx - 9, byy - 22, 18, 44, '#2a2a2e'); rect(g, bx - 9, byy - 22, 18, 3, hi(0.2)); rivet(g, bx, byy - 14, 3); rivet(g, bx, byy + 14, 3);
        g.beginPath(); g.moveTo(bx, byy + 4); g.lineTo(bx, byy + 26); g.quadraticCurveTo(bx + 2, byy + 40, bx + 16, byy + 36); stroke(g, 6, '#1e1e22');
      }
      if (q.model >= 1) { rect(g, mx + 8, my + 92, 130, 26, '#d8d0b0'); txt(g, '手摇曲柄', mx + 73, my + 105, 15, '#3a2a20'); }
    })();
    // 地板
    plankFloor(g, q, R, { pw: 74, seed: 1203, far: '#2e2218', near: '#5a4430' });
    if (q.light >= 1) K.ao(g, 0, R.base - 2, W, 40, 30, 0.5, 't');
    // 橡胶垫（操纵台前）
    var mat = floorQuad(R, 700, 1260, 1.06, 1.45);
    fillP(g, mat, '#2a2a2c'); if (q.model >= 1) { for (var mr = 0; mr < 10; mr++) { var tt = mr / 10; var a1 = R.fp(700, lerp(1.06, 1.45, tt)), a2 = R.fp(1260, lerp(1.06, 1.45, tt)); seg(g, a1[0], a1[1], a2[0], a2[1], 1.5, 'rgba(80,80,84,0.6)'); } }
    // 操纵台 + 控制杆
    var CD = consoleDesk(g, q, R, 560, 556, 800, 756);
    controlLever(g, q, 720, 650);
    // 杯子（热可可，已冷）
    (function () {
      var cx = 1080, cby = 562;
      if (q.light >= 1) K.contact(g, cx, cby, 34, 6, 0.6);
      g.fillStyle = cylGrad(g, cx - 26, 52, '#e8e4d8'); g.beginPath(); g.moveTo(cx - 26, cby - 50); g.lineTo(cx + 26, cby - 50); g.lineTo(cx + 23, cby - 2); g.quadraticCurveTo(cx, cby + 3, cx - 23, cby - 2); g.closePath(); g.fill();
      ell(g, cx, cby - 50, 26, 7, '#d8d4c8'); ell(g, cx, cby - 48, 22, 5.5, '#4a2a18'); if (q.model >= 1) ell(g, cx - 4, cby - 49, 10, 2, '#6a4430');
      g.beginPath(); g.moveTo(cx + 24, cby - 40); g.bezierCurveTo(cx + 46, cby - 42, cx + 46, cby - 14, cx + 23, cby - 14); stroke(g, 6, '#dcd8cc');
      rect(g, cx - 26, cby - 34, 52, 8, '#2a5a8a');
      if (q.model >= 1) seg(g, cx - 22, cby - 44, cx - 20, cby - 24, 3, 'rgba(90,50,30,0.5)');
    })();
    // 操纵台上：手电、记录板、怀表大小的螺丝等
    if (q.model >= 1) {
      fillP(g, [620, 548, 760, 544, 770, 556, 612, 560], '#d8d0b8'); textLines(g, 630, 549, 120, 2, 4, 'rgba(40,40,50,0.4)');
      g.fillStyle = cylGrad(g, 1180, 70, '#3a3a40'); g.save(); g.translate(1210, 548); g.rotate(-0.08); K.rr(g, -40, -9, 80, 18, 6); g.fill(); rect(g, 30, -12, 16, 24, '#8a8a90'); g.restore();
    }
    // 小火炉（未点燃：炉门半开，里面柴火摆好；炉上的水壶冻实）
    var ST = ironStove(g, q, R, 280, 862, 200, 320, { doorOpen: true, wood: true, plate: true, pipe: { wall: true, toY: 452 } });
    kettle(g, q, 268, ST.top - 4, 1.05, { frozen: true });
    // 地上：一根划过的火柴、打开的火柴盒（炉边的铁板上）
    if (q.model >= 1) {
      seg(g, 404, 902, 446, 896, 2.5, '#d8c8a0'); circle(g, 446, 896, 3.5, '#1a1410');
      g.save(); g.translate(150, 874); g.rotate(-0.1);
      rect(g, -26, -8, 52, 16, '#c8a030'); rect(g, -26, -8, 52, 4, '#a02020'); rect(g, -8, -14, 34, 8, '#e8dcc0'); for (var ms = 0; ms < 5; ms++) rect(g, -6 + ms * 6, -16, 3, 10, '#e8d8b0');
      g.restore();
      // 柴篮
      for (var lg = 0; lg < 5; lg++) { var lx = 120 + (lg % 3) * 30, ly = 980 - Math.floor(lg / 3) * 24; g.fillStyle = K.lin(g, 0, ly - 12, 0, ly + 12, ['#8a6a40', '#4a3420']); K.rr(g, lx - 60, ly - 12, 110, 24, 10); g.fill(); ell(g, lx + 50, ly, 7, 11, '#c8a070'); }
    }
    // 凳子
    stool(g, q, 920, 706, 880, 112, { col: '#6a4a30' });
    // 雪从门缝带进来的痕迹（右下角，看不见的门在镜头这一侧）
    // 吊灯（裸灯泡 + 小搪瓷罩）
    var LP = enamelLamp(g, q, 960, 120, 56, { top: 0 });
    // ---- 光照 ----
    var Lm = [
      { x: 960, y: 220, r: 900, ry: 620, c: '#ffd2a0', i: 0.55, fall: 0.3 },
      { x: 260, y: 300, r: 480, ry: 560, c: '#b8c8e6', i: 0.6, fall: 0.35 },
      { x: 1700, y: 300, r: 480, ry: 560, c: '#b8c8e6', i: 0.6, fall: 0.35 },
      { pts: [96, 440, 424, 440, 520, 1080, 0, 1080], c: '#a8b8d8', i: 0.25, fx0: 0, fy0: 440, fx1: 0, fy1: 1080, q: 1 },
      { pts: [1536, 440, 1864, 440, 1920, 1080, 1440, 1080], c: '#a8b8d8', i: 0.25, fx0: 0, fy0: 440, fx1: 0, fy1: 1080, q: 1 },
      { x: 960, y: 800, r: 700, ry: 260, c: '#e0c8a8', i: 0.18, q: 1 }
    ];
    lightMap(g, q, '#4a4e5e', Lm);
    windowGlow(g, q, WL, 0.16); windowGlow(g, q, WR, 0.16);
    shaft(g, q, [110, 200, 410, 200, 560, 1000, 120, 1000], '#d0dcf4', 0.05, 0, 200, 0, 1000);
    shaft(g, q, [1550, 200, 1850, 200, 1820, 1000, 1400, 1000], '#d0dcf4', 0.05, 0, 200, 0, 1000);
    lampGlow(g, q, LP, 0.32);
    // 冷空气中的呼气（不画）；浮尘
    dust(g, q, 1205, 40, 600, 160, 760, 560, '#e6ecf8', 0.28);
    finish(g, q, { vig: 0.5 });
    void rnd; void CD;
  }
  DM.HDBG.def('cabin', {
    draw: function (g, q) { drawCabin(g, q); },
    lights: [LT(960, 150, 240, '#ffd2a0', 0.45, 0.03, 'lamp'), LT(260, 300, 200, '#c0cce8', 0.4, 0, 'window'), LT(1700, 300, 200, '#c0cce8', 0.4, 0, 'window')],
    key: { x: 0.1, color: '#dfe4ee', amb: '#2c3040', rim: 0.5 },
    outdoor: false
  });

  /* ================================================================
   * 扇形车库 roundhouse —— 1 号车位的蒸汽机车 K12-7 与煤水车（油布）
   * 镜头站在空着的 2 号车位，隔着检修坑侧看机车；后面是一排车库大门（上部玻璃气窗透进雪光）
   * ================================================================ */
  var RAIL = 836;
  function spokedWheel(g, q, cx, cy, r, o) {
    o = o || {};
    var col = '#1c1d22', n = o.spokes || M(q, 8, 12, 14);
    if (q.light >= 1) K.contact(g, cx, RAIL + 2, r * 0.7, 6, 0.6);
    // 轮缘（白色描边的轮箍，日本铁路的习惯）
    circle(g, cx, cy, r, '#101014');
    g.beginPath(); g.arc(cx, cy, r, 0, TAU); g.arc(cx, cy, r * 0.86, 0, TAU, true); g.fillStyle = K.lin(g, 0, cy - r, 0, cy + r, ['#5a5c62', '#2a2a30', '#15151a']); g.fill();
    g.beginPath(); g.arc(cx, cy, r * 0.97, 0, TAU); stroke(g, r * 0.035, 'rgba(226,226,220,0.75)');
    g.beginPath(); g.arc(cx, cy, r * 0.84, 0, TAU); stroke(g, r * 0.04, '#26272c');
    // 辐条
    for (var i = 0; i < n; i++) {
      var a = i / n * TAU + (o.rot || 0), ca = Math.cos(a), sa = Math.sin(a);
      g.beginPath(); g.moveTo(cx + ca * r * 0.2 - sa * r * 0.05, cy + sa * r * 0.2 + ca * r * 0.05); g.lineTo(cx + ca * r * 0.84 - sa * r * 0.03, cy + sa * r * 0.84 + ca * r * 0.03);
      g.lineTo(cx + ca * r * 0.84 + sa * r * 0.03, cy + sa * r * 0.84 - ca * r * 0.03); g.lineTo(cx + ca * r * 0.2 + sa * r * 0.05, cy + sa * r * 0.2 - ca * r * 0.05); g.closePath();
      g.fillStyle = sa < -0.2 ? '#34353c' : col; g.fill();
    }
    // 平衡块（月牙形）
    if (o.cw) {
      var ca0 = o.cw;
      g.beginPath(); g.arc(cx, cy, r * 0.82, ca0 - 0.9, ca0 + 0.9); g.arc(cx, cy, r * 0.42, ca0 + 0.6, ca0 - 0.6, true); g.closePath(); g.fillStyle = '#1e1f24'; g.fill();
      if (q.light >= 1) { g.beginPath(); g.arc(cx, cy, r * 0.8, ca0 - 0.8, ca0 - 0.3); stroke(g, 2, 'rgba(180,190,210,0.25)'); }
    }
    // 轮毂
    circle(g, cx, cy, r * 0.22, '#26272d'); circle(g, cx, cy, r * 0.12, '#3a3b42'); if (q.light >= 1) circle(g, cx - r * 0.05, cy - r * 0.05, r * 0.04, 'rgba(255,255,255,0.35)');
    if (q.light >= 1) { g.beginPath(); g.arc(cx, cy, r * 0.97, PI * 1.1, PI * 1.6); stroke(g, 2, 'rgba(200,214,236,0.4)'); }
  }
  function k12(g, q) {
    var bk = '#24262c', rnd = K.rng(1301);
    // ---- 车架下的暗部、制动缸、扫石器 ----
    fillP(g, [330, 626, 1215, 626, 1215, 720, 330, 720], '#0c0c0e');
    // 动轮与从轮
    spokedWheel(g, q, 420, RAIL - 50, 50, { spokes: M(q, 6, 8, 10) });
    var drv = [600, 810, 1020], pinA = 0.75;
    for (var d = 0; d < 3; d++) spokedWheel(g, q, drv[d], RAIL - 96, 96, { cw: -PI / 2 - pinA + PI });
    spokedWheel(g, q, 1150, RAIL - 54, 54, { spokes: M(q, 6, 8, 10) });
    // 闸瓦
    if (q.model >= 1) for (var bs = 0; bs < 3; bs++) { var bx = drv[bs] + 100; fillP(g, [bx - 6, RAIL - 150, bx + 6, RAIL - 150, bx + 10, RAIL - 50, bx - 2, RAIL - 50], '#141418'); }
    // 曲柄销 + 连杆（所有动轮同相位）
    var pins = [];
    for (var p2 = 0; p2 < 3; p2++) pins.push([drv[p2] + Math.cos(pinA) * 48, RAIL - 96 + Math.sin(pinA) * 48]);
    var cross = [560, 680];
    // 滑板（导框）
    rect(g, 470, 668, 150, 10, '#3a3c42'); rect(g, 470, 690, 150, 8, '#2a2c32'); if (q.light >= 1) rect(g, 470, 668, 150, 2, 'rgba(220,226,236,0.35)');
    rect(g, cross[0] - 18, cross[1] - 14, 36, 28, '#46484e');
    // 主连杆（十字头 → 中间动轮）
    g.save(); g.lineCap = 'round';
    seg(g, cross[0], cross[1], pins[1][0], pins[1][1], 16, '#5a5d64'); seg(g, cross[0], cross[1] - 4, pins[1][0], pins[1][1] - 4, 4, 'rgba(230,236,245,0.35)');
    // 联动杆
    seg(g, pins[0][0], pins[0][1], pins[2][0], pins[2][1], 14, '#62656c'); seg(g, pins[0][0], pins[0][1] - 4, pins[2][0], pins[2][1] - 4, 3.5, 'rgba(230,236,245,0.4)');
    g.restore();
    for (var pp = 0; pp < 3; pp++) { circle(g, pins[pp][0], pins[pp][1], 11, '#7a7c84'); circle(g, pins[pp][0], pins[pp][1], 5, '#2a2a30'); }
    // 瓦尔沙特式阀动装置（简化：偏心杆、扇形块、半径杆）
    if (q.model >= 1) {
      var ec = [pins[1][0] + 18, pins[1][1] - 26];
      seg(g, ec[0], ec[1], 700, 640, 7, '#4a4c52'); seg(g, ec[0], ec[1], pins[1][0], pins[1][1], 6, '#4a4c52');
      g.beginPath(); g.arc(700, 620, 22, PI * 0.35, PI * 0.65); stroke(g, 8, '#3a3c42');
      seg(g, 700, 640, 500, 636, 6, '#55575e'); seg(g, 500, 636, cross[0], cross[1] - 10, 5, '#55575e');
    }
    // 汽缸 + 汽室
    g.fillStyle = vcylGrad(g, 620, 90, '#2a2c32'); K.rr(g, 444, 620, 128, 90, 12); g.fill();
    rect(g, 444, 604, 128, 18, '#1e2026'); rect(g, 440, 620, 10, 90, '#3a3c42'); rect(g, 566, 620, 10, 90, '#3a3c42');
    if (q.model >= 1) for (var cb = 0; cb < 6; cb++) { rivet(g, 444 + 4, 630 + cb * 14, 2.4); rivet(g, 572, 630 + cb * 14, 2.4); }
    if (q.light >= 1) { rect(g, 452, 624, 112, 3, 'rgba(210,222,240,0.3)'); }
    // ---- 前梁、自动连结器、排障器 ----
    g.fillStyle = K.lin(g, 0, 612, 0, 690, ['#b23a2a', '#7a2018']); g.fillRect(314, 612, 30, 78);
    if (q.model >= 1) { rect(g, 314, 612, 30, 3, 'rgba(255,220,200,0.35)'); for (var rb = 0; rb < 3; rb++) rivet(g, 329, 624 + rb * 24, 3); }
    rect(g, 290, 640, 26, 26, '#2a2a30'); rect(g, 280, 636, 14, 34, '#3a3a42');
    fillP(g, [316, 690, 344, 690, 372, RAIL - 6, 300, RAIL - 6], '#1a1a1e');
    if (q.model >= 1) for (var pl = 0; pl < 4; pl++) seg(g, 318 + pl * 7, 694, 304 + pl * 18, RAIL - 8, 3, '#2e2e34');
    // ---- 走行板（白线） ----
    rect(g, 330, 612, 890, 16, '#1e2026'); rect(g, 330, 624, 890, 4, 'rgba(232,232,226,0.8)');
    if (q.light >= 1) rect(g, 330, 612, 890, 2, 'rgba(210,222,240,0.35)');
    // ---- 锅炉 ----
    g.fillStyle = vcylGrad(g, 380, 226, bk); g.fillRect(470, 380, 460, 226);
    if (q.tex > 0) { g.beginPath(); g.rect(470, 380, 460, 226); texOver(g, q, TX.iron, 'overlay', 0.35); }
    if (q.light >= 1) glowOn(g, function () {
      g.fillStyle = K.lin(g, 0, 384, 0, 440, ['rgba(170,186,214,0)', 'rgba(170,186,214,0.22)', 'rgba(170,186,214,0)']); g.fillRect(470, 384, 460, 56);
      g.fillStyle = K.lin(g, 470, 0, 760, 0, ['rgba(255,190,120,0.16)', 'rgba(255,190,120,0)']); g.fillRect(470, 440, 300, 140);
    });
    // 锅炉箍带
    for (var bb = 0; bb < 4; bb++) { var bx2 = 540 + bb * 110; g.fillStyle = vcylGrad(g, 378, 230, '#3a3c44'); g.fillRect(bx2, 378, 8, 228); }
    // 扶手杆 + 支柱
    seg(g, 380, 452, 922, 452, 4, '#8a8c92'); if (q.model >= 1) for (var hs = 0; hs < 6; hs++) seg(g, 420 + hs * 100, 452, 420 + hs * 100, 462, 3, '#5a5c62');
    // 沿锅炉的管路
    if (q.model >= 1) { seg(g, 500, 560, 920, 560, 6, '#3a3c42'); seg(g, 500, 574, 900, 574, 4, '#4a4c52'); seg(g, 700, 586, 920, 586, 7, '#2e3036'); }
    // 烟室（略粗）
    g.fillStyle = vcylGrad(g, 366, 248, '#1e2026'); g.fillRect(342, 366, 140, 248);
    g.fillStyle = K.lin(g, 340, 0, 362, 0, ['#0c0c0e', '#3a3c44', '#1a1a1e']); g.fillRect(338, 372, 22, 236);  // 烟室门的侧缘
    if (q.model >= 1) for (var sr = 0; sr < 9; sr++) rivet(g, 478, 384 + sr * 26, 2.6);
    // 烟囱（顶上喇叭口）
    g.fillStyle = cylGrad(g, 384, 56, bk); g.fillRect(384, 282, 56, 92);
    g.fillStyle = cylGrad(g, 374, 76, '#2a2c32'); K.rr(g, 374, 268, 76, 20, 4); g.fill();
    ell(g, 412, 268, 38, 5, '#0a0a0c');
    // 前照灯（烟室顶前端）
    g.fillStyle = cylGrad(g, 340, 50, '#2a2c32'); K.rr(g, 340, 330, 50, 40, 6); g.fill();
    ell(g, 340, 350, 8, 18, '#c8ccd0'); if (q.light >= 1) ell(g, 339, 346, 4, 8, 'rgba(255,255,255,0.6)');
    // 汽包、砂箱
    g.fillStyle = cylGrad(g, 596, 96, bk); g.beginPath(); g.moveTo(596, 392); g.lineTo(600, 352); g.quadraticCurveTo(644, 318, 688, 352); g.lineTo(692, 392); g.closePath(); g.fill();
    g.fillStyle = cylGrad(g, 760, 80, bk); g.beginPath(); g.moveTo(760, 392); g.lineTo(764, 360); g.quadraticCurveTo(800, 330, 836, 360); g.lineTo(840, 392); g.closePath(); g.fill();
    // 安全阀、汽笛
    rect(g, 880, 360, 14, 24, '#6a5a3a'); rect(g, 900, 364, 12, 20, '#6a5a3a');
    g.fillStyle = brassGrad(g, 868, 0, 884, 0); g.fillRect(868, 324, 14, 40); ell(g, 875, 324, 9, 4, '#c8a860');
    // 砂管
    if (q.model >= 1) { seg(g, 790, 392, 760, 626, 4, '#3a3c42'); seg(g, 812, 392, 860, 626, 4, '#3a3c42'); }
    // 发电机（小涡轮）
    if (q.model >= 1) { g.fillStyle = cylGrad(g, 720, 40, '#2a2c32'); g.fillRect(720, 354, 40, 30); }
    // ---- 驾驶室 ----
    var cx0 = 920, cx1 = 1206, cy0 = 292;
    g.fillStyle = K.lin(g, cx0, 0, cx1, 0, ['#26282e', '#2e3036', '#1c1e22']); g.fillRect(cx0, cy0, cx1 - cx0, 320);
    if (q.tex > 0) { g.beginPath(); g.rect(cx0, cy0, cx1 - cx0, 320); texOver(g, q, TX.iron, 'overlay', 0.3); }
    // 屋顶（弧形，伸出）
    g.beginPath(); g.moveTo(cx0 - 18, cy0 + 4); g.quadraticCurveTo((cx0 + cx1) / 2, cy0 - 28, cx1 + 20, cy0 + 4); g.lineTo(cx1 + 20, cy0 + 14); g.lineTo(cx0 - 18, cy0 + 14); g.closePath();
    g.fillStyle = K.lin(g, 0, cy0 - 26, 0, cy0 + 14, ['#4a4c54', '#1a1a1e']); g.fill();
    if (q.light >= 1) { g.beginPath(); g.moveTo(cx0 - 18, cy0 + 4); g.quadraticCurveTo((cx0 + cx1) / 2, cy0 - 28, cx1 + 20, cy0 + 4); stroke(g, 2.5, 'rgba(210,224,244,0.6)'); }
    // 侧窗（两扇推拉）
    for (var cw = 0; cw < 2; cw++) {
      var wx = 952 + cw * 92, wy = 326;
      rect(g, wx - 6, wy - 6, 84, 106, '#141418');
      g.fillStyle = K.lin(g, wx, wy, wx + 72, wy + 94, ['#5a6474', '#2a3038', '#3a4452']); g.fillRect(wx, wy, 72, 94);
      if (q.light >= 1) { g.save(); g.globalCompositeOperation = 'lighter'; fillP(g, [wx + 10, wy, wx + 30, wy, wx + 8, wy + 94, wx - 6, wy + 94], 'rgba(200,214,236,0.12)'); g.restore(); }
      rect(g, wx + 34, wy, 4, 94, '#141418');
    }
    // 出入口（后部开口 + 扶手）
    rect(g, 1150, 420, 50, 192, '#08080a'); rect(g, 1150, 420, 50, 8, '#1a1a1e');
    seg(g, 1144, 430, 1144, 640, 4, '#8a8c92'); seg(g, 1204, 430, 1204, 640, 4, '#8a8c92');
    // 车号牌（黄铜字、黑底）
    var np = [972, 452, 150, 40];
    g.fillStyle = brassGrad(g, np[0], np[1], np[0], np[1] + np[3]); K.rr(g, np[0] - 4, np[1] - 4, np[2] + 8, np[3] + 8, 5); g.fill();
    rect(g, np[0], np[1], np[2], np[3], '#141416');
    txt(g, 'K12 7', np[0] + np[2] / 2, np[1] + np[3] / 2 + 1, 30, '#e8cc80', { weight: 'bold', font: '"Arial Black",Arial,sans-serif' });
    // 驾驶室下的踏板与侧板
    rect(g, cx0, 600, cx1 - cx0, 14, '#1a1a1e');
    rect(g, 1150, 640, 46, 8, '#3a3a40'); rect(g, 1150, 690, 46, 8, '#3a3a40');
    // 前窗边的遮阳罩、司机侧镜
    if (q.model >= 1) { fillP(g, [952, 320, 1032, 320, 1040, 310, 944, 310], '#141418'); }
    // ---- 高光：雪光从后上方打来的轮廓光 ----
    if (q.light >= 1) {
      glowOn(g, function () {
        g.fillStyle = K.lin(g, 0, 380, 0, 410, ['rgba(190,206,236,0.35)', 'rgba(190,206,236,0)']); g.fillRect(470, 380, 460, 30);
        g.fillStyle = K.lin(g, 0, 366, 0, 396, ['rgba(190,206,236,0.3)', 'rgba(190,206,236,0)']); g.fillRect(342, 366, 140, 30);
        seg(g, 384, 283, 384, 370, 2, 'rgba(200,214,240,0.3)');
        g.fillStyle = 'rgba(190,206,236,0.22)'; g.beginPath(); g.moveTo(600, 352); g.quadraticCurveTo(644, 318, 688, 352); g.lineTo(684, 360); g.quadraticCurveTo(644, 330, 604, 360); g.closePath(); g.fill();
      });
    }
    // ---- 驾驶室与煤水车之间：牵引杆、渡板 ----
    rect(g, 1206, 620, 130, 14, '#1a1a1e'); rect(g, 1206, 632, 130, 18, '#101012');
    fillP(g, [1206, 610, 1330, 610, 1330, 620, 1206, 620], '#3a3a40');
    void rnd;
  }
  // 煤水车（上面的煤堆盖着油布，绳子捆着）
  function tender(g, q) {
    var x0 = 1324, x1 = 1836, y0 = 520, y1 = 766, col = '#25272d';
    // 转向架与车轮
    var wh = [1404, 1504, 1656, 1756];
    for (var w2 = 0; w2 < 4; w2++) spokedWheel(g, q, wh[w2], RAIL - 46, 46, { spokes: M(q, 0, 8, 10) });
    for (var bg = 0; bg < 2; bg++) {
      var bx = 1380 + bg * 252;
      fillP(g, [bx, 760, bx + 150, 760, bx + 160, 800, bx + 130, 816, bx + 20, 816, bx - 10, 800], '#18181c');
      rect(g, bx + 60, 770, 30, 40, '#2a2a30'); if (q.model >= 1) { for (var sp = 0; sp < 3; sp++) ell(g, bx + 75, 784 + sp * 8, 14, 3.5, '#3a3a42'); }
    }
    rect(g, x0, y1, x1 - x0, 18, '#141418');
    // 水柜车身
    g.fillStyle = K.lin(g, 0, y0, 0, y1, ['#2e3036', '#23252a', '#16171b']); g.fillRect(x0, y0, x1 - x0, y1 - y0);
    if (q.tex > 0) { g.beginPath(); g.rect(x0, y0, x1 - x0, y1 - y0); texOver(g, q, TX.iron, 'overlay', 0.35); }
    rect(g, x0, y0, x1 - x0, 10, '#34363c'); if (q.light >= 1) rect(g, x0, y0, x1 - x0, 2, 'rgba(200,214,236,0.4)');
    rect(g, x0, y1 - 26, x1 - x0, 4, 'rgba(232,232,226,0.7)');
    if (q.model >= 1) { for (var rv = 0; rv < 24; rv++) { rivet(g, x0 + 12 + rv * 21, y0 + 18, 2.4); rivet(g, x0 + 12 + rv * 21, y1 - 36, 2.4); } }
    // 车尾梯子、后标志灯
    for (var lr = 0; lr < 6; lr++) seg(g, x1 - 30, y0 + 30 + lr * 36, x1 - 6, y0 + 30 + lr * 36, 4, '#5a5c62');
    seg(g, x1 - 30, y0 + 20, x1 - 30, y1 - 10, 4, '#5a5c62'); seg(g, x1 - 6, y0 + 20, x1 - 6, y1 - 10, 4, '#5a5c62');
    // 车身侧面的小字（模板喷涂）
    if (q.model >= 1) { txt(g, '雾笛机关区', x0 + 130, y1 - 60, 20, 'rgba(226,226,218,0.7)'); txt(g, 'K12 7', x1 - 120, y1 - 60, 22, 'rgba(226,226,218,0.7)', { font: 'Arial,sans-serif', weight: 'bold' }); }
    // 前端：工具箱与水口
    rect(g, x0, y0 - 40, 70, 40, '#1e2024'); rect(g, x0, y0 - 40, 70, 3, 'rgba(200,214,236,0.3)');
    // ---- 油布（盖住煤堆，四周垂下） ----
    var tp = [x0 + 20, y0 + 54, x0 + 30, y0 - 50, x0 + 120, y0 - 112, x0 + 260, y0 - 140, x0 + 400, y0 - 120, x1 - 40, y0 - 70, x1 - 20, y0 + 40, x1 - 30, y0 + 92];
    g.beginPath(); g.moveTo(tp[0], tp[1]);
    g.bezierCurveTo(x0 + 10, y0 + 10, x0 + 14, y0 - 30, tp[2], tp[3]);
    g.bezierCurveTo(x0 + 60, y0 - 100, x0 + 90, y0 - 110, tp[4], tp[5]);
    g.bezierCurveTo(x0 + 180, y0 - 136, x0 + 220, y0 - 146, tp[6], tp[7]);
    g.bezierCurveTo(x0 + 320, y0 - 138, x0 + 360, y0 - 126, tp[8], tp[9]);
    g.bezierCurveTo(x0 + 450, y0 - 110, x1 - 60, y0 - 90, tp[10], tp[11]);
    g.bezierCurveTo(x1 - 20, y0 - 40, x1 - 14, y0, tp[12], tp[13]);
    g.lineTo(x1 - 26, y0 + 70); g.quadraticCurveTo(x1 - 80, y0 + 96, x1 - 130, y0 + 74); g.quadraticCurveTo(x1 - 200, y0 + 100, x1 - 270, y0 + 70);
    g.quadraticCurveTo(x0 + 190, y0 + 96, x0 + 130, y0 + 66); g.quadraticCurveTo(x0 + 70, y0 + 90, tp[0], tp[1]); g.closePath();
    texFill(g, q, '#34362c', TX.tarp);
    g.save(); g.clip();
    g.fillStyle = K.lin(g, 0, y0 - 140, 0, y0 + 96, ['rgba(200,214,236,0.18)', 'rgba(0,0,0,0)', 'rgba(0,0,0,0.45)']); g.fillRect(x0, y0 - 150, x1 - x0, 260);
    // 褶皱：从煤堆顶部向下放射的宽褶
    if (q.model >= 1) {
      var fr = K.rng(1311), nf = M(q, 0, 7, 11);
      for (var f = 0; f < nf; f++) {
        var u = (f + 0.5) / nf, fx = lerp(x0 + 40, x1 - 40, u), fy = y0 - 130 + Math.abs(u - 0.4) * 120, ex = fx + (u - 0.45) * 160 + fr.range(-20, 20), ey = y0 + 86;
        g.beginPath(); g.moveTo(fx, fy); g.quadraticCurveTo(lerp(fx, ex, 0.5) + fr.range(-30, 30), lerp(fy, ey, 0.5), ex, ey);
        stroke(g, 16 + fr() * 14, 'rgba(0,0,0,0.2)');
        g.beginPath(); g.moveTo(fx + 10, fy + 6); g.quadraticCurveTo(lerp(fx, ex, 0.5) + 14, lerp(fy, ey, 0.5), ex + 12, ey); stroke(g, 5, 'rgba(190,200,214,0.07)');
      }
      // 垂边的折边
      g.beginPath(); g.moveTo(x0 + 20, y0 + 50); g.quadraticCurveTo(x0 + 70, y0 + 84, x0 + 130, y0 + 62); g.quadraticCurveTo(x0 + 190, y0 + 92, x1 - 270, y0 + 66); g.quadraticCurveTo(x1 - 200, y0 + 96, x1 - 130, y0 + 70); g.quadraticCurveTo(x1 - 80, y0 + 92, x1 - 26, y0 + 66);
      stroke(g, 6, 'rgba(0,0,0,0.3)');
    }
    g.restore();
    // 捆绳
    for (var rp = 0; rp < 3; rp++) { var rx = x0 + 110 + rp * 160; g.beginPath(); g.moveTo(rx - 10, y0 + 80); g.quadraticCurveTo(rx + 10, y0 - 60 - (rp === 1 ? 50 : 20), rx + 30, y0 - 120 + rp * 10); stroke(g, 4, '#8a7a58'); }
    seg(g, x0 + 30, y0 + 60, x1 - 30, y0 + 66, 4, '#8a7a58');
    // 油布后角稍微掀起：露出里面一角的黑暗
    fillP(g, [x1 - 30, y0 + 40, x1 - 6, y0 + 10, x1 - 4, y0 + 64, x1 - 26, y0 + 92], '#0a0a0c');
    fillP(g, [x1 - 30, y0 + 40, x1 - 6, y0 + 10, x1 + 4, y0 + 26, x1 - 18, y0 + 50], '#45473a');
    // 油布上的灰与少量落雪
    if (q.light >= 1) { g.save(); g.globalCompositeOperation = 'lighter'; g.beginPath(); g.moveTo(x0 + 40, y0 - 40); g.bezierCurveTo(x0 + 80, y0 - 100, x0 + 200, y0 - 150, x0 + 300, y0 - 138); g.bezierCurveTo(x0 + 400, y0 - 128, x1 - 60, y0 - 92, x1 - 36, y0 - 60); stroke(g, 6, 'rgba(190,206,236,0.16)'); g.restore(); }
  }
  function drawRoundhouse(g, q) {
    setKey(-0.2);
    var R = Room(960, 470, 640, 0, 1600), rnd = K.rng(1321);
    // ---- 屋顶（桁架）----
    rect(g, 0, 0, W, 90, '#1a1612');
    if (q.model >= 1) {
      for (var tr = 0; tr < 6; tr++) { var tx = -60 + tr * 380; fillP(g, [tx, 0, tx + 30, 0, tx + 200, 80, tx + 170, 80], '#2a2018'); fillP(g, [tx + 380, 0, tx + 350, 0, tx + 180, 80, tx + 210, 80], '#2a2018'); }
      rect(g, 0, 70, W, 16, '#2e241a');
    }
    // ---- 后墙：一排车库大门（2～6 号车位），砖柱分隔 ----
    var piers = [-40, 340, 720, 1100, 1480, 1860], top = 86, base = R.base;
    g.beginPath(); g.rect(0, top, W, base - top); texFill(g, q, '#6a3a2c', TX.brick);
    g.fillStyle = K.lin(g, 0, top, 0, base, [lo(0.4), lo(0.1), lo(0.3)]); g.fillRect(0, top, W, base - top);
    var TR = [];
    for (var pi = 0; pi < piers.length - 1; pi++) {
      var dx0 = piers[pi] + 50, dx1 = piers[pi + 1] - 10, dw = dx1 - dx0;
      // 门洞上部的玻璃气窗
      var ty0 = 96, ty1 = 236;
      rect(g, dx0 - 6, ty0 - 6, dw + 12, ty1 - ty0 + 12, '#1c140e');
      yardView(g, q, dx0, ty0, dw, ty1 - ty0, { seed: 1331 + pi, hz: 0.78, hills: false, sky: ['#9aa4b4', '#b8c0cc', '#d0d4dc'], snowFall: false });
      var cols = 6, rows = 3;
      for (var c = 1; c < cols; c++) rect(g, dx0 + dw * c / cols - 3, ty0, 6, ty1 - ty0, '#2a2016');
      for (var r = 1; r < rows; r++) rect(g, dx0, ty0 + (ty1 - ty0) * r / rows - 3, dw, 6, '#2a2016');
      g.strokeStyle = '#2a2016'; g.lineWidth = 8; g.strokeRect(dx0, ty0, dw, ty1 - ty0);
      if (q.model >= 1) { var br = K.rng(1341 + pi); for (var bp = 0; bp < 2; bp++) { var bxp = dx0 + Math.floor(br() * cols) * dw / cols, byp = ty0 + Math.floor(br() * rows) * (ty1 - ty0) / rows; rect(g, bxp + 4, byp + 4, dw / cols - 8, (ty1 - ty0) / rows - 8, 'rgba(40,36,34,0.85)'); } }  // 用木板钉死的破玻璃
      TR.push([dx0, ty0, dw, ty1 - ty0]);
      // 门扇（两扇木门，竖板 + 斜撑）
      var dy0 = ty1 + 8;
      for (var lf = 0; lf < 2; lf++) {
        var lx = dx0 + lf * dw / 2, lw = dw / 2 - 2;
        g.beginPath(); g.rect(lx, dy0, lw, base - dy0); texFill(g, q, '#4a3626', TX.board);
        g.save(); g.globalCompositeOperation = 'multiply'; rect(g, lx, dy0, lw, base - dy0, '#7a8a7a'); g.restore();
        rect(g, lx, dy0 + 30, lw, 14, lo(0.3)); rect(g, lx, base - 60, lw, 14, lo(0.3));
        g.beginPath(); g.moveTo(lf ? lx + lw : lx, dy0 + 44); g.lineTo(lf ? lx : lx + lw, base - 60); stroke(g, 12, lo(0.25));
      }
      rect(g, dx0 + dw / 2 - 2, dy0, 4, base - dy0, '#0e0a08');
      // 门下漏进来的雪光与积雪
      rect(g, dx0, base - 5, dw, 5, 'rgba(220,228,244,0.8)');
      if (q.model >= 1) { g.beginPath(); g.moveTo(dx0, base); g.quadraticCurveTo(dx0 + dw * 0.4, base - 16, dx0 + dw, base); g.closePath(); g.fillStyle = '#dfe5ee'; g.fill(); }
    }
    for (var pj = 0; pj < piers.length; pj++) {
      var px = piers[pj];
      g.beginPath(); g.rect(px - 10, top, 60, base - top); texFill(g, q, '#7a4434', TX.brick);
      g.fillStyle = K.lin(g, px - 10, 0, px + 50, 0, [lo(0.1), hi(0.06), lo(0.35)]); g.fillRect(px - 10, top, 60, base - top);
    }
    // 4 号门上的编号牌
    if (q.model >= 1) for (var nn = 0; nn < 5; nn++) { var nx = piers[nn] + 50 + (piers[nn + 1] - piers[nn] - 60) / 2; circle(g, nx, 262, 18, '#e0dccc'); txt(g, String(nn + 2), nx, 263, 22, '#2a2a2a', { weight: 'bold', font: 'Arial,sans-serif' }); }
    // ---- 排烟罩（悬在 1 号车位机车烟囱上方）----
    g.fillStyle = K.lin(g, 330, 0, 494, 0, ['#0e0c0a', '#2a2622', '#16120e']); K.poly(g, [330, 238, 494, 238, 444, 120, 380, 120]); g.fill();
    fillP(g, [330, 238, 494, 238, 488, 246, 336, 246], '#0e0c0a');
    g.fillStyle = cylGrad(g, 384, 56, '#1e1a16'); g.fillRect(384, 0, 56, 122);
    if (q.light >= 1) seg(g, 382, 122, 332, 238, 2, 'rgba(200,214,236,0.25)');
    // ---- 地面 ----
    slabFloor(g, q, R, { far: '#2e2c2a', near: '#5a5652', t: TX.concrete });
    if (q.light >= 1) K.ao(g, 0, base - 2, W, 40, 34, 0.55, 't');
    // 油渍与煤渣
    if (q.model >= 1) for (var os = 0; os < 10; os++) { var ox = rnd() * W, oy = lerp(660, 1060, rnd()); ell(g, ox, oy, 30 + rnd() * 90, 5 + rnd() * 10, 'rgba(10,8,6,' + (0.2 + rnd() * 0.25) + ')'); }
    // 1 号车位的钢轨（侧看）+ 枕木端
    rect(g, 0, RAIL - 2, W, 14, '#3a3a3e'); rect(g, 0, RAIL - 2, W, 3, 'rgba(220,226,236,0.55)'); rect(g, 0, RAIL + 12, W, 6, '#18181a');
    if (q.model >= 1) for (var sl = 0; sl < 26; sl++) rect(g, sl * 78 - 10, RAIL + 18, 54, 12, '#2a2018');
    // ---- 工作台（左，挂着一盏亮着的吊灯）----
    (function () {
      var bx = 40, bw = 280, bt = 680, bb = 836;
      if (q.light >= 1) K.contact(g, bx + bw / 2, bb, bw * 0.6, 12, 0.6);
      box(g, q, R, bx, bt, bw, 22, 0.94, { col: '#5a4028', t: TX.boardH, frontLo: 0.3 });
      for (var lg = 0; lg < 2; lg++) { var lx = lg ? bx + bw - 26 : bx + 8; rect(g, lx, bt + 22, 18, bb - bt - 22, '#3a2818'); }
      rect(g, bx + 8, bt + 104, bw - 16, 10, '#3a2818');
      // 台下：木箱、铁桶
      box(g, q, R, bx + 30, bt + 114 - 50, 110, 50, 0.95, { col: '#6a5034', t: TX.boardH });
      g.fillStyle = cylGrad(g, bx + 170, 70, '#4a5a4a'); g.fillRect(bx + 170, bt + 52, 70, bb - bt - 54); ell(g, bx + 205, bt + 52, 35, 6, '#5a6a5a');
      // 台钳
      rect(g, bx + bw - 70, bt - 34, 50, 34, '#3a4a5a'); rect(g, bx + bw - 86, bt - 44, 20, 44, '#4a5a6a'); seg(g, bx + bw - 96, bt - 22, bx + bw - 60, bt - 22, 4, '#8a8a92');
      // 油壶（长嘴）、扳手、抹布、手提灯
      g.fillStyle = cylGrad(g, bx + 30, 44, '#8a6a3a'); g.beginPath(); g.moveTo(bx + 30, bt); g.lineTo(bx + 74, bt); g.lineTo(bx + 70, bt - 36); g.lineTo(bx + 34, bt - 36); g.closePath(); g.fill();
      seg(g, bx + 70, bt - 30, bx + 120, bt - 70, 4, '#7a5a2a');
      seg(g, bx + 100, bt - 4, bx + 170, bt - 10, 6, '#6a6c72'); circle(g, bx + 170, bt - 10, 8, '#6a6c72');
      g.fillStyle = '#9a8a6a'; g.beginPath(); g.moveTo(bx + 130, bt); g.quadraticCurveTo(bx + 150, bt - 18, bx + 180, bt - 6); g.quadraticCurveTo(bx + 200, bt, bx + 196, bt); g.closePath(); g.fill();
      railLantern(g, q, bx + 230, bt - 96, 1.1, { col: '#3a3a3a', glass: '#c8ccbc' });
      // 墙上的工具板
      box(g, q, R, bx, 470, 260, 140, 0.98, { col: '#6a5a3a', t: TX.boardH });
      var tools = [[bx + 30, 490, 70, 'w'], [bx + 70, 486, 90, 'h'], [bx + 120, 490, 80, 'w'], [bx + 170, 484, 100, 's'], [bx + 220, 490, 70, 'w']];
      for (var ti = 0; ti < tools.length; ti++) {
        var t = tools[ti]; circle(g, t[0], t[1] - 6, 3, '#1a1a1a');
        if (t[3] === 'w') { seg(g, t[0], t[1], t[0], t[1] + t[2], 7, '#7a7c84'); circle(g, t[0], t[1] + t[2], 9, '#7a7c84'); circle(g, t[0], t[1] + t[2], 4, '#5a4a30'); }
        else if (t[3] === 'h') { seg(g, t[0], t[1], t[0], t[1] + t[2], 6, '#8a6a40'); rect(g, t[0] - 16, t[1] - 4, 32, 14, '#3a3a40'); }
        else { seg(g, t[0], t[1], t[0], t[1] + t[2] * 0.6, 6, '#8a6a40'); fillP(g, [t[0] - 14, t[1] + t[2] * 0.6, t[0] + 14, t[1] + t[2] * 0.6, t[0] + 10, t[1] + t[2], t[0] - 10, t[1] + t[2]], '#5a5c62'); }
      }
    })();
    // ---- 机车与煤水车 ----
    tender(g, q);
    k12(g, q);
    // ---- 前景：2 号车位的检修坑 ----
    (function () {
      var x0 = 380, x1 = 1540, ef = 864, nf = 994, pb = 956;
      // 远侧坑壁（混凝土竖面）+ 坑底
      fillP(g, [x0, ef, x1, ef, x1, pb, x0, pb], '#4a4846'); K.poly(g, [x0, ef, x1, ef, x1, pb, x0, pb]); texFill(g, q, '#4a4846', TX.concrete, 0, 0, 1, 1, 0.7);
      g.fillStyle = K.lin(g, 0, ef, 0, pb, [hi(0.04), lo(0.55)]); g.fillRect(x0, ef, x1 - x0, pb - ef);
      fillP(g, [x0, pb, x1, pb, x1 + 10, nf, x0 - 10, nf], '#141312');
      if (q.light >= 1) { ell(g, 820, 976, 220, 10, 'rgba(60,70,90,0.5)'); ell(g, 820, 974, 120, 4, 'rgba(160,176,206,0.3)'); }   // 坑底积水的反光
      // 左端台阶
      for (var st = 0; st < 4; st++) { rect(g, x0 + st * 22, ef + st * 24, 60 - st * 4, 24, K.mix('#7a7672', '#3a3836', st / 4)); rect(g, x0 + st * 22, ef + st * 24, 60 - st * 4, 3, hi(0.15)); }
      // 坑壁上的检修灯座、油污
      if (q.model >= 1) { for (var lp = 0; lp < 3; lp++) { rect(g, 620 + lp * 320, ef + 24, 26, 18, '#2a2a2e'); circle(g, 633 + lp * 320, ef + 33, 6, '#8a8a80'); } for (var oz = 0; oz < 5; oz++) fillP(g, [500 + oz * 220, ef + 2, 540 + oz * 220, ef + 2, 530 + oz * 220, ef + 60, 512 + oz * 220, ef + 70], 'rgba(10,8,6,0.35)'); }
      // 坑沿与两侧的钢轨
      rect(g, 0, ef - 10, W, 12, '#7a7672'); rect(g, 0, ef - 10, W, 2, hi(0.2));
      rect(g, 0, ef - 22, W, 12, '#3a3a3e'); rect(g, 0, ef - 22, W, 2.5, 'rgba(220,226,236,0.6)');
      rect(g, 0, nf - 2, W, 16, '#8a8682'); rect(g, 0, nf - 2, W, 3, hi(0.25));
      rect(g, 0, nf + 14, W, 18, '#3e3e42'); rect(g, 0, nf + 14, W, 3, 'rgba(220,226,236,0.6)'); rect(g, 0, nf + 30, W, 6, '#141416');
      // 坑两端
      fillP(g, [x0 - 10, ef, x0, ef, x0, nf, x0 - 10, nf], '#5a5652'); fillP(g, [x1, ef, x1 + 10, ef, x1 + 10, nf, x1, nf], '#3a3836');
      // 近处地面（坑外）
      fillP(g, [0, ef, x0 - 10, ef, x0 - 10, nf, 0, nf], '#4a4846'); fillP(g, [x1 + 10, ef, W, ef, W, nf, x1 + 10, nf], '#4a4846');
      K.poly(g, [0, ef, x0 - 10, ef, x0 - 10, nf, 0, nf]); texFill(g, q, '#4a4846', TX.concrete, 0, 0, 1, 1, 0.6);
      K.poly(g, [x1 + 10, ef, W, ef, W, nf, x1 + 10, nf]); texFill(g, q, '#4a4846', TX.concrete, 0, 0, 1, 1, 0.6);
      K.poly(g, [0, 1036, W, 1036, W, H, 0, H]); g.fillStyle = '#4a4846'; g.fill(); texFill(g, q, '#4a4846', TX.concrete, 0, 0, 1, 1, 0.6);
    })();
    // ---- 吊灯 ----
    var L1 = enamelLamp(g, q, 190, 430, 64, { top: 0, col: '#3a5a48' });
    var L2 = enamelLamp(g, q, 1080, 150, 60, { top: 0, col: '#3a5a48', off: true });
    // ---- 光照 ----
    var Lm = [
      { lin: [0, 0, 0, H], stops: [[0, 'rgba(150,166,200,0.45)'], [0.3, 'rgba(110,124,154,0.25)'], [0.7, 'rgba(70,74,90,0.1)'], [1, 'rgba(60,60,70,0.1)']] },
      { x: 190, y: 560, r: 520, ry: 420, c: '#ffc888', i: 0.75, fall: 0.3 },
      { x: 960, y: 160, r: 1100, ry: 260, c: '#b8c6e2', i: 0.45 },
      { x: 960, y: 640, r: 1100, ry: 60, c: '#c8d4ec', i: 0.35, q: 1 },
      { x: 700, y: 900, r: 900, ry: 200, c: '#8a94b0', i: 0.25, q: 1 }
    ];
    lightMap(g, q, '#363a48', Lm);
    // 自发光：气窗雪光、光柱、灯
    for (var ti2 = 0; ti2 < TR.length; ti2++) {
      var T = TR[ti2];
      glowOn(g, function () { g.fillStyle = 'rgba(200,212,236,0.22)'; g.fillRect(T[0], T[1], T[2], T[3]); });
      shaft(g, q, [T[0] + 20, T[1] + T[3], T[0] + T[2] - 20, T[1] + T[3], T[0] + T[2] + 120, 900, T[0] + 140, 900], '#c8d6f2', 0.06, 0, T[1] + T[3], 0, 900);
    }
    lampGlow(g, q, L1, 0.45); if (q.light >= 1) K.pool(g, 190, 690, 220, 50, '#ffd8a0', 0.12);
    void L2;
    dust(g, q, 1351, 70, 200, 240, 1500, 560, '#dfe6f4', 0.3);
    finish(g, q, { vig: 0.55 });
  }
  DM.HDBG.def('roundhouse', {
    draw: function (g, q) { drawRoundhouse(g, q); },
    lights: [LT(190, 470, 220, '#ffc888', 0.55, 0.03, 'lamp'), LT(560, 170, 260, '#c8d4ec', 0.3, 0, 'window'), LT(1320, 170, 260, '#c8d4ec', 0.3, 0, 'window')],
    key: { x: -0.2, color: '#c8d4ec', amb: '#2a2e3c', rim: 0.7 },
    outdoor: false
  });

  /* ================================================================
   * 保线小屋 maint_hut —— 工具墙、旧药罐（骷髅标记的杀虫剂）、马灯、小窗、门
   * ================================================================ */
  // 长柄工具：kind 'maul'（道钉锤）'bar'（撬棍）'shovel' 'pick' 'gauge'（轨距尺）'wrench'
  function longTool(g, q, kind, x, y0, y1, ang) {
    g.save(); g.translate(x, y0); g.rotate(ang || 0);
    var L = y1 - y0, wood = '#9a7a4a';
    if (kind === 'bar') {
      g.fillStyle = cylGrad(g, -6, 12, '#3a3c44', { spec: 0.4 }); g.fillRect(-6, 0, 12, L);
      fillP(g, [-6, L, 6, L, 2, L + 18, -10, L + 14], '#2a2c32');                          // 扁头
      g.beginPath(); g.moveTo(-6, 0); g.quadraticCurveTo(-8, -26, 12, -34); g.lineTo(18, -26); g.quadraticCurveTo(4, -22, 6, 0); g.closePath(); g.fillStyle = '#3a3c44'; g.fill();
    } else if (kind === 'maul') {
      g.fillStyle = cylGrad(g, -7, 14, wood); g.fillRect(-7, 0, 14, L);
      g.fillStyle = metalGrad(g, -60, 0, 60, 0, '#4a4c52'); K.poly(g, [-62, -8, -20, -16, 20, -16, 62, -8, 62, 8, 20, 16, -20, 16, -62, 8]); g.fill();
      rect(g, -66, -6, 6, 12, '#6a6c72'); rect(g, 60, -6, 6, 12, '#6a6c72');
    } else if (kind === 'shovel') {
      g.fillStyle = cylGrad(g, -6, 12, wood); g.fillRect(-6, 0, 12, L * 0.72);
      g.beginPath(); g.moveTo(-16, -10); g.lineTo(16, -10); g.lineTo(10, 10); g.lineTo(-10, 10); g.closePath(); g.fillStyle = '#2a2a2e'; g.fill();
      g.fillStyle = metalGrad(g, -40, 0, 40, 0, '#5a5c60'); g.beginPath(); g.moveTo(-34, L * 0.72); g.lineTo(34, L * 0.72); g.lineTo(30, L * 0.98); g.quadraticCurveTo(0, L * 1.08, -30, L * 0.98); g.closePath(); g.fill();
      if (q.model >= 1) seg(g, 0, L * 0.74, 0, L * 0.98, 3, lo(0.3));
    } else if (kind === 'pick') {
      g.fillStyle = cylGrad(g, -7, 14, wood); g.fillRect(-7, 0, 14, L);
      g.beginPath(); g.moveTo(-90, 18); g.quadraticCurveTo(-40, -14, 0, -12); g.quadraticCurveTo(40, -14, 90, 18); g.lineTo(84, 22); g.quadraticCurveTo(40, -2, 0, 4); g.quadraticCurveTo(-40, -2, -84, 22); g.closePath();
      g.fillStyle = metalGrad(g, -90, 0, 90, 0, '#4a4c52'); g.fill();
    } else if (kind === 'gauge') {
      rect(g, -8, 0, 16, L, '#c8b048'); rect(g, -8, 0, 4, L, hi(0.3));
      for (var t = 0; t < 12; t++) rect(g, -8, 10 + t * (L - 20) / 12, 8, 2, '#3a3020');
      rect(g, -22, -6, 44, 12, '#3a3a40'); rect(g, -22, L - 6, 44, 12, '#3a3a40');
    } else if (kind === 'wrench') {
      g.fillStyle = metalGrad(g, -10, 0, 10, 0, '#5a5c62'); g.fillRect(-8, 0, 16, L);
      g.beginPath(); g.arc(0, 0, 24, PI * 0.25, PI * 1.75); g.lineTo(10, -6); g.lineTo(10, 6); g.closePath(); g.fill();
      g.beginPath(); g.arc(0, L, 18, 0, TAU); g.fill(); circle(g, 0, L, 8, '#2a2420');
    }
    g.restore();
  }
  // 旧药罐（方形铁皮罐，骷髅标记的标签）
  function poisonCan(g, q, x, by, w, h) {
    var col = '#7a6a3a';
    if (q.light >= 1) K.contact(g, x + w / 2, by, w * 0.6, 6, 0.6);
    // 侧面（透视里露一点右侧）
    fillP(g, [x + w, by - h, x + w + 14, by - h - 8, x + w + 14, by - 6, x + w, by], K.shade(col, -0.45));
    fillP(g, [x, by - h, x + w, by - h, x + w + 14, by - h - 8, x + 14, by - h - 8], K.shade(col, 0.1));
    g.fillStyle = K.lin(g, x, 0, x + w, 0, [K.shade(col, -0.2), K.shade(col, 0.15), K.shade(col, -0.25)]); g.fillRect(x, by - h, w, h);
    if (q.tex > 0) { g.beginPath(); g.rect(x, by - h, w, h); texOver(g, q, TX.rust, 'multiply', 0.55); }
    // 罐口（螺纹盖）+ 提手
    var cx = x + w * 0.7;
    g.fillStyle = cylGrad(g, cx - 14, 28, '#6a6a6a'); g.fillRect(cx - 14, by - h - 20, 28, 16); ell(g, cx, by - h - 20, 14, 4, '#8a8a8a');
    g.beginPath(); g.moveTo(x + w * 0.12, by - h - 2); g.quadraticCurveTo(x + w * 0.32, by - h - 26, x + w * 0.5, by - h - 2); stroke(g, 4, '#2a2a2a');
    // 标签（发黄的纸）
    var lx = x + w * 0.08, ly = by - h * 0.86, lw = w * 0.84, lh = h * 0.64;
    rect(g, lx, ly, lw, lh, '#c8b888'); if (q.tex > 0) { g.beginPath(); g.rect(lx, ly, lw, lh); texOver(g, q, TX.mottle, 'multiply', 0.6); }
    rect(g, lx, ly, lw, lh * 0.2, '#8a2018');
    txt(g, '毒', lx + lw / 2, ly + lh * 0.1, lh * 0.15, '#f0e4c8', { weight: 'bold' });
    // 骷髅与交叉骨
    var sx = lx + lw / 2, sy = ly + lh * 0.46, sr = lh * 0.14;
    seg(g, sx - sr * 1.6, sy + sr * 0.2, sx + sr * 1.6, sy + sr * 1.9, sr * 0.32, '#1a1410'); seg(g, sx + sr * 1.6, sy + sr * 0.2, sx - sr * 1.6, sy + sr * 1.9, sr * 0.32, '#1a1410');
    circle(g, sx, sy, sr, '#1a1410'); rect(g, sx - sr * 0.6, sy + sr * 0.5, sr * 1.2, sr * 0.7, '#1a1410');
    circle(g, sx - sr * 0.4, sy - sr * 0.1, sr * 0.28, '#c8b888'); circle(g, sx + sr * 0.4, sy - sr * 0.1, sr * 0.28, '#c8b888');
    if (q.model >= 1) { txt(g, '硫酸尼古丁 40%', lx + lw / 2, ly + lh * 0.84, lh * 0.1, '#2a1a10', { weight: 'bold' }); }
    // 灰尘（顶面厚、正面薄）
    fillP(g, [x, by - h, x + w, by - h, x + w + 14, by - h - 8, x + 14, by - h - 8], 'rgba(200,196,184,0.5)');
    g.fillStyle = K.lin(g, 0, by - h, 0, by, ['rgba(200,196,184,0.3)', 'rgba(200,196,184,0.06)']); g.fillRect(x, by - h, w, h);
    if (q.model >= 1) { for (var dr = 0; dr < 3; dr++) seg(g, x + w * (0.2 + dr * 0.3), by - h * 0.12, x + w * (0.22 + dr * 0.3), by, 2, 'rgba(90,50,20,0.4)'); }
  }
  // 木搁板（立柱 + 几层板）
  function openShelf(g, q, R, x, y, w, by, levels, o) {
    o = o || {};
    var col = o.col || '#5a4630', k = 0.95;
    if (q.light >= 1) softRect(g, x + 10, y + 6, w, by - y, 12, 0.35);
    // 背板
    g.beginPath(); g.rect(x, y, w, by - y); texFill(g, q, K.shade(col, -0.3), TX.board); rect(g, x, y, w, by - y, lo(0.4));
    for (var i = 0; i < levels.length; i++) {
      var ly = levels[i];
      box(g, q, R, x - 6, ly, w + 12, 14, k, { col: col, t: TX.boardH, frontLo: 0.3 });
      if (q.light >= 1) { g.fillStyle = K.lin(g, 0, ly + 14, 0, ly + 40, [lo(0.45), lo(0)]); g.fillRect(x, ly + 14, w, 26); }
    }
    for (var s = 0; s < 2; s++) { var px = s ? x + w - 4 : x - 14; g.beginPath(); g.rect(px, y - 10, 18, by - y + 10); texFill(g, q, col, TX.board); rect(g, px, y - 10, 18, by - y + 10, s ? lo(0.25) : hi(0.04)); }
  }
  function tinCan(g, q, cx, by, w, h, col, o) {
    o = o || {};
    if (q.light >= 1) K.contact(g, cx, by, w * 0.6, 4, 0.5);
    g.fillStyle = cylGrad(g, cx - w / 2, w, col); g.fillRect(cx - w / 2, by - h, w, h);
    ell(g, cx, by - h, w / 2, w * 0.12, K.shade(col, 0.2));
    if (o.label) { rect(g, cx - w / 2, by - h * 0.7, w, h * 0.4, o.label); rect(g, cx - w / 2, by - h * 0.7, w * 0.25, h * 0.4, lo(0.25)); }
    if (o.spout) seg(g, cx + w * 0.2, by - h, cx + w * 0.5, by - h - h * 0.6, 3, K.shade(col, -0.2));
    if (o.dust) ell(g, cx, by - h, w / 2, w * 0.12, 'rgba(200,196,184,0.45)');
  }
  function drawMaintHut(g, q) {
    setKey(-0.4);
    var R = Room(960, 450, 842, 64, 1100), rnd = K.rng(1401);
    // 天花（椽）
    rect(g, 0, 0, W, 64, '#241c16');
    if (q.model >= 1) for (var rf = -6; rf < 18; rf++) { var X = rf * 130, t = -64 / (64 - R.vy); fillP(g, [X - 10, 64, X + 10, 64, X + 10 + (X - R.vx) * t, 0, X - 10 + (X - R.vx) * t, 0], '#3a2c1e'); }
    // 后墙：风化的灰色竖板
    g.beginPath(); g.rect(0, 64, W, R.base - 64); texFill(g, q, '#5a5448', TX.grey);
    if (q.tex > 0) { g.beginPath(); g.rect(0, 64, W, R.base - 64); texOver(g, q, TX.mottle, 'multiply', 0.3); }
    g.fillStyle = K.lin(g, 0, 64, 0, R.base, [lo(0.35), lo(0.05), lo(0.2)]); g.fillRect(0, 64, W, R.base - 64);
    rect(g, 0, 64, W, 20, '#2e2418'); rect(g, 0, 84, W, 4, lo(0.4));
    rect(g, 0, 600, W, 16, '#3a3024'); rect(g, 0, 600, W, 3, hi(0.12));       // 横撑
    // 小窗（左上，望向站舍与仓库）
    var WN = sashWindow(g, q, 250, 132, 300, 180, { cols: 2, rows: 2, frame: '#3a3024', seed: 17, sillSnow: 26, vo: { seed: 27, hz: 0.6, items: [{ k: 'station', x: 0.45, s: 0.9, lit: true }, { k: 'shed', x: 0.88, s: 0.8, col: '#6a5a4a' }, { k: 'pole', x: 0.12, s: 0.8 }] } });
    // 告示牌「安全第一」
    if (q.model >= 1) {
      rect(g, 600, 120, 70, 210, '#e8e4d8'); rect(g, 600, 120, 70, 210, lo(0.1)); g.strokeStyle = '#2a6a3a'; g.lineWidth = 4; g.strokeRect(604, 124, 62, 202);
      rect(g, 620, 136, 30, 8, '#2a8a3a'); rect(g, 631, 125, 8, 30, '#2a8a3a');
      txt(g, '安', 635, 182, 30, '#1a1a1a', { weight: 'bold' }); txt(g, '全', 635, 222, 30, '#1a1a1a', { weight: 'bold' }); txt(g, '第', 635, 262, 30, '#1a1a1a', { weight: 'bold' }); txt(g, '一', 635, 302, 30, '#1a1a1a', { weight: 'bold' });
    }
    // 工具墙：横挂杆 + 木钉
    box(g, q, R, 104, 350, 440, 22, 0.97, { col: '#5a4428', t: TX.boardH });
    for (var pg = 0; pg < 6; pg++) { var px = 140 + pg * 72; rect(g, px - 5, 340, 10, 22, '#2a2016'); }
    longTool(g, q, 'maul', 150, 368, 660, 0.02);
    longTool(g, q, 'maul', 230, 368, 640, -0.03);
    longTool(g, q, 'shovel', 312, 368, 700, 0);
    longTool(g, q, 'pick', 410, 384, 680, 0.03);
    longTool(g, q, 'gauge', 492, 362, 640, 0);
    // 靠墙立着的撬棍（落地）
    if (q.light >= 1) { K.contact(g, 180, 842, 60, 8, 0.6); K.contact(g, 470, 842, 60, 8, 0.6); }
    longTool(g, q, 'bar', 150, 410, 842, -0.12);
    longTool(g, q, 'bar', 182, 420, 842, -0.08);
    longTool(g, q, 'bar', 520, 440, 842, 0.1);
    // 墙上的大扳手
    longTool(g, q, 'wrench', 590, 420, 560, 0.25);
    // 搁板
    openShelf(g, q, R, 724, 160, 556, 842, [268, 418, 562, 712], {});
    // 顶层：头盔、绳圈、纸箱
    (function () {
      g.fillStyle = K.rad(g, 790, 228, 4, 50, ['#f4f2ea', '#c8c6be', '#8a8880']); g.beginPath(); g.arc(800, 266, 44, PI, TAU); g.closePath(); g.fill();
      rect(g, 748, 258, 104, 10, '#d8d6ce'); rect(g, 760, 238, 80, 6, '#2a8a4a');
      for (var r2 = 0; r2 < 5; r2++) { K.ellipse(g, 930, 240 - r2 * 5, 52, 18); stroke(g, 6, r2 % 2 ? '#a08a58' : '#8a7448'); }
      box(g, q, R, 1010, 196, 120, 72, 0.96, { col: '#8a7454' }); rect(g, 1010, 222, 120, 8, '#6a5434'); if (q.model >= 1) txt(g, '道钉', 1070, 250, 18, '#3a2a1a');
      box(g, q, R, 1150, 214, 100, 54, 0.96, { col: '#7a6a50' });
    })();
    // 中层：油壶、瓶子、卷起的信号旗、药罐
    tinCan(g, q, 770, 418, 50, 90, '#8a3a2a', { label: '#d8c8a0', spout: true, dust: true });
    tinCan(g, q, 836, 418, 40, 70, '#3a5a6a', { dust: true });
    for (var bt = 0; bt < 3; bt++) { var bxx = 892 + bt * 22; g.fillStyle = cylGrad(g, bxx - 9, 18, ['#3a5a3a', '#6a4a2a', '#5a5a6a'][bt]); g.fillRect(bxx - 9, 418 - 70, 18, 70); rect(g, bxx - 4, 418 - 86, 8, 18, '#2a2a2a'); }
    poisonCan(g, q, 962, 416, 116, 132);
    // 信号旗（红、绿，卷在杆上）
    for (var fl = 0; fl < 2; fl++) { var fx = 1130 + fl * 46; seg(g, fx, 300, fx + 20, 418, 6, '#8a6a40'); g.fillStyle = fl ? '#2a7a3a' : '#b02a20'; g.save(); g.translate(fx + 6, 330); g.rotate(0.17); K.rr(g, -12, 0, 24, 66, 8); g.fill(); g.restore(); }
    tinCan(g, q, 1236, 418, 44, 56, '#6a6a6e', { dust: true });
    // 下层：螺栓箱、道钉、手摇钻
    (function () {
      box(g, q, R, 744, 500, 160, 62, 0.96, { col: '#5a4a34', t: TX.boardH });
      for (var sp = 0; sp < M(q, 6, 14, 24); sp++) { var sx = 758 + (sp * 37 % 130), sy = 496 - (sp % 3) * 4; seg(g, sx, sy, sx + 6, sy - 20, 4, '#3a3a3e'); rect(g, sx - 4, sy - 22, 14, 5, '#3a3a3e'); }
      box(g, q, R, 930, 512, 140, 50, 0.96, { col: '#3a4a5a' });
      for (var nt = 0; nt < 6; nt++) circle(g, 950 + nt * 20, 506, 7, '#5a5c62');
      g.fillStyle = cylGrad(g, 1100, 60, '#2a2a2e'); K.rr(g, 1100, 470, 60, 92, 6); g.fill(); rect(g, 1108, 478, 44, 30, '#c8b070');
      tinCan(g, q, 1210, 562, 56, 70, '#4a5a3a', {});
    })();
    // 最下层：旧铁轨夹板、纸箱
    box(g, q, R, 744, 640, 230, 72, 0.96, { col: '#7a6448' }); box(g, q, R, 1000, 652, 120, 60, 0.96, { col: '#8a7454' });
    for (var fp = 0; fp < 3; fp++) rect(g, 1140, 694 - fp * 14, 120, 12, '#3a3a40');
    // 马灯（横梁上挂着四盏）
    box(g, q, R, 1340, 160, 360, 20, 0.97, { col: '#3a2c1e', t: TX.boardH });
    var lc = [['#b02a20', '#d8483a'], ['#2a7a4a', '#4aa86a'], ['#3a3a3a', '#e0dcc8'], ['#4a3a2a', '#d8c070']];
    for (var ln = 0; ln < 4; ln++) { var lx = 1390 + ln * 86; rect(g, lx - 3, 176, 6, 18, '#1a1a1a'); railLantern(g, q, lx, 196, 1.05, { col: '#2e2e32', glass: lc[ln][1] }); }
    // 门（右，Z 字撑木板门，门缝透光、雪吹进来）
    plankDoor(g, q, 1690, 246, 186, 596, { col: '#5a4a38', t: TX.grey, paint: '#8aa08a', frame: '#2a2016', brace: true, latch: true, knob: 'left', gap: 'rgba(230,236,248,0.9)', snowIn: true });
    if (q.model >= 1) { rect(g, 1730, 290, 110, 40, '#e0dccc'); txt(g, '保线区', 1785, 310, 24, '#2a2a2a', { weight: 'bold' }); }
    // 地板
    plankFloor(g, q, R, { pw: 80, seed: 1403, far: '#2a2018', near: '#56442e' });
    if (q.light >= 1) K.ao(g, 0, R.base - 2, W, 40, 30, 0.5, 't');
    // 湿脚印（门 → 搁板）
    if (q.model >= 1) {
      var fpR = K.rng(1405);
      for (var st = 0; st < 7; st++) {
        var tt = st / 6, fx2 = lerp(1640, 1060, tt) + (st % 2 ? 26 : -26), fy2 = lerp(880, 930, Math.sin(tt * PI)) ;
        g.save(); g.translate(fx2, fy2); g.rotate(-0.15); K.ellipse(g, 0, 0, 22, 9); g.fillStyle = 'rgba(20,16,12,' + (0.25 - tt * 0.1) + ')'; g.fill(); K.ellipse(g, 30, 0, 12, 7); g.fill(); g.restore();
        void fpR;
      }
    }
    // 地上：砂桶、扫帚
    g.fillStyle = cylGrad(g, 600, 90, '#7a2a20'); g.fillRect(600, 840, 90, 90); ell(g, 645, 840, 45, 10, '#9a8a6a'); if (q.light >= 1) K.contact(g, 645, 930, 60, 10, 0.6); if (q.model >= 1) txt(g, '砂', 645, 886, 30, '#e8e0d0', { weight: 'bold' });
    seg(g, 1600, 520, 1640, 842, 6, '#9a7a4a'); fillP(g, [1620, 780, 1660, 780, 1680, 860, 1610, 860], '#a8905a');
    // 吊灯（裸灯泡）
    bareBulb(g, q, 1020, 140, { top: 0 });
    // ---- 光照 ----
    var Lm = [
      { x: 400, y: 260, r: 560, ry: 600, c: '#b8c6e2', i: 0.62, fall: 0.35 },
      { pts: [250, 320, 550, 320, 760, 1080, 120, 1080], c: '#a8b8d8', i: 0.3, fx0: 0, fy0: 320, fx1: 0, fy1: 1080, q: 1 },
      { x: 1020, y: 260, r: 1000, ry: 720, c: '#ffcf98', i: 0.62, fall: 0.3 },
      { x: 1780, y: 560, r: 300, ry: 420, c: '#c8d4ec', i: 0.3, q: 1 },
      { x: 960, y: 960, r: 900, ry: 200, c: '#d8c8b0', i: 0.22 }
    ];
    lightMap(g, q, '#4a4a56', Lm);
    windowGlow(g, q, WN, 0.18);
    shaft(g, q, [262, 150, 540, 150, 720, 1000, 200, 1000], '#d0dcf4', 0.06, 0, 150, 0, 1000);
    bulbGlow(g, q, 1020, 140, 220, 0.38);
    glowOn(g, function () { rect(g, 1694, 838, 178, 4, 'rgba(220,230,250,0.5)'); });
    dust(g, q, 1407, 60, 260, 160, 560, 700, '#e6ecf8', 0.35);
    finish(g, q, { vig: 0.55 });
    void rnd;
  }
  DM.HDBG.def('maint_hut', {
    draw: function (g, q) { drawMaintHut(g, q); },
    lights: [LT(1020, 150, 220, '#ffcf98', 0.5, 0.04, 'lamp'), LT(400, 220, 200, '#c0cce8', 0.45, 0, 'window')],
    key: { x: -0.4, color: '#d8dcea', amb: '#2c2e3a', rim: 0.45 },
    outdoor: false
  });

  /* ================================================================
   * 保线车 maint_car —— 木造车厢内部（夜枭规定的「关押处」）
   * 铁栅窗、铁炉、长凳、车顶的灯、带锁的门
   * ================================================================ */
  function barWindow(g, q, x, y, w, h, seed) {
    // 窗框（厚木 + 铁框）
    g.beginPath(); g.rect(x - 22, y - 22, w + 44, h + 44); texFill(g, q, '#3a2414', TX.teakH);
    bevel(g, x - 22, y - 22, w + 44, h + 44, 8, 0.18, 0.5);
    rect(g, x, y, w, h, '#141210');
    var gx = x + 8, gy = y + 10, gw = w - 16, gh = h - 14;
    yardView(g, q, gx, gy, gw, gh, { seed: seed, hz: 0.56, items: seed % 2 ? [{ k: 'car', x: 0.3, s: 1.2, col: '#3a3a44' }, { k: 'pole', x: 0.8, s: 0.9 }] : [{ k: 'station', x: 0.55, s: 0.85 }, { k: 'tree', x: 0.12, s: 0.9 }, { k: 'tree', x: 0.22, s: 0.7 }], rails: { n: 2, vx: 0.5 } });
    // 下半扇（上推窗的下框）、结霜
    rect(g, gx, gy + gh * 0.52, gw, 12, '#3a2414'); rect(g, gx, gy + gh * 0.52, gw, 2, hi(0.2));
    if (q.model >= 1) { g.fillStyle = K.rad(g, gx, gy + gh, 4, gw * 0.5, ['rgba(238,244,252,0.55)', 'rgba(238,244,252,0)']); g.fillRect(gx, gy, gw, gh); g.fillStyle = K.rad(g, gx + gw, gy + gh, 4, gw * 0.4, ['rgba(238,244,252,0.5)', 'rgba(238,244,252,0)']); g.fillRect(gx, gy, gw, gh); }
    g.fillStyle = K.lin(g, gx, gy, gx + gw, gy + gh, ['rgba(220,230,245,0.12)', 'rgba(150,170,190,0.02)', 'rgba(220,230,245,0.1)']); g.fillRect(gx, gy, gw, gh);
    // 铁栅：铁框 + 竖圆钢 + 两道扁铁
    var fc = '#26262a';
    g.strokeStyle = fc; g.lineWidth = 14; g.strokeRect(x - 4, y - 4, w + 8, h + 8);
    var nb = 7;
    for (var b = 1; b < nb; b++) {
      var bx = x + w * b / nb;
      if (q.light >= 1) { g.fillStyle = lo(0.35); g.fillRect(bx + 6, y, 6, h); }
      g.fillStyle = cylGrad(g, bx - 7, 14, '#3a3a40', { spec: 0.5 }); g.fillRect(bx - 7, y - 6, 14, h + 12);
    }
    for (var f = 0; f < 2; f++) {
      var fy = y + h * (0.3 + f * 0.4);
      rect(g, x - 8, fy - 9, w + 16, 18, '#2e2e34'); rect(g, x - 8, fy - 9, w + 16, 3, 'rgba(220,226,236,0.25)');
      for (var b2 = 1; b2 < nb; b2++) rivet(g, x + w * b2 / nb, fy, 5);
    }
    for (var cr = 0; cr < 4; cr++) { var bxx = cr % 2 ? x + w + 2 : x - 2, byy = cr < 2 ? y - 2 : y + h + 2; circle(g, bxx, byy, 9, '#3a3a42'); circle(g, bxx, byy, 4, '#1a1a1e'); }
    // 锈迹顺着墙流下
    if (q.model >= 1) for (var rs = 0; rs < 4; rs++) fillP(g, [x + w * (0.15 + rs * 0.24), y + h + 20, x + w * (0.15 + rs * 0.24) + 10, y + h + 20, x + w * (0.15 + rs * 0.24) + 6, y + h + 70 + rs * 10, x + w * (0.15 + rs * 0.24) + 2, y + h + 70 + rs * 10], 'rgba(90,40,16,0.3)');
    return { gx: gx, gy: gy, gw: gw, gh: gh };
  }
  // 车顶的笼罩灯
  function cageLamp(g, q, x, y, r) {
    rect(g, x - 30, 0, 60, 14, '#2a2a2e'); seg(g, x, 14, x, y - r, 4, '#1a1a1e');
    rect(g, x - r * 0.7, y - r - 6, r * 1.4, 12, '#2a2a2e');
    g.fillStyle = K.rad(g, x - r * 0.25, y - r * 0.2, 2, r, ['#fff6d8', '#f0c878', '#b0783a']); K.ellipse(g, x, y, r * 0.62, r * 0.9); g.fill();
    g.strokeStyle = '#1e1e22'; g.lineWidth = 3;
    for (var i = -2; i <= 2; i++) { g.beginPath(); g.moveTo(x + i * r * 0.28, y - r); g.quadraticCurveTo(x + i * r * 0.36, y, x + i * r * 0.22, y + r * 0.92); g.stroke(); }
    K.ellipse(g, x, y, r * 0.66, r * 0.22); g.stroke(); K.ellipse(g, x, y - r * 0.45, r * 0.55, r * 0.16); g.stroke();
    rect(g, x - r * 0.4, y + r * 0.86, r * 0.8, 10, '#2a2a2e');
    return { x: x, y: y, r: r };
  }
  function blanket(g, q, x, y, w, h, col) {
    g.fillStyle = K.lin(g, 0, y, 0, y + h, [K.shade(col, 0.12), col, K.shade(col, -0.35)]); K.rr(g, x, y, w, h, 8); g.fill();
    if (q.tex > 0) { K.rr(g, x, y, w, h, 8); texOver(g, q, TX.tarp, 'overlay', 0.5); }
    for (var i = 1; i < 3; i++) seg(g, x + 6, y + h * i / 3, x + w - 6, y + h * i / 3, 2, lo(0.25));
    rect(g, x + w * 0.12, y, 10, h, K.shade(col, -0.25));
  }
  function drawMaintCar(g, q) {
    setKey(0.15);
    var R = Room(960, 470, 822, 150, 900), rnd = K.rng(1501);
    // ---- 车顶（弧形天花，纵向木条 + 横向肋）----
    g.fillStyle = K.lin(g, 0, 0, 0, 150, ['#5a4a36', '#8a7656', '#a08a66']); g.fillRect(0, 0, W, 150);
    if (q.tex > 0) { g.beginPath(); g.rect(0, 0, W, 150); texOver(g, q, TX.teakH, 'overlay', 0.5); }
    for (var cl = 0; cl < 7; cl++) { var yy = 150 - Math.pow(cl / 7, 1.6) * 150; rect(g, 0, yy - 1, W, 2, lo(0.3)); }
    if (q.model >= 1) for (var rb = -4; rb < 9; rb++) {   // 横肋向镜头伸出（从消失点放射）
      var X = 80 + rb * 300, dx = X - R.vx, dy = 150 - R.vy, k = (0 - R.vy) / dy;
      fillP(g, [X - 10, 150, X + 10, 150, R.vx + (dx + 10) * k * 1.04, 0, R.vx + (dx - 10) * k * 1.04, 0], '#3a2a1a');
    }
    rect(g, 0, 140, W, 16, '#3a2616'); rect(g, 0, 154, W, 4, lo(0.4));
    // ---- 车厢侧壁：清漆柚木竖板，下半护墙 ----
    g.beginPath(); g.rect(0, 158, W, R.base - 158); texFill(g, q, '#6a4428', TX.teak);
    g.fillStyle = K.lin(g, 0, 158, 0, R.base, [lo(0.3), hi(0.03), lo(0.2)]); g.fillRect(0, 158, W, R.base - 158);
    rect(g, 0, 560, W, 18, '#3a2414'); rect(g, 0, 560, W, 3, hi(0.2)); rect(g, 0, 578, W, 4, lo(0.4));
    // 侧壁的立柱（车体骨架）
    for (var pst = 0; pst < 5; pst++) { var px = [0, 600, 1300, 1600, 1890][pst]; rect(g, px, 158, 30, R.base - 158, '#3a2414'); rect(g, px, 158, 4, R.base - 158, hi(0.12)); rect(g, px + 26, 158, 4, R.base - 158, lo(0.3)); }
    // ---- 铁栅窗（两扇）----
    var W1 = barWindow(g, q, 668, 186, 280, 268, 1511), W2 = barWindow(g, q, 992, 186, 280, 268, 1512);
    // 墙上刻的字（被关的人留下的）——不写字，只是刻痕
    if (q.model >= 1) { g.strokeStyle = 'rgba(20,10,4,0.45)'; g.lineWidth = 1.5; for (var sc = 0; sc < 5; sc++) { g.beginPath(); g.moveTo(1380 + sc * 10, 470); g.lineTo(1382 + sc * 10, 510); g.stroke(); } g.beginPath(); g.moveTo(1374, 500); g.lineTo(1430, 478); g.stroke(); }
    // 墙上的挂钩与毛巾、作业表
    wallHook(g, q, 470, 300, 1);
    if (q.model >= 1) {
      g.fillStyle = '#d8d0b8'; g.beginPath(); g.moveTo(440, 336); g.lineTo(500, 336); g.lineTo(504, 440); g.quadraticCurveTo(470, 450, 438, 440); g.closePath(); g.fill(); rect(g, 440, 400, 64, 8, '#4a6a9a');
      paperSheet(g, q, 1360, 230, 150, 120, 0.02, function (x0, y0, w0, h0) { rect(g, x0, y0, w0, 22, '#2a4a7a'); textLines(g, x0 + 10, y0 + 34, w0 - 20, 6, 13); });
    }
    // ---- 地板 ----
    plankFloor(g, q, R, { pw: 70, seed: 1503, far: '#2e2216', near: '#5a422c' });
    if (q.light >= 1) K.ao(g, 0, R.base - 2, W, 40, 30, 0.5, 't');
    // ---- 长凳（贴墙，窗下）----
    (function () {
      var x0 = 724, x1 = 1600, sy = 690, by = 860;
      if (q.light >= 1) K.contact(g, (x0 + x1) / 2, by, (x1 - x0) * 0.55, 18, 0.6);
      // 腿
      for (var lg = 0; lg < 4; lg++) { var lx = lerp(x0 + 30, x1 - 50, lg / 3); g.beginPath(); g.rect(lx, sy + 30, 22, by - sy - 30); texFill(g, q, '#4a2e18', TX.teak); rect(g, lx + 16, sy + 30, 6, by - sy - 30, lo(0.35)); }
      rect(g, x0 + 30, by - 50, x1 - x0 - 60, 12, '#3a2414');
      // 座板（透视顶面 + 正面）
      box(g, q, R, x0, sy, x1 - x0, 30, R.kWall(sy + 30) * 1.0, { col: '#6a4428', t: TX.teakH, tt: TX.teakH, frontLo: 0.3, topHi: 0.18 });
      // 叠好的毛毯、枕头、搪瓷杯、饭盒
      blanket(g, q, 1300, 640, 200, 52, '#5a5444');
      blanket(g, q, 1314, 604, 176, 40, '#6a5a44');
      g.fillStyle = cylGrad(g, 820, 40, '#e8e4dc'); g.fillRect(820, 652, 40, 40); ell(g, 840, 652, 20, 5, '#2a3a5a'); rect(g, 820, 662, 40, 6, '#3a5a9a');
      g.beginPath(); g.moveTo(860, 660); g.quadraticCurveTo(878, 668, 860, 684); stroke(g, 4, '#e8e4dc');
      box(g, q, R, 900, 660, 110, 32, 0.97, { col: '#a8aab0' }); rect(g, 900, 672, 110, 4, '#6a6c72');
    })();
    // ---- 铁炉（左，带护栏）----
    var ST = ironStove(g, q, R, 240, 880, 200, 360, { lit: true, plate: true, pipe: { toY: -10 } });
    // 炉上：搪瓷水壶（冒着热气）
    kettle(g, q, 240, ST.top - 4, 0.95, { col: '#c8c4b0' });
    // 护栏
    g.strokeStyle = '#8a8a92'; g.lineWidth = 6; g.beginPath(); g.moveTo(108, 880); g.lineTo(108, 640); g.quadraticCurveTo(108, 620, 128, 620); g.lineTo(352, 620); g.quadraticCurveTo(372, 620, 372, 640); g.lineTo(372, 880); g.stroke();
    if (q.light >= 1) { g.strokeStyle = 'rgba(255,240,220,0.25)'; g.lineWidth = 2; g.beginPath(); g.moveTo(106, 870); g.lineTo(106, 640); g.stroke(); }
    // 煤斗 + 火钳
    g.fillStyle = cylGrad(g, 420, 90, '#2a2a2e'); K.poly(g, [420, 880, 510, 880, 520, 800, 410, 800]); g.fill(); ell(g, 465, 800, 55, 10, '#141416');
    for (var co = 0; co < 8; co++) circle(g, 430 + co * 10, 796 - (co % 3) * 4, 7, '#1a1a1c');
    seg(g, 530, 700, 506, 880, 4, '#3a3a40');
    // ---- 门（右，带小铁栅窗、搭扣与挂锁）----
    plankDoor(g, q, 1652, 210, 214, 612, { col: '#5a3820', t: TX.teak, frame: '#2e1a0e', glass: { rows: 1, cols: 1, h: 0.22, bars: 4 }, knob: 'left', lock: true,
      view: function (x0, y0, w0, h0) { yardView(g, q, x0, y0, w0, h0, { seed: 1513, hz: 0.6, items: [{ k: 'pole', x: 0.5, s: 0.8 }] }); } });
    // 门两侧的铁合页带
    for (var hg = 0; hg < 3; hg++) { var hy = 260 + hg * 240; rect(g, 1790, hy, 80, 16, '#2a2a2e'); rivet(g, 1810, hy + 8, 3.5); rivet(g, 1840, hy + 8, 3.5); }
    // ---- 车顶灯 ----
    var CL = cageLamp(g, q, 960, 108, 30);
    // ---- 光照 ----
    var Lm = [
      { x: 960, y: 200, r: 900, ry: 640, c: '#ffd09a', i: 0.45, fall: 0.3 },
      { x: 960, y: 330, r: 760, ry: 360, c: '#b8c8e8', i: 0.45 },
      { pts: [668, 454, 1272, 454, 1500, 1080, 520, 1080], c: '#b0c0e0', i: 0.3, fx0: 0, fy0: 454, fx1: 0, fy1: 1080, q: 1 },
      { x: 240, y: 720, r: 420, ry: 320, c: '#ff9a50', i: 0.6, fall: 0.3 },
      { x: 1760, y: 300, r: 200, ry: 160, c: '#b8c8e8', i: 0.3, q: 1 }
    ];
    lightMap(g, q, '#3a3644', Lm);
    windowGlow(g, q, W1, 0.16); windowGlow(g, q, W2, 0.16);
    // 栅栏的影子落在长凳与地板上（斜向光带中间夹着暗条）
    if (q.light >= 1) {
      g.save(); g.globalCompositeOperation = 'lighter';
      for (var wv = 0; wv < 2; wv++) {
        var wx = wv ? 992 : 668;
        for (var bz = 0; bz < 7; bz++) {
          var a0 = wx + 280 * bz / 7 + 8, a1 = wx + 280 * (bz + 1) / 7 - 8, sh = 150;
          fillP(g, [a0 + sh, 700, a1 + sh, 700, a1 + sh * 1.6, 900, a0 + sh * 1.6, 900], 'rgba(200,214,240,0.07)');
        }
      }
      g.restore();
    }
    shaft(g, q, [690, 200, 1260, 200, 1500, 860, 820, 860], '#d0dcf4', 0.05, 0, 200, 0, 860);
    fireGlow(g, q, ST.fire, 0.7);
    steam(g, q, 240 + 52 * 1.5, ST.top - 52, 90, 0.2, 1515);
    lampGlow(g, q, { x: CL.x, y: CL.y + 10, r: 36 }, 0.4);
    glowOn(g, function () { g.fillStyle = K.rad(g, CL.x, CL.y, 2, CL.r, ['rgba(255,240,200,0.6)', 'rgba(255,200,120,0)']); g.fillRect(CL.x - 40, CL.y - 40, 80, 80); });
    dust(g, q, 1517, 50, 700, 200, 600, 600, '#e6ecf8', 0.3);
    finish(g, q, { vig: 0.58 });
    void rnd;
  }
  DM.HDBG.def('maint_car', {
    draw: function (g, q) { drawMaintCar(g, q); },
    lights: [LT(960, 110, 200, '#ffd09a', 0.5, 0.05, 'lamp'), LT(240, 640, 140, '#ff9a50', 0.55, 0.4, 'fire'), LT(970, 320, 260, '#c0cce8', 0.35, 0, 'window')],
    key: { x: 0.15, color: '#e0dcd8', amb: '#2e2a36', rim: 0.45 },
    outdoor: false
  });

  /* ================================================================
   * 货物仓库 warehouse —— 电视剧组的器材间
   * 监视器墙、两台便携录放机、编辑台、三脚架与摄像机、打印机、器材箱、废纸篓
   * ================================================================ */
  // 显像管监视器（正面）。scr: 'bars' | 'blue' | 'frame' | 'tc' | 'snow' | 'off'
  function crtMonitor(g, q, x, y, w, h, scr, o) {
    o = o || {};
    var col = o.col || '#2a2a2e';
    if (q.light >= 1) softRect(g, x + 6, y + 8, w, h, 8, 0.45);
    g.fillStyle = K.lin(g, 0, y, 0, y + h, [K.shade(col, 0.2), col, K.shade(col, -0.35)]); K.rr(g, x, y, w, h, 6); g.fill();
    bevel(g, x, y, w, h, 4, 0.14, 0.4);
    var sx = x + w * 0.08, sy = y + h * 0.08, sw = w * (o.side ? 0.68 : 0.84), sh = h * 0.72;
    K.rr(g, sx - 4, sy - 4, sw + 8, sh + 8, 10); g.fillStyle = '#0a0a0c'; g.fill();
    g.save(); K.rr(g, sx, sy, sw, sh, 10); g.clip();
    screenImg(g, q, sx, sy, sw, sh, scr, o.seed || 1);
    // 显像管的弧面高光与暗角
    g.fillStyle = K.rad(g, sx + sw / 2, sy + sh / 2, Math.min(sw, sh) * 0.3, Math.max(sw, sh) * 0.75, ['rgba(0,0,0,0)', 'rgba(0,0,0,0.45)']); g.fillRect(sx, sy, sw, sh);
    if (q.model >= 1) for (var sl = 0; sl < sh; sl += 4) rect(g, sx, sy + sl, sw, 1.2, 'rgba(0,0,0,0.18)');
    if (q.light >= 1) { g.fillStyle = 'rgba(255,255,255,0.1)'; K.ellipse(g, sx + sw * 0.3, sy + sh * 0.25, sw * 0.35, sh * 0.16, -0.3); g.fill(); }
    g.restore();
    // 下方旋钮与指示灯
    for (var kn = 0; kn < 4; kn++) circle(g, x + w * 0.14 + kn * w * 0.08, y + h * 0.9, Math.max(2.5, w * 0.018), '#5a5a62');
    circle(g, x + w * 0.88, y + h * 0.9, 3, scr === 'off' ? '#3a1a1a' : '#40e060');
    if (o.side) { for (var sv = 0; sv < 5; sv++) rect(g, x + w * 0.8, y + h * (0.15 + sv * 0.12), w * 0.14, h * 0.05, lo(0.4)); }
    if (o.label) { rect(g, x + w * 0.35, y + h * 0.86, w * 0.3, h * 0.07, '#e0dcd0'); }
    return [sx, sy, sw, sh];
  }
  function screenImg(g, q, x, y, w, h, scr, seed) {
    if (scr === 'off') { rect(g, x, y, w, h, '#16181c'); return; }
    if (scr === 'bars') {
      var cs = ['#c0c0c0', '#c0c000', '#00c0c0', '#00c000', '#c000c0', '#c00000', '#0000c0'];
      for (var i = 0; i < 7; i++) rect(g, x + w * i / 7, y, w / 7 + 1, h * 0.7, cs[i]);
      var cs2 = ['#0000c0', '#131313', '#c000c0', '#131313', '#00c0c0', '#131313', '#c0c0c0'];
      for (var j = 0; j < 7; j++) rect(g, x + w * j / 7, y + h * 0.7, w / 7 + 1, h * 0.08, cs2[j]);
      rect(g, x, y + h * 0.78, w, h * 0.22, '#101010'); rect(g, x + w * 0.05, y + h * 0.8, w * 0.18, h * 0.18, '#0a2a6a'); rect(g, x + w * 0.25, y + h * 0.8, w * 0.18, h * 0.18, '#f0f0f0');
    } else if (scr === 'blue') {
      rect(g, x, y, w, h, '#1a3aa8'); txt(g, 'VIDEO 1', x + w * 0.22, y + h * 0.16, h * 0.11, '#e8ecff', { font: 'monospace', align: 'left' });
    } else if (scr === 'frame') {   // 定格画面：夜里转车台的彩灯
      g.fillStyle = K.lin(g, 0, y, 0, y + h, ['#0a0e1a', '#1a2030', '#2a3044']); g.fillRect(x, y, w, h);
      g.fillStyle = '#c8d0e0'; K.ellipse(g, x + w * 0.5, y + h * 0.78, w * 0.5, h * 0.18); g.fill();
      rect(g, x + w * 0.15, y + h * 0.66, w * 0.7, h * 0.05, '#2a2a30');
      var r = K.rng(seed);
      for (var b = 0; b < 12; b++) circle(g, x + w * (0.16 + b * 0.06), y + h * 0.65, Math.max(1.5, w * 0.012), ['#ff4a3a', '#4aff6a', '#ffd84a', '#4a8aff'][b % 4]);
      rect(g, x + w * 0.6, y + h * 0.44, w * 0.12, h * 0.2, '#3a2a20'); rect(g, x + w * 0.62, y + h * 0.48, w * 0.08, h * 0.06, '#f0c060');
      txt(g, '22:14:07', x + w * 0.96, y + h * 0.1, h * 0.09, '#f0f0f0', { font: 'monospace', align: 'right' });
      void r;
    } else if (scr === 'tc') {
      rect(g, x, y, w, h, '#0c0c0e'); txt(g, '00:21:36:12', x + w / 2, y + h * 0.5, h * 0.16, '#e8e8e8', { font: 'monospace' });
      rect(g, x + w * 0.2, y + h * 0.66, w * 0.6, h * 0.04, '#3a3a3a'); rect(g, x + w * 0.2, y + h * 0.66, w * 0.36, h * 0.04, '#c8c8c8');
    } else if (scr === 'snow') {
      rect(g, x, y, w, h, '#5a5a5e');
      var rs = K.rng(seed || 3); for (var n = 0; n < M(q, 60, 200, 400) * w * h / 20000; n++) rect(g, x + rs() * w, y + rs() * h, 2, 1.5, rs() < 0.5 ? '#e8e8e8' : '#1a1a1a');
    }
  }
  function screenGlow(g, q, S, col, a) {
    glowOn(g, function () { g.fillStyle = K.rgba(col, a * 0.4); g.fillRect(S[0], S[1], S[2], S[3]); });
    if (q.light >= 1) K.glow(g, S[0] + S[2] / 2, S[1] + S[3] / 2, Math.max(S[2], S[3]) * 1.2, col, a * 0.5);
  }
  // 便携式录放机（银色机身 + 提手）
  function vhsDeck(g, q, x, by, w, h, o) {
    o = o || {};
    if (q.light >= 1) K.contact(g, x + w / 2, by, w * 0.55, 6, 0.6);
    // 提手
    g.beginPath(); g.moveTo(x + w * 0.12, by - h); g.lineTo(x + w * 0.12, by - h - 18); g.lineTo(x + w * 0.88, by - h - 18); g.lineTo(x + w * 0.88, by - h); stroke(g, 6, '#2a2a2e');
    g.fillStyle = K.lin(g, 0, by - h, 0, by, ['#c8ccd2', '#9a9ea6', '#5a5e66']); K.rr(g, x, by - h, w, h, 5); g.fill();
    if (q.tex > 0) { K.rr(g, x, by - h, w, h, 5); texOver(g, q, TX.iron, 'overlay', 0.25); }
    rect(g, x, by - h, w, 3, 'rgba(255,255,255,0.45)');
    // 带仓
    rect(g, x + w * 0.06, by - h * 0.78, w * 0.48, h * 0.32, '#1a1a1e'); rect(g, x + w * 0.08, by - h * 0.74, w * 0.44, h * 0.08, '#2e2e34');
    if (o.tape) { rect(g, x + w * 0.1, by - h * 0.64, w * 0.4, h * 0.12, '#141416'); rect(g, x + w * 0.24, by - h * 0.62, w * 0.12, h * 0.07, '#e8e4d8'); }
    // 显示窗、按键、表头
    rect(g, x + w * 0.6, by - h * 0.8, w * 0.32, h * 0.2, '#0e1a12'); txt(g, o.tc || '0:21:36', x + w * 0.76, by - h * 0.7, h * 0.14, '#5af08a', { font: 'monospace' });
    for (var k = 0; k < 6; k++) { rect(g, x + w * 0.06 + k * w * 0.08, by - h * 0.32, w * 0.065, h * 0.14, '#2a2a30'); rect(g, x + w * 0.06 + k * w * 0.08, by - h * 0.32, w * 0.065, 2, 'rgba(255,255,255,0.3)'); }
    rect(g, x + w * 0.06 + 2 * w * 0.08, by - h * 0.32, w * 0.065, h * 0.14, '#a02020');
    for (var m = 0; m < 2; m++) { rect(g, x + w * (0.6 + m * 0.17), by - h * 0.5, w * 0.14, h * 0.2, '#e8e0c0'); seg(g, x + w * (0.67 + m * 0.17), by - h * 0.32, x + w * (0.64 + m * 0.17 + m * 0.04), by - h * 0.46, 1.2, '#1a1a1a'); }
    circle(g, x + w * 0.92, by - h * 0.22, h * 0.07, '#3a3a40');
    txt(g, 'VHS', x + w * 0.62, by - h * 0.14, h * 0.1, '#2a2a2e', { font: 'Arial,sans-serif', weight: 'bold', align: 'left' });
  }
  // 三脚架 + 肩扛式摄像机（镜头朝右前）
  function cameraTripod(g, q, cx, top, by, o) {
    o = o || {};
    if (q.light >= 1) K.contact(g, cx, by, 160, 18, 0.55);
    // 三条腿
    var legs = [[-150, 0], [150, -14], [30, 30]];
    for (var l = 0; l < 3; l++) {
      var lx = cx + legs[l][0], ly = by + legs[l][1];
      g.beginPath(); g.moveTo(cx - 8, top + 70); g.lineTo(cx + 8, top + 70); g.lineTo(lx + 6, ly); g.lineTo(lx - 6, ly); g.closePath();
      g.fillStyle = K.lin(g, cx, top, lx, ly, ['#3a3a40', '#1a1a1e']); g.fill();
      var mx = lerp(cx, lx, 0.5), my = lerp(top + 70, ly, 0.5); rect(g, mx - 8, my - 6, 16, 12, '#5a5a62');
      rect(g, lx - 9, ly - 8, 18, 10, '#141416');
    }
    // 中柱、云台、手柄
    rect(g, cx - 14, top + 40, 28, 40, '#2a2a30'); rect(g, cx - 30, top + 26, 60, 18, '#3a3a42');
    seg(g, cx - 20, top + 34, cx - 140, top + 70, 8, '#2a2a30'); rect(g, cx - 150, top + 64, 24, 14, '#1a1a1c');
    // 摄像机机身
    var bx = cx - 80, bw = 200, bh = 74, bt = top - 50;
    g.fillStyle = K.lin(g, 0, bt, 0, bt + bh, ['#5a5c62', '#3a3c42', '#1e1e22']); K.rr(g, bx, bt, bw, bh, 10); g.fill();
    if (q.tex > 0) { K.rr(g, bx, bt, bw, bh, 10); texOver(g, q, TX.iron, 'overlay', 0.3); }
    rect(g, bx, bt, bw, 3, 'rgba(255,255,255,0.3)');
    // 肩垫、电池
    rect(g, bx + 20, bt + bh - 4, 80, 18, '#141416'); rect(g, bx - 34, bt + 10, 36, 56, '#2a2a30');
    // 镜头
    g.fillStyle = vcylGrad(g, bt + 10, 54, '#2a2a2e'); g.fillRect(bx + bw - 6, bt + 10, 100, 54);
    for (var rr = 0; rr < 3; rr++) rect(g, bx + bw + 14 + rr * 26, bt + 10, 6, 54, '#4a4a52');
    g.fillStyle = vcylGrad(g, bt + 2, 70, '#1e1e22'); g.fillRect(bx + bw + 90, bt + 2, 30, 70);
    ell(g, bx + bw + 120, bt + 37, 8, 34, '#2a3a5a'); if (q.light >= 1) ell(g, bx + bw + 120, bt + 28, 3, 10, 'rgba(200,220,255,0.5)');
    // 取景器、提手、麦克风
    rect(g, bx + 10, bt - 30, 70, 26, '#2a2a30'); g.fillStyle = cylGrad(g, bx - 20, 34, '#1a1a1e'); g.fillRect(bx - 20, bt - 26, 34, 18);
    g.beginPath(); g.moveTo(bx + 40, bt); g.lineTo(bx + 50, bt - 40); g.lineTo(bx + 170, bt - 40); g.lineTo(bx + 180, bt); stroke(g, 8, '#2a2a30');
    g.fillStyle = cylGrad(g, bx + 160, 60, '#3a3a40'); g.save(); g.translate(bx + 150, bt - 48); g.fillRect(0, -8, 110, 16); g.fillStyle = '#5a5a60'; K.rr(g, 100, -11, 40, 22, 8); g.fill(); g.restore();
    rect(g, bx + 110, bt + 18, 40, 16, '#c02020'); txt(g, o.label || 'CAM 1', bx + 130, bt + 26, 12, '#fff', { font: 'Arial,sans-serif', weight: 'bold' });
    if (q.light >= 1) circle(g, bx + 70, bt + 14, 4, '#ff3020');
  }
  // 铝制器材箱
  function flightCase(g, q, R, x, y, w, h, o) {
    o = o || {};
    var col = o.col || '#a8acb2';
    box(g, q, R, x, y, w, h, o.k || 0.96, { col: col, t: o.black ? null : TX.iron, frontLo: 0.35, topHi: 0.2 });
    if (!o.black && q.tex > 0) { g.beginPath(); g.rect(x, y, w, h); g.save(); g.globalCompositeOperation = 'screen'; g.globalAlpha = 0.35; g.fillStyle = col; g.fill(); g.restore(); }
    // 包边、护角、锁扣、提手
    var ec = '#1e1e22';
    rect(g, x, y, w, 8, ec); rect(g, x, y + h - 8, w, 8, ec); rect(g, x, y, 8, h, ec); rect(g, x + w - 8, y, 8, h, ec);
    rect(g, x, y + h * 0.3, w, 6, ec);
    for (var c = 0; c < 4; c++) { var cx = c % 2 ? x + w - 18 : x, cy = c < 2 ? y : y + h - 18; rect(g, cx, cy, 18, 18, '#8a8c92'); circle(g, cx + 9, cy + 9, 3, '#3a3a40'); }
    for (var l = 0; l < 2; l++) { var lx = x + w * (0.25 + l * 0.5); rect(g, lx - 12, y + h * 0.3 - 8, 24, 20, '#c8c8d0'); rect(g, lx - 6, y + h * 0.3 + 6, 12, 6, '#3a3a40'); }
    rect(g, x + w / 2 - 30, y + h * 0.55, 60, 10, '#141416');
    if (o.sticker) { rect(g, x + w * 0.62, y + h * 0.5, w * 0.28, h * 0.3, o.sticker); if (q.model >= 1) txt(g, o.text || '', x + w * 0.76, y + h * 0.65, Math.min(18, h * 0.14), '#1a1a1a', { weight: 'bold', font: 'Arial,sans-serif' }); }
    if (o.stencil && q.model >= 1) txt(g, o.stencil, x + w * 0.28, y + h * 0.66, Math.min(28, h * 0.2), 'rgba(255,255,255,0.75)', { weight: 'bold', font: 'Arial,sans-serif' });
  }
  function drawWarehouse(g, q) {
    setKey(0.2);
    var R = Room(960, 440, 742, 120, 1400), rnd = K.rng(1601);
    // ---- 屋顶桁架 ----
    rect(g, 0, 0, W, 120, '#1e1812');
    if (q.model >= 1) { for (var tr = 0; tr < 5; tr++) { var tx = 100 + tr * 440; fillP(g, [tx - 220, 120, tx - 200, 120, tx + 10, 0, tx - 10, 0], '#3a2c1e'); fillP(g, [tx + 220, 120, tx + 200, 120, tx - 10, 0, tx + 10, 0], '#3a2c1e'); rect(g, tx - 8, 0, 16, 120, '#33271a'); } rect(g, 0, 100, W, 22, '#3a2c1e'); }
    // 日光灯（吸在梁上）
    for (var fl = 0; fl < 2; fl++) { var fx = 560 + fl * 760; rect(g, fx - 110, 118, 220, 16, '#c8ccd0'); rect(g, fx - 100, 132, 200, 8, '#f4f8ff'); }
    // ---- 后墙：板墙 + 立柱 + 斜撑 + 高窗 ----
    g.beginPath(); g.rect(0, 120, W, R.base - 120); texFill(g, q, '#4a3a2a', TX.board);
    g.fillStyle = K.lin(g, 0, 120, 0, R.base, [lo(0.3), lo(0.05), lo(0.2)]); g.fillRect(0, 120, W, R.base - 120);
    var posts = [-10, 470, 950, 1430, 1910];
    for (var pi = 0; pi < posts.length; pi++) {
      var px = posts[pi]; g.beginPath(); g.rect(px - 18, 120, 36, R.base - 120); texFill(g, q, '#3a2a1c', TX.board); rect(g, px + 12, 120, 6, R.base - 120, lo(0.35));
      if (pi < posts.length - 1 && q.model >= 1) { fillP(g, [px + 18, R.base - 30, px + 46, R.base - 30, posts[pi + 1] - 18, 300, posts[pi + 1] - 46, 300], 'rgba(40,28,18,0.75)'); }
    }
    rect(g, 0, 296, W, 18, '#3a2a1c'); rect(g, 0, 296, W, 3, hi(0.12));
    var HW = [];
    for (var hw = 0; hw < 3; hw++) { var wx = 150 + hw * 640; HW.push(sashWindow(g, q, wx, 150, 170, 110, { cols: 2, rows: 2, frame: '#3a2a1c', fw: 10, mw: 7, sill: false, depth: 10, sillSnow: 18, seed: 31 + hw, vo: { seed: 41 + hw, hz: 0.75, hills: false } })); }
    // 墙上的油漆字（褪色）与剧组贴的进度表、白板
    if (q.model >= 1) {
      g.save(); g.globalAlpha = 0.35; txt(g, '雾 笛 站  货 物', 1190, 230, 54, '#e8e0c8', { weight: 'bold' }); g.restore();
      paperSheet(g, q, 1080, 330, 170, 120, 0.01, function (x0, y0, w0, h0) { for (var r0 = 0; r0 < 6; r0++) { rect(g, x0 + 8, y0 + 12 + r0 * 17, w0 - 16, 1.5, 'rgba(40,40,50,0.4)'); rect(g, x0 + 10, y0 + 16 + r0 * 17, 30 + (r0 * 23 % 60), 6, r0 === 2 ? 'rgba(200,40,40,0.6)' : 'rgba(40,40,50,0.45)'); } });
      paperSheet(g, q, 1280, 340, 110, 140, -0.03, function (x0, y0, w0) { rect(g, x0, y0, w0, 20, '#2a2a2a'); textLines(g, x0 + 8, y0 + 30, w0 - 16, 7, 14); });
    }
    // 左侧：货物大拉门（关着，下缘透雪光）
    (function () {
      var dx = 60, dy = 330, dw = 360, dh = R.base - 330;
      g.beginPath(); g.rect(dx, dy, dw, dh); texFill(g, q, '#4a3a2a', TX.board);
      rect(g, dx, dy, dw, dh, 'rgba(96,120,104,0.55)'); rect(g, dx, dy, dw, 6, hi(0.2));
      if (q.model >= 1) { txt(g, '3', dx + dw / 2, dy + 80, 64, 'rgba(230,226,210,0.55)', { weight: 'bold', font: 'Arial,sans-serif' }); }
      rect(g, dx - 10, dy - 24, dw + 60, 18, '#2a2a2e'); for (var rl = 0; rl < 2; rl++) circle(g, dx + 60 + rl * 240, dy - 14, 10, '#4a4a52');
      g.beginPath(); g.moveTo(dx, dy); g.lineTo(dx + dw, R.base); stroke(g, 14, lo(0.25)); g.beginPath(); g.moveTo(dx + dw, dy); g.lineTo(dx, R.base); stroke(g, 14, lo(0.25));
      rect(g, dx, R.base - 5, dw, 5, 'rgba(226,232,246,0.85)');
      rect(g, dx + dw - 30, dy + dh * 0.45, 16, 60, '#2a2a2e');
    })();
    // 木箱堆（背景）
    box(g, q, R, 1450, 520, 200, 150, 0.95, { col: '#7a6040', t: TX.boardH });
    box(g, q, R, 1480, 420, 150, 100, 0.95, { col: '#8a7050', t: TX.boardH });
    if (q.model >= 1) { txt(g, '雾笛', 1550, 600, 30, 'rgba(30,20,10,0.6)', { weight: 'bold' }); }
    // ---- 地面（木地板）----
    plankFloor(g, q, R, { pw: 110, seed: 1603, far: '#2a2018', near: '#5a4632', len: 9 });
    if (q.light >= 1) K.ao(g, 0, R.base - 2, W, 40, 30, 0.5, 't');
    // 地上的电缆（黑蛇）与胶带
    if (q.model >= 1) {
      g.lineCap = 'round';
      g.beginPath(); g.moveTo(300, 760); g.bezierCurveTo(500, 900, 700, 780, 900, 840); g.bezierCurveTo(1100, 900, 1200, 980, 1500, 1000); stroke(g, 9, '#101012');
      g.beginPath(); g.moveTo(560, 760); g.bezierCurveTo(600, 980, 900, 1060, 1100, 1080); stroke(g, 7, '#18181a');
      g.beginPath(); g.moveTo(1240, 760); g.bezierCurveTo(1300, 820, 1400, 800, 1480, 860); stroke(g, 6, '#1a1a1e');
      for (var tp = 0; tp < 3; tp++) { var tx2 = 680 + tp * 260, ty2 = 820 + tp * 40; g.save(); g.translate(tx2, ty2); g.rotate(0.1 * tp); rect(g, -30, -10, 60, 20, 'rgba(200,190,150,0.7)'); g.restore(); }
    }
    // ---- 编辑台 + 监视器架 ----
    (function () {
      var x0 = 560, x1 = 1280, ty = 640, by = 772;
      if (q.light >= 1) K.contact(g, (x0 + x1) / 2, by, (x1 - x0) * 0.55, 16, 0.6);
      // 桌腿
      for (var lg = 0; lg < 2; lg++) { var lx = lg ? x1 - 30 : x0 + 10; rect(g, lx, ty + 20, 20, by - ty - 20, '#2a2a2e'); }
      rect(g, x0 + 30, by - 60, x1 - x0 - 60, 8, '#2a2a2e');
      // 桌面
      box(g, q, R, x0, ty, x1 - x0, 22, 0.9, { col: '#6a5a48', t: TX.boardH, frontLo: 0.3 });
      // 监视器架（角钢）
      var mx0 = 596, mx1 = 1084;
      for (var pp = 0; pp < 2; pp++) { var ppx = pp ? mx1 : mx0 - 8; rect(g, ppx, 276, 10, 364 - 0, '#3a3a40'); }
      rect(g, mx0 - 8, 388, mx1 - mx0 + 18, 10, '#3a3a40'); rect(g, mx0 - 8, 520, mx1 - mx0 + 18, 10, '#3a3a40'); rect(g, mx0 - 8, 276, mx1 - mx0 + 18, 8, '#3a3a40');
      if (q.model >= 1) for (var hl = 0; hl < 12; hl++) circle(g, mx0 - 3, 300 + hl * 26, 2, '#141416');
      var S1 = crtMonitor(g, q, 610, 290, 150, 98, 'bars', { seed: 1 });
      var S2 = crtMonitor(g, q, 768, 290, 150, 98, 'frame', { seed: 2 });
      var S3 = crtMonitor(g, q, 926, 290, 150, 98, 'blue', { seed: 3 });
      var S4 = crtMonitor(g, q, 618, 400, 226, 120, 'tc', { side: true, seed: 4 });
      var S5 = crtMonitor(g, q, 852, 400, 226, 120, 'snow', { side: true, seed: 5 });
      SCR = [[S1, '#c8d0ff'], [S2, '#8aa0d0'], [S3, '#4a6aff'], [S4, '#c8c8d0'], [S5, '#c8c8d0']];
      // 两台便携录放机
      vhsDeck(g, q, 648, 642, 190, 74, { tape: true, tc: '0:21:36' });
      vhsDeck(g, q, 846, 642, 190, 74, { tc: '1:02:10' });
      // 编辑控制器（飞梭）、调音台、台本、烟灰缸、咖啡罐
      g.fillStyle = K.lin(g, 0, 600, 0, 640, ['#4a4a52', '#2a2a30']); K.rr(g, 1050, 604, 150, 36, 6); g.fill();
      circle(g, 1160, 620, 15, '#1a1a1e'); circle(g, 1160, 620, 9, '#5a5a62'); for (var eb = 0; eb < 6; eb++) rect(g, 1060 + (eb % 3) * 22, 610 + Math.floor(eb / 3) * 14, 16, 9, eb === 2 ? '#c02020' : '#c8c8cc');
      fillP(g, [1214, 640, 1270, 640, 1262, 620, 1218, 622], '#e8e4d8'); fillP(g, [1220, 632, 1268, 634, 1262, 614, 1224, 614], '#f0ece0');
      ell(g, 610, 640, 26, 7, '#8a8a92'); ell(g, 610, 638, 20, 5, '#3a3a40'); if (q.model >= 1) { for (var bt2 = 0; bt2 < 4; bt2++) { var a = bt2 * 1.3; seg(g, 610 + Math.cos(a) * 6, 637, 610 + Math.cos(a) * 22, 633 + Math.sin(a) * 2, 3, '#e8e0c8'); } }
      g.fillStyle = cylGrad(g, 1040, 22, '#b02a20'); g.fillRect(1040, 600, 22, 40); rect(g, 1040, 610, 22, 10, '#e8e4d8');
      // 桌下：录像带纸箱
      box(g, q, R, 700, by - 70, 160, 64, 0.97, { col: '#8a7a5a' });
      for (var tt = 0; tt < 6; tt++) rect(g, 712 + tt * 24, by - 86, 20, 18, '#141416');
    })();
    // ---- 三脚架与摄像机（左）+ 第二台摄像机放在箱子上 ----
    cameraTripod(g, q, 250, 470, 760, { label: 'CAM 1' });
    // 补光灯（红头灯）在支架上，打向编辑台
    (function () {
      var lx = 470, ly = 300, by = 770;
      if (q.light >= 1) K.contact(g, lx, by, 70, 10, 0.5);
      seg(g, lx, ly + 40, lx, by - 40, 6, '#2a2a30');
      for (var l = -1; l <= 1; l++) seg(g, lx, by - 50, lx + l * 60, by, 5, '#2a2a30');
      g.save(); g.translate(lx, ly); g.rotate(0.35);
      g.fillStyle = K.lin(g, -40, 0, 40, 0, ['#5a1a14', '#a83a2a', '#5a1a14']); K.rr(g, -40, -30, 80, 60, 8); g.fill();
      ell(g, 40, 0, 10, 34, '#fff0d0'); for (var b = 0; b < 4; b++) { g.save(); g.translate(46, 0); g.rotate(-0.7 + b * 0.45); rect(g, 0, -3, 34, 6, '#2a2a2e'); g.restore(); }
      g.restore();
      LAMPXY = [lx + 40 * Math.cos(0.35), ly + 40 * Math.sin(0.35)];
    })();
    // ---- 打印机（右，放在木箱上）----
    box(g, q, R, 1440, 640, 200, 128, 0.95, { col: '#7a6448', t: TX.boardH });
    (function () {
      var x = 1452, by = 640, w = 176, h = 70;
      if (q.light >= 1) K.contact(g, x + w / 2, by, w * 0.55, 6, 0.5);
      g.fillStyle = K.lin(g, 0, by - h, 0, by, ['#e8e4dc', '#c8c4bc', '#8a8680']); K.rr(g, x, by - h, w, h, 8); g.fill();
      fillP(g, [x + 20, by - h, x + w - 20, by - h, x + w - 30, by - h - 44, x + 30, by - h - 44], '#d8d4cc');
      fillP(g, [x + 34, by - h - 4, x + w - 34, by - h - 4, x + w - 40, by - h - 64, x + 40, by - h - 64], '#f4f2ec');
      rect(g, x + 20, by - h * 0.5, w - 40, 8, '#2a2a2e'); fillP(g, [x + 40, by - h * 0.46, x + w - 40, by - h * 0.46, x + w - 30, by - h * 0.2, x + 30, by - h * 0.2], '#f4f2ec');
      circle(g, x + w - 18, by - 16, 4, '#40e060'); rect(g, x + 12, by - 20, 30, 8, '#8a8680');
      // 地上散落的废纸
      if (q.model >= 1) { fillP(g, [1380, 760, 1440, 754, 1446, 790, 1386, 796], '#ece8de'); fillP(g, [1300, 900, 1352, 890, 1362, 920, 1310, 928], '#e4e0d4'); }
    })();
    // ---- 废纸篓（铁丝网）----
    (function () {
      var cx = 1380, by = 880, w = 116, h = 120;
      if (q.light >= 1) K.contact(g, cx, by, w * 0.6, 10, 0.6);
      // 篓里的纸团
      var pr = K.rng(1611);
      for (var p = 0; p < 6; p++) { var px = cx + pr.range(-40, 40), py = by - h + 4 + pr() * 18; g.fillStyle = K.rad(g, px - 6, py - 6, 2, 26, ['#ffffff', '#d8d4c8', '#9a968c']); K.poly(g, [px - 22, py, px - 10, py - 18, px + 12, py - 20, px + 24, py - 4, px + 14, py + 14, px - 12, py + 16]); g.fill(); }
      g.beginPath(); g.moveTo(cx - w / 2, by - h); g.lineTo(cx + w / 2, by - h); g.lineTo(cx + w * 0.4, by); g.lineTo(cx - w * 0.4, by); g.closePath();
      g.fillStyle = 'rgba(30,30,34,0.35)'; g.fill();
      g.strokeStyle = '#3a3a40'; g.lineWidth = 2;
      for (var v = 0; v <= 10; v++) { var u = v / 10; g.beginPath(); g.moveTo(lerp(cx - w / 2, cx + w / 2, u), by - h); g.lineTo(lerp(cx - w * 0.4, cx + w * 0.4, u), by); g.stroke(); }
      for (var hh = 1; hh < 5; hh++) { var yy = by - h + h * hh / 5, ww = lerp(w / 2, w * 0.4, hh / 5); seg(g, cx - ww, yy, cx + ww, yy, 2, '#3a3a40'); }
      ell(g, cx, by - h, w / 2, 8, 'rgba(0,0,0,0)'); K.ellipse(g, cx, by - h, w / 2, 8); stroke(g, 4, '#4a4a52');
      // 一页撕下的台本角（在篓边）
      fillP(g, [cx + 60, by - 4, cx + 100, by - 10, cx + 96, by + 8, cx + 64, by + 12], '#efe9da');
    })();
    // ---- 器材箱（右下，前景）----
    flightCase(g, q, R, 1534, 804, 344, 118, { col: '#b8bcc2', sticker: '#e8d040', text: 'FRAGILE', stencil: '真相追击', k: 0.97 });
    flightCase(g, q, R, 1570, 700, 230, 104, { col: '#2a2a2e', black: true, sticker: '#e8e4d8', text: 'CAM 2', k: 0.97 });
    flightCase(g, q, R, 1810, 740, 90, 64, { col: '#3a3a40', black: true, k: 0.97 });
    // ---- 光照 ----
    var Lm = [
      { x: 560, y: 200, r: 700, ry: 500, c: '#e8f0ff', i: 0.45 },
      { x: 1320, y: 200, r: 700, ry: 500, c: '#e8f0ff', i: 0.4 },
      { x: 840, y: 520, r: 620, ry: 380, c: '#ffc888', i: 0.55, fall: 0.3 },
      { x: 840, y: 400, r: 360, ry: 200, c: '#7a9aff', i: 0.25, q: 1 },
      { x: 960, y: 940, r: 1000, ry: 200, c: '#c8c0b0', i: 0.22 }
    ];
    lightMap(g, q, '#3a3a48', Lm);
    for (var hw2 = 0; hw2 < HW.length; hw2++) windowGlow(g, q, HW[hw2], 0.15);
    for (var sc = 0; sc < SCR.length; sc++) screenGlow(g, q, SCR[sc][0], SCR[sc][1], 0.35);
    glowOn(g, function () { for (var f = 0; f < 2; f++) { var fx = 560 + f * 760; g.fillStyle = 'rgba(240,246,255,0.6)'; g.fillRect(fx - 100, 132, 200, 8); } });
    if (q.light >= 1) { for (var f2 = 0; f2 < 2; f2++) K.glow(g, 560 + f2 * 760, 140, 200, '#e8f0ff', 0.2); }
    if (q.light >= 1) K.glow(g, LAMPXY[0], LAMPXY[1], 160, '#ffd8a0', 0.4);
    shaft(g, q, [LAMPXY[0] + 10, LAMPXY[1] - 30, LAMPXY[0] + 20, LAMPXY[1] + 40, 1100, 760, 720, 520], '#ffe0b0', 0.07, LAMPXY[0], LAMPXY[1], 1000, 640);
    dust(g, q, 1613, 50, 500, 200, 900, 500, '#ffe8c8', 0.3);
    finish(g, q, { vig: 0.5 });
    void rnd;
  }
  var SCR = [], LAMPXY = [0, 0];
  DM.HDBG.def('warehouse', {
    draw: function (g, q) { drawWarehouse(g, q); },
    lights: [LT(560, 140, 240, '#e8f0ff', 0.4, 0.02, 'lamp'), LT(1320, 140, 240, '#e8f0ff', 0.35, 0.02, 'lamp'), LT(500, 310, 180, '#ffd8a0', 0.5, 0, 'lamp'), LT(840, 400, 220, '#8aa0ff', 0.4, 0.15, 'screen')],
    key: { x: 0.2, color: '#f0e8dc', amb: '#2c2e3c', rim: 0.45 },
    outdoor: false
  });

  /* ================================================================
   * 信号所 signal_box —— 杠杆式联锁、闭塞器、冷铁炉、共线电话、记录簿
   * 第三章的关键状态：铁炉冰冷，杠杆根部的润滑油冻成白色、没有扳动痕迹，门把手上的霜完好
   * ================================================================ */
  // 一根联锁杠杆（col 车体颜色；n 编号；pull 是否扳到前面）
  function signalLever(g, q, x, by, top, col, n, o) {
    o = o || {};
    var dx = o.pull ? 60 : -16, tx = x + dx, hy = top + 74;
    // 杆身（扁铁，下宽上窄）
    g.beginPath(); g.moveTo(x - 11, by); g.lineTo(x + 11, by); g.lineTo(tx + 7, hy); g.lineTo(tx - 7, hy); g.closePath();
    g.fillStyle = K.lin(g, x - 12, 0, x + 12, 0, [K.shade(col, -0.5), K.shade(col, 0.25), col, K.shade(col, -0.55)]); g.fill();
    if (q.light >= 1) { g.beginPath(); g.moveTo(x - 6, by); g.lineTo(tx - 3, hy); stroke(g, 2, 'rgba(255,255,255,0.18)'); }
    // 抛光的握柄
    g.fillStyle = cylGrad(g, tx - 7, 14, '#b4b8c0', { spec: 0.55 }); K.rr(g, tx - 7, top, 14, hy - top + 4, 6); g.fill();
    // 握柄旁的锁簧把手 + 拉杆
    var cx = tx + (o.pull ? -14 : 14);
    g.fillStyle = cylGrad(g, cx - 4, 8, '#9a9ea6'); K.rr(g, cx - 4, top + 14, 8, 46, 3); g.fill();
    seg(g, cx, top + 58, lerp(cx, x, 0.5) + (o.pull ? -8 : 8), lerp(top + 58, by, 0.42), 3, '#3a3a40');
    // 铜编号牌
    var py = lerp(hy, by, 0.62), px = lerp(tx, x, 0.62);
    g.fillStyle = brassGrad(g, px - 14, 0, px + 14, 0); K.rr(g, px - 14, py - 12, 28, 24, 3); g.fill();
    if (q.model >= 1) txt(g, '' + n, px, py + 1, 14, '#2a1a08', { weight: 'bold', font: 'Arial,sans-serif' });
    if (o.cloth) {   // 搭在握柄上的擦布
      fillP(g, [tx - 10, top + 30, tx + 12, top + 26, tx + 18, top + 92, tx + 2, top + 110, tx - 14, top + 90], '#c8c0a8');
      if (q.model >= 1) seg(g, tx - 6, top + 40, tx - 2, top + 96, 1.5, 'rgba(90,80,60,0.4)');
    }
  }
  // 闭塞器（木箱 + 圆表盘 + 指针 + 小铃）
  function blockInstrument(g, q, x, y, w, h, o) {
    o = o || {};
    if (q.light >= 1) softRect(g, x + 4, y + 6, w, h, 6, 0.4);
    g.fillStyle = K.lin(g, 0, y, 0, y + h, ['#6a3e22', '#4a2a16', '#2e1a0c']); K.rr(g, x, y, w, h, 5); g.fill();
    if (q.tex > 0) { K.rr(g, x, y, w, h, 5); texOver(g, q, TX.teak, 'overlay', 0.4); }
    bevel(g, x, y, w, h, 4, 0.18, 0.4);
    var cx = x + w / 2, cy = y + h * 0.4, r = w * 0.32;
    circle(g, cx, cy, r + 4, '#1a1a1c'); g.fillStyle = K.rad(g, cx - r * 0.3, cy - r * 0.3, 1, r * 1.2, ['#f4f0e4', '#d4cebe']); g.beginPath(); g.arc(cx, cy, r, 0, TAU); g.fill();
    if (q.model >= 1) {
      g.beginPath(); g.arc(cx, cy, r * 0.82, PI * 1.15, PI * 1.85); stroke(g, r * 0.22, 'rgba(200,60,40,0.55)');
      txt(g, o.label || '', cx, cy + r * 0.45, Math.max(8, r * 0.28), '#2a2a2a');
    }
    var a = -PI / 2 + (o.needle || 0);
    seg(g, cx, cy, cx + Math.cos(a) * r * 0.78, cy + Math.sin(a) * r * 0.78, 3, '#1a1a1c'); circle(g, cx, cy, 4, '#2a2a2e');
    if (q.light >= 1) { g.fillStyle = 'rgba(255,255,255,0.14)'; K.ellipse(g, cx - r * 0.3, cy - r * 0.4, r * 0.5, r * 0.22, -0.4); g.fill(); }
    // 下方的拨把与铃
    rect(g, cx - 4, y + h * 0.74, 8, h * 0.16, '#8a8a92'); circle(g, cx, y + h * 0.74, 6, '#2a2a2e');
    if (o.bell) { g.beginPath(); g.arc(x + w - 14, y + 16, 10, PI, TAU); g.fill(); g.fillStyle = brassGrad(g, x + w - 24, 0, x + w - 4, 0); g.beginPath(); g.arc(x + w - 14, y + 18, 10, PI, TAU); g.fill(); }
  }
  // 挂钟
  function wallClock(g, q, cx, cy, r, hh, mm, o) {
    o = o || {};
    if (q.light >= 1) { circle(g, cx + 5, cy + 7, r + 8, lo(0.3)); }
    circle(g, cx, cy, r + 8, o.rim || '#3a2414'); circle(g, cx, cy, r + 3, '#1a1a1c');
    g.fillStyle = K.rad(g, cx - r * 0.3, cy - r * 0.3, 1, r * 1.3, ['#f6f2e6', '#d8d0bc']); g.beginPath(); g.arc(cx, cy, r, 0, TAU); g.fill();
    for (var i = 0; i < 12; i++) { var a = i / 12 * TAU; seg(g, cx + Math.cos(a) * r * 0.8, cy + Math.sin(a) * r * 0.8, cx + Math.cos(a) * r * 0.92, cy + Math.sin(a) * r * 0.92, i % 3 ? 2 : 4, '#2a2a2a'); }
    var ha = (hh % 12 + mm / 60) / 12 * TAU - PI / 2, ma = mm / 60 * TAU - PI / 2;
    seg(g, cx, cy, cx + Math.cos(ha) * r * 0.5, cy + Math.sin(ha) * r * 0.5, 5, '#1a1a1a');
    seg(g, cx, cy, cx + Math.cos(ma) * r * 0.76, cy + Math.sin(ma) * r * 0.76, 3, '#1a1a1a');
    circle(g, cx, cy, 4, '#8a2020');
    if (q.light >= 1) { g.fillStyle = 'rgba(255,255,255,0.18)'; K.ellipse(g, cx - r * 0.3, cy - r * 0.45, r * 0.5, r * 0.2, -0.4); g.fill(); }
  }
  function drawSignalBox(g, q) {
    setKey(-0.15);
    var R = Room(960, 470, 800, 90, 1000), rnd = K.rng(1701);
    // 天花板
    rect(g, 0, 0, W, 90, '#2e2620');
    if (q.model >= 1) for (var cb = -10; cb < 22; cb++) { var X = cb * 100, t = -90 / (90 - R.vy); seg(g, X, 90, X + (X - R.vx) * t, 0, 2, 'rgba(14,10,6,0.6)'); }
    // 后墙：上半奶油色油漆板，下半深绿护墙板
    g.beginPath(); g.rect(0, 90, W, R.base - 90); texFill(g, q, '#c8bc9c', TX.grey);
    g.save(); g.globalCompositeOperation = 'multiply'; rect(g, 0, 90, W, R.base - 90, '#ece2c4'); g.restore();
    if (q.tex > 0) { g.beginPath(); g.rect(0, 90, W, R.base - 90); texOver(g, q, TX.mottle, 'multiply', 0.22); }
    g.beginPath(); g.rect(0, 560, W, R.base - 560); texFill(g, q, '#2e4234', TX.board);
    g.save(); g.globalCompositeOperation = 'multiply'; rect(g, 0, 560, W, R.base - 560, '#6a907a'); g.restore();
    rect(g, 0, 552, W, 14, '#24382a'); rect(g, 0, 552, W, 3, hi(0.16)); rect(g, 0, 566, W, 4, lo(0.4));
    g.fillStyle = K.lin(g, 0, 90, 0, R.base, [lo(0.35), lo(0.05), lo(0.3)]); g.fillRect(0, 90, W, R.base - 90);
    rect(g, 0, 90, W, 20, '#3a2a1c'); rect(g, 0, 108, W, 4, lo(0.4));
    // 大窗（六列两行），俯视调车场与远处站舍的灯
    var WN = sashWindow(g, q, 480, 132, 960, 268, { cols: 6, rows: 2, frame: '#2e3a30', fw: 18, mw: 9, seed: 17, frostA: 0.45, frostTop: true,
      vo: { seed: 27, hz: 0.36, sky: ['#3e4658', '#5a6276', '#7a8294'], items: [{ k: 'station', x: 0.3, s: 0.72, lit: true }, { k: 'roundhouse', x: 0.76, s: 0.55 }, { k: 'pole', x: 0.12, s: 0.8 }, { k: 'pole', x: 0.55, s: 0.6 }, { k: 'wires', y0: 0.06, y1: 0.12 }, { k: 'car', x: 0.9, s: 0.55, col: '#3a4a3e' }], rails: { n: 5, vx: 0.36 } } });
    // 窗下的仪器架：闭塞器 × 3 + 继电器箱
    rect(g, 460, 520, 760, 16, '#3a2a1c'); rect(g, 460, 520, 760, 3, hi(0.2)); rect(g, 460, 536, 760, 6, lo(0.4));
    for (var br = 0; br < 4; br++) fillP(g, [480 + br * 240, 536, 500 + br * 240, 536, 490 + br * 240, 566, 486 + br * 240, 566], '#2a2a2e');
    blockInstrument(g, q, 520, 442, 110, 78, { label: '港川', needle: -0.7, bell: true });
    blockInstrument(g, q, 650, 442, 110, 78, { label: '雾笛', needle: 0.0 });
    blockInstrument(g, q, 780, 442, 110, 78, { label: '侧线', needle: 0.7, bell: true });
    box(g, q, R, 920, 456, 150, 64, 0.97, { col: '#3a3a40', t: TX.iron });
    if (q.model >= 1) { for (var lp = 0; lp < 5; lp++) circle(g, 944 + lp * 26, 478, 6, lp === 1 ? '#3a1410' : '#1e1e22'); txt(g, '表示灯', 995, 503, 14, '#c8c8c8'); }
    // 线路图板（左墙）
    (function () {
      var x = 112, y = 150, w = 300, h = 170;
      if (q.light >= 1) softRect(g, x + 6, y + 8, w, h, 8, 0.4);
      rect(g, x - 8, y - 8, w + 16, h + 16, '#3a2414'); rect(g, x, y, w, h, '#1a1e22');
      if (q.tex > 0) { g.beginPath(); g.rect(x, y, w, h); texOver(g, q, TX.mottle, 'overlay', 0.2); }
      g.lineCap = 'round';
      seg(g, x + 14, y + 100, x + w - 14, y + 100, 4, '#e8e4d8');
      g.beginPath(); g.moveTo(x + 70, y + 100); g.lineTo(x + 110, y + 60); g.lineTo(x + w - 60, y + 60); stroke(g, 4, '#e8e4d8');
      g.beginPath(); g.moveTo(x + 150, y + 100); g.lineTo(x + 190, y + 140); g.lineTo(x + w - 30, y + 140); stroke(g, 4, '#e8e4d8');
      g.beginPath(); g.arc(x + w - 46, y + 60, 16, 0, TAU); stroke(g, 3, '#e8e4d8');
      if (q.model >= 1) {
        for (var sn = 0; sn < 5; sn++) { var sx = x + 40 + sn * 56; rect(g, sx - 6, y + 82, 12, 10, '#c03020'); txt(g, '' + (sn + 1), sx, y + 116, 11, '#c8c4b8', { font: 'Arial,sans-serif' }); }
        txt(g, '雾笛', x + 30, y + 22, 16, '#c8c4b8'); txt(g, '港川 →', x + w - 44, y + 22, 14, '#c8c4b8');
      }
      seg(g, x + w / 2, y - 8, x + w / 2, y - 30, 2, '#2a2a2e');
    })();
    // 挂钟（停在凌晨——没人上弦）、温度计
    wallClock(g, q, 1530, 220, 54, 4, 52);
    if (q.model >= 1) thermometer(g, q, 1612, 180, 130, 0.08);
    // 共线电话（墙上，挂着）+ 电话旁的振铃码表
    wallPhone(g, q, 1530, 360, 140, 166, { col: '#4a2c18', wireTop: 112 });
    if (q.model >= 1) {
      paperSheet(g, q, 1430, 372, 74, 96, -0.04, function (x0, y0, w0) {
        txt(g, '振铃', x0 + w0 / 2, y0 + 16, 12, '#2a2a2a');
        for (var rc = 0; rc < 3; rc++) { var ry = y0 + 36 + rc * 20; rect(g, x0 + 6, ry - 2, 22, 4, 'rgba(40,40,50,0.6)'); for (var dd = 0; dd < 3; dd++) if (dd <= rc || rc === 0) rect(g, x0 + 34 + dd * 12, ry - 2, (rc === 2 && dd > 0) || (rc === 1 && dd > 0) ? 4 : 9, 4, 'rgba(160,30,30,0.75)'); }
      });
    }
    // 门（右，上部玻璃；门把手上的霜完好）
    var DR = plankDoor(g, q, 1724, 244, 156, 596, { col: '#3a4a3c', frame: '#2a2018', glass: { rows: 2, cols: 2, h: 0.32 }, knob: 'left', frostKnob: true, gap: 'rgba(226,234,246,0.75)', snowIn: true,
      view: function (x0, y0, w0, h0) { yardView(g, q, x0, y0, w0, h0, { seed: 33, hz: 0.5, sky: ['#3e4658', '#5a6276', '#7a8294'], items: [{ k: 'pole', x: 0.4, s: 0.9 }] }); } });
    // 地板
    plankFloor(g, q, R, { pw: 84, seed: 1703, far: '#2a2018', near: '#4e3c2a' });
    if (q.light >= 1) K.ao(g, 0, R.base - 2, W, 40, 30, 0.5, 't');
    // 冷铁炉（左）+ 煤斗
    var ST = ironStove(g, q, R, 240, 880, 210, 384, { col: '#26262c', plate: true, pipe: { wall: true, toY: 404 } });
    if (q.model >= 1) {   // 炉面上的白霜
      g.save(); g.globalAlpha = 0.5; ell(g, ST.cx, ST.top - 2, 70, 6, '#e8eef6'); g.restore();
      (function () { var cx = 420, by = 920; if (q.light >= 1) K.contact(g, cx, by, 60, 8, 0.6);
        fillP(g, [cx - 50, by, cx + 50, by, cx + 60, by - 70, cx - 40, by - 76], '#2a2a2e'); fillP(g, [cx - 40, by - 76, cx + 60, by - 70, cx + 70, by - 96, cx - 30, by - 92], '#1a1a1c');
        for (var cl = 0; cl < 8; cl++) circle(g, cx - 24 + (cl * 37 % 80), by - 80 + (cl * 13 % 10), 8, cl % 2 ? '#141416' : '#2a2a30');
        seg(g, cx + 20, by - 96, cx + 60, by - 150, 6, '#4a4a52'); })();
    }
    // 联锁杠杆架：地板上的铁槽 + 12 根杠杆
    (function () {
      var x0 = 548, x1 = 1196, by = 816;
      var fq = [x0 - 20, by + 18, x1 + 20, by + 18, x1 + 10, by - 22, x0 - 10, by - 22];
      K.poly(g, fq); texFill(g, q, '#2a2a2e', TX.iron); fillP(g, fq, lo(0.15));
      rect(g, x0 - 20, by + 18, x1 - x0 + 40, 12, '#141416'); rect(g, x0 - 20, by + 18, x1 - x0 + 40, 2, hi(0.12));
      var cols = ['#a02018', '#a02018', '#1a1a1c', '#1a1a1c', '#a02018', '#2a4a8a', '#1a1a1c', '#a02018', '#d8d4c8', '#1a1a1c', '#a02018', '#a02018'];
      var n = 12, sp = (x1 - x0) / (n - 1);
      for (var i = 0; i < n; i++) {
        var lx = x0 + i * sp;
        rect(g, lx - 14, by - 18, 28, 30, '#0a0a0c');   // 槽口
        signalLever(g, q, lx, by - 2, 566 + (i % 2) * 4, cols[i], i + 1, { cloth: i === 7 });
        // 冻成白色的润滑油（槽口与扇形齿板上）
        if (q.model >= 1) {
          g.fillStyle = 'rgba(236,238,232,0.9)'; K.ellipse(g, lx, by - 4, 13, 4); g.fill();
          if (q.model >= 2) { var gr = K.rng(1710 + i); for (var k = 0; k < 4; k++) circle(g, lx + gr.range(-12, 12), by - 6 + gr() * 6, 1.6 + gr() * 1.5, 'rgba(244,246,240,0.9)'); }
        }
      }
      if (q.light >= 1) K.contact(g, (x0 + x1) / 2, by + 26, (x1 - x0) * 0.56, 12, 0.5);
    })();
    // 记录簿台（斜面写字台）+ 打开的记录簿 + 铅笔
    (function () {
      var x = 1196, w = 216, ty = 600, fy = 684, by = 900;
      if (q.light >= 1) K.contact(g, x + w / 2, by, w * 0.6, 12, 0.6);
      for (var lg = 0; lg < 2; lg++) { var lx = lg ? x + w - 26 : x + 10; rect(g, lx, fy, 16, by - fy, '#2e2014'); rect(g, lx, fy, 4, by - fy, hi(0.1)); }
      rect(g, x + 14, by - 90, w - 28, 10, '#2e2014');
      var top = [x - 6, fy, x + w + 6, fy, x + w - 4, ty, x + 4, ty];
      K.poly(g, top); texFill(g, q, '#5a3a22', TX.teakH); fillP(g, top, hi(0.08));
      rect(g, x - 6, fy, w + 12, 22, '#3a2414'); rect(g, x - 6, fy, w + 12, 3, hi(0.2));
      // 记录簿（翻开，左右两页）
      var b = [x + 12, fy - 8, x + w - 12, fy - 8, x + w - 20, ty + 8, x + 20, ty + 8];
      fillP(g, [b[0] - 4, b[1] + 4, b[2] + 4, b[3] + 4, b[4] + 4, b[5] - 2, b[6] - 4, b[7] - 2], '#3a1a12');
      fillP(g, [b[0], b[1], x + w / 2, b[1] + 3, x + w / 2, b[5] + 2, b[6], b[7]], '#ece6d6');
      fillP(g, [x + w / 2, b[1] + 3, b[2], b[3], b[4], b[5], x + w / 2, b[5] + 2], '#e6e0d0');
      seg(g, x + w / 2, b[5] + 2, x + w / 2, b[1] + 3, 2, 'rgba(60,40,30,0.4)');
      if (q.model >= 1) for (var ln = 0; ln < 6; ln++) { var yy = ty + 18 + ln * 10; rect(g, x + 28, yy, 70 - (ln % 3) * 10, 2.5, 'rgba(40,40,60,0.55)'); rect(g, x + w / 2 + 8, yy, ln < 3 ? 64 - ln * 8 : 0, 2.5, 'rgba(40,40,60,0.55)'); }
      seg(g, x + w - 40, ty + 50, x + w - 6, ty + 70, 4, '#c8a030');
    })();
    // 吊灯（搪瓷罩，链吊）
    var LP = enamelLamp(g, q, 880, 128, 64, { top: 0, chain: true });
    // ---- 光照 ----
    var Lm = [
      { x: 880, y: 240, r: 760, ry: 560, c: '#ffd29a', i: 0.55, fall: 0.3 },
      { x: 960, y: 260, r: 700, ry: 420, c: '#9aaad0', i: 0.45, fall: 0.35 },
      { pts: [480, 400, 1440, 400, 1700, 1080, 220, 1080], c: '#8a9ac0', i: 0.2, fx0: 0, fy0: 400, fx1: 0, fy1: 1080, q: 1 },
      { x: 1800, y: 900, r: 260, ry: 140, c: '#c8d4ec', i: 0.25, q: 1 }
    ];
    lightMap(g, q, '#3c4050', Lm);
    windowGlow(g, q, WN, 0.12);
    lampGlow(g, q, LP, 0.34);
    // 站舍窗的暖光在玻璃上
    if (q.light >= 1) K.glow(g, WN.gx + WN.gw * 0.3, WN.gy + WN.gh * 0.3, 90, '#ffc070', 0.25);
    dust(g, q, 1707, 36, 560, 140, 800, 500, '#ffe6c0', 0.26);
    finish(g, q, { vig: 0.52 });
    void rnd; void DR;
  }
  DM.HDBG.def('signal_box', {
    draw: function (g, q) { drawSignalBox(g, q); },
    lights: [LT(880, 150, 240, '#ffd29a', 0.45, 0.03, 'lamp'), LT(960, 260, 300, '#a8b8e0', 0.3, 0, 'window')],
    key: { x: -0.15, color: '#e0e4ee', amb: '#2a2e3e', rim: 0.45 },
    outdoor: false
  });

  /* ================================================================
   * 灯塔值守小屋 keeper_hut —— 无人值守化后废弃；只有铁路专用电话还接着
   * 第三章：听筒放歪了，话筒网眼里结着呼气冻成的白霜
   * ================================================================ */
  function drawKeeperHut(g, q) {
    setKey(0.12);
    var R = Room(960, 460, 820, 70, 1000), rnd = K.rng(1801);
    // 天花板：漆成白色的板，水渍
    rect(g, 0, 0, W, 70, '#6a6a68');
    if (q.model >= 1) for (var cb = -10; cb < 22; cb++) { var X = cb * 96, t = -70 / (70 - R.vy); seg(g, X, 70, X + (X - R.vx) * t, 0, 2, 'rgba(40,40,40,0.5)'); }
    // 后墙：剥落的白蓝灰泥 + 下部木护墙板
    g.beginPath(); g.rect(0, 70, W, R.base - 70); texFill(g, q, '#b8c4c8', TX.plaster);
    g.save(); g.globalCompositeOperation = 'multiply'; rect(g, 0, 70, W, R.base - 70, '#c8d6dc'); g.restore();
    if (q.model >= 1) {   // 剥落处露出木条
      var pr = K.rng(1803);
      for (var pk = 0; pk < M(q, 0, 6, 10); pk++) {
        var px = [460, 1100, 1480, 140, 760, 1580, 980, 300, 1250, 1840][pk], py = [140, 470, 120, 520, 500, 520, 110, 470, 330, 160][pk];
        var pw = 50 + pr() * 70, ph = 30 + pr() * 40, pts = [], rr = 1;
        for (var a = 0; a < 16; a++) { var an = a / 16 * TAU; rr = Math.max(0.45, Math.min(1.15, rr + pr.range(-0.22, 0.22))); pts.push(px + Math.cos(an) * pw * rr * 0.5, py + Math.sin(an) * ph * rr * 0.5); }
        K.poly(g, pts); g.fillStyle = 'rgba(120,108,92,0.75)'; g.fill();
        if (q.model >= 2) { g.save(); K.poly(g, pts); g.clip(); for (var lt = py - ph; lt < py + ph; lt += 10) rect(g, px - pw, lt, pw * 2, 3.5, 'rgba(60,46,32,0.4)'); g.restore(); }
        g.save(); g.translate(1, 2); K.poly(g, pts); g.restore(); stroke(g, 2, 'rgba(250,252,252,0.35)');
      }
    }
    g.beginPath(); g.rect(0, 580, W, R.base - 580); texFill(g, q, '#4a4038', TX.grey);
    rect(g, 0, 572, W, 14, '#3a322a'); rect(g, 0, 572, W, 3, hi(0.15)); rect(g, 0, 586, W, 4, lo(0.4));
    g.fillStyle = K.lin(g, 0, 70, 0, R.base, [lo(0.3), lo(0.05), lo(0.25)]); g.fillRect(0, 70, W, R.base - 70);
    // 墙角的水渍与霉
    if (q.light >= 1) { K.blob(g, 1580, 120, 160, '#5a5a48', 0.25); K.blob(g, 80, 560, 140, '#4a4a3a', 0.2); }
    // 窗：雾中的白色灯塔与海
    var WN = sashWindow(g, q, 566, 176, 468, 258, { cols: 2, rows: 2, frame: '#5a6a72', fw: 16, seed: 19, frostA: 0.35,
      view: function (x0, y0, w0, h0) {
        yardView(g, q, x0, y0, w0, h0, { seed: 29, hz: 0.6, sea: true, sky: ['#6e7888', '#8e98a6', '#aab0ba'], items: [{ k: 'pole', x: 0.12, s: 0.5 }] });
        g.save(); g.beginPath(); g.rect(x0, y0, w0, h0); g.clip();
        // 岬角的岩地与白色灯塔（近，占满窗的右半）
        var cx = x0 + w0 * 0.64, by = y0 + h0 * 0.9, tw = w0 * 0.15, th = h0 * 0.74;
        fillP(g, [x0 + w0 * 0.3, y0 + h0, x0 + w0 * 0.42, by - 6, x0 + w0 * 0.8, by - 10, x0 + w0, by + 4, x0 + w0, y0 + h0], '#4a4e56');
        fillP(g, [x0 + w0 * 0.36, by + 2, x0 + w0 * 0.46, by - 10, x0 + w0 * 0.78, by - 14, x0 + w0 * 0.9, by - 2], '#e2e8f0');
        g.fillStyle = K.lin(g, cx - tw / 2, 0, cx + tw / 2, 0, ['#c8ced6', '#f4f6f8', '#e2e6ea', '#9aa2ae']);
        K.poly(g, [cx - tw / 2, by, cx + tw / 2, by, cx + tw * 0.33, by - th, cx - tw * 0.33, by - th]); g.fill();
        for (var dw = 0; dw < 3; dw++) rect(g, cx - 3, by - th * (0.3 + dw * 0.22), 6, 10, '#4a505a');
        rect(g, cx - tw * 0.5, by - th - 5, tw, 6, '#2a2e36'); if (q.model >= 1) for (var rl = 0; rl < 7; rl++) rect(g, cx - tw * 0.48 + rl * tw * 0.155, by - th - 15, 1.5, 10, '#2a2e36');
        rect(g, cx - tw * 0.5, by - th - 16, tw, 2, '#2a2e36');
        rect(g, cx - tw * 0.24, by - th - 32, tw * 0.48, 18, '#d8c890');
        fillP(g, [cx - tw * 0.3, by - th - 32, cx + tw * 0.3, by - th - 32, cx, by - th - 46], '#2a2e36');
        fillP(g, [x0 + w0 * 0.47, by - 8, x0 + w0 * 0.58, by - 34, x0 + w0 * 0.58, by - 8], '#c8ccd4'); rect(g, x0 + w0 * 0.47, by - 34, w0 * 0.11, 26, '#b8bcc4');
        g.fillStyle = K.lin(g, 0, y0, 0, y0 + h0, ['rgba(210,216,226,0.5)', 'rgba(210,216,226,0.18)', 'rgba(210,216,226,0.34)']); g.fillRect(x0, y0, w0, h0);
        if (q.light >= 1) K.glow(g, cx, by - th - 23, 70, '#fff0c0', 0.55);
        g.restore();
      } });
    // 墙上：潮汐表、海图、气压计
    if (q.model >= 1) {
      paperSheet(g, q, 1090, 170, 140, 190, 0.02, function (x0, y0, w0, h0) {
        txt(g, '潮汐表 12月', x0 + w0 / 2, y0 + 16, 13, '#2a2a2a');
        for (var r0 = 0; r0 < 12; r0++) { var yy = y0 + 32 + r0 * 12; rect(g, x0 + 8, yy, 20, 3, 'rgba(40,40,50,0.5)'); rect(g, x0 + 36, yy, 40, 3, 'rgba(40,40,50,0.4)'); rect(g, x0 + 84, yy, 40, 3, 'rgba(40,40,50,0.4)'); }
        g.strokeStyle = 'rgba(30,60,160,0.6)'; g.lineWidth = 2; g.beginPath();
        for (var c0 = 0; c0 <= 20; c0++) { var px2 = x0 + 8 + c0 * (w0 - 16) / 20, py2 = y0 + h0 - 20 + Math.sin(c0 * 0.6) * 8; if (c0) g.lineTo(px2, py2); else g.moveTo(px2, py2); } g.stroke();
      }, '#e2dccc');
      paperSheet(g, q, 1290, 150, 220, 150, -0.015, function (x0, y0, w0, h0) {
        g.fillStyle = '#c8d4d0'; g.fillRect(x0, y0, w0, h0);
        g.beginPath(); g.moveTo(x0, y0 + h0 * 0.6); g.bezierCurveTo(x0 + w0 * 0.3, y0 + h0 * 0.4, x0 + w0 * 0.5, y0 + h0 * 0.8, x0 + w0, y0 + h0 * 0.3); g.lineTo(x0 + w0, y0 + h0); g.lineTo(x0, y0 + h0); g.closePath(); g.fillStyle = '#d8ccaa'; g.fill();
        for (var dd = 0; dd < 14; dd++) txt(g, '' + (5 + dd % 7 * 3), x0 + 16 + (dd * 53 % (w0 - 30)), y0 + 14 + (dd * 29 % (h0 * 0.5)), 9, 'rgba(40,60,80,0.6)', { font: 'Arial,sans-serif' });
        circle(g, x0 + w0 * 0.72, y0 + h0 * 0.36, 5, '#a02020');
      }, '#d8dcd4');
    }
    // 左上：搁架（文件夹、罐子、船用灯、绳）
    (function () {
      var x = 80, w = 320;
      var lv = [250, 398];
      for (var i = 0; i < lv.length; i++) {
        rect(g, x - 6, lv[i], w + 12, 14, '#4a3a2a'); rect(g, x - 6, lv[i], w + 12, 3, hi(0.18)); rect(g, x - 6, lv[i] + 14, w + 12, 5, lo(0.4));
        fillP(g, [x + 10, lv[i] + 14, x + 26, lv[i] + 14, x + 14, lv[i] + 44, x + 10, lv[i] + 44], '#2a2a2e'); fillP(g, [x + w - 26, lv[i] + 14, x + w - 10, lv[i] + 14, x + w - 10, lv[i] + 44, x + w - 14, lv[i] + 44], '#2a2a2e');
      }
      // 上层：文件夹（褪色）
      var bc = ['#3a4a6a', '#6a2a22', '#3a5a3a', '#7a6a3a', '#3a4a6a', '#5a4a3a'];
      for (var b = 0; b < 7; b++) { var bx = x + 10 + b * 26, bh = 92 - (b % 3) * 8; rect(g, bx, 250 - bh, 22, bh, bc[b % bc.length]); rect(g, bx + 4, 250 - bh + 16, 14, 26, '#e0d8c4'); rect(g, bx + 20, 250 - bh, 2, bh, lo(0.3)); }
      g.save(); g.translate(x + 206, 250); g.rotate(-0.35); rect(g, 0, -86, 22, 86, '#5a4a3a'); g.restore();
      tinCan(g, q, x + 280, 250, 44, 56, '#7a2a22');
      // 下层：船用灯（铜）、绳卷、罐
      (function () { var cx = x + 64, by = 398;
        if (q.light >= 1) K.contact(g, cx, by, 34, 5, 0.6);
        g.fillStyle = brassGrad(g, cx - 30, 0, cx + 30, 0); K.rr(g, cx - 30, by - 16, 60, 16, 4); g.fill();
        g.fillStyle = 'rgba(200,210,220,0.45)'; K.rr(g, cx - 24, by - 82, 48, 66, 8); g.fill();
        for (var gb = 0; gb < 3; gb++) seg(g, cx - 18 + gb * 18, by - 82, cx - 18 + gb * 18, by - 16, 3, '#6a5020');
        g.fillStyle = brassGrad(g, cx - 28, 0, cx + 28, 0); fillP(g, [cx - 28, by - 82, cx + 28, by - 82, cx + 14, by - 106, cx - 14, by - 106], '#8a6a30'); g.fillStyle = brassGrad(g, cx - 28, 0, cx + 28, 0); K.poly(g, [cx - 28, by - 82, cx + 28, by - 82, cx + 14, by - 106, cx - 14, by - 106]); g.fill();
        g.beginPath(); g.arc(cx, by - 112, 12, PI, TAU); stroke(g, 3, '#6a5020'); })();
      (function () { var cx = x + 170, cy = 370; for (var r = 0; r < 5; r++) { K.ellipse(g, cx, cy, 44 - r * 6, 26 - r * 4); stroke(g, 6, r % 2 ? '#8a7450' : '#a68a60'); } })();
      tinCan(g, q, x + 262, 398, 40, 50, '#3a5a6a'); tinCan(g, q, x + 300, 398, 30, 36, '#8a8a7a');
      if (q.model >= 1) { cobweb(g, x - 6, 120, 80, 0, PI / 2, 0.2); }
    })();
    // 门（右，风化的蓝漆门）
    var DR = plankDoor(g, q, 1694, 246, 176, 594, { col: '#4a5a66', frame: '#3a3a3a', paint: '#a8c0d0', brace: true, latch: true, knob: 'left', gap: 'rgba(214,222,234,0.7)' });
    // 门边的油布雨衣（挂钩）
    if (q.model >= 1) {
      wallHook(g, q, 1600, 300, 1.2);
      g.beginPath(); g.moveTo(1590, 304); g.bezierCurveTo(1540, 360, 1550, 520, 1530, 620); g.lineTo(1650, 626); g.bezierCurveTo(1640, 520, 1650, 360, 1612, 304); g.closePath();
      g.fillStyle = K.lin(g, 1530, 0, 1650, 0, ['#6a5a1a', '#b49a3a', '#8a7428', '#4a3e12']); g.fill();
      seg(g, 1592, 330, 1580, 600, 2, 'rgba(40,30,10,0.4)');
    }
    // 地板（风化的灰木，地上有吹进来的沙与雪）
    plankFloor(g, q, R, { pw: 86, seed: 1805, far: '#3a3632', near: '#5e5850' });
    if (q.light >= 1) K.ao(g, 0, R.base - 2, W, 40, 30, 0.5, 't');
    if (q.model >= 1) { g.save(); g.globalAlpha = 0.5; K.blob(g, 1760, 870, 120, '#c8bc9c', 0.6); K.blob(g, 1700, 920, 80, '#d8ccac', 0.5); g.restore(); if (q.model >= 1) { var sr = K.rng(1806); for (var sd = 0; sd < 7; sd++) ell(g, 1720 + sr() * 140, 850 + sr() * 20, 18 + sr() * 30, 4 + sr() * 4, 'rgba(226,232,242,0.45)'); } }
    // 锈铁炉（冷，炉门关着）
    var ST = ironStove(g, q, R, 280, 884, 196, 360, { col: '#3a2e28', plate: true, pipe: { wall: true, toY: 486 } });
    if (q.tex > 0) { g.beginPath(); g.rect(190, ST.top, 180, 300); g.save(); g.clip(); texOver(g, q, TX.rust, 'overlay', 0.35); g.restore(); }
    // 墙上电话（铁路专用，听筒放歪，话筒网眼结霜）
    wallPhone(g, q, 1210, 362, 140, 160, { col: '#4a2c18', off: true, frostMouth: true, wireTop: 330 });
    g.beginPath(); g.moveTo(1322, 330); g.lineTo(1536, 330); g.lineTo(1536, 70); stroke(g, 3, '#1a1a1c'); if (q.model >= 1) { for (var cl = 0; cl < 2; cl++) rect(g, 1400 + cl * 100, 325, 6, 10, '#d8d4c8'); rect(g, 1531, 200, 10, 6, '#d8d4c8'); }
    // 写字台 + 椅子
    (function () {
      var x0 = 960, x1 = 1530, ty = 600, by = 900;
      if (q.light >= 1) K.contact(g, (x0 + x1) / 2, by, (x1 - x0) * 0.55, 16, 0.65);
      var D = box(g, q, R, x0, ty, x1 - x0, 30, 0.88, { col: '#5a4632', t: TX.boardH, frontLo: 0.3 });
      // 抽屉柜（右）+ 腿（左）
      box(g, q, R, x1 - 190, ty + 30, 180, by - ty - 30, 0.95, { col: '#4e3c2a', t: TX.board, topFace: false });
      for (var dr = 0; dr < 3; dr++) { var dy = ty + 44 + dr * 84; groove(g, x1 - 180, dy, 160, 74, 4, 0.4); rect(g, x1 - 120, dy + 32, 40, 8, '#8a8a90'); }
      rect(g, x0 + 10, ty + 30, 22, by - ty - 30, '#3a2a1c'); rect(g, x0 + 10, ty + 30, 5, by - ty - 30, hi(0.1));
      // 桌上：记录簿（合着）、熄灭的油灯、搪瓷杯、望远镜
      var tyy = ty + 4;
      g.save(); g.translate(1040, tyy - 2); fillP(g, [0, 0, 150, 0, 140, -18, -6, -16], '#2a3a5a'); rect(g, 0, 0, 150, 8, '#1a2a44'); rect(g, 0, 0, 150, 2, '#e8e0c8'); g.restore();
      (function () { var cx = 1250, bb = tyy; if (q.light >= 1) K.contact(g, cx, bb, 40, 6, 0.6);
        ell(g, cx, bb - 6, 34, 8, '#6a5a3a'); g.fillStyle = cylGrad(g, cx - 30, 60, '#8a7040'); g.beginPath(); g.moveTo(cx - 32, bb - 6); g.quadraticCurveTo(cx - 38, bb - 40, cx - 16, bb - 46); g.lineTo(cx + 16, bb - 46); g.quadraticCurveTo(cx + 38, bb - 40, cx + 32, bb - 6); g.closePath(); g.fill();
        g.fillStyle = 'rgba(210,220,230,0.4)'; g.beginPath(); g.moveTo(cx - 16, bb - 46); g.bezierCurveTo(cx - 36, bb - 80, cx - 22, bb - 120, cx - 12, bb - 136); g.lineTo(cx + 12, bb - 136); g.bezierCurveTo(cx + 22, bb - 120, cx + 36, bb - 80, cx + 16, bb - 46); g.closePath(); g.fill();
        g.beginPath(); g.moveTo(cx - 16, bb - 46); g.bezierCurveTo(cx - 36, bb - 80, cx - 22, bb - 120, cx - 12, bb - 136); stroke(g, 1.5, 'rgba(240,244,250,0.5)');
        rect(g, cx - 3, bb - 64, 6, 14, '#2a2a2a'); })();
      (function () { var cx = 1150, bb = tyy; g.fillStyle = cylGrad(g, cx - 20, 40, '#e0e4e8'); g.fillRect(cx - 20, bb - 40, 40, 40); ell(g, cx, bb - 40, 20, 5, '#3a3a3a'); rect(g, cx - 20, bb - 40, 40, 4, '#2a4a8a'); g.beginPath(); g.arc(cx + 22, bb - 22, 10, -PI / 2, PI / 2); stroke(g, 4, '#d8dce0'); })();
      if (q.model >= 1) { g.save(); g.translate(1390, tyy - 10); g.rotate(-0.12); g.fillStyle = vcylGrad(g, -9, 18, '#2a2a2e'); g.fillRect(-60, -9, 110, 18); g.fillStyle = brassGrad(g, 0, -11, 0, 11); g.fillRect(40, -11, 24, 22); g.fillRect(-64, -8, 10, 16); g.restore(); }
      void D;
    })();
    // 椅子（拉开，背对镜头）
    (function () {
      var cx = 1180, seat = 760, by = 960;
      if (q.light >= 1) K.contact(g, cx, by, 90, 12, 0.6);
      for (var l = -1; l <= 1; l += 2) { rect(g, cx + l * 60 - 6, seat, 12, by - seat, '#3a2a1c'); rect(g, cx + l * 50 - 5, seat, 10, by - seat - 30, '#2a1c12'); }
      fillP(g, [cx - 74, seat, cx + 74, seat, cx + 64, seat - 26, cx - 64, seat - 26], '#6a5038'); rect(g, cx - 74, seat, 148, 14, '#4a3624');
      rect(g, cx - 66, seat - 190, 12, 190, '#4a3624'); rect(g, cx + 54, seat - 190, 12, 190, '#4a3624');
      rect(g, cx - 66, seat - 190, 132, 34, '#5a4430'); rect(g, cx - 66, seat - 120, 132, 16, '#5a4430'); rect(g, cx - 66, seat - 190, 132, 3, hi(0.2));
    })();
    // ---- 光照（阴天雾光，从窗与门缝进来）----
    var Lm = [
      { x: 800, y: 300, r: 900, ry: 600, c: '#b8c4d4', i: 0.62, fall: 0.35 },
      { pts: [566, 440, 1034, 440, 1300, 1080, 360, 1080], c: '#b0bcd0', i: 0.28, fx0: 0, fy0: 440, fx1: 0, fy1: 1080, q: 1 },
      { x: 1780, y: 860, r: 260, ry: 120, c: '#c8d4e8', i: 0.25, q: 1 },
      { x: 240, y: 500, r: 300, ry: 400, c: '#000000', i: 0 }
    ];
    lightMap(g, q, '#4a4e5a', Lm);
    windowGlow(g, q, WN, 0.18, '#c8d0dc');
    shaft(g, q, [580, 190, 1020, 190, 1260, 1000, 480, 1000], '#d4dcec', 0.06, 0, 190, 0, 1000);
    dust(g, q, 1807, 44, 560, 160, 700, 560, '#e6ecf4', 0.3);
    finish(g, q, { vig: 0.56 });
    void rnd; void DR; void ST;
  }
  DM.HDBG.def('keeper_hut', {
    draw: function (g, q) { drawKeeperHut(g, q); },
    lights: [LT(800, 300, 320, '#c0ccdc', 0.35, 0, 'window')],
    key: { x: 0.12, color: '#d8e0ea', amb: '#30343e', rim: 0.4 },
    outdoor: false
  });

  /* ================================================================
   * 冰见洋果子店 shop —— 2001 年关门后的旧店（卷帘门后，积灰）
   * 镜头站在柜台里侧（工房一侧）：左边烤炉，中间柜台与陈列柜（从背面看），右侧墙是卷帘门（侧门没锁，开着一道缝）
   * 变体 open：尾声，2006 年春，港川——另一家明亮的小洋果子店（同样的格局），开着门，柜里摆满蛋糕
   * ================================================================ */
  var SH_VX = 900, SH_VY = 450, SH_BASE = 700, SH_CX = 1520;
  // 右侧墙上的点：k = 深度系数（1 = 后墙角），Y = 后墙等效高度
  function sideP(k, Y) { return [SH_VX + (SH_CX - SH_VX) * k, SH_VY + (Y - SH_VY) * k]; }
  function sideQuad(k0, k1, Y0, Y1) { var a = sideP(k0, Y0), b = sideP(k1, Y0), c = sideP(k1, Y1), d = sideP(k0, Y1); return [a[0], a[1], b[0], b[1], c[0], c[1], d[0], d[1]]; }
  function kAtX(x) { return (x - SH_VX) / (SH_CX - SH_VX); }
  // 横放的瑞士卷（cx, by 底；L 长；r 半径）
  function rollCake(g, q, cx, by, L, r, open, dusty) {
    var sp = open ? '#e8b878' : '#c8b49a', cr = open ? '#fbf6ea' : '#d8d2c4', top = by - r * 2;
    if (q.light >= 1) K.contact(g, cx, by, L * 0.55, 4, 0.55);
    // 盘子
    ell(g, cx, by, L * 0.62, 6, open ? '#f4f4f0' : '#b8b4ac');
    // 卷身
    g.fillStyle = K.lin(g, 0, top, 0, by, [K.shade(sp, 0.25), sp, K.shade(sp, -0.35)]);
    K.rr(g, cx - L / 2, top, L, r * 2, r * 0.9); g.fill();
    // 糖粉（像雾）
    if (q.model >= 1) { g.fillStyle = open ? 'rgba(255,255,255,0.75)' : 'rgba(230,228,222,0.55)'; K.ellipse(g, cx, top + r * 0.35, L * 0.47, r * 0.4); g.fill(); }
    // 切面（右端）：螺旋
    var ex = cx + L / 2 - r * 0.3;
    ell(g, ex, by - r, r * 0.42, r, sp);
    if (q.model >= 1) { g.beginPath(); for (var a = 0; a < 3.2 * TAU; a += 0.3) { var rr = r * 0.9 * a / (3.2 * TAU); var px = ex + Math.cos(a) * rr * 0.42, py = by - r + Math.sin(a) * rr; if (a) g.lineTo(px, py); else g.moveTo(px, py); } stroke(g, r * 0.16, cr); }
    if (open && q.model >= 1) { for (var b = 0; b < 4; b++) { circle(g, cx - L * 0.3 + b * L * 0.18, top + 2, r * 0.22, '#c8202a'); circle(g, cx - L * 0.3 + b * L * 0.18 - 2, top, r * 0.07, 'rgba(255,255,255,0.7)'); } }
    if (dusty) { g.fillStyle = 'rgba(190,186,176,0.35)'; K.rr(g, cx - L / 2, top, L, r * 0.8, r * 0.6); g.fill(); }
  }
  // 圆形蛋糕（侧面看）
  function roundCake(g, q, cx, by, w, h, col, top, open, dusty) {
    if (q.light >= 1) K.contact(g, cx, by, w * 0.6, 4, 0.55);
    ell(g, cx, by, w * 0.62, 6, open ? '#f4f4f0' : '#b8b4ac');
    g.fillStyle = cylGrad(g, cx - w / 2, w, col); g.fillRect(cx - w / 2, by - h, w, h);
    ell(g, cx, by, w / 2, w * 0.1, K.shade(col, -0.2));
    ell(g, cx, by - h, w / 2, w * 0.12, K.shade(col, 0.15));
    if (q.model >= 1) {
      for (var i = 0; i < 7; i++) { var a = i / 7 * PI, px = cx - Math.cos(a) * w * 0.42, py = by - h - Math.sin(a) * w * 0.06; ell(g, px, py - 3, w * 0.06, w * 0.05, open ? '#fffaf0' : '#d8d2c6'); if (top) circle(g, px, py - 8, w * 0.045, top); }
      rect(g, cx - w / 2, by - h * 0.5, w, h * 0.08, open ? 'rgba(255,255,255,0.5)' : 'rgba(220,214,204,0.4)');
    }
    if (dusty) ell(g, cx, by - h, w / 2, w * 0.12, 'rgba(196,192,182,0.6)');
  }
  // 切块蛋糕（三角，侧看）
  function cakeSlice(g, q, cx, by, w, h, sp, cr, top) {
    if (q.light >= 1) K.contact(g, cx, by, w * 0.5, 3, 0.5);
    fillP(g, [cx - w / 2, by, cx + w / 2, by, cx + w / 2, by - h, cx - w / 2 + w * 0.2, by - h], sp);
    rect(g, cx - w / 2 + 2, by - h * 0.55, w - 2, h * 0.14, cr); rect(g, cx - w / 2 + w * 0.18, by - h - 2, w * 0.84, 6, cr);
    if (top) circle(g, cx + w * 0.1, by - h - 6, w * 0.14, top);
  }
  function drawShop(g, q, v) {
    var open = v === 'open';
    setKey(open ? -0.2 : 0.3);
    SH_VX = 900; SH_VY = 450; SH_BASE = 700; SH_CX = 1520;
    var R = Room(SH_VX, SH_VY, SH_BASE, 60, 1200), rnd = K.rng(1901), dusty = !open;
    // ---- 天花板 ----
    rect(g, 0, 0, W, 60, open ? '#d8cebc' : '#2e2a26');
    var kR = kAtX(W + 20), cR = sideP(kR, 60);
    fillP(g, [SH_CX, 60, cR[0], cR[1], cR[0], -400, SH_CX, -400], open ? '#cfc4b0' : '#2a2622');
    // ---- 后墙 ----
    g.beginPath(); g.rect(0, 60, SH_CX, SH_BASE - 60); texFill(g, q, open ? '#e8dcc0' : '#b8a888', TX.wallpaper);
    if (!open) { g.save(); g.globalCompositeOperation = 'multiply'; rect(g, 0, 60, SH_CX, SH_BASE - 60, '#a8a090'); g.restore(); if (q.tex > 0) { g.beginPath(); g.rect(0, 60, SH_CX, SH_BASE - 60); texOver(g, q, TX.mottle, 'multiply', 0.3); } }
    // 下部：左半白瓷砖（烤炉一侧），右半木护墙板
    rect(g, 0, 440, 470, SH_BASE - 440, open ? '#f0eee8' : '#a8a69e');
    if (q.model >= 1) { for (var ty = 440; ty < SH_BASE; ty += 40) rect(g, 0, ty, 470, 2, open ? 'rgba(170,170,165,0.6)' : 'rgba(60,60,58,0.5)'); for (var tx = 0; tx < 470; tx += 40) rect(g, tx, 440, 2, SH_BASE - 440, open ? 'rgba(170,170,165,0.6)' : 'rgba(60,60,58,0.5)'); }
    g.beginPath(); g.rect(470, 520, SH_CX - 470, SH_BASE - 520); texFill(g, q, open ? '#8a5a3a' : '#4a3424', TX.board);
    rect(g, 470, 512, SH_CX - 470, 12, open ? '#6a4228' : '#3a2818'); rect(g, 470, 512, SH_CX - 470, 3, hi(0.2));
    if (!open) { g.fillStyle = K.lin(g, 0, 60, 0, SH_BASE, [lo(0.4), lo(0.1), lo(0.3)]); g.fillRect(0, 60, SH_CX, SH_BASE - 60); }
    else { g.fillStyle = K.lin(g, 0, 60, 0, SH_BASE, [lo(0.12), lo(0), lo(0.1)]); g.fillRect(0, 60, SH_CX, SH_BASE - 60); }
    rect(g, 0, 60, SH_CX, 16, open ? '#a07a54' : '#3a2a1c');
    // 招牌（店内的木匾）
    (function () {
      var x = 660, y = 128, w = 620, h = 100;
      if (q.light >= 1) softRect(g, x + 8, y + 10, w, h, 10, 0.45);
      g.beginPath(); g.rect(x, y, w, h); texFill(g, q, open ? '#6a4024' : '#3e2818', TX.teakH);
      bevel(g, x, y, w, h, 8, 0.2, 0.45);
      var tcol = open ? '#f0d490' : '#a89060';
      txt(g, open ? '洋果子 · 灯' : '冰见洋菓子', x + w / 2, y + h / 2 + 2, 60, tcol, { weight: 'bold' });
      if (q.light >= 1 && open) { g.save(); g.globalCompositeOperation = 'lighter'; txt(g, '洋果子 · 灯', x + w / 2, y + h / 2 + 2, 60, 'rgba(255,220,150,0.25)', { weight: 'bold' }); g.restore(); }
      if (dusty) { rect(g, x, y, w, 6, 'rgba(200,196,186,0.6)'); if (q.model >= 1) cobweb(g, x + w, y, 90, PI * 0.5, PI, 0.22); }
      if (open && q.model >= 1) txt(g, '港川', x + 44, y + h / 2, 20, '#e8d8b0');
    })();
    // 价目板
    (function () {
      var x = 760, y = 258, w = 420, h = 126;
      if (q.light >= 1) softRect(g, x + 5, y + 7, w, h, 6, 0.4);
      rect(g, x - 6, y - 6, w + 12, h + 12, open ? '#7a5030' : '#3a2818'); rect(g, x, y, w, h, open ? '#2a3a30' : '#1e2420');
      var items = open ? [['雾笛卷', '1,200'], ['草莓蛋糕', '320'], ['布丁', '180'], ['泡芙', '150']] : [['雾笛卷', '1,000'], ['草莓蛋糕', '280'], ['布丁', '150'], ['泡芙', '120']];
      for (var i = 0; i < 4; i++) { var cx = x + 20 + (i % 2) * 210, cy = y + 34 + Math.floor(i / 2) * 50; txt(g, items[i][0], cx, cy, 22, open ? '#f4f0e0' : '#9a9a90', { align: 'left' }); txt(g, items[i][1], cx + 186, cy, 20, open ? '#f0d080' : '#8a8670', { align: 'right', font: 'Arial,sans-serif' }); }
      if (dusty) { g.fillStyle = 'rgba(190,186,176,0.18)'; g.fillRect(x, y, w, h); }
    })();
    // 挂历（2001 年，停在关店的那个月）/ 挂钟（停）
    if (q.model >= 1) {
      paperSheet(g, q, 1320, 252, 120, 160, 0.03, function (x0, y0, w0, h0) {
        rect(g, x0, y0, w0, h0 * 0.4, open ? '#e88a8a' : '#8a8478');
        txt(g, open ? '2006' : '2001', x0 + w0 / 2, y0 + 18, 15, '#fff', { font: 'Arial,sans-serif', weight: 'bold' });
        txt(g, open ? '4' : '3', x0 + w0 / 2, y0 + h0 * 0.52, 24, open ? '#c02020' : '#7a3a30', { font: 'Arial,sans-serif', weight: 'bold' });
        for (var r0 = 0; r0 < 5; r0++) for (var c0 = 0; c0 < 7; c0++) rect(g, x0 + 9 + c0 * 15, y0 + h0 * 0.64 + r0 * 10, 8, 4, 'rgba(40,40,50,0.55)');
      }, open ? '#f4f0e8' : '#c8c0aa');
    }
    wallClock(g, q, 560, 190, 46, open ? 3 : 7, open ? 10 : 25, { rim: open ? '#8a5a34' : '#2e2016' });
    if (dusty && q.model >= 1) cobweb(g, 0, 76, 130, 0, PI / 2, 0.24);
    // ---- 右侧墙（照片、卷帘门）----
    var SW = [SH_CX, 60, cR[0], cR[1], cR[0], sideP(kR, SH_BASE)[1], SH_CX, SH_BASE];
    K.poly(g, SW); texFill(g, q, open ? '#e4d8bc' : '#9a8c74', TX.plaster);
    fillP(g, SW, open ? 'rgba(80,60,40,0.12)' : lo(0.35));
    rect(g, SH_CX - 4, 60, 8, SH_BASE - 60, lo(0.35));
    // 照片（相框，侧墙上）
    (function () {
      var fq = sideQuad(1.02, 1.28, 262, 382), iq = sideQuad(1.045, 1.255, 274, 370);
      if (q.light >= 1) { g.save(); g.translate(-6, 8); fillP(g, fq, lo(0.35)); g.restore(); }
      fillP(g, fq, open ? '#5a3a20' : '#2e2016');
      g.save(); K.poly(g, iq); g.clip();
      fillP(g, iq, open ? '#d8ccb0' : '#9a9282');
      // 合影：店门前的一家人（剪影般的褪色照片）
      var a = sideP(1.06, 300), b = sideP(1.24, 300), fy = sideP(1.15, 366)[1];
      rect(g, a[0], a[1] - 20, b[0] - a[0], 60, open ? '#b8a888' : '#8a8274');
      for (var pp = 0; pp < 4; pp++) { var pk = 1.09 + pp * 0.045, hp = sideP(pk, 314), ft = sideP(pk, 368), hs = pp === 3 ? 7 : 10; circle(g, hp[0], hp[1], hs * pk, open ? '#5a4a3a' : '#5e564c'); fillP(g, [hp[0] - hs * 1.3, hp[1] + hs, hp[0] + hs * 1.3, hp[1] + hs, ft[0] + hs, ft[1], ft[0] - hs, ft[1]], open ? '#6a5a4a' : '#6a6256'); }
      if (dusty) fillP(g, iq, 'rgba(200,196,186,0.25)');
      g.restore();
      void fy;
    })();
    // 卷帘门（侧墙，k 1.339..1.645 之外延伸到画面外）
    var k0 = kAtX(1730), k1 = 2.2;
    var SQ = sideQuad(k0, k1, 196, SH_BASE);
    if (!open) {
      K.poly(g, SQ); g.fillStyle = '#6a6c70'; g.fill();
      // 横向的板条
      var nS = M(q, 12, 24, 36);
      for (var si = 0; si < nS; si++) {
        var Y = 196 + (SH_BASE - 196) * si / nS, Y2 = 196 + (SH_BASE - 196) * (si + 1) / nS;
        var sq = sideQuad(k0, k1, Y, Y2);
        K.poly(g, sq); g.fillStyle = K.lin(g, 0, sq[1], 0, sq[7], ['#8a8c92', '#5a5c62', '#3a3c42']); g.fill();
        var l0 = sideP(k0, Y2), l1 = sideP(k1, Y2); seg(g, l0[0], l0[1], l1[0], l1[1], 1.5, 'rgba(20,20,24,0.7)');
      }
      if (q.tex > 0) { K.poly(g, SQ); g.save(); g.clip(); texOver(g, q, TX.rust, 'overlay', 0.3); g.restore(); }
      // 板条缝里漏进来的雪光（细线）
      if (q.light >= 1) glowOn(g, function () { for (var sl = 0; sl < 6; sl++) { var Ys = 250 + sl * 74, p0 = sideP(k0 + 0.02, Ys), p1 = sideP(k1, Ys); seg(g, p0[0], p0[1], p1[0], p1[1], 1.5, 'rgba(190,210,240,0.35)'); } });
      // 侧门（开着一道缝）：门框、门扇、门外的雪光
      var dk0 = kAtX(1760), dk1 = kAtX(1880);
      var DQ = sideQuad(dk0, dk1, 380, SH_BASE);
      fillP(g, DQ, '#1a1c22');
      var gapK = dk0 + 0.035;
      var GQ = sideQuad(dk0, gapK, 380, SH_BASE);
      fillP(g, GQ, '#dfe8f6');
      fillP(g, sideQuad(gapK, dk1, 380, SH_BASE), '#5a5c62');
      var dh = sideP(gapK + 0.02, 560); rect(g, dh[0], dh[1] - 6, 18, 12, '#2a2a2e');
      K.poly(g, DQ); stroke(g, 4, '#2a2a2e');
      // 卷帘箱
      fillP(g, sideQuad(k0 - 0.02, k1, 150, 196), '#3a3c42');
    } else {
      // 开着的玻璃门 + 门外的春日（对面的房子、行道树、人行道、阳光）
      var OQ = sideQuad(k0, k1, 196, SH_BASE);
      g.save(); K.poly(g, OQ); g.clip();
      g.fillStyle = K.lin(g, 0, 0, 0, 700, ['#9ccbea', '#cfe6f4', '#f4f0e0']); g.fillRect(1600, -200, 400, 1300);
      fillP(g, [1700, 300, 1940, 270, 1940, 700, 1700, 700], '#c2ae90');
      for (var bw = 0; bw < 3; bw++) for (var bwr = 0; bwr < 2; bwr++) { rect(g, 1786 + bw * 52, 330 + bwr * 100, 34, 58, '#4a3a2a'); rect(g, 1790 + bw * 52, 334 + bwr * 100, 26, 50, '#6a8aa0'); }
      fillP(g, [1700, 286, 1940, 250, 1940, 274, 1700, 306], '#6a4a32');
      g.fillStyle = K.lin(g, 0, 640, 0, 1080, ['#c8c0b0', '#e8e0cc']); K.poly(g, [1700, 640, 1940, 610, 1940, 1100, 1700, 1100]); g.fill();
      seg(g, 1860, 690, 1860, 420, 10, '#5a4030');
      for (var tr = 0; tr < 7; tr++) K.blob(g, 1800 + (tr % 3) * 54, 300 + Math.floor(tr / 3) * 56, 72, ['#5a9a48', '#f0b8c8', '#7ab858'][tr % 3], 0.95);
      g.fillStyle = 'rgba(255,244,210,0.12)'; g.fillRect(1600, -200, 400, 1300);
      g.restore();
      var fA = sideP(k0, 196), fB = sideP(k0, SH_BASE); seg(g, fA[0], fA[1], fB[0], fB[1], 16, '#7a5a3a');
      // 推开的玻璃门扇（朝里打开，几乎正对镜头）
      var dx = 1742, dw2 = 120, dy0 = 206, dy1 = 846;
      var DQ2 = [dx, dy0, dx + dw2, dy0 - 40, dx + dw2, dy1 + 26, dx, dy1];
      fillP(g, DQ2, 'rgba(160,200,220,0.16)');
      if (q.light >= 1) glowOn(g, function () { g.fillStyle = 'rgba(255,250,230,0.1)'; K.poly(g, [dx + 14, dy0 + 10, dx + 44, dy0, dx + 24, dy1 - 40, dx + 10, dy1 - 30]); g.fill(); });
      K.poly(g, DQ2); stroke(g, 14, '#8a6a46');
      seg(g, dx, dy1 - 120, dx + dw2, dy1 - 100, 12, '#8a6a46');
      g.fillStyle = cylGrad(g, dx + dw2 - 26, 8, '#d8b870'); g.fillRect(dx + dw2 - 26, 470, 8, 100);
      // 挂牌「营业中」
      seg(g, dx + 40, 270, dx + 60, 246, 2, '#5a4030'); seg(g, dx + 80, 266, dx + 60, 246, 2, '#5a4030');
      rect(g, dx + 26, 268, 70, 34, '#f4ece0'); rect(g, dx + 26, 268, 70, 34, 'rgba(0,0,0,0)'); txt(g, '营业中', dx + 61, 286, 18, '#c03020', { weight: 'bold' });
      fillP(g, sideQuad(k0 - 0.02, k1, 160, 196), '#8a6a4a');
    }
    // ---- 地板（黑白方砖）----
    (function () {
      var fp = [0, SH_BASE, SH_CX, SH_BASE, W + 20, sideP(kAtX(W + 20), SH_BASE)[1], W + 20, H, 0, H];
      K.poly(g, fp); g.fillStyle = K.lin(g, 0, SH_BASE, 0, H, open ? ['#a8a094', '#d8d0c4'] : ['#2a2a2c', '#4a4846']); g.fill();
      if (q.model >= 1) {
        g.save(); K.poly(g, fp); g.clip();
        var f = 1200, ts = 96, d = [1];
        while (d[d.length - 1] < R.dB + 0.3 && d.length < 14) d.push(f / (f - ts * d.length));
        for (var r = 0; r < d.length - 1; r++) {
          var X0 = 900 - 900 / d[r + 1] - ts, X1 = 900 + 1100 / d[r];
          for (var X = Math.floor(X0 / ts) * ts; X < X1; X += ts) {
            if (((X / ts) + r) % 2 === 0) continue;
            fillP(g, floorQuad(R, X, X + ts, d[r], d[r + 1]), open ? 'rgba(60,56,52,0.75)' : 'rgba(10,10,12,0.6)');
          }
        }
        g.restore();
      }
      if (q.tex > 0) { K.poly(g, fp); g.save(); g.clip(); texOver(g, q, TX.mottle, 'multiply', open ? 0.12 : 0.35); g.restore(); }
      K.poly(g, fp); g.fillStyle = K.lin(g, 0, SH_BASE, 0, H, [[0, lo(0.4)], [0.35, lo(0.1)], [1, lo(0)]]); g.fill();
      if (dusty && q.model >= 1) { var dr = K.rng(1905); for (var fs = 0; fs < 6; fs++) { var fx = 1260 + fs * 80 + dr() * 30, fy = 1040 - fs * 52; ell(g, fx, fy, 16 - fs, 7 - fs * 0.6, 'rgba(160,156,146,0.25)'); } }
    })();
    if (q.light >= 1) K.ao(g, 0, SH_BASE - 2, SH_CX, 34, 26, 0.45, 't');
    // 侧门缝的雪光落在地上（关店）/ 门口的阳光（开店）
    if (q.light >= 1) {
      if (!open) glowOn(g, function () { var a = sideP(kAtX(1760), SH_BASE), b = sideP(kAtX(1760) + 0.035, SH_BASE); g.fillStyle = K.lin(g, a[0], a[1], 1100, 1000, ['rgba(200,220,250,0.3)', 'rgba(200,220,250,0)']); K.poly(g, [a[0], a[1], b[0], b[1], 1300, 1080, 1000, 1080]); g.fill(); });
      else glowOn(g, function () { g.fillStyle = K.lin(g, 1800, 900, 1000, 1080, ['rgba(255,236,190,0.35)', 'rgba(255,236,190,0)']); K.poly(g, [1730, 790, 1940, 880, 1600, 1080, 900, 1080]); g.fill(); });
    }
    // ---- 烤炉（左，双层平炉）----
    (function () {
      var x = 90, y = 330, w = 300, h = 370, by = 790;
      if (q.light >= 1) K.contact(g, x + w / 2, by, w * 0.6, 14, 0.7);
      for (var l = 0; l < 4; l++) { var lx = x + 14 + (l % 2) * (w - 40) + (l > 1 ? 12 : 0); rect(g, lx, y + h, 14, by - y - h - (l > 1 ? 30 : 0), '#2a2a2e'); }
      box(g, q, R, x, y, w, h, 0.86, { col: open ? '#9a9ca2' : '#5e6066', t: TX.iron, frontLo: 0.3 });
      if (q.tex > 0) { g.beginPath(); g.rect(x, y, w, h); g.save(); g.globalCompositeOperation = 'screen'; g.globalAlpha = 0.3; g.fillStyle = '#8a8c92'; g.fill(); g.restore(); }
      rect(g, x, y, w, 56, open ? '#5a5c62' : '#2e3034');
      for (var gd = 0; gd < 3; gd++) { var gx = x + 50 + gd * 90; circle(g, gx, y + 28, 18, '#1a1a1c'); circle(g, gx, y + 28, 14, open ? '#f0ece0' : '#a8a498'); seg(g, gx, y + 28, gx + Math.cos(-2.2 + gd * 0.9 + (open ? 1.4 : 0)) * 11, y + 28 + Math.sin(-2.2 + gd * 0.9 + (open ? 1.4 : 0)) * 11, 2, '#a02020'); }
      for (var dk = 0; dk < 2; dk++) {
        var dy = y + 70 + dk * 150;
        rect(g, x + 16, dy, w - 32, 136, open ? '#7a7c82' : '#45474c'); bevel(g, x + 16, dy, w - 32, 136, 4, 0.2, 0.4);
        rect(g, x + 50, dy + 30, w - 100, 60, '#0e0e10');
        if (open) { g.fillStyle = K.lin(g, 0, dy + 30, 0, dy + 90, ['#5a2a10', '#f09040']); g.fillRect(x + 54, dy + 34, w - 108, 52); for (var tb = 0; tb < 3; tb++) rect(g, x + 64 + tb * 60, dy + 70, 46, 14, '#c8823a'); }
        else if (q.light >= 1) { g.fillStyle = 'rgba(160,170,190,0.15)'; K.poly(g, [x + 60, dy + 30, x + 90, dy + 30, x + 70, dy + 90, x + 50, dy + 90]); g.fill(); }
        g.fillStyle = cylGrad(g, x + 40, w - 80, '#c8ccd2'); K.rr(g, x + 40, dy + 104, w - 80, 12, 6); g.fill();
      }
      if (dusty) { var tq = boxGeo(R, x, y, w, h, 0.86).top; if (tq) { K.poly(g, tq); dustCoat(g, q, 0.5); } rect(g, x, y, w, 4, 'rgba(200,196,186,0.5)'); }
      // 炉上的烤盘与模具
      var ty0 = y - 4;
      for (var m = 0; m < 3; m++) { g.fillStyle = cylGrad(g, x + 30 + m * 80, 64, open ? '#c8ccd0' : '#7a7c80'); g.fillRect(x + 30 + m * 80, ty0 - 26 - m * 6, 64, 22 + m * 6); ell(g, x + 62 + m * 80, ty0 - 26 - m * 6, 32, 6, open ? '#e0e4e8' : '#8a8c90'); }
    })();
    // ---- 柜台 + 陈列柜 ----
    var CT = box(g, q, R, 480, 600, 960, 160, 0.82, { col: open ? '#9a6a44' : '#4e3626', t: TX.boardH, frontLo: 0.35 });
    if (dusty && CT.top) { K.poly(g, CT.top); dustCoat(g, q, 0.35); }
    if (q.model >= 1) { for (var cp = 0; cp < 4; cp++) groove(g, 500 + cp * 236, 624, 212, 116, 5, 0.35); }
    if (q.light >= 1) K.contact(g, 960, 760, 500, 14, 0.6);
    (function () {
      var x = 560, y = 412, w = 800, h = 176, k = 0.93;
      var b = boxGeo(R, x, y, w, h, k);
      // 柜内背板（远侧，朝店堂的一面）与底板
      fillP(g, [b.tl[0], b.tl[1], b.tr[0], b.tr[1], b.br[0], b.br[1], b.bl[0], b.bl[1]], open ? 'rgba(255,248,236,0.5)' : 'rgba(60,56,52,0.6)');
      fillP(g, [x, y + h, x + w, y + h, b.br[0], b.br[1], b.bl[0], b.bl[1]], open ? '#f4ece0' : '#6a6458');
      // 玻璃层板
      var sy = 520;
      fillP(g, [x + 6, sy, x + w - 6, sy, x + w - 14, sy - 10, x + 14, sy - 10], open ? 'rgba(220,236,240,0.6)' : 'rgba(150,160,160,0.45)');
      seg(g, x + 6, sy, x + w - 6, sy, 2, open ? 'rgba(160,200,210,0.9)' : 'rgba(120,130,130,0.8)');
      // 上层：中间是瑞士卷（落灰的模型），两侧圆蛋糕
      rollCake(g, q, 800, sy - 4, 150, 22, open, dusty);
      roundCake(g, q, 640, sy - 4, 86, 46, open ? '#f8f0e4' : '#c8beb0', open ? '#d02030' : '#8a6a64', open, dusty);
      roundCake(g, q, 980, sy - 4, 92, 40, open ? '#8a5030' : '#8a7a6a', open ? '#f0e0c0' : null, open, dusty);
      if (open) { roundCake(g, q, 1110, sy - 4, 80, 44, '#f4c8d0', '#e83a50', true, false); roundCake(g, q, 1240, sy - 4, 84, 36, '#f0e0a0', '#f0a020', true, false); }
      else { roundCake(g, q, 1150, sy - 4, 80, 40, '#b8b0a2', null, false, true); }
      // 下层：切块与布丁（关店时只剩几个褪色的模型和空的价签）
      var ly = 584;
      var sl = open ? 10 : 4;
      for (var s2 = 0; s2 < sl; s2++) {
        var cx = 612 + s2 * (open ? 72 : 170);
        if (s2 % 3 === 2) { g.fillStyle = cylGrad(g, cx - 18, 36, open ? '#f0c060' : '#a89a78'); K.poly(g, [cx - 18, ly, cx + 18, ly, cx + 14, ly - 34, cx - 14, ly - 34]); g.fill(); ell(g, cx, ly - 34, 14, 4, open ? '#6a3010' : '#5a4a3a'); }
        else cakeSlice(g, q, cx, ly, 46, 40, open ? (s2 % 2 ? '#f0d8a0' : '#6a3a20') : '#b8ae9c', open ? '#fffaf0' : '#d0cabe', open ? '#d02030' : null);
      }
      // 价签
      if (q.model >= 1) for (var pt = 0; pt < 5; pt++) { var px = 620 + pt * 160; rect(g, px, ly - 4, 40, 18, open ? '#fffaf0' : '#c8c2b4'); if (open) rect(g, px + 6, ly + 2, 28, 3, '#c02020'); }
      // 柜框（铬条 + 木）
      rect(g, x - 8, y - 10, w + 16, 12, open ? '#c8a878' : '#5a4a3a'); rect(g, x - 8, y + h - 4, w + 16, 14, open ? '#8a6a4a' : '#3a2a1c');
      for (var cl = 0; cl < 2; cl++) { var cxx = cl ? x + w - 4 : x - 4; g.fillStyle = cylGrad(g, cxx - 4, 10, '#a8acb2'); g.fillRect(cxx - 4, y, 10, h); }
      // 背面的推拉玻璃门（两扇，重叠）+ 把手
      for (var gd = 0; gd < 2; gd++) { var gx = x + 6 + gd * (w / 2 - 12); g.strokeStyle = 'rgba(180,190,196,0.7)'; g.lineWidth = 3; g.strokeRect(gx, y + 6, w / 2, h - 14); rect(g, gx + (gd ? 20 : w / 2 - 40), y + h * 0.5, 20, 30, 'rgba(200,206,212,0.8)'); }
      // 玻璃：灰膜、手印、反光
      g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip();
      if (dusty) { g.fillStyle = 'rgba(176,170,160,0.28)'; g.fillRect(x, y, w, h); if (q.tex > 0) { g.beginPath(); g.rect(x, y, w, h); texOver(g, q, TX.mottle, 'screen', 0.12); } if (q.model >= 1) { for (var sm = 0; sm < 3; sm++) { g.beginPath(); g.arc(1040 + sm * 30, 470 + sm * 14, 18, PI * 1.1, PI * 1.9); stroke(g, 10, 'rgba(40,40,44,0.12)'); } } }
      if (q.light >= 1) { g.globalCompositeOperation = 'lighter'; g.fillStyle = open ? 'rgba(255,250,240,0.12)' : 'rgba(200,210,230,0.08)'; K.poly(g, [x + 120, y, x + 200, y, x + 120, y + h, x + 40, y + h]); g.fill(); K.poly(g, [x + 560, y, x + 590, y, x + 520, y + h, x + 490, y + h]); g.fill(); }
      g.restore();
      if (open) { glowOn(g, function () { rect(g, x, y + 2, w, 6, 'rgba(255,250,230,0.6)'); }); }
    })();
    // ---- 柜台上：订货本、收银机、（开店）花瓶与蛋糕盒 ----
    // 订货本（翻开，铅笔）
    (function () {
      var x = 806, by = 612, w = 150;
      if (q.light >= 1) K.contact(g, x + w / 2, by, w * 0.6, 4, 0.5);
      fillP(g, [x - 4, by + 2, x + w + 4, by + 2, x + w - 4, by - 22, x + 4, by - 22], '#2a3a5a');
      fillP(g, [x, by, x + w / 2, by + 1, x + w / 2, by - 20, x + 8, by - 20], open ? '#f8f4ea' : '#d8d0bc');
      fillP(g, [x + w / 2, by + 1, x + w, by, x + w - 8, by - 20, x + w / 2, by - 20], open ? '#f0ece0' : '#cec6b2');
      if (q.model >= 1) for (var ln = 0; ln < 4; ln++) { rect(g, x + 12, by - 17 + ln * 4.5, 52 - ln * 6, 1.5, 'rgba(40,40,60,0.55)'); rect(g, x + w / 2 + 6, by - 17 + ln * 4.5, 50 - ln * 9, 1.5, 'rgba(40,40,60,0.55)'); }
      seg(g, x + w - 30, by - 6, x + w + 22, by - 18, 4, '#c8a030'); rect(g, x + w + 18, by - 21, 6, 6, '#e8a0a0');
      if (dusty) { fillP(g, [x, by, x + w, by, x + w - 8, by - 20, x + 8, by - 20], 'rgba(200,196,186,0.22)'); }
    })();
    // 收银机（机械式）
    (function () {
      var x = 1204, by = 620, w = 150;
      if (q.light >= 1) K.contact(g, x + w / 2, by, w * 0.6, 6, 0.6);
      var col = open ? '#3a5a6a' : '#3a4044';
      // 抽屉
      g.fillStyle = K.lin(g, 0, by - 26, 0, by, [K.shade(col, 0.1), K.shade(col, -0.3)]); g.fillRect(x - 6, by - 26, w + 12, 26);
      rect(g, x + w / 2 - 14, by - 16, 28, 6, '#c8c8cc');
      // 机身（斜面键盘）
      fillP(g, [x, by - 26, x + w, by - 26, x + w - 12, by - 76, x + 10, by - 76], K.shade(col, 0.15));
      if (q.model >= 1) for (var kr = 0; kr < 4; kr++) for (var kc = 0; kc < 7; kc++) { var kx = lerp(x + 16, x + 22, kr / 3) + kc * lerp(18, 16, kr / 3), ky = by - 34 - kr * 11; circle(g, kx, ky, 4, kc === 6 ? '#c02020' : '#e8e4d8'); }
      // 顶部显示（数字牌）+ 侧摇柄
      g.fillStyle = K.lin(g, 0, by - 104, 0, by - 76, [K.shade(col, 0.2), col]); K.rr(g, x + 20, by - 104, w - 40, 30, 4); g.fill();
      rect(g, x + 32, by - 98, w - 64, 18, '#0e0e10');
      txt(g, open ? '1200' : '0000', x + w / 2, by - 89, 14, open ? '#f0f0e0' : '#8a8a80', { font: 'monospace' });
      seg(g, x + w + 6, by - 50, x + w + 26, by - 30, 6, '#2a2a2e'); circle(g, x + w + 26, by - 30, 6, '#8a8a90');
      if (q.light >= 1) rect(g, x + 10, by - 76, w - 20, 2, 'rgba(255,255,255,0.25)');
      if (dusty) { rect(g, x + 20, by - 106, w - 40, 4, 'rgba(200,196,186,0.6)'); fillP(g, [x, by - 26, x + w, by - 26, x + w - 12, by - 76, x + 10, by - 76], 'rgba(200,196,186,0.18)'); }
    })();
    if (open) {
      // 花瓶（郁金香）与蛋糕盒
      (function () { var cx = 600, by = 612; g.fillStyle = cylGrad(g, cx - 14, 28, '#e8eef4'); K.poly(g, [cx - 12, by, cx + 12, by, cx + 16, by - 40, cx - 16, by - 40]); g.fill();
        for (var fl = 0; fl < 5; fl++) { var fx = cx - 30 + fl * 15, fy = by - 92 - (fl % 2) * 14; seg(g, cx, by - 36, fx, fy + 10, 2.5, '#4a8a3a'); ell(g, fx, fy, 8, 11, ['#e84a5a', '#f8c040', '#f080a0'][fl % 3]); } })();
      box(g, q, R, 1000, 576, 110, 36, 0.97, { col: '#f4f0e8' }); rect(g, 1050, 576, 10, 36, '#c02030');
    } else {
      // 落灰的蛋糕盒（叠着）与一只倒扣的玻璃罩
      box(g, q, R, 1000, 580, 100, 32, 0.97, { col: '#b8b0a0' }); box(g, q, R, 1010, 556, 86, 24, 0.97, { col: '#c0b8a8' });
      if (q.model >= 1) txt(g, '冰见', 1050, 597, 13, 'rgba(90,60,40,0.6)');
    }
    // ---- 前景：圆凳 / 地上的东西 ----
    stool(g, q, 330, 900, 1050, 120, { col: open ? '#a87a50' : '#4a3424' });
    if (dusty && q.model >= 1) {
      // 一只翻倒的牛奶箱和散落的传单
      box(g, q, R, 1500, 900, 140, 90, 0.96, { col: '#3a5a8a' });
      fillP(g, [1360, 960, 1430, 950, 1440, 990, 1366, 1000], 'rgba(220,214,200,0.7)');
    }
    // ---- 吊灯 ----
    var L1 = enamelLamp(g, q, 660, 300, 46, { top: 0, col: open ? '#e8d8b0' : '#4a4a44', off: !open });
    var L2 = enamelLamp(g, q, 1200, 300, 46, { top: 0, col: open ? '#e8d8b0' : '#4a4a44', off: !open });
    if (dusty && q.model >= 1) { cobweb(g, 660, 290, 50, PI * 0.1, PI * 0.9, 0.18); }
    // ---- 光照 ----
    var Lm;
    if (open) {
      Lm = [
        { x: 660, y: 380, r: 820, ry: 600, c: '#ffe2b0', i: 0.55, fall: 0.3 },
        { x: 1200, y: 380, r: 820, ry: 600, c: '#ffe2b0', i: 0.55, fall: 0.3 },
        { x: 1700, y: 760, r: 900, ry: 600, c: '#fff4d8', i: 0.6, fall: 0.35 },
        { x: 240, y: 560, r: 380, ry: 300, c: '#ff9a50', i: 0.3, q: 1 }
      ];
      lightMap(g, q, '#a49888', Lm);
      lampGlow(g, q, L1, 0.3); lampGlow(g, q, L2, 0.3);
      if (q.light >= 1) { K.glow(g, 240, 480, 220, '#ff9040', 0.25); K.glow(g, 1840, 500, 420, '#fff0d0', 0.14); }
      shaft(g, q, [1740, 560, 1920, 520, 1920, 900, 1100, 1080, 900, 1080], '#fff0c8', 0.07, 1840, 600, 1100, 1000);
      dust(g, q, 1907, 40, 1100, 200, 800, 700, '#fff4d8', 0.35);
      finish(g, q, { vig: 0.35, inner: 0.5 });
    } else {
      Lm = [
        { x: 1800, y: 640, r: 760, ry: 520, c: '#b0c4e6', i: 0.62, fall: 0.3 },
        { x: 960, y: 420, r: 900, ry: 520, c: '#8a96b0', i: 0.35, fall: 0.4 },
        { pts: [1770, 400, 1800, 400, 1300, 1080, 980, 1080], c: '#c8d8f4', i: 0.35, fx0: 1780, fy0: 500, fx1: 1100, fy1: 1080, q: 1 },
        { x: 960, y: 520, r: 520, ry: 160, c: '#c8c4bc', i: 0.15, q: 1 },
        { x: 240, y: 480, r: 360, ry: 380, c: '#8a94aa', i: 0.22 }
      ];
      lightMap(g, q, '#424452', Lm);
      if (q.light >= 1) K.glow(g, sideP(kAtX(1760) + 0.017, 560)[0], 560, 160, '#c8d8f4', 0.3);
      shaft(g, q, [1760, 400, 1800, 380, 1380, 1080, 980, 1080], '#d4e0f4', 0.08, 1780, 400, 1100, 1080);
      dust(g, q, 1909, 60, 900, 300, 900, 700, '#e4e8f0', 0.32);
      finish(g, q, { vig: 0.6 });
    }
    void rnd;
  }
  DM.HDBG.def('shop', {
    draw: function (g, q, v) { drawShop(g, q, v); },
    lights: function (v) {
      if (v === 'open') return [LT(660, 320, 260, '#ffe2b0', 0.5, 0.02, 'lamp'), LT(1200, 320, 260, '#ffe2b0', 0.5, 0.02, 'lamp'), LT(1820, 500, 360, '#fff0d0', 0.45, 0, 'window')];
      return [LT(1780, 560, 300, '#c0d0f0', 0.45, 0, 'window')];
    },
    key: { x: 0.3, color: '#d8e0ee', amb: '#2c2e3a', rim: 0.45 },
    outdoor: false
  });

})(typeof window !== 'undefined' ? window : globalThis);
