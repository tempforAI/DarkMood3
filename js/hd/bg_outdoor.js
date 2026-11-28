/* DARK MOOD Ⅲ HD 背景：户外（标题、地图、夜行列车、月台、站前、调车场、转车台、海岸小路、灯塔、瞭望廊、落石棚、墓地）
 * ------------------------------------------------------------------
 * 设计坐标 1920x1080（locations.js 锚点 x4）。程序化矢量 + 低分辨率「场」绘制：
 *   - 天空、雪原、海面、远山等大面积柔和色调用 field()：小画布逐像素计算后平滑放大（q.model 决定分辨率与八度）；
 *   - 建筑、铁轨、积雪轮廓、冰柱、高光等用矢量路径，任何分辨率都清晰；
 *   - 材质用 kit 的程序化纹理（texFill / mat），q.tex=0 时回退为纯色渐变；
 *   - q.light：0 只有基本明暗；1 加 AO / 接触阴影 / 光池；2 再加投影、体积光、闪光颗粒、高光边。
 * 舞台：2005 年 12 月，北海道东部的雾笛半岛。铅灰的雪云、灰蓝的鄂霍次克海、积雪的木造洋风站舍、
 *   生锈的铁轨与枕木、灯塔的白、信号的红；暗部偏蓝紫，灯火暖橙。飘落的雪 / 雾由引擎叠加。
 * 兼容：ES5 + Canvas 2D 基础 API；确定性随机（K.rng 固定种子）。
 */
(function (root) {
  'use strict';
  var DM = root.DM = root.DM || {};
  var K = DM.HK;
  if (!K || !DM.HDBG) return;

  var W = 1920, H = 1080, PI = Math.PI, TAU = PI * 2;

  /* ======================= 数学 / 噪声 ======================= */
  function sat(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function sstep(a, b, v) { var t = sat((v - a) / (b - a)); return t * t * (3 - 2 * t); }

  // 本文件私有的快速值噪声（场绘制要算几十万次）
  var NP = new Uint8Array(512), NV = new Float32Array(256);
  (function () {
    var r = K.rng(90311), i;
    for (i = 0; i < 256; i++) { NP[i] = i; NV[i] = r(); }
    for (i = 255; i > 0; i--) { var j = Math.floor(r() * (i + 1)), t = NP[i]; NP[i] = NP[j]; NP[j] = t; }
    for (i = 0; i < 256; i++) NP[i + 256] = NP[i];
  })();
  function vn(x, y) {
    var xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
    xi &= 255; yi &= 255;
    var x1 = (xi + 1) & 255, y1 = (yi + 1) & 255;
    var a = NV[NP[NP[xi] + yi]], b = NV[NP[NP[x1] + yi]], c = NV[NP[NP[xi] + y1]], d = NV[NP[NP[x1] + y1]];
    var u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  }
  function fbm(x, y, oct, seed) {
    var s = 0, amp = 0.5, n = 0, ox = (seed || 0) * 31.7, oy = (seed || 0) * 17.3, nx;
    for (var i = 0; i < oct; i++) {
      s += amp * vn(x + ox, y + oy); n += amp;
      nx = x * 1.6 - y * 1.2; y = x * 1.2 + y * 1.6; x = nx;
      amp *= 0.5; ox += 5.3; oy += 9.1;
    }
    return s / n;
  }

  /* ======================= 颜色 / 随机 ======================= */
  function C(c) { return K.rgb(c); }
  function mixc(a, b, t, al) { return K.mix(a, b, t, al); }
  function RNG(seed) { var r = K.rng(seed); r.gauss = function () { return (r() + r() + r() - 1.5) * 1.15; }; return r; }

  // 雪的配色：受光偏白、阴影偏蓝紫
  var SN = { hi: '#f4f6fb', base: '#dfe4ee', sh: '#a9b2cb', shd: '#7d87a8', haze: '#c9ced9' };
  // 铅灰雪云
  var SKY = { top: '#5b6272', hor: '#c6cad4', dark: '#4c5262', mid: '#848a9a', lit: '#e6e8ee', glow: '#f5f5f8' };
  var SNOW_T = { c1: '#c2cadc', c2: '#f6f8fc', seed: 23 };

  /* ======================= 场绘制 ======================= */
  function field(g, x, y, w, h, rw, rh, fn) {
    rw = Math.max(2, Math.round(rw)); rh = Math.max(2, Math.round(rh));
    var c = K.canvas(rw, rh), cx = c.getContext('2d'), im = cx.createImageData(rw, rh), d = im.data, o = [0, 0, 0, 255], k = 0;
    for (var j = 0; j < rh; j++) {
      var v = (j + 0.5) / rh;
      for (var i = 0; i < rw; i++) {
        o[3] = 255; fn((i + 0.5) / rw, v, o);
        d[k] = o[0]; d[k + 1] = o[1]; d[k + 2] = o[2]; d[k + 3] = o[3]; k += 4;
      }
    }
    cx.putImageData(im, 0, 0);
    g.save(); g.imageSmoothingEnabled = true; g.drawImage(c, x, y, w, h); g.restore();
  }
  function fres(q, base) { return Math.min(q.s, 1.1) * base * (q.model <= 0 ? 0.5 : q.model === 1 ? 0.78 : 1); }

  function texFill(g, q, kind, opts, units, ox, oy, alpha, sx, sy, rot, mode, base) {
    var size = K.tileSize(q, base || units), tile = K.tex(kind, opts, size), pat = g.createPattern(tile, 'repeat');
    g.save();
    if (alpha !== undefined && alpha !== null) g.globalAlpha *= alpha;
    if (mode) g.globalCompositeOperation = mode;
    g.translate(ox || 0, oy || 0);
    if (rot) g.rotate(rot);
    var m = units / tile.width; g.scale(m * (sx || 1), m * (sy || 1));
    g.fillStyle = pat; g.fill();
    g.restore();
  }
  function mat(g, q, fb, kind, opts, units, ox, oy, alpha, sx, sy, rot) {
    if (q.tex <= 0) { g.save(); if (alpha !== undefined && alpha !== null) g.globalAlpha *= alpha; g.fillStyle = fb; g.fill(); g.restore(); return; }
    texFill(g, q, kind, opts, units, ox, oy, alpha, sx, sy, rot);
  }
  // 中性灰的共享纹理（以 overlay 叠在任意底色上）：全部背景共用同几张平铺图，生成一次就进缓存
  var NT = {
    wood:  ['wood', { c1: '#4a4a4a', c2: '#b4b4b4', planks: 4, seed: 8, ring: 2.2 }, 64],
    woodV: ['wood', { c1: '#4a4a4a', c2: '#b4b4b4', planks: 4, seed: 9, ring: 2.2, dir: 'v' }, 96],
    noise: ['noise', { c1: '#5a5a5a', c2: '#a6a6a6', scale: 8, oct: 4, seed: 3, contrast: 1.4 }, 128],
    fine:  ['noise', { c1: '#626262', c2: '#9e9e9e', scale: 16, oct: 3, seed: 5, contrast: 1.6 }, 64],
    rock:  ['rock', { c1: '#3c3c3c', c2: '#bcbcbc', seed: 61 }, 64],
    metal: ['metal', { c1: '#5c5c5c', c2: '#a8a8a8', seed: 17 }, 96],
    paper: ['paper', { c1: '#7a7a7a', c2: '#b0b0b0', seed: 19 }, 128]
  };
  // 在当前路径上叠一层纹理（q.tex=0 时跳过）
  function grain(g, q, name, alpha, units, sx, sy, mode, ox, oy) {
    if (q.tex <= 0) return;
    var rot = null;
    if (name === 'woodV') { name = 'wood'; rot = PI / 2; var tmp = sx; sx = sy; sy = tmp; }
    var t = NT[name];
    texFill(g, q, t[0], t[1], units || t[2], ox || 0, oy || 0, alpha === undefined ? 0.5 : alpha, sx, sy, rot, mode || 'overlay', t[2]);
  }
  // 底色 + 纹理
  function paint(g, q, style, name, alpha, units, sx, sy) { fillP(g, style); if (name) grain(g, q, name, alpha, units, sx, sy); }
  function shadeLin(g, x0, y0, x1, y1, stops, mode) {
    g.save(); if (mode) g.globalCompositeOperation = mode;
    g.fillStyle = K.lin(g, x0, y0, x1, y1, stops); g.fill(); g.restore();
  }
  function ellArc(g, cx, cy, rx, ry, rot, a0, a1, ccw) {
    if (g.ellipse) { g.ellipse(cx, cy, Math.abs(rx), Math.abs(ry), rot, a0, a1, ccw); return; }
    g.save(); g.translate(cx, cy); g.rotate(rot); g.scale(1, ry / rx); g.arc(0, 0, rx, a0, a1, ccw); g.restore();
  }
  function fillP(g, style, a) { g.save(); if (a !== undefined) g.globalAlpha *= a; g.fillStyle = style; g.fill(); g.restore(); }
  function strokeP(g, style, w, a) { g.save(); if (a !== undefined) g.globalAlpha *= a; g.strokeStyle = style; g.lineWidth = w; g.stroke(); g.restore(); }
  function rectP(g, x, y, w, h) { g.beginPath(); g.rect(x, y, w, h); }
  function quad(g, a) { K.poly(g, a); }
  function haze(g, x, y, w, h, color, a0, a1) {
    g.fillStyle = K.lin(g, 0, y, 0, y + h, [[0, K.rgba(color, a0)], [1, K.rgba(color, a1)]]);
    g.fillRect(x, y, w, h);
  }
  function smoothPath(g, pts, closed, noBegin) {
    var n = pts.length / 2;
    if (!noBegin) g.beginPath();
    if (n < 3) { g.moveTo(pts[0], pts[1]); for (var k = 1; k < n; k++) g.lineTo(pts[k * 2], pts[k * 2 + 1]); if (closed) g.closePath(); return; }
    if (closed) {
      g.moveTo((pts[0] + pts[2]) / 2, (pts[1] + pts[3]) / 2);
      for (var i = 1; i <= n; i++) {
        var a = i % n, b = (i + 1) % n;
        g.quadraticCurveTo(pts[a * 2], pts[a * 2 + 1], (pts[a * 2] + pts[b * 2]) / 2, (pts[a * 2 + 1] + pts[b * 2 + 1]) / 2);
      }
      g.closePath();
    } else {
      g.moveTo(pts[0], pts[1]);
      for (var j = 1; j < n - 1; j++) g.quadraticCurveTo(pts[j * 2], pts[j * 2 + 1], (pts[j * 2] + pts[j * 2 + 2]) / 2, (pts[j * 2 + 1] + pts[j * 2 + 3]) / 2);
      g.lineTo(pts[(n - 1) * 2], pts[(n - 1) * 2 + 1]);
    }
  }
  function revPts(a) { var o = []; for (var i = a.length - 2; i >= 0; i -= 2) o.push(a[i], a[i + 1]); return o; }
  function densify(pts, step) {
    var out = [pts[0], pts[1]];
    for (var i = 2; i < pts.length; i += 2) {
      var ax = pts[i - 2], ay = pts[i - 1], bx = pts[i], by = pts[i + 1], d = Math.sqrt((bx - ax) * (bx - ax) + (by - ay) * (by - ay)), n = Math.max(1, Math.round(d / step));
      for (var k = 1; k <= n; k++) out.push(ax + (bx - ax) * k / n, ay + (by - ay) * k / n);
    }
    return out;
  }
  // 起伏的山脊线
  function ridge(x0, x1, step, hf, amp, seed, freq) {
    var pts = [];
    for (var x = x0; x <= x1 + 0.1; x += step) {
      var t = (x - x0) / (x1 - x0);
      pts.push(x, hf(t) - (fbm(x * (freq || 0.01), 3.7, 3, seed) - 0.5) * amp * 2);
    }
    return pts;
  }
  // 折线上按弧长取点：返回 [x, y, 切线x, 切线y]
  function polyLen(P) { var L = 0; for (var i = 2; i < P.length; i += 2) L += Math.sqrt((P[i] - P[i - 2]) * (P[i] - P[i - 2]) + (P[i + 1] - P[i - 1]) * (P[i + 1] - P[i - 1])); return L; }
  function polyAt(P, t) {
    var L = polyLen(P) * sat(t), acc = 0;
    for (var i = 2; i < P.length; i += 2) {
      var dx = P[i] - P[i - 2], dy = P[i + 1] - P[i - 1], d = Math.sqrt(dx * dx + dy * dy);
      if (acc + d >= L || i === P.length - 2) { var f = d > 0 ? sat((L - acc) / d) : 0; return [P[i - 2] + dx * f, P[i - 1] + dy * f, dx / (d || 1), dy / (d || 1)]; }
      acc += d;
    }
    return [P[0], P[1], 1, 0];
  }

  /* ======================= 天空 ======================= */
  // 冬季铅灰雪云：高空云纱 + 有体积的主云层 + 低空碎云。q.model=0 时只用渐变与几团柔边云
  function sky(g, q, o) {
    var X = o.x || 0, Y = o.y || 0, Wd = o.w || W, Hd = o.h || 700, seed = o.seed || 1;
    if (q.model <= 0) {
      g.fillStyle = K.lin(g, 0, Y, 0, Y + Hd, [o.top || SKY.top, mixc(o.top || SKY.top, o.hor || SKY.hor, 0.55), o.hor || SKY.hor]); g.fillRect(X, Y, Wd, Hd);
      var r0 = RNG(seed);
      for (var i = 0; i < 7; i++) K.blob(g, X + r0() * Wd, Y + Hd * (0.1 + r0() * 0.5), 160 + r0() * 220, i % 2 ? (o.dark || SKY.dark) : (o.lit || SKY.lit), 0.22);
      return;
    }
    var top = C(o.top || SKY.top), hor = C(o.hor || SKY.hor), dk = C(o.dark || SKY.dark), md = C(o.mid || SKY.mid), lt = C(o.lit || SKY.lit), gl = C(o.glow || SKY.glow);
    var gx = o.gx === undefined ? 0.3 : o.gx, gy = o.gy === undefined ? 0.35 : o.gy, gw = o.gw || 0.16, dens0 = o.dens || 0;
    var oct = K.byModel(q, 3, 4, 5), lit = q.light > 0, scud = q.model > 1, asp = Wd / Hd;
    var r = fres(q, q.model >= 2 ? 0.16 : 0.13), oct2 = oct - 1;
    field(g, X, Y, Wd, Hd, Wd * r, Hd * r, function (u, v, out) {
      var t = Math.pow(v, 0.9);
      var R = top[0] + (hor[0] - top[0]) * t, G = top[1] + (hor[1] - top[1]) * t, B = top[2] + (hor[2] - top[2]) * t;
      var gn = fbm(u * asp * 2.2 + 3.1, v * 4.4, 2, seed + 7) - 0.5;
      var dx = (u - gx) * asp + gn * 0.22, dy = (v - gy) + gn * 0.12, d2 = dx * dx * 0.45 + dy * dy * 3;
      var gd = Math.exp(-d2 / (gw * gw)), gb = Math.exp(-d2 / (gw * gw * 8));
      R += (gl[0] - R) * gd * 0.5; G += (gl[1] - G) * gd * 0.5; B += (gl[2] - B) * gd * 0.5;
      var hv = fbm(u * asp * 0.9 + 11, v * 7, 3, seed + 21), hvd = sstep(0.45, 0.75, hv) * (0.25 + 0.6 * gb);
      R += (lt[0] - R) * hvd * 0.45; G += (lt[1] - G) * hvd * 0.45; B += (lt[2] - B) * hvd * 0.45;
      var px = u * asp * 1.35, py = v * 3.3, w1 = fbm(px * 0.55, py * 0.75, 2, seed + 3) - 0.5; px += w1 * 1.7; py += w1 * 0.6;
      var n = fbm(px, py, oct, seed), th = 0.47 - 0.12 * (1 - v) + gd * 0.2 + gb * 0.06 - dens0;
      var dens = sstep(th - 0.07, th + 0.05, n);
      if (dens > 0.001) {
        var l = 0;
        if (lit) {
          var lx = gx - u, ly = gy - v - 0.25, ll = Math.sqrt(lx * lx * asp * asp + ly * ly) + 1e-3;
          l = (fbm(px, py, oct2, seed) - fbm(px + lx * asp / ll * 0.1, py + ly / ll * 0.22, oct2, seed)) * 6;
        }
        var thick = sat((n - th) * 3);
        var cr = md[0] + (dk[0] - md[0]) * thick, cg = md[1] + (dk[1] - md[1]) * thick, cb = md[2] + (dk[2] - md[2]) * thick;
        if (l > 0) { var le = sat(l) * (0.35 + 0.65 * gb); cr += (lt[0] - cr) * le; cg += (lt[1] - cg) * le; cb += (lt[2] - cb) * le; }
        else { var sh = sat(-l) * 0.35; cr *= 1 - sh; cg *= 1 - sh; cb *= 1 - sh * 0.8; }
        var hz = v * v * v * 0.75;
        cr += (hor[0] - cr) * hz; cg += (hor[1] - cg) * hz; cb += (hor[2] - cb) * hz;
        R += (cr - R) * dens; G += (cg - G) * dens; B += (cb - B) * dens;
      }
      if (scud) {
        var n3 = fbm(u * asp * 2.6 + 7, v * 9, 3, seed + 11), sd = sstep(0.56, 0.7, n3) * sstep(0.35, 0.9, v) * 0.45;
        if (sd > 0.001) { R += (dk[0] * 1.12 - R) * sd; G += (dk[1] * 1.12 - G) * sd; B += (dk[2] * 1.15 - B) * sd; }
      }
      out[0] = R; out[1] = G; out[2] = B;
    });
  }
  // 夜空（标题、夜行列车）：深蓝渐变 + 云 + 星
  function nightSky(g, q, o) {
    var X = o.x || 0, Y = o.y || 0, Wd = o.w || W, Hd = o.h || 700, seed = o.seed || 5;
    var top = C(o.top || '#0b1022'), hor = C(o.hor || '#2c3552'), cl = C(o.cloud || '#3a4462'), cl2 = C(o.cloudLit || '#6a7898');
    var mx = o.mx === undefined ? -1 : o.mx, my = o.my || 0.2;
    if (q.model <= 0) {
      g.fillStyle = K.lin(g, 0, Y, 0, Y + Hd, [o.top || '#0b1022', mixc(o.top || '#0b1022', o.hor || '#2c3552', 0.6), o.hor || '#2c3552']); g.fillRect(X, Y, Wd, Hd);
    } else {
      var oct = K.byModel(q, 3, 4, 5), asp = Wd / Hd, cov = o.cover === undefined ? 0.5 : o.cover, r = fres(q, 0.16);
      field(g, X, Y, Wd, Hd, Wd * r, Hd * r, function (u, v, out) {
        var t = Math.pow(v, 1.1), R = top[0] + (hor[0] - top[0]) * t, G = top[1] + (hor[1] - top[1]) * t, B = top[2] + (hor[2] - top[2]) * t;
        var px = u * asp * 1.6, py = v * 4, w1 = fbm(px * 0.5, py * 0.7, 2, seed + 3) - 0.5; px += w1 * 1.4; py += w1 * 0.5;
        var n = fbm(px, py, oct, seed), d = sstep(0.62 - cov * 0.25, 0.72 - cov * 0.2, n);
        var ml = 0;
        if (mx >= 0) { var ddx = (u - mx) * asp, ddy = v - my; ml = Math.exp(-(ddx * ddx + ddy * ddy) * 6); }
        var cr = cl[0] + (cl2[0] - cl[0]) * ml, cg = cl[1] + (cl2[1] - cl[1]) * ml, cb = cl[2] + (cl2[2] - cl[2]) * ml;
        R += (cr - R) * d * 0.8; G += (cg - G) * d * 0.8; B += (cb - B) * d * 0.8;
        if (mx >= 0) { R += 60 * ml * 0.5; G += 66 * ml * 0.5; B += 80 * ml * 0.5; }
        out[0] = R; out[1] = G; out[2] = B;
      });
    }
    if (o.stars) {
      var rs = RNG(seed + 99), n2 = K.byModel(q, o.stars * 0.3, o.stars * 0.7, o.stars) | 0;
      g.save(); g.globalCompositeOperation = 'lighter';
      for (var i = 0; i < n2; i++) {
        var sx = X + rs() * Wd, sy = Y + Math.pow(rs(), 1.4) * Hd * (o.starH || 0.7), sr = rs.range(0.6, 1.8), a = rs.range(0.25, 0.85) * (1 - (sy - Y) / Hd);
        g.fillStyle = 'rgba(220,230,255,' + a.toFixed(3) + ')'; g.beginPath(); g.arc(sx, sy, sr, 0, TAU); g.fill();
        if (q.light >= 2 && rs() < 0.05) K.glow(g, sx, sy, sr * 7, '#c8d8ff', 0.25);
      }
      g.restore();
    }
  }

  /* ======================= 雪 ======================= */
  // 雪原：透视起伏（左上受光、背光面蓝紫）、风纹、远处融进雾色。o = { yh, seed, amp, haze, fog, cx, flat, tint }
  function snowField(g, q, x, y, w, h, o) {
    o = o || {};
    var hi = C(o.hi || SN.hi), bs = C(o.base || SN.base), sh = C(o.sh || SN.sh), sd = C(o.shd || SN.shd), hz = C(o.haze || SN.haze);
    if (q.model <= 0 && !o.force) {
      g.fillStyle = K.lin(g, 0, y, 0, y + h, [o.haze || SN.haze, o.base || SN.base, mixc(o.base || SN.base, o.sh || SN.sh, 0.35)]); g.fillRect(x, y, w, h);
      return;
    }
    var yh = o.yh === undefined ? y - 160 : o.yh, seed = o.seed || 3, amp = o.amp === undefined ? 1 : o.amp, oct = K.byModel(q, 2, 3, 4), cx = o.cx === undefined ? 960 : o.cx;
    var fr = o.freq || 1, rip = q.model >= 1 && o.ripples !== false, r = fres(q, o.res || 0.15);
    field(g, x, y, w, h, w * r, h * r, function (u, v, out) {
      var px = x + u * w, py = y + v * h, d = Math.max(6, py - yh), X = (px - cx) / d * 0.55 * fr, Z = 160 / d * fr * 2.6;
      if (o.flat) { X = px * 0.003 * fr; Z = py * 0.0026 * fr; }
      var e = 0.06, h0 = fbm(X, Z * 2.2, oct, seed), h1 = fbm(X - e, Z * 2.2 - e * 0.6, oct, seed);
      var sl = (h1 - h0) * 10 * amp, fz = sat(1 - (py - yh) / (o.fog || 260)); fz = fz * fz * (o.fogK === undefined ? 0.85 : o.fogK);
      var lum = 0.56 + sl + (h0 - 0.5) * 0.4 * amp;
      if (rip) { var rv = Z * (o.flat ? 9 : 30) + fbm(X * 2.4, Z * 3, 2, seed + 5) * 5; lum += Math.sin(rv * PI) * 0.035 * (1 - fz) * sat(sl * 6 + 0.6); }
      if (o.lum) lum += o.lum(px, py);
      lum = sat(lum);
      var R, G, B;
      if (lum > 0.56) { var t = (lum - 0.56) / 0.44; R = bs[0] + (hi[0] - bs[0]) * t; G = bs[1] + (hi[1] - bs[1]) * t; B = bs[2] + (hi[2] - bs[2]) * t; }
      else if (lum > 0.26) { var t2 = (0.56 - lum) / 0.3; R = bs[0] + (sh[0] - bs[0]) * t2; G = bs[1] + (sh[1] - bs[1]) * t2; B = bs[2] + (sh[2] - bs[2]) * t2; }
      else { var t3 = (0.26 - lum) / 0.26; R = sh[0] + (sd[0] - sh[0]) * t3; G = sh[1] + (sd[1] - sh[1]) * t3; B = sh[2] + (sd[2] - sh[2]) * t3; }
      out[0] = R + (hz[0] - R) * fz; out[1] = G + (hz[1] - G) * fz; out[2] = B + (hz[2] - B) * fz;
    });
    if (q.tex > 0 && o.tex !== false) { rectP(g, x, y, w, h); texFill(g, q, 'snow', SNOW_T, 128, 0, 0, 0.12, null, null, null, 'overlay'); }
  }
  function blueContact(g, x, y, rx, ry, a) {
    g.save(); g.translate(x, y); g.scale(1, ry / rx);
    var A = a === undefined ? 0.45 : a;
    g.fillStyle = K.rad(g, 0, 0, 0, rx, [[0, 'rgba(70,80,128,' + A + ')'], [0.6, 'rgba(80,90,140,' + (A * 0.4) + ')'], [1, 'rgba(90,100,150,0)']]);
    g.fillRect(-rx, -rx, rx * 2, rx * 2); g.restore();
  }
  // 物件脚下的积雪堆
  function drift(g, q, x0, x1, base, hgt, seed, o) {
    o = o || {};
    var r = RNG(seed || 3), pts = [x0 - hgt * 0.8, base + hgt * 0.35], n = Math.max(3, Math.round((x1 - x0) / 40)), i;
    pts.push(x0 - hgt * 0.3, base - hgt * 0.5);
    for (i = 0; i <= n; i++) pts.push(x0 + (x1 - x0) * i / n, base - hgt * r.range(0.75, 1.15));
    pts.push(x1 + hgt * 0.3, base - hgt * 0.5, x1 + hgt * 0.8, base + hgt * 0.35);
    var top = pts.slice(2, pts.length - 2);
    g.beginPath(); smoothPath(g, pts, false, true); g.lineTo(x1 + hgt, base + hgt * 0.6); g.lineTo(x0 - hgt, base + hgt * 0.6); g.closePath();
    g.fillStyle = K.lin(g, 0, base - hgt * 1.1, 0, base + hgt * 0.6, [o.hi || SN.hi, o.base || SN.base, K.rgba(o.base || SN.base, o.fade === false ? 1 : 0)]); g.fill();
    if (q.light >= 1) { g.beginPath(); smoothPath(g, top, false); strokeP(g, 'rgba(255,255,255,0.75)', Math.max(1.5, hgt * 0.07)); }
    if (o.shadow !== false && q.light >= 1) blueContact(g, (x0 + x1) / 2 + hgt * 0.4, base + hgt * 0.2, (x1 - x0) * 0.55 + hgt, hgt * 0.4, 0.2);
  }
  // 沿斜线的雪堆（基线从 (x0,y0) 到 (x1,y1)）
  function driftLine(g, q, x0, y0, x1, y1, hgt, seed, o) {
    var k = (y1 - y0) / (x1 - x0);
    g.save(); g.transform(1, k, 0, 1, 0, -k * x0); drift(g, q, x0, x1, y0, hgt, seed, o); g.restore();
  }
  // 积雪盖：沿物体上缘（折线，左→右）堆一层圆润的雪
  function snowCap(g, q, pts, th, o) {
    o = o || {};
    var r = RNG(o.seed || 5), over = o.over === undefined ? th * 0.6 : o.over, P = densify(pts, o.step || Math.max(12, th * 1.4)), n = P.length / 2, i;
    var top = [P[0] - over, P[1] + th * 0.2, P[0] - over * 0.7, P[1] - th * 0.55];
    for (i = 0; i < n; i++) top.push(P[i * 2], P[i * 2 + 1] - th * r.range(0.82, 1.12));
    top.push(P[(n - 1) * 2] + over * 0.7, P[(n - 1) * 2 + 1] - th * 0.55, P[(n - 1) * 2] + over, P[(n - 1) * 2 + 1] + th * 0.2);
    var bot = [];
    for (i = n - 1; i >= 0; i--) bot.push(P[i * 2], P[i * 2 + 1] + (o.drip && r() < 0.3 ? r.range(1, th * 0.35) : r.range(-1, 2)));
    var ymin = 1e9, ymax = -1e9;
    for (i = 1; i < top.length; i += 2) if (top[i] < ymin) ymin = top[i];
    for (i = 1; i < bot.length; i += 2) if (bot[i] > ymax) ymax = bot[i];
    smoothPath(g, top, false); for (i = 0; i < bot.length; i += 2) g.lineTo(bot[i], bot[i + 1]); g.closePath();
    g.fillStyle = K.lin(g, 0, ymin, 0, ymax + 2, [o.hi || SN.hi, o.col || SN.base, o.sh || SN.sh]); g.fill();
    if (q.light >= 1) {
      g.beginPath(); g.moveTo(bot[0], bot[1]); for (i = 2; i < bot.length; i += 2) g.lineTo(bot[i], bot[i + 1]);
      strokeP(g, K.rgba(o.shd || SN.shd, 0.4), Math.max(1.2, th * 0.16));
      g.beginPath(); g.moveTo(top[0], top[1]); for (i = 2; i < top.length * 0.6; i += 2) g.lineTo(top[i], top[i + 1]);
      strokeP(g, 'rgba(255,255,255,0.7)', Math.max(1, th * 0.12));
    }
    return top;
  }
  function icicles(g, q, x0, x1, y, len, seed, dens) {
    if (q.model <= 0 && len < 30) return;
    var r = RNG(seed), x = x0 + r() * 6, step = K.byModel(q, 26, 15, 10) / (dens || 1), hl = [];
    g.beginPath();
    while (x < x1) {
      var L = 4 + len * Math.pow(r(), 1.8), w = 1.5 + L * 0.07;
      g.moveTo(x - w, y); g.quadraticCurveTo(x - w * 0.25, y + L * 0.55, x + r.range(-1, 1), y + L); g.quadraticCurveTo(x + w * 0.25, y + L * 0.55, x + w, y); g.closePath();
      hl.push(x - w * 0.4, y + 2, L * 0.65);
      x += step * r.range(0.5, 1.6);
    }
    g.fillStyle = K.lin(g, 0, y, 0, y + len + 5, ['rgba(236,242,252,0.95)', 'rgba(196,210,234,0.85)', 'rgba(176,196,226,0.5)']); g.fill();
    if (q.light >= 1) { g.beginPath(); for (var i = 0; i < hl.length; i += 3) { g.moveTo(hl[i], hl[i + 1]); g.lineTo(hl[i] + 0.4, hl[i + 1] + hl[i + 2]); } strokeP(g, 'rgba(255,255,255,0.7)', 1); }
  }
  function sparkle(g, q, x, y, w, h, n, seed, test) {
    if (q.light < 2) return;
    var r = RNG(seed), stars = [];
    g.save(); g.globalCompositeOperation = 'lighter'; g.beginPath();
    for (var i = 0; i < n; i++) {
      var px = x + r() * w, py = y + r() * h, s = r.range(0.6, 1.5);
      if (test && !test(px, py)) continue;
      g.moveTo(px + s, py); g.arc(px, py, s, 0, TAU);
      if (r() < 0.05) stars.push(px, py, r.range(4, 8));
    }
    g.fillStyle = 'rgba(255,255,255,0.5)'; g.fill();
    g.beginPath();
    for (i = 0; i < stars.length; i += 3) { g.moveTo(stars[i] - stars[i + 2], stars[i + 1]); g.lineTo(stars[i] + stars[i + 2], stars[i + 1]); g.moveTo(stars[i], stars[i + 1] - stars[i + 2]); g.lineTo(stars[i], stars[i + 1] + stars[i + 2]); }
    g.strokeStyle = 'rgba(255,255,255,0.45)'; g.lineWidth = 1; g.stroke();
    g.restore();
  }
  // 烘焙在背景里的少量静止雪花（标题 / 夜行列车）
  function flakes(g, q, n, seed, x, y, w, h, a, streak) {
    var r = RNG(seed), m = K.byModel(q, n * 0.3, n * 0.6, n) | 0;
    g.save(); g.fillStyle = 'rgba(235,240,255,' + (a || 0.7) + ')'; g.strokeStyle = 'rgba(235,240,255,' + ((a || 0.7) * 0.6) + ')';
    g.beginPath();
    for (var i = 0; i < m; i++) {
      var px = x + r() * w, py = y + r() * h, s = r.range(0.8, 3.2) * (0.5 + (py - y) / h);
      if (streak) { g.moveTo(px, py); g.lineTo(px + streak * s, py + streak * s * 0.3); }
      else { g.moveTo(px + s, py); g.arc(px, py, s, 0, TAU); }
    }
    if (streak) { g.lineWidth = 1.4; g.stroke(); } else g.fill();
    g.restore();
  }

  /* ======================= 地形 / 植被 ======================= */
  // 远山层：o = { base, h, color, snow(山顶积雪色), seed, step, amp, freq, trees(树点色) }
  function hills(g, q, o) {
    var pts = ridge(-20, W + 20, o.step || K.byModel(q, 40, 24, 16), function (t) { return o.base - o.h * (o.shape ? o.shape(t) : 0.6 + 0.4 * Math.sin(t * PI * (o.waves || 1.3) + (o.ph || 0))); }, o.amp || 40, o.seed || 1, o.freq || 0.006);
    var poly = pts.concat([W + 20, o.bot || H, -20, o.bot || H]);
    K.poly(g, poly);
    g.fillStyle = K.lin(g, 0, o.base - o.h, 0, o.bot || o.base + 40, [o.snow || o.color, o.color]); g.fill();
    if (q.model >= 1 && o.trees) {
      var r = RNG((o.seed || 1) + 40), n = K.byModel(q, 0, 220, 520);
      g.save(); K.poly(g, poly); g.clip(); g.beginPath();
      for (var i = 0; i < n; i++) {
        var px = r() * W, k = Math.floor(px / (W + 40) * (pts.length / 2)) * 2, ty = pts[k + 1] || o.base, py = ty + r() * ((o.bot || o.base + 40) - ty) * 0.9;
        if (fbm(px * 0.01, py * 0.01, 2, o.seed || 1) < 0.48) continue;
        var th = r.range(4, 10) * (o.tscale || 1);
        g.moveTo(px, py - th); g.lineTo(px + th * 0.35, py); g.lineTo(px - th * 0.35, py); g.closePath();
      }
      g.fillStyle = o.trees; g.fill(); g.restore();
    }
    return pts;
  }
  // 远景针叶林带
  function forestBand(g, q, o) {
    var r = RNG(o.seed || 5), x = o.x0 - 10, step = o.step || 14;
    var bf = typeof o.base === 'function' ? o.base : function () { return o.base; };
    g.beginPath(); g.moveTo(o.x0 - 10, bf(0) + 300);
    while (x <= o.x1 + 10) {
      var t = (x - o.x0) / (o.x1 - o.x0), b = bf(t), hh = o.h * (0.55 + 0.45 * fbm(x * 0.012, 1.3, 2, o.seed || 5)) * r.range(0.8, 1.15), w = step * r.range(0.7, 1.3);
      g.lineTo(x, b - hh * 0.3); g.lineTo(x + w * 0.5, b - hh); g.lineTo(x + w, b - hh * 0.3);
      x += w * r.range(0.55, 0.9);
    }
    g.lineTo(o.x1 + 10, bf(1) + 300); g.closePath();
    g.fillStyle = o.color; g.fill();
  }
  // 雪中的针叶树（虾夷松 / 椴松）：分层的枝叶团，每层上面压着雪
  function snowFir(g, q, x, y, h, r, o) {
    o = o || {};
    var hz = o.haze || 0, hzc = o.hazeCol || SN.haze;
    var col = mixc(o.col || '#1c2826', hzc, hz), snw = mixc(SN.base, hzc, hz * 0.6), shc = mixc(SN.sh, hzc, hz * 0.6);
    var w = h * (o.wf || 0.22), tiers = K.byModel(q, 4, 7, 10), base = y - h * 0.12, top = y - h, i;
    K.poly(g, [x - h * 0.016, y, x + h * 0.016, y, x + h * 0.004, top + h * 0.1, x - h * 0.004, top + h * 0.1]); fillP(g, mixc('#2a2018', hzc, hz));
    var caps = [];
    g.beginPath();
    for (i = 0; i < tiers; i++) {
      var t = i / (tiers - 1), ty = base - (base - top) * Math.pow(t, 0.95), hw = w * Math.pow(1 - t * 0.92, 0.85) * r.range(0.85, 1.15), th = (base - top) / tiers * 1.6;
      g.moveTo(x - hw, ty); g.quadraticCurveTo(x - hw * 0.4, ty - th * 0.55, x, ty - th); g.quadraticCurveTo(x + hw * 0.4, ty - th * 0.55, x + hw, ty);
      g.lineTo(x + hw * 0.5, ty + th * 0.12); g.lineTo(x, ty - th * 0.05); g.lineTo(x - hw * 0.5, ty + th * 0.12); g.closePath();
      caps.push(x, ty, hw, th);
    }
    fillP(g, col);
    for (i = 0; i < caps.length; i += 4) {
      var cx = caps[i], cy = caps[i + 1], cw = caps[i + 2], ch = caps[i + 3];
      g.beginPath(); g.moveTo(cx - cw * 0.92, cy - ch * 0.04); g.quadraticCurveTo(cx - cw * 0.4, cy - ch * 0.62, cx, cy - ch * 0.98);
      g.quadraticCurveTo(cx + cw * 0.4, cy - ch * 0.62, cx + cw * 0.88, cy - ch * 0.02); g.quadraticCurveTo(cx + cw * 0.3, cy - ch * 0.3, cx, cy - ch * 0.5);
      g.quadraticCurveTo(cx - cw * 0.35, cy - ch * 0.26, cx - cw * 0.92, cy - ch * 0.04);
      fillP(g, K.lin(g, cx - cw, 0, cx + cw, 0, [snw, snw, shc]));
    }
  }
  // 枯树（墓地、站前）
  function bareTree(g, q, x, y, h, seed, col) {
    var r = RNG(seed), depth = K.byModel(q, 3, 4, 5);
    g.save(); g.strokeStyle = col || '#2a2624'; g.lineCap = 'round';
    function br(x0, y0, len, ang, wd, d) {
      var x1 = x0 + Math.cos(ang) * len, y1 = y0 + Math.sin(ang) * len;
      g.lineWidth = wd; g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo((x0 + x1) / 2 + r.range(-1, 1) * len * 0.12, (y0 + y1) / 2, x1, y1); g.stroke();
      if (d <= 0) return;
      var n = d > 2 ? 2 : r() < 0.5 ? 2 : 3;
      for (var i = 0; i < n; i++) br(x1, y1, len * r.range(0.6, 0.78), ang + r.range(-0.6, 0.6) + (i - (n - 1) / 2) * 0.45, wd * 0.62, d - 1);
    }
    br(x, y, h * 0.38, -PI / 2 + r.range(-0.08, 0.08), h * 0.045, depth);
    g.restore();
  }

  /* ======================= 海 ======================= */
  // 灰蓝的冬海：远处与天空融合，近处有涌浪的横纹与白浪。o = { yh, col, far, near, foam, seed }
  function sea(g, q, x, y, w, h, o) {
    o = o || {};
    var far = C(o.far || '#9aa3b4'), mid = C(o.col || '#56657a'), near = C(o.near || '#34424f'), seed = o.seed || 17;
    if (q.model <= 0) {
      g.fillStyle = K.lin(g, 0, y, 0, y + h, [o.far || '#9aa3b4', o.col || '#56657a', o.near || '#34424f']); g.fillRect(x, y, w, h);
      g.save(); g.strokeStyle = 'rgba(220,228,240,0.25)'; g.lineWidth = 2; var r0 = RNG(seed);
      for (var i = 0; i < 14; i++) { var yy = y + h * Math.pow(r0(), 0.7), xx = x + r0() * w, L = 40 + (yy - y) / h * 160; g.beginPath(); g.moveTo(xx, yy); g.lineTo(xx + L, yy); g.stroke(); }
      g.restore(); return;
    }
    var r = fres(q, 0.2), oct = K.byModel(q, 2, 3, 4);
    field(g, x, y, w, h, w * r, h * r, function (u, v, out) {
      var py = y + v * h, d = Math.max(0.02, v), Z = 1 / (d + 0.08);
      var t = Math.pow(v, 0.6), R, G, B;
      if (t < 0.5) { var a = t * 2; R = far[0] + (mid[0] - far[0]) * a; G = far[1] + (mid[1] - far[1]) * a; B = far[2] + (mid[2] - far[2]) * a; }
      else { var b = (t - 0.5) * 2; R = mid[0] + (near[0] - mid[0]) * b; G = mid[1] + (near[1] - mid[1]) * b; B = mid[2] + (near[2] - mid[2]) * b; }
      var px = (x + u * w) * 0.004 * Z * 0.4, pz = Z * 1.6;
      var n = fbm(px, pz * 2.2, oct, seed), sw = Math.sin((pz * 3 + n * 4) * PI);
      var l = (n - 0.5) * 0.5 + sw * 0.12;
      if (o.lum) l += o.lum(u, v);
      R += l * 60; G += l * 62; B += l * 66;
      var fm = sstep(0.7, 0.8, n + sw * 0.08) * sat(v * 1.5) * (o.foam === undefined ? 0.5 : o.foam);
      R += (226 - R) * fm; G += (232 - G) * fm; B += (240 - B) * fm;
      void py;
      out[0] = R; out[1] = G; out[2] = B;
    });
  }

  /* ======================= 铁路 ======================= */
  // 沿中心线（近→远或任意顺序）画道床、枕木、钢轨。
  // P: 中心线点列；hw(t): t∈[0,1] 处的半轨距（像素）；o = { sq 横向压扁, snow 积雪量 0..1, rust, ties, bed, rail, shine }
  function track(g, q, P, hw, o) {
    o = o || {};
    var sq = o.sq === undefined ? 0.32 : o.sq, n = P.length / 2, L = [], R = [], BL = [], BR = [], i, t;
    var D = densify(P, o.step || 18), m = D.length / 2;
    function off(k, f) {
      var a = Math.max(0, k - 1), b = Math.min(m - 1, k + 1), dx = D[b * 2] - D[a * 2], dy = D[b * 2 + 1] - D[a * 2 + 1], l = Math.sqrt(dx * dx + dy * dy) || 1;
      var px = -dy / l, py = dx / l, w = hw(k / (m - 1)) * f;
      if (o.perp) { px = o.perp[0]; py = o.perp[1]; }
      else if (px < 0) { px = -px; py = -py; }
      return [D[k * 2] + px * w, D[k * 2 + 1] + py * w * sq + (o.lift ? o.lift(k / (m - 1)) : 0)];
    }
    for (i = 0; i < m; i++) { var a1 = off(i, 1), a2 = off(i, -1), b1 = off(i, o.bed || 2.1), b2 = off(i, -(o.bed || 2.1)); L.push(a1[0], a1[1]); R.push(a2[0], a2[1]); BL.push(b1[0], b1[1]); BR.push(b2[0], b2[1]); }
    // 道床（碎石 + 积雪）
    if (o.bed !== 0) {
      var bed = BL.concat(revPts(BR));
      K.poly(g, bed); fillP(g, o.bedCol || '#5a5854');
      K.poly(g, bed); grain(g, q, 'rock', 0.8, 60, 1, 0.6);
      if (o.snow) { K.poly(g, bed); fillP(g, K.rgba(SN.base, o.snow * 0.85)); }
    }
    // 枕木
    var tie = o.ties === undefined ? 1 : o.ties;
    if (tie) {
      var acc = 0, next = 0, tc = o.tieCol || '#3a2c22';
      g.beginPath();
      var tieList = [];
      for (i = 1; i < m; i++) {
        var dx = D[i * 2] - D[i * 2 - 2], dy = D[i * 2 + 1] - D[i * 2 - 1], seg = Math.sqrt(dx * dx + dy * dy);
        acc += seg;
        var hwi = hw(i / (m - 1)), sp = Math.max(3, hwi * (o.tieK || 0.75));
        if (acc >= next) {
          next = acc + sp;
          var p1 = off(i, o.tieX || 1.42), p2 = off(i, -(o.tieX || 1.42)), thk = Math.max(1.2, hwi * 0.22 * (o.tieT || 1)), ux = dx / (seg || 1), uy = dy / (seg || 1);
          tieList.push(p1[0], p1[1], p2[0], p2[1], ux * thk, uy * thk);
        }
      }
      for (i = 0; i < tieList.length; i += 6) { var e = tieList; g.moveTo(e[i], e[i + 1]); g.lineTo(e[i + 2], e[i + 3]); g.lineTo(e[i + 2] + e[i + 4], e[i + 3] + e[i + 5]); g.lineTo(e[i] + e[i + 4], e[i + 1] + e[i + 5]); g.closePath(); }
      fillP(g, tc);
      if (o.snow && q.model >= 1) {
        g.beginPath();
        for (i = 0; i < tieList.length; i += 6) { var f = tieList; g.moveTo(f[i], f[i + 1]); g.lineTo(f[i + 2], f[i + 3]); g.lineTo(f[i + 2] + f[i + 4] * 0.45, f[i + 3] + f[i + 5] * 0.45); g.lineTo(f[i] + f[i + 4] * 0.45, f[i + 1] + f[i + 5] * 0.45); g.closePath(); }
        fillP(g, K.rgba(SN.hi, Math.min(0.9, o.snow)));
      }
    }
    // 钢轨：暗色的轨腰 + 亮的轨头
    var rw = function (k) { return Math.max(1.2, hw(k) * (o.railW || 0.085)); };
    [L, R].forEach(function (S) {
      var j;
      var np = S.length / 2, nc = Math.min(np - 1, K.byModel(q, 2, 8, 16)), c;
      g.save(); g.lineJoin = 'round'; g.strokeStyle = o.railCol || '#3a3230';
      for (c = 0; c < nc; c++) {
        var i0 = Math.floor(c * (np - 1) / nc), i1 = Math.floor((c + 1) * (np - 1) / nc);
        g.beginPath(); g.moveTo(S[i0 * 2], S[i0 * 2 + 1]); for (j = i0 + 1; j <= i1; j++) g.lineTo(S[j * 2], S[j * 2 + 1]);
        g.lineWidth = rw((i0 + i1) / 2 / (np - 1)) * 1.6; g.stroke();
      }
      g.restore();
      if (q.light <= 0) return;
      g.beginPath(); g.moveTo(S[0], S[1] - rw(0) * 0.5); for (j = 2; j < S.length; j += 2) g.lineTo(S[j], S[j + 1] - rw(j / S.length) * 0.5);
      g.lineWidth = Math.max(1, rw(0.5) * 0.7); g.strokeStyle = o.shine || 'rgba(200,206,220,0.85)'; g.stroke();
    });
    return { L: L, R: R, D: D };
  }

  /* ======================= 建筑小件 ======================= */
  // 横向雨淋板（下见板）墙面：先建立路径再调用
  function clapboard(g, q, x, y, w, h, o) {
    o = o || {};
    var step = o.step || 18, c = o.col || '#c9bfa8';
    rectP(g, x, y, w, h); paint(g, q, c, 'wood', 0.35, 96, 1.6, 0.6);
    if (q.model >= 1) {
      g.save(); rectP(g, x, y, w, h); g.clip(); g.beginPath();
      for (var yy = y + step; yy < y + h; yy += step) { g.moveTo(x, yy); g.lineTo(x + w, yy); }
      g.strokeStyle = K.rgba(K.shade(c, -0.55), 0.55); g.lineWidth = Math.max(1, step * 0.1); g.stroke();
      g.beginPath(); for (yy = y + step + step * 0.12; yy < y + h; yy += step) { g.moveTo(x, yy); g.lineTo(x + w, yy); }
      g.strokeStyle = 'rgba(255,250,235,0.18)'; g.lineWidth = Math.max(1, step * 0.08); g.stroke();
      g.restore();
    }
    rectP(g, x, y, w, h); shadeLin(g, x, y, x, y + h, o.light || ['rgba(255,245,230,0.06)', 'rgba(0,0,0,0.18)']);
  }
  // 发光的窗：o = { lit 0..1, frame, mull(格条 [cols,rows]), col(灯色), curtain }
  function windowLit(g, q, x, y, w, h, o) {
    o = o || {};
    var lit = o.lit === undefined ? 1 : o.lit, lc = o.col || '#ffc878', fr = o.frame || '#3b2f26';
    K.panel(g, q, x - 6, y - 6, w + 12, h + 12, { fill: fr, light: ['rgba(255,240,220,0.12)', 'rgba(0,0,0,0.3)'] });
    rectP(g, x, y, w, h);
    if (lit > 0) fillP(g, K.lin(g, x, y, x, y + h, [mixc('#2a2a36', lc, lit * 0.85), mixc('#2a2a36', K.shade(lc, 0.3), lit), mixc('#2a2a36', lc, lit * 0.7)]));
    else fillP(g, K.lin(g, x, y, x, y + h, [o.glass || '#5e6a80', o.glass2 || '#2c3444']));
    if (lit <= 0 && q.light >= 1) { g.save(); rectP(g, x, y, w, h); g.clip(); K.poly(g, [x + w * 0.1, y, x + w * 0.35, y, x + w * 0.05, y + h, x - w * 0.2, y + h]); fillP(g, 'rgba(255,255,255,0.1)'); g.restore(); }
    if (o.curtain && lit > 0) { rectP(g, x, y, w * 0.18, h); fillP(g, K.rgba(K.shade(lc, -0.35), 0.6)); rectP(g, x + w * 0.82, y, w * 0.18, h); fillP(g, K.rgba(K.shade(lc, -0.35), 0.6)); }
    var mc = o.mull || [2, 2];
    g.beginPath();
    for (var i = 1; i < mc[0]; i++) { g.moveTo(x + w * i / mc[0], y); g.lineTo(x + w * i / mc[0], y + h); }
    for (var j = 1; j < mc[1]; j++) { g.moveTo(x, y + h * j / mc[1]); g.lineTo(x + w, y + h * j / mc[1]); }
    strokeP(g, fr, Math.max(2, w * 0.035));
    if (lit > 0 && q.light >= 1) K.glow(g, x + w / 2, y + h / 2, Math.max(w, h) * (o.glowK || 1.1), lc, 0.22 * lit);
  }
  // 路灯 / 月台灯：o = { lit, head:'shade'|'box'|'globe', col, arm }
  function lampPost(g, q, x, base, top, o) {
    o = o || {};
    var lit = o.lit === undefined ? 1 : o.lit, lc = o.col || '#ffd9a0', pc = o.pole || '#3c4048', pw = o.pw || 10;
    K.poly(g, [x - pw * 0.6, base, x + pw * 0.6, base, x + pw * 0.4, top, x - pw * 0.4, top]);
    fillP(g, K.lin(g, x - pw, 0, x + pw, 0, [K.shade(pc, 0.25), pc, K.shade(pc, -0.4)]));
    if (q.model >= 1) { rectP(g, x - pw * 0.9, base - 30, pw * 1.8, 30); fillP(g, K.shade(pc, -0.2)); }
    var hx = x + (o.arm || 0), hy = top;
    if (o.arm) { g.beginPath(); g.moveTo(x, top + 6); g.quadraticCurveTo(x + o.arm * 0.5, top - 14, hx, top); strokeP(g, pc, pw * 0.55); }
    var hs = o.hs || 1;
    if (o.head === 'box') {
      K.poly(g, [hx - 26 * hs, hy, hx + 26 * hs, hy, hx + 20 * hs, hy + 14 * hs, hx - 20 * hs, hy + 14 * hs]); fillP(g, pc);
      rectP(g, hx - 18 * hs, hy + 14 * hs, 36 * hs, 7 * hs); fillP(g, lit > 0 ? mixc('#8a8a90', '#fff6e0', lit) : '#6a7078');
    } else {
      // 搪瓷灯罩
      g.beginPath(); g.moveTo(hx - 34 * hs, hy + 20 * hs); g.quadraticCurveTo(hx - 26 * hs, hy - 2 * hs, hx, hy - 4 * hs); g.quadraticCurveTo(hx + 26 * hs, hy - 2 * hs, hx + 34 * hs, hy + 20 * hs); g.closePath();
      fillP(g, K.lin(g, hx - 34 * hs, 0, hx + 34 * hs, 0, ['#2a3a34', '#4a6058', '#22302a']));
      K.ellipse(g, hx, hy + 20 * hs, 34 * hs, 6 * hs); fillP(g, lit > 0 ? mixc('#7a7a74', '#fff4d8', lit) : '#40463e');
      K.ellipse(g, hx, hy + 22 * hs, 9 * hs, 6 * hs); fillP(g, lit > 0 ? '#fffaf0' : '#5a5e58');
    }
    if (lit > 0 && q.light >= 1) K.glow(g, hx, hy + 20 * hs, 90 * hs * (o.glowK || 1), lc, 0.45 * lit);
    if (lit > 0 && q.light >= 2 && o.cone) K.shaft(g, [hx - 30 * hs, hy + 22 * hs, hx + 30 * hs, hy + 22 * hs, hx + o.cone, base, hx - o.cone, base], lc, 0.12 * lit, hx, hy, hx, base);
    return [hx, hy + 20 * hs];
  }
  // 文字（物件上的）：带轻微的压暗
  function sign(g, str, x, y, size, color, o) { K.text(g, str, x, y, size, color, o || {}); }
  // 红色紧急停止按钮盒
  function stopButton(g, q, x, y, s, o) {
    o = o || {};
    K.panel(g, q, x - 18 * s, y - 26 * s, 36 * s, 52 * s, { fill: o.box || '#d8d4c8', radius: 4 * s, light: ['rgba(255,255,255,0.15)', 'rgba(0,0,0,0.25)'] });
    rectP(g, x - 14 * s, y - 22 * s, 28 * s, 9 * s); fillP(g, '#c22a20');
    if (q.model >= 1) sign(g, '紧急', x, y - 17.5 * s, 6.5 * s, '#fff', { weight: 'bold' });
    K.ellipse(g, x, y + 6 * s, 11 * s, 11 * s); fillP(g, '#3a3a3a');
    K.ellipse(g, x, y + 5 * s, 9 * s, 9 * s); fillP(g, K.rad(g, x - 3 * s, y + 2 * s, 0, 10 * s, ['#ff6a5a', '#d4241a', '#8a1410']));
    if (q.light >= 1) { K.ellipse(g, x - 3 * s, y + 2 * s, 3 * s, 2 * s); fillP(g, 'rgba(255,255,255,0.6)'); }
    if (o.snow) snowCap(g, q, [x - 18 * s, y - 26 * s, x + 18 * s, y - 26 * s], 4 * s, { seed: 7 });
  }
  // 简单的松散雪块 / 雪包（场景里的小积雪堆）
  function moundRow(g, q, x0, x1, base, hgt, seed) { drift(g, q, x0, x1, base, hgt, seed, { shadow: false }); }

  // 空气透视 / 统一后处理：o = { vig, warm, cold }
  function finish(g, q, o) {
    o = o || {};
    if (q.light >= 1) K.vignette(g, W, H, o.vig === undefined ? 0.35 : o.vig, 0.42);
    if (o.tint) { g.fillStyle = o.tint; g.fillRect(0, 0, W, H); }
  }

  /* =================================================================
   * 月台 platform（变体 past = 1997 年 12 月 24 日夜）
   * 从靠站舍的雨棚下斜望远端：左侧是站舍的墙（员工门、小卖部的窗），雨棚覆盖前段（梁上挂彩灯）；
   * 右侧远端没有雨棚：积雪、长椅、红色紧急停止按钮的柱子、一盏月台灯；月台边缘下的待避空间（远端那一格一半被排水管挡住）；
   * 单线铁轨沿月台伸向右方的弯道。消失点在画面右外（VPX, HY）。
   * ================================================================= */
  var PF = { VPX: 4200, HY: 560 };
  function pfLine(y0, x) { return y0 + (PF.HY - y0) * x / PF.VPX; }      // 过 (0,y0) 与消失点的直线
  function pfK(x) { return (PF.VPX - x) / PF.VPX; }                       // 该处的透视缩放
  function pfEdge(x) { return pfLine(928, x); }
  function pfFace(x) { return pfLine(1040, x); }
  function pfBack(x) { return pfLine(770, x); }
  function pfSoffit(x) { return pfLine(250, x); }
  function pfBeam(x) { return pfLine(70, x); }
  var PF_CANOPY_END = 1190, PF_WALL_END = 1000, PF_END = 1830;

  function pfSky(g, q) {
    sky(g, q, { x: 0, y: 0, w: W, h: 700, seed: 31, gx: 0.78, gy: 0.3, gw: 0.2 });
    // 远山（弯道后面的丘陵）与远处的雪原
    hills(g, q, { base: 600, h: 70, color: '#7c8494', snow: '#a9b0be', seed: 12, amp: 18, freq: 0.004, waves: 2.2, bot: 720, trees: '#5c6474' });
    hills(g, q, { base: 640, h: 40, color: '#9aa2b2', snow: '#c2c8d4', seed: 14, amp: 14, freq: 0.006, waves: 3.1, ph: 1, bot: 760, trees: '#6c7484' });
    snowField(g, q, 0, 610, W, 200, { yh: 560, seed: 41, fog: 120, amp: 0.6 });
  }

  // 远端的背景：雪中的栅栏、枯树、弯道旁的信号机
  function pfFarScenery(g, q, past) {
    var r = RNG(77), i;
    // 枯树与灌木（远）
    var nt = K.byModel(q, 3, 6, 9);
    for (i = 0; i < nt; i++) {
      var tx = 1240 + r() * 640, ty = 640 + r() * 16;
      g.save(); g.globalAlpha = 0.55; bareTree(g, q, tx, ty, r.range(60, 120), 300 + i, '#4a4e5a'); g.restore();
    }
    // 远处的针叶林带
    forestBand(g, q, { x0: 1180, x1: 1940, base: function (t) { return 622 - t * 6; }, h: 34, color: '#4c5666', seed: 9, step: 11 });
    // 弯道旁的出发信号机（臂木式的柱子 + 色灯）
    var sx = 1888, sb = 742;
    rectP(g, sx - 3, sb - 150, 6, 150); fillP(g, '#3a3c42');
    K.rr(g, sx - 11, sb - 176, 22, 40, 8); fillP(g, '#20242a');
    K.ellipse(g, sx, sb - 165, 5, 5); fillP(g, past ? '#d03020' : '#40d060');
    if (q.light >= 1) K.glow(g, sx, sb - 165, 24, past ? '#ff4030' : '#60ff90', 0.5);
    K.ellipse(g, sx, sb - 148, 5, 5); fillP(g, '#3a2a28');
    snowCap(g, q, [sx - 12, sb - 176, sx + 12, sb - 176], 4, { seed: 3 });
  }

  // 雨棚：底面、横梁、柱子、彩灯
  function pfCanopy(g, q, past) {
    var xe = PF_CANOPY_END, i;
    // 雨棚底面（从画面顶到站舍墙顶）
    var under = [0, 0, xe + 30, 0, xe, pfSoffit(xe), 0, pfSoffit(0)];
    K.poly(g, under); paint(g, q, '#3a3634', 'woodV', 0.55, 110);
    K.poly(g, under); shadeLin(g, 0, 0, 0, pfSoffit(0), ['rgba(20,18,26,0.55)', 'rgba(30,28,36,0.15)']);
    // 椽子（横向，略向左汇聚）
    var nr = K.byModel(q, 6, 10, 14);
    g.beginPath();
    for (i = 0; i <= nr; i++) {
      var x = xe * Math.pow(i / nr, 0.85);
      g.moveTo(x - 30, 0); g.lineTo(x, pfSoffit(x));
    }
    strokeP(g, '#1e1a1a', 9);
    if (q.light >= 1) { g.beginPath(); for (i = 0; i <= nr; i++) { var x2 = xe * Math.pow(i / nr, 0.85); g.moveTo(x2 - 26, 0); g.lineTo(x2 + 4, pfSoffit(x2)); } strokeP(g, 'rgba(255,240,220,0.08)', 3); }
    // 墙顶的封檐板
    K.poly(g, [0, pfSoffit(0) - 18, PF_WALL_END + 40, pfSoffit(PF_WALL_END + 40) - 12, PF_WALL_END + 40, pfSoffit(PF_WALL_END + 40) + 4, 0, pfSoffit(0) + 6]); fillP(g, '#2a2422');
    // 雨棚尽头的端板（棚顶上积着雪，垂着冰柱）
    K.poly(g, [xe - 6, -10, xe + 34, -10, xe + 20, pfSoffit(xe) + 4, xe - 10, pfSoffit(xe) + 4]); fillP(g, K.lin(g, xe - 10, 0, xe + 34, 0, ['#2c2a2e', '#4a4852', '#3a3840']));
    snowCap(g, q, [xe + 8, -20, xe + 30, 60, xe + 26, 160, xe + 18, pfSoffit(xe)], 14, { seed: 41, over: 4 });
    icicles(g, q, xe - 4, xe + 26, pfSoffit(xe) + 2, 46, 17, 1.3);
    // 主梁（钢，深绿漆，铆钉）
    var b0 = pfBeam(0), b1 = pfBeam(xe), th0 = 26, th1 = 26 * pfK(xe);
    K.poly(g, [0, b0, xe, b1, xe, b1 + th1, 0, b0 + th0]); fillP(g, K.lin(g, 0, b0, 0, b0 + th0, ['#4a5a52', '#2e3a34', '#1c2420']));
    if (q.model >= 1) {
      g.beginPath(); var nrv = K.byModel(q, 0, 24, 40);
      for (i = 0; i < nrv; i++) { var rx = xe * i / nrv, ry = pfBeam(rx) + 13 * pfK(rx); g.moveTo(rx + 2.4, ry); g.arc(rx, ry, 2.4 * pfK(rx), 0, TAU); }
      fillP(g, 'rgba(160,180,170,0.5)');
    }
    // 柱子（旧钢轨做的柱子）+ 斜撑
    var cols = [300, 700, 1060];
    for (i = 0; i < cols.length; i++) {
      var cx = cols[i], k = pfK(cx), top = pfBeam(cx) + 26 * k, bot = lerp(pfBack(cx), pfEdge(cx), 0.5), cw = 16 * k;
      if (q.light >= 1) K.contact(g, cx + 10, bot + 2, 34 * k, 7 * k, 0.4);
      rectP(g, cx - cw, top, cw * 2, bot - top); fillP(g, K.lin(g, cx - cw, 0, cx + cw, 0, ['#5a6a62', '#3a4842', '#222a26']));
      rectP(g, cx - cw * 0.35, top, cw * 0.7, bot - top); fillP(g, 'rgba(0,0,0,0.25)');
      // 斜撑
      g.beginPath(); g.moveTo(cx - cw, top + 70 * k); g.quadraticCurveTo(cx - 60 * k, top + 8 * k, cx - 120 * k, top); strokeP(g, '#2e3a34', 8 * k);
      g.beginPath(); g.moveTo(cx + cw, top + 70 * k); g.quadraticCurveTo(cx + 60 * k, top + 8 * k, cx + 120 * k, top); strokeP(g, '#2e3a34', 8 * k);
      rectP(g, cx - cw * 1.6, bot - 10 * k, cw * 3.2, 10 * k); fillP(g, '#2a302c');
      // 柱上的白色警示带
      if (q.model >= 1) { rectP(g, cx - cw, bot - 150 * k, cw * 2, 14 * k); fillP(g, 'rgba(230,226,210,0.8)'); }
    }
    // 日光灯（吊在椽子下）
    var fl = [240, 620, 960];
    for (i = 0; i < fl.length; i++) {
      var fx = fl[i], kk = pfK(fx), fy = lerp(pfBeam(fx), pfSoffit(fx), 0.45);
      g.beginPath(); g.moveTo(fx - 30 * kk, fy - 40 * kk); g.lineTo(fx - 30 * kk, fy); g.moveTo(fx + 30 * kk, fy - 40 * kk); g.lineTo(fx + 30 * kk, fy); strokeP(g, '#1a1a1a', 2);
      K.rr(g, fx - 60 * kk, fy, 120 * kk, 12 * kk, 3); fillP(g, '#d8d8d0');
      rectP(g, fx - 54 * kk, fy + 9 * kk, 108 * kk, 5 * kk); fillP(g, '#fbfcf4');
      if (q.light >= 1) K.glow(g, fx, fy + 12 * kk, 150 * kk, '#e8f0ff', 0.3);
    }
    // 吊挂的站名牌（雨棚尽头附近）
    pfNameBoard(g, q, past, 880, lerp(pfBeam(880), pfSoffit(880), 0.3) + 18);
    // 彩灯（现在才有）
    if (!past) pfStringLights(g, q);
  }

  function pfNameBoard(g, q, past, x, y) {
    var w = 190, h = 74;
    g.beginPath(); g.moveTo(x - w * 0.35, y - 46); g.lineTo(x - w * 0.35, y); g.moveTo(x + w * 0.35, y - 46); g.lineTo(x + w * 0.35, y); strokeP(g, '#222', 3);
    if (past) {
      K.panel(g, q, x - w / 2, y, w, h, { fill: '#d8d0b8', bevel: 3, stroke: '#3a2a20', lw: 4 }); rectP(g, x - w / 2, y, w, h); grain(g, q, 'paper', 0.6);
      sign(g, '雾  笛', x, y + 30, 30, '#1a1a1a', { weight: 'bold' });
      sign(g, 'きりぶえ', x, y + 58, 13, '#3a3028');
    } else {
      K.panel(g, q, x - w / 2, y, w, h, { fill: '#f2f2ee', bevel: 2, stroke: '#2a3a8a', lw: 3 });
      rectP(g, x - w / 2 + 3, y + 46, w - 6, 6); fillP(g, '#2a4a9a');
      sign(g, '雾  笛', x, y + 26, 28, '#111', { weight: 'bold' });
      sign(g, 'MUTEKI', x, y + 63, 12, '#222');
      sign(g, '◀ 鸣岬', x - w / 2 + 30, y + 63, 11, '#222');
    }
    if (q.light >= 1) K.ao(g, x - w / 2, y, w, h, 8, 0.2);
  }

  // 雨棚梁上的彩灯：沿主梁的垂链，红、绿、金、蓝交替
  function pfStringLights(g, q) {
    var xe = PF_CANOPY_END - 20, seg = K.byModel(q, 5, 8, 10), cols = ['#e03838', '#3ab050', '#f0c040', '#3a70e0'], i, j;
    var pts = [];
    for (i = 0; i < seg; i++) {
      var x0 = xe * i / seg, x1 = xe * (i + 1) / seg, y0 = pfBeam(x0) + 26 * pfK(x0), y1 = pfBeam(x1) + 26 * pfK(x1), sag = 52 * pfK((x0 + x1) / 2);
      var n = K.byModel(q, 5, 7, 9);
      g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo((x0 + x1) / 2, (y0 + y1) / 2 + sag * 2, x1, y1); strokeP(g, '#202020', 1.6);
      for (j = 1; j < n; j++) {
        var t = j / n, bx = (1 - t) * (1 - t) * x0 + 2 * (1 - t) * t * (x0 + x1) / 2 + t * t * x1, by = (1 - t) * (1 - t) * y0 + 2 * (1 - t) * t * ((y0 + y1) / 2 + sag * 2) + t * t * y1;
        pts.push(bx, by, pfK(bx), cols[(i * n + j) % 4]);
      }
    }
    for (i = 0; i < pts.length; i += 4) {
      var px = pts[i], py = pts[i + 1], k = pts[i + 2], c = pts[i + 3];
      rectP(g, px - 2 * k, py, 4 * k, 5 * k); fillP(g, '#2a2a2a');
      K.ellipse(g, px, py + 10 * k, 5 * k, 7.5 * k); fillP(g, K.rad(g, px - 1.5 * k, py + 8 * k, 0, 8 * k, [K.shade(c, 0.6), c, K.shade(c, -0.3)]));
      if (q.light >= 2) K.glow(g, px, py + 10 * k, 18 * k, c, 0.35);
    }
  }

  // 站舍的墙（雨棚下）：腰板 + 奶油色雨淋板、员工门、小卖部的窗、告示
  function pfWall(g, q, past) {
    var xe = PF_WALL_END, i;
    var wall = [0, pfSoffit(0), xe, pfSoffit(xe), xe, pfBack(xe), 0, pfBack(0)];
    g.save(); K.poly(g, wall); g.clip();
    // 上部雨淋板（随透视变密：用若干竖条近似）
    var strips = K.byModel(q, 4, 8, 12);
    for (i = 0; i < strips; i++) {
      var xa = xe * i / strips, xb = xe * (i + 1) / strips, k = pfK((xa + xb) / 2), top = pfSoffit(xa) - 10, bot = pfBack(xa);
      clapboard(g, q, xa, top, xb - xa + 1, bot - top + 30, { col: past ? '#cbbf9f' : '#d4cab0', step: 22 * k, seed: 4 + i, light: false });
    }
    K.poly(g, wall); shadeLin(g, 0, 0, xe, 0, ['rgba(0,0,0,0.05)', 'rgba(0,0,0,0.22)']);
    // 腰板（深褐）
    var wa = [0, pfLine(560, 0), xe, pfLine(560, xe), xe, pfBack(xe), 0, pfBack(0)];
    K.poly(g, wa); paint(g, q, '#4a3428', 'woodV', 0.55, 90);
    K.poly(g, [0, pfLine(560, 0) - 8, xe, pfLine(560, xe) - 8, xe, pfLine(560, xe), 0, pfLine(560, 0)]); fillP(g, '#2a1c14');
    // 雨棚下的墙顶阴影
    K.poly(g, wall); shadeLin(g, 0, pfSoffit(0), 0, pfSoffit(0) + 160, ['rgba(10,10,20,0.45)', 'rgba(10,10,20,0)']);
    g.restore();
    // 墙角（站舍结束处）
    K.poly(g, [xe - 8, pfSoffit(xe), xe + 22, pfSoffit(xe + 22) - 4, xe + 22, pfBack(xe + 22) + 2, xe - 8, pfBack(xe)]); fillP(g, K.lin(g, xe - 8, 0, xe + 22, 0, ['#3a2a20', '#5a4838']));
    // ---- 员工门 ----
    var dx0 = 168, dx1 = 312, dtop0 = pfLine(372, dx0), dtop1 = pfLine(372, dx1), db0 = pfBack(dx0), db1 = pfBack(dx1);
    K.poly(g, [dx0 - 12, dtop0 - 14, dx1 + 12, dtop1 - 14, dx1 + 12, db1, dx0 - 12, db0]); fillP(g, '#2e2018');
    K.poly(g, [dx0, dtop0, dx1, dtop1, dx1, db1, dx0, db0]); paint(g, q, '#3e5a4a', 'woodV', 0.4, 90);
    K.poly(g, [dx0, dtop0, dx1, dtop1, dx1, db1, dx0, db0]); shadeLin(g, dx0, 0, dx1, 0, ['rgba(255,255,255,0.06)', 'rgba(0,0,0,0.2)']);
    // 门上的小窗与把手
    K.poly(g, [dx0 + 34, pfLine(410, dx0 + 34), dx1 - 34, pfLine(410, dx1 - 34), dx1 - 34, pfLine(500, dx1 - 34), dx0 + 34, pfLine(500, dx0 + 34)]); fillP(g, K.lin(g, 0, 410, 0, 500, ['#8a96a8', '#4a5466']));
    if (q.model >= 1) { g.beginPath(); g.moveTo((dx0 + dx1) / 2, pfLine(410, (dx0 + dx1) / 2)); g.lineTo((dx0 + dx1) / 2, pfLine(500, (dx0 + dx1) / 2)); strokeP(g, '#2e4a3a', 3); }
    rectP(g, dx1 - 30, pfLine(560, dx1 - 30), 8, 34); fillP(g, '#c8b070');
    K.panel(g, q, dx0 + 26, pfLine(520, dx0 + 26), 92, 26, { fill: '#e8e4d8', light: false, stroke: '#333', lw: 1.5 });
    sign(g, '员工专用', dx0 + 72, pfLine(520, dx0 + 26) + 13, 14, '#222');
    if (q.light >= 1) K.ao(g, dx0, dtop0, dx1 - dx0, db0 - dtop0, 14, 0.35, 'tlr');
    // 门边的旧消防水桶
    if (q.model >= 1) {
      var bx = 360, bb = pfBack(bx);
      K.poly(g, [bx - 18, bb - 46, bx + 18, bb - 46, bx + 14, bb - 2, bx - 14, bb - 2]); fillP(g, K.lin(g, bx - 18, 0, bx + 18, 0, ['#e04030', '#b02418', '#801810']));
      sign(g, '消火', bx, bb - 26, 11, '#fff', { weight: 'bold' });
      if (q.light >= 1) K.contact(g, bx + 4, bb, 22, 5, 0.45);
    }
    // ---- 小卖部的窗 ----
    pfKiosk(g, q, past);
    // ---- 墙上的告示 / 时刻表 ----
    var px0 = 770, px1 = 880, pt0 = pfLine(400, px0), pt1 = pfLine(400, px1), pb0 = pfLine(560, px0), pb1 = pfLine(560, px1);
    K.poly(g, [px0, pt0, px1, pt1, px1, pb1, px0, pb0]); fillP(g, past ? '#e4dcc4' : '#f0eee4');
    if (q.model >= 1) {
      if (past) {
        sign(g, '时刻表', (px0 + px1) / 2, pt0 + 16, 13, '#222', { weight: 'bold' });
        g.beginPath(); for (i = 0; i < 7; i++) { var ly = pt0 + 34 + i * 16; g.moveTo(px0 + 10, ly); g.lineTo(px1 - 10, ly + (pt1 - pt0) * 0.9); } strokeP(g, 'rgba(40,40,40,0.5)', 2);
      } else {
        rectP(g, px0 + 2, pt0 + 2, px1 - px0 - 4, 30); fillP(g, '#b02a24');
        sign(g, '感谢 73 年', (px0 + px1) / 2, pt0 + 17, 13, '#fff', { weight: 'bold' });
        sign(g, '雾笛线', (px0 + px1) / 2, pt0 + 60, 20, '#222', { weight: 'bold' });
        sign(g, '12.25 废线', (px0 + px1) / 2, pt0 + 96, 15, '#b02a24', { weight: 'bold' });
        sign(g, '1932-2005', (px0 + px1) / 2, pt0 + 126, 12, '#444');
      }
    }
    if (q.light >= 1) K.ao(g, px0, pt0, px1 - px0, pb0 - pt0, 6, 0.2);
    // 酒店的铜牌（现在）
    if (!past && q.model >= 1) {
      K.panel(g, q, 40, pfLine(330, 40), 104, 34, { fill: '#a88848', light: ['rgba(255,240,200,0.35)', 'rgba(60,40,10,0.3)'], bevel: 2 });
      sign(g, 'HOTEL TERMINUS', 92, pfLine(330, 40) + 17, 10, '#2a1c08', { weight: 'bold', font: 'serif' });
    }
  }

  function pfKiosk(g, q, past) {
    var x0 = 408, x1 = 672, i, t0 = pfLine(420, x0), t1 = pfLine(420, x1), b0 = pfLine(592, x0), b1 = pfLine(592, x1);
    // 外框与小屋檐
    K.poly(g, [x0 - 16, t0 - 40, x1 + 16, t1 - 40, x1 + 16, b1 + 16, x0 - 16, b0 + 16]); fillP(g, '#3a2a20');
    K.poly(g, [x0 - 26, t0 - 54, x1 + 26, t1 - 54, x1 + 16, t1 - 32, x0 - 16, t0 - 32]); fillP(g, past ? '#6a3a2a' : '#8a2c24');
    sign(g, past ? '小 卖 店' : '小 卖 部', (x0 + x1) / 2, (t0 + t1) / 2 - 43, 15, '#f4ead8', { weight: 'bold' });
    var lit = past ? 0.25 : 1;
    // 店内
    var win = [x0, t0, x1, t1, x1, b1, x0, b0];
    K.poly(g, win); fillP(g, K.lin(g, 0, t0, 0, b0, [mixc('#3a3434', '#ffd8a0', lit * 0.8), mixc('#2a2424', '#f0b878', lit * 0.7)]));
    if (q.model >= 1) {
      g.save(); K.poly(g, win); g.clip();
      var r = RNG(past ? 81 : 82), shelves = 3;
      for (var s = 0; s < shelves; s++) {
        var sy0 = pfLine(450 + s * 46, x0), sy1 = pfLine(450 + s * 46, x1);
        K.poly(g, [x0, sy0 + 30, x1, sy1 + 30, x1, sy1 + 34, x0, sy0 + 34]); fillP(g, 'rgba(60,40,30,0.8)');
        var nx = K.byModel(q, 0, 10, 18);
        for (i = 0; i < nx; i++) {
          var ix = x0 + 6 + (x1 - x0 - 12) * (i + r()) / nx, iy = pfLine(450 + s * 46, ix) + 30, ih = r.range(12, 26), iw = r.range(7, 14);
          rectP(g, ix, iy - ih, iw, ih); fillP(g, mixc(r.pick(['#c83a2a', '#e0c040', '#3a7ac0', '#f0ece0', '#5aa060', '#d07a30']), '#3a2a2a', 1 - lit * 0.85));
        }
      }
      g.restore();
    }
    // 拉窗的框
    g.beginPath(); g.moveTo((x0 + x1) / 2, (t0 + t1) / 2); g.lineTo((x0 + x1) / 2, (b0 + b1) / 2); strokeP(g, '#5a4434', 7);
    K.poly(g, win); strokeP(g, '#5a4434', 6);
    if (q.light >= 1) { g.save(); K.poly(g, win); g.clip(); K.poly(g, [x0 + 30, t0, x0 + 90, t0, x0 + 20, b0, x0 - 40, b0]); fillP(g, 'rgba(255,255,255,0.12)'); g.restore(); }
    // 台面
    K.poly(g, [x0 - 20, b0, x1 + 20, b1, x1 + 30, b1 + 16, x0 - 10, b0 + 18]); fillP(g, K.lin(g, 0, b0, 0, b0 + 18, ['#7a5a40', '#4a3424']));
    if (past) { // 关着的：挂着「准备中」
      K.panel(g, q, (x0 + x1) / 2 - 36, (t0 + t1) / 2 + 30, 72, 30, { fill: '#e8e0c8', light: false, stroke: '#444', lw: 1.5 });
      sign(g, '已打烊', (x0 + x1) / 2, (t0 + t1) / 2 + 45, 13, '#8a2018');
    } else if (q.light >= 1) {
      K.pool(g, (x0 + x1) / 2 + 30, pfBack((x0 + x1) / 2) + 40, 220, 40, '#ffc880', 0.18);
    }
  }

  // 月台地面：雨棚下的混凝土 + 远端的积雪；边缘的白线与黄色导盲砖
  function pfFloor(g, q, past) {
    var x0 = 0, x1 = PF_END, i;
    var floor = [x0, pfBack(x0), x1, pfBack(x1), x1, pfEdge(x1), x0, pfEdge(x0)];
    K.poly(g, floor); paint(g, q, '#868480', 'noise', 0.5, 128, 2, 0.5);
    if (q.model >= 1) { g.beginPath(); for (var jx = 60; jx < x1; jx += 150 * pfK(jx)) { g.moveTo(jx, pfBack(jx)); g.lineTo(jx - 90 * pfK(jx), pfEdge(jx)); } strokeP(g, 'rgba(50,48,46,0.35)', 2); }
    K.poly(g, floor); shadeLin(g, 0, 0, W, 0, ['rgba(0,0,0,0.15)', 'rgba(0,0,0,0)']);
    if (q.light >= 1) { K.poly(g, floor); shadeLin(g, 0, pfBack(0), 0, pfBack(0) + 80, ['rgba(10,10,20,0.35)', 'rgba(10,10,20,0)']); }
    // 远端积雪（雨棚尽头之后），雨棚下只有被风吹进来的薄雪
    var xs = PF_CANOPY_END - 60;
    var sn = [xs + 50, pfBack(xs + 50), x1 + 10, pfBack(x1 + 10), x1 + 10, pfEdge(x1 + 10) + 2, xs - 60, pfEdge(xs - 60) + 2];
    g.save(); K.poly(g, sn); g.clip();
    snowField(g, q, xs, pfBack(x1) - 10, x1 - xs + 20, pfEdge(xs) - pfBack(x1) + 20, { yh: PF.HY - 40, seed: 55, fog: 60, amp: 0.5, cx: 1500, force: true });
    g.restore();
    // 雪的前缘：从雨棚下的薄雪渐变到厚雪
    K.poly(g, [xs - 110, pfBack(xs - 110), xs + 90, pfBack(xs + 90), xs - 20, pfEdge(xs - 20), xs - 220, pfEdge(xs - 220)]);
    fillP(g, K.lin(g, xs - 200, 0, xs + 60, 0, [K.rgba(SN.base, 0), K.rgba(SN.base, 0.9)]));
    // 远端边缘：现在撒了融雪剂（褐色的颗粒），1997 年是一条结冰发亮的边
    var e0 = PF_CANOPY_END - 40;
    if (past) {
      var ice = [e0, pfEdge(e0) - 26 * pfK(e0), x1, pfEdge(x1) - 26 * pfK(x1), x1, pfEdge(x1), e0, pfEdge(e0)];
      K.poly(g, ice); fillP(g, K.lin(g, 0, pfEdge(x1) - 30, 0, pfEdge(x1), ['rgba(180,200,230,0.85)', 'rgba(210,228,250,0.95)']));
      if (q.light >= 1) { g.beginPath(); g.moveTo(e0, pfEdge(e0) - 14 * pfK(e0)); g.lineTo(x1, pfEdge(x1) - 14 * pfK(x1)); strokeP(g, 'rgba(255,255,255,0.8)', 2.5); }
      if (q.light >= 2) { for (i = 0; i < 6; i++) { var gx = lerp(e0, x1, (i + 0.5) / 6); K.glow(g, gx, pfEdge(gx) - 12, 30, '#e8f4ff', 0.35); } }
    } else if (q.model >= 1) {
      var r = RNG(91), n = K.byModel(q, 0, 160, 320);
      g.beginPath();
      for (i = 0; i < n; i++) { var sx = lerp(e0, x1, r()), sy = lerp(pfEdge(sx) - 70 * pfK(sx), pfEdge(sx) - 4, Math.pow(r(), 0.6)), sr = r.range(0.8, 2) * pfK(sx); g.moveTo(sx + sr, sy); g.arc(sx, sy, sr, 0, TAU); }
      fillP(g, 'rgba(120,90,60,0.6)');
      // 撒过的地方雪略微融化发暗
      K.poly(g, [e0, pfEdge(e0) - 60 * pfK(e0), x1, pfEdge(x1) - 60 * pfK(x1), x1, pfEdge(x1), e0, pfEdge(e0)]); fillP(g, 'rgba(120,120,130,0.12)');
    }
    // 导盲砖（黄色）——雨棚下；远端被雪埋着
    var ty0 = 92, ty1 = 70;
    var tile = [0, pfEdge(0) - ty0, PF_CANOPY_END - 80, pfEdge(PF_CANOPY_END - 80) - ty0 * pfK(PF_CANOPY_END - 80), PF_CANOPY_END - 80, pfEdge(PF_CANOPY_END - 80) - ty1 * pfK(PF_CANOPY_END - 80), 0, pfEdge(0) - ty1];
    K.poly(g, tile); fillP(g, past ? '#b8a050' : '#d8b830');
    if (q.model >= 1) {
      g.beginPath();
      for (var tx = 10; tx < PF_CANOPY_END - 90; tx += 26 * pfK(tx)) { var k2 = pfK(tx); g.moveTo(tx, pfEdge(tx) - ty0 * k2 + 2); g.lineTo(tx, pfEdge(tx) - ty1 * k2 - 2); }
      strokeP(g, 'rgba(120,90,20,0.6)', 2);
    }
    K.poly(g, tile); fillP(g, K.lin(g, PF_CANOPY_END - 260, 0, PF_CANOPY_END - 80, 0, ['rgba(220,226,236,0)', 'rgba(220,226,236,0.8)']));
    // 白色的边缘线与压顶石
    var lip = [0, pfEdge(0) - 14, x1, pfEdge(x1) - 14 * pfK(x1), x1, pfEdge(x1) + 2, 0, pfEdge(0) + 2];
    K.poly(g, lip); fillP(g, past ? '#d8d6cc' : '#ecebe4');
    g.beginPath(); g.moveTo(0, pfEdge(0) + 2); g.lineTo(x1, pfEdge(x1) + 2); strokeP(g, '#4a4846', 3);
  }

  // 月台侧面（边缘下）：混凝土挡墙与待避空间；远端那一格一半被雪下的排水管挡住
  function pfSide(g, q, past) {
    var x1 = PF_END, i;
    var face = [0, pfEdge(0) + 2, x1, pfEdge(x1) + 2, x1 + 70, pfFace(x1 + 70), 0, pfFace(0)];
    K.poly(g, face); paint(g, q, '#6a6a6c', 'noise', 0.6, 128, 1.5, 0.7);
    if (q.model >= 1) { g.beginPath(); for (var jx = 80; jx < x1; jx += 260 * pfK(jx)) { g.moveTo(jx, pfEdge(jx) + 4); g.lineTo(jx, pfFace(jx)); } strokeP(g, 'rgba(40,40,44,0.45)', 2); }
    K.poly(g, face); shadeLin(g, 0, 0, 0, pfFace(0), ['rgba(0,0,0,0.3)', 'rgba(0,0,0,0.05)']);
    // 月台尽头的斜坡
    K.poly(g, [x1, pfEdge(x1) - 14 * pfK(x1), x1 + 80, pfFace(x1 + 80) - 8, x1 + 80, pfFace(x1 + 80) + 4, x1, pfEdge(x1) + 2]); fillP(g, '#b8bcc8');
    snowCap(g, q, [x1 - 10, pfEdge(x1) - 14 * pfK(x1), x1 + 80, pfFace(x1 + 80) - 6], 6, { seed: 12, over: 4 });
    // 待避空间：每隔一段一个凹槽
    var spots = [170, 860, 1480], ww = [210, 170, 220];
    for (i = 0; i < spots.length; i++) {
      var cx = spots[i], hw = ww[i] / 2 * pfK(cx) * 1.25, a = cx - hw, b = cx + hw, top = function (x) { return pfEdge(x) + 10 * pfK(x); }, bot = function (x) { return lerp(pfEdge(x), pfFace(x), 0.86); };
      var hole = [a, top(a), b, top(b), b, bot(b), a, bot(a)];
      K.poly(g, hole); fillP(g, K.lin(g, 0, top(cx), 0, bot(cx), ['#0e0e12', '#1c1c22']));
      // 凹槽内壁（右侧受光）
      K.poly(g, [b - 12 * pfK(cx), top(b) + 4, b, top(b), b, bot(b), b - 12 * pfK(cx), bot(b) - 3]); fillP(g, 'rgba(110,110,120,0.4)');
      if (q.light >= 1) K.ao(g, a, top(a), b - a, bot(a) - top(a), 10, 0.4, 't');
      // 凹槽下沿的积雪
      snowCap(g, q, [a, bot(a), b, bot(b)], 5 * pfK(cx), { seed: 30 + i, over: 2 });
      if (i === 2) {
        // 远端那一格：雪下的排水管挡住了一半
        var px = lerp(a, b, 0.42), pb = bot(px) - 2, pw = b - px + 10;
        K.poly(g, [px, top(px) + 6, b + 10, top(b + 10) + 6, b + 10, pb, px, pb]); fillP(g, 'rgba(0,0,0,0)');
        rectP(g, px, top(px) + 18, pw, pb - top(px) - 18);
        fillP(g, K.lin(g, 0, top(px) + 18, 0, pb, ['#7a5a40', '#5a3e2a', '#3a2818']));
        // 管子是圆的：上部高光 + 锈斑
        rectP(g, px, top(px) + 22, pw, 5); fillP(g, 'rgba(255,220,180,0.25)');
        rectP(g, px, top(px) + 18, pw, pb - top(px) - 18); grain(g, q, 'rock', 0.45, 60);
        K.ellipse(g, px, (top(px) + 18 + pb) / 2, 7, (pb - top(px) - 18) / 2); fillP(g, '#2a1a10');
        // 管子上的积雪（从轨道一侧堆上来）
        snowCap(g, q, [px - 4, top(px) + 18, b + 12, top(b) + 18], 9, { seed: 77 });
        drift(g, q, px - 10, b + 30, pb + 6, 16, 19, { shadow: false });
      }
    }
    // 侧面下沿的积雪 / 道床
    snowCap(g, q, [-20, pfFace(-20) + 6, x1 + 90, pfFace(x1 + 90) + 6], 9, { seed: 23, over: 2 });
  }

  // 铁轨：贴着月台伸向右方，过了月台尽头拐进弯道
  function pfTrack(g, q, past) {
    var P = [-60, pfLine(1112, -60), 400, pfLine(1112, 400), 900, pfLine(1112, 900), 1400, pfLine(1112, 1400), 1700, pfLine(1112, 1700), 1820, pfLine(1112, 1820) - 6, 1900, pfLine(1112, 1900) - 18, 1980, pfLine(1112, 1980) - 40];
    // 道床先铺一层雪
    K.poly(g, [0, pfFace(0) - 4, W, pfFace(W) - 4, W, H, 0, H]);
    fillP(g, K.lin(g, 0, pfFace(W), 0, H, ['#c8cedc', '#b4bccc']));
    snowField(g, q, 0, pfFace(W) - 10, W, H - pfFace(W) + 10, { yh: PF.HY, seed: 63, fog: 80, amp: 0.7, cx: 2600, force: false });
    // 月台下的阴影带
    K.poly(g, [0, pfFace(0) - 2, W, pfFace(W) - 2, W, pfFace(W) + 24, 0, pfFace(0) + 40]); fillP(g, K.lin(g, 0, pfFace(0), 0, pfFace(0) + 40, ['rgba(60,66,96,0.45)', 'rgba(60,66,96,0)']));
    track(g, q, P, function (t) { return 58 * lerp(1, 0.42, t); }, { sq: 1, snow: 0.3, bed: 1.7, tieK: 0.9, tieT: 2.4, tieX: 1.2, railW: 0.12, perp: [-0.22, 0.97], bedCol: '#46423e', step: 12, tieCol: '#4a3a30', shine: past ? 'rgba(220,226,240,0.95)' : 'rgba(196,202,214,0.85)' });
    // 钢轨间的雪埂
    if (q.model >= 1) sparkle(g, q, 600, 900, 1320, 180, K.byModel(q, 0, 80, 200), 71);
  }

  // 远端：长椅、紧急停止按钮的柱子、月台灯、栅栏
  function pfFarEnd(g, q, past) {
    var i;
    // 月台背面的木栅栏（雨棚之后）
    var fx0 = PF_WALL_END + 20, fx1 = PF_END;
    var nposts = K.byModel(q, 8, 14, 20);
    g.beginPath();
    for (i = 0; i <= nposts; i++) { var x = lerp(fx0, fx1, Math.pow(i / nposts, 0.9)), k = pfK(x), b = pfBack(x); g.rect(x - 3 * k, b - 74 * k, 6 * k, 74 * k); }
    fillP(g, '#4a3a30');
    g.beginPath(); g.moveTo(fx0, pfBack(fx0) - 60); g.lineTo(fx1, pfBack(fx1) - 60 * pfK(fx1)); g.moveTo(fx0, pfBack(fx0) - 30); g.lineTo(fx1, pfBack(fx1) - 30 * pfK(fx1)); strokeP(g, '#5a4838', 4);
    snowCap(g, q, [fx0, pfBack(fx0) - 62, fx1, pfBack(fx1) - 62 * pfK(fx1)], 7, { seed: 61 });
    // 长椅（雪埋了一半）
    var bx0 = 1230, bx1 = 1420, k0 = pfK(bx0), k1 = pfK(bx1), sb0 = pfBack(bx0) + 22, sb1 = pfBack(bx1) + 20;
    if (q.light >= 1) blueContact(g, (bx0 + bx1) / 2 + 10, (sb0 + sb1) / 2 + 2, 110, 10, 0.4);
    for (i = 0; i < 3; i++) { var lx = lerp(bx0 + 8, bx1 - 8, i / 2), lk = pfK(lx), ly = lerp(sb0, sb1, i / 2); rectP(g, lx - 4 * lk, ly - 46 * lk, 8 * lk, 46 * lk); fillP(g, '#2e2e34'); }
    var seatY0 = sb0 - 46 * k0, seatY1 = sb1 - 46 * k1;
    K.poly(g, [bx0 - 6, seatY0, bx1 + 6, seatY1, bx1 + 10, seatY1 + 10 * k1, bx0 - 2, seatY0 + 10 * k0]); fillP(g, '#6a4a34');
    K.poly(g, [bx0 - 4, seatY0 - 60 * k0, bx1 + 4, seatY1 - 60 * k1, bx1 + 4, seatY1 - 30 * k1, bx0 - 4, seatY0 - 30 * k0]); fillP(g, '#6a4a34');
    if (q.model >= 1) { g.beginPath(); g.moveTo(bx0 - 4, seatY0 - 45 * k0); g.lineTo(bx1 + 4, seatY1 - 45 * k1); strokeP(g, '#3a2a1e', 2); }
    snowCap(g, q, [bx0 - 8, seatY0, bx1 + 8, seatY1], 12, { seed: 88, drip: true });
    snowCap(g, q, [bx0 - 6, seatY0 - 60 * k0, bx1 + 6, seatY1 - 60 * k1], 8, { seed: 89 });
    // 月台灯（远端唯一的一盏）
    var lx0 = 1640, lb = lerp(pfBack(lx0), pfEdge(lx0), 0.3);
    if (q.light >= 1) blueContact(g, lx0 + 12, lb + 2, 40, 6, 0.5);
    var head = lampPost(g, q, lx0, lb, 196, { lit: past ? 0 : 1, pw: 12, hs: 1.05, head: 'shade', cone: 150, col: '#ffe2b0' });
    snowCap(g, q, [head[0] - 36, 194, head[0] + 36, 194], 8, { seed: 101 });
    drift(g, q, lx0 - 20, lx0 + 20, lb, 10, 5, { shadow: false });
    if (!past && q.light >= 1) K.pool(g, lx0 - 10, lerp(pfBack(lx0), pfEdge(lx0), 0.6), 200, 36, '#ffd8a0', 0.25);
    if (past && q.model >= 1) { // 坏了的灯：灯泡发黑
      K.ellipse(g, head[0], head[1] + 2, 9, 6); fillP(g, '#2a2a26');
    }
    // 紧急停止按钮的柱子（靠近边缘）
    var px = 1508, pb = lerp(pfBack(px), pfEdge(px), 0.82), pk = pfK(px);
    if (q.light >= 1) blueContact(g, px + 10, pb + 2, 26, 5, 0.5);
    rectP(g, px - 7 * pk * 1.6, 380, 14 * pk * 1.6, pb - 380); fillP(g, K.lin(g, px - 12, 0, px + 12, 0, ['#8a909a', '#5a6068', '#3a3e46']));
    K.poly(g, [px - 14, 380, px + 14, 380, px + 10, 372, px - 10, 372]); fillP(g, '#4a5058');
    snowCap(g, q, [px - 12, 372, px + 12, 372], 6, { seed: 120 });
    stopButton(g, q, px, 480, 1.1, { snow: true });
    if (q.model >= 1) {
      K.panel(g, q, px - 26, 400, 52, 22, { fill: '#f0eee6', light: false, stroke: '#b02418', lw: 1.5 });
      sign(g, '列车停止', px, 411, 10, '#b02418', { weight: 'bold' });
    }
    drift(g, q, px - 14, px + 14, pb, 9, 6, { shadow: false });
  }

  function drawPlatform(g, q, v) {
    var past = v === 'past';
    pfSky(g, q);
    pfFarScenery(g, q, past);
    pfTrack(g, q, past);
    pfSide(g, q, past);
    pfFloor(g, q, past);
    pfFarEnd(g, q, past);
    pfWall(g, q, past);
    pfCanopy(g, q, past);
    // 雨棚下的光池（日光灯）与暗角
    if (q.light >= 1) {
      K.pool(g, 600, 830, 520, 90, '#f0f4ff', 0.12);
      K.ao(g, 0, 0, W, H, 120, 0.18, 'b');
    }
    if (q.light >= 2) sparkle(g, q, PF_CANOPY_END, 640, PF_END - PF_CANOPY_END, 140, 220, 13, function (x, y) { return y > pfBack(x) + 6 && y < pfEdge(x) - 20; });
    finish(g, q, { vig: past ? 0.45 : 0.32 });
  }

  DM.HDBG.def('platform', {
    outdoor: true,
    draw: function (g, q, v) { drawPlatform(g, q, v); },
    lights: function (v) {
      var L = [
        { x: 240, y: 230, r: 180, color: '#e8f0ff', i: 0.4, flicker: 0, kind: 'lamp' },
        { x: 620, y: 260, r: 170, color: '#e8f0ff', i: 0.4, flicker: 0, kind: 'lamp' },
        { x: 960, y: 290, r: 150, color: '#e8f0ff', i: 0.35, flicker: 0, kind: 'lamp' }
      ];
      if (v === 'past') { L.push({ x: 540, y: 500, r: 140, color: '#ffc070', i: 0.2, flicker: 0, kind: 'window' }); return L; }
      L.push({ x: 1640, y: 220, r: 200, color: '#ffe0b0', i: 0.6, flicker: 0.04, kind: 'lamp' });
      L.push({ x: 540, y: 500, r: 180, color: '#ffc880', i: 0.45, flicker: 0, kind: 'window' });
      L.push({ x: 600, y: 200, r: 520, color: '#ff9070', i: 0.12, flicker: 0.1, kind: 'glow' });
      return L;
    },
    key: function (v) { return v === 'past' ? { x: -0.5, color: '#dce4f4', amb: '#3e4460', rim: 0.4 } : { x: -0.4, color: '#e4e8f2', amb: '#5a6078', rim: 0.35 }; }
  });

  /* =================================================================
   * 站前广场 station_front（变体 past = 1997 年：洋果子店开着灯，站舍上没有酒店招牌）
   * 正面的木造洋风两层站舍（中央是带站名牌的山墙立面 + 玄关门廊），右翼墙脚有电话接线箱，电线从电线杆垂下来；
   * 左边是路灯，再往左地势下降，看得见雾笛港；右侧是冰见洋果子店（卷帘门）；左下是通往港口的坡道。消失点 (960, 600)。
   * ================================================================= */
  var SF = { VX: 960, VY: 600, base: 790 };
  var SF_WALL = '#d8cfb6', SF_TRIM = '#3c4a46', SF_ROOF = '#6a3a30';

  function sfBackground(g, q, past) {
    sky(g, q, { x: 0, y: 0, w: W, h: 720, seed: 52, gx: 0.2, gy: 0.28, gw: 0.18 });
    // 港湾对岸的雪山
    hills(g, q, { base: 560, h: 90, color: '#8a92a2', snow: '#b8bfcc', seed: 21, amp: 22, freq: 0.004, waves: 1.6, bot: 700, trees: '#6a7282' });
    // 海（左侧，站前地势降下去的地方）
    sea(g, q, 0, 596, 760, 130, { far: '#a0a8b6', col: '#6a7888', near: '#4a5866', foam: 0.25, seed: 9 });
    // 防波堤与红色的堤头灯
    K.poly(g, [40, 640, 420, 628, 420, 636, 40, 650]); fillP(g, '#c8ccd6');
    rectP(g, 404, 600, 12, 32); fillP(g, '#c03028'); K.poly(g, [400, 600, 420, 600, 410, 590]); fillP(g, '#8a2018');
    // 港町的屋顶（坡下）
    var r = RNG(64), n = K.byModel(q, 5, 9, 14), i;
    for (i = 0; i < n; i++) {
      var hx = 20 + i * 52 + r.range(-10, 10), hw = r.range(40, 70), hb = 720 + r.range(0, 30), hh = r.range(26, 44);
      rectP(g, hx, hb - hh, hw, hh); fillP(g, mixc(r.pick(['#5a5048', '#6a6058', '#4a5058', '#7a6a5a']), SN.haze, 0.35));
      K.poly(g, [hx - 6, hb - hh, hx + hw + 6, hb - hh, hx + hw * 0.5, hb - hh - hw * 0.28]); fillP(g, mixc('#e8ecf2', SN.haze, 0.2));
      if (q.model >= 1 && r() < 0.4) { rectP(g, hx + hw * 0.3, hb - hh * 0.6, 8, 8); fillP(g, mixc('#ffc878', SN.haze, 0.3)); }
    }
    haze(g, 0, 600, 760, 160, SN.haze, 0.05, 0.45);
  }

  // 站舍：屋顶、二楼窗、中央立面与站名牌、玄关门廊、右翼的电话接线箱
  function sfStation(g, q, past) {
    var x0 = 380, x1 = 1460, b = SF.base, eave = 318, belt = 506, i;
    // 背后的调车场方向：远处的扇形车库屋顶与雪
    // 主屋顶（四坡，积雪）
    var roof = [x0 - 34, eave, x1 + 34, eave, x1 - 110, 196, x0 + 110, 196];
    K.poly(g, roof); fillP(g, SF_ROOF);
    K.poly(g, roof); fillP(g, K.lin(g, 0, 190, 0, eave, [SN.hi, SN.base, mixc(SN.base, SN.sh, 0.5)]));
    if (q.light >= 1) { K.poly(g, [x0 - 34, eave, x0 + 110, 196, x0 + 140, 196, x0 + 10, eave]); fillP(g, 'rgba(255,255,255,0.35)'); K.poly(g, [x1 + 34, eave, x1 - 110, 196, x1 - 140, 196, x1 - 10, eave]); fillP(g, 'rgba(90,100,140,0.18)'); }
    snowCap(g, q, [x0 + 110, 196, x1 - 110, 196], 16, { seed: 3 });
    // 烟囱
    rectP(g, 520, 150, 40, 80); paint(g, q, '#7a4434', 'noise', 0.5, 64);
    snowCap(g, q, [516, 150, 564, 150], 10, { seed: 6 });
    // 墙体
    clapboard(g, q, x0, eave, x1 - x0, b - eave, { col: SF_WALL, step: 20 });
    if (q.light >= 1) K.ao(g, x0, eave, x1 - x0, 60, 40, 0.35, 't');
    // 屋檐（积雪悬垂、冰柱）
    rectP(g, x0 - 34, eave - 6, x1 - x0 + 68, 16); fillP(g, '#2c2a28');
    snowCap(g, q, [x0 - 40, eave - 6, x1 + 40, eave - 6], 18, { seed: 9, drip: true, over: 14 });
    icicles(g, q, x0 - 30, x1 + 30, eave + 10, 50, 31, 1);
    // 腰线（一二楼之间）与墙角柱
    rectP(g, x0, belt, x1 - x0, 14); fillP(g, SF_TRIM);
    rectP(g, x0, eave, 16, b - eave); fillP(g, SF_TRIM); rectP(g, x1 - 16, eave, 16, b - eave); fillP(g, SF_TRIM);
    // 基础（石砌）
    rectP(g, x0 - 6, b - 40, x1 - x0 + 12, 40); paint(g, q, '#6a6662', 'rock', 0.5, 80);
    // 二楼窗（客房）：亮着的几扇
    var lit2 = past ? [0, 1, 0, 0, 0, 1] : [1, 0, 1, 1, 0, 1];
    var w2 = [430, 535, 640, 1220, 1325, 1405];
    for (i = 0; i < w2.length; i++) {
      var wx = w2[i], ww = i >= 3 ? 50 : 66;
      if (i === 5) continue;
      windowLit(g, q, wx, 356, ww, 108, { lit: lit2[i] ? 0.85 : 0, mull: [2, 3], frame: '#f0ece0', col: '#ffc070', curtain: true });
      rectP(g, wx - 10, 470, ww + 20, 8); fillP(g, '#f0ece0');
      snowCap(g, q, [wx - 10, 470, wx + ww + 10, 470], 6, { seed: 40 + i });
    }
    // 一楼窗（候车室 / 餐厅）
    var w1 = [420, 560, 1240, 1370];
    for (i = 0; i < w1.length; i++) {
      var w1x = w1[i], w1w = i === 3 ? 60 : 96;
      if (i === 3) continue;
      windowLit(g, q, w1x, 584, w1w, 140, { lit: 0.9, mull: [2, 3], frame: '#f0ece0', col: '#ffbe68' });
      rectP(g, w1x - 12, 728, w1w + 24, 10); fillP(g, '#f0ece0');
      snowCap(g, q, [w1x - 12, 728, w1x + w1w + 12, 728], 8, { seed: 60 + i });
    }
    // 中央立面（看板式山墙）与站名牌
    var cx = 960, px0 = 700, px1 = 1220;
    K.poly(g, [px0, 330, px0, 150, cx - 60, 150, cx, 96, cx + 60, 150, px1, 150, px1, 330]);
    paint(g, q, SF_WALL, 'wood', 0.3, 96, 1.6, 0.6);
    K.poly(g, [px0, 330, px0, 150, cx - 60, 150, cx, 96, cx + 60, 150, px1, 150, px1, 330]); shadeLin(g, 0, 96, 0, 330, ['rgba(255,250,240,0.08)', 'rgba(0,0,0,0.12)']);
    rectP(g, px0 - 10, 140, px1 - px0 + 20, 14); fillP(g, SF_TRIM);
    K.poly(g, [cx - 70, 146, cx, 86, cx + 70, 146, cx + 56, 146, cx, 100, cx - 56, 146]); fillP(g, SF_TRIM);
    snowCap(g, q, [px0 - 12, 140, cx - 64, 140], 12, { seed: 12 }); snowCap(g, q, [cx + 64, 140, px1 + 12, 140], 12, { seed: 13 });
    snowCap(g, q, [cx - 72, 146, cx, 86, cx + 72, 146], 9, { seed: 14 });
    // 圆窗（山墙顶）
    K.ellipse(g, cx, 124, 12, 12); fillP(g, '#3a4452');
    // 站名牌
    var sx0 = 732, sx1 = 1188, sy0 = 170, sy1 = 252;
    K.panel(g, q, sx0, sy0, sx1 - sx0, sy1 - sy0, { fill: past ? '#3a3026' : '#2a3038', bevel: 4, stroke: past ? '#8a7048' : '#c8b070', lw: 3 });
    rectP(g, sx0, sy0, sx1 - sx0, sy1 - sy0); grain(g, q, 'woodV', 0.25, 96);
    sign(g, past ? '雾  笛  驿' : '雾  笛  站', cx, (sy0 + sy1) / 2 + 2, 50, past ? '#ece4cc' : '#f4ecd4', { weight: 'bold', shadow: 'rgba(0,0,0,0.5)' });
    if (!past) sign(g, 'MUTEKI STATION', cx, sy1 - 9, 11, '#c8b070');
    // 立面上的二楼中央窗（拱窗）
    g.beginPath(); g.moveTo(900, 450); g.lineTo(900, 300); g.arc(960, 300, 60, PI, 0); g.lineTo(1020, 450); g.closePath();
    fillP(g, '#f0ece0');
    g.beginPath(); g.moveTo(910, 444); g.lineTo(910, 302); g.arc(960, 302, 50, PI, 0); g.lineTo(1010, 444); g.closePath();
    fillP(g, K.lin(g, 0, 260, 0, 444, past ? ['#4a5262', '#2a3040'] : ['#ffd89a', '#f0a860']));
    g.beginPath(); g.moveTo(960, 254); g.lineTo(960, 444); g.moveTo(910, 360); g.lineTo(1010, 360); strokeP(g, '#f0ece0', 5);
    if (!past && q.light >= 1) K.glow(g, 960, 360, 110, '#ffc070', 0.2);
    // 玄关门廊
    sfPorch(g, q, past);
    // 右翼墙脚的电话接线箱 + 引入线
    sfJunction(g, q, past);
    // 墙前的雪堆（铲出来的）
    drift(g, q, x0 - 20, 700, b + 4, 26, 71);
    drift(g, q, 1220, x1 + 30, b + 4, 30, 72);
  }

  function sfPorch(g, q, past) {
    var cx = 960, l = 736, r = 1184, eave = 592, apex = 512, b = SF.base, i;
    // 门廊内的墙与双扇玻璃门（暖光）
    rectP(g, l + 10, eave, r - l - 20, b - eave); fillP(g, '#6a5a48');
    rectP(g, l + 10, eave, r - l - 20, b - eave); grain(g, q, 'woodV', 0.35, 90);
    if (q.light >= 1) K.ao(g, l + 10, eave, r - l - 20, b - eave, 30, 0.45, 'tlr');
    var dx0 = 866, dx1 = 1054, dt = 626;
    rectP(g, dx0 - 12, dt - 40, dx1 - dx0 + 24, b - dt + 40); fillP(g, '#3a2a1e');
    rectP(g, dx0, dt - 30, dx1 - dx0, 22); fillP(g, K.lin(g, 0, dt - 30, 0, dt - 8, ['#ffd8a0', '#f0b070']));
    for (i = 0; i < 2; i++) {
      var ex = dx0 + i * (dx1 - dx0) / 2;
      rectP(g, ex + 4, dt, (dx1 - dx0) / 2 - 8, b - dt - 4); fillP(g, '#5a3e2a');
      rectP(g, ex + 14, dt + 12, (dx1 - dx0) / 2 - 28, b - dt - 70); fillP(g, K.lin(g, 0, dt, 0, b, ['#ffe0a8', '#f4b468', '#d08848']));
      if (q.model >= 1) { g.beginPath(); g.moveTo(ex + 14, dt + 70); g.lineTo(ex + (dx1 - dx0) / 2 - 14, dt + 70); strokeP(g, '#5a3e2a', 4); }
      rectP(g, ex + (i ? 18 : (dx1 - dx0) / 2 - 26), dt + 100, 8, 30); fillP(g, '#c8a860');
    }
    if (q.light >= 1) { K.glow(g, cx, dt + 80, 200, '#ffb860', 0.28); K.pool(g, cx, b + 40, 220, 40, '#ffc070', 0.3); }
    // 门边的圣诞花环（现在）/ 1997 年的旧检票提示牌
    if (!past) {
      K.ellipse(g, cx, dt - 60, 26, 26); strokeP(g, '#2a5a34', 11);
      if (q.model >= 1) { var rr = RNG(5); for (i = 0; i < 10; i++) { var a = i / 10 * TAU; K.ellipse(g, cx + Math.cos(a) * 26, dt - 60 + Math.sin(a) * 26, 3, 3); fillP(g, rr() < 0.5 ? '#d83030' : '#f0d060'); } }
      K.poly(g, [cx - 8, dt - 36, cx + 8, dt - 36, cx + 14, dt - 22, cx - 14, dt - 22]); fillP(g, '#c02a24');
    } else {
      K.panel(g, q, cx - 50, dt - 76, 100, 30, { fill: '#e8e0c8', light: false, stroke: '#333', lw: 1.5 });
      sign(g, '出 入 口', cx, dt - 61, 15, '#222', { weight: 'bold' });
    }
    // 柱子
    var colx = [l, r];
    for (i = 0; i < 2; i++) {
      var c = colx[i];
      rectP(g, c - 14, eave, 28, b - eave); fillP(g, K.lin(g, c - 14, 0, c + 14, 0, ['#f4f0e4', '#d8d2c0', '#a8a290']));
      rectP(g, c - 20, b - 18, 40, 18); fillP(g, '#c8c2b0');
      rectP(g, c - 20, eave, 40, 12); fillP(g, '#c8c2b0');
    }
    // 门廊的山墙屋顶
    K.poly(g, [l - 40, eave + 6, cx, apex - 6, r + 40, eave + 6, r + 40, eave + 18, cx, apex + 8, l - 40, eave + 18]); fillP(g, SF_TRIM);
    K.poly(g, [l - 20, eave + 4, cx, apex + 10, r + 20, eave + 4]); paint(g, q, SF_WALL, 'wood', 0.3, 96, 1.6, 0.6);
    K.poly(g, [l - 20, eave + 4, cx, apex + 10, r + 20, eave + 4]); shadeLin(g, 0, apex, 0, eave, ['rgba(0,0,0,0)', 'rgba(0,0,0,0.15)']);
    rectP(g, l - 30, eave + 4, r - l + 60, 16); fillP(g, SF_TRIM);
    // 门廊招牌：酒店（现在）
    if (!past) {
      K.panel(g, q, cx - 130, eave - 46, 260, 40, { fill: '#2a2420', bevel: 2, stroke: '#b89858', lw: 2 });
      sign(g, 'HOTEL TERMINUS', cx, eave - 33, 15, '#e8d098', { weight: 'bold', font: 'serif' });
      sign(g, '终 点 站 酒 店', cx, eave - 16, 12, '#e8d098');
      if (q.light >= 1) K.glow(g, cx, eave - 26, 120, '#ffd890', 0.12);
    }
    snowCap(g, q, [l - 44, eave + 6, cx, apex - 6, r + 44, eave + 6], 14, { seed: 81 });
    icicles(g, q, l - 36, l + 120, eave + 20, 30, 41, 1); icicles(g, q, r - 120, r + 36, eave + 20, 30, 42, 1);
    // 台阶
    for (i = 0; i < 3; i++) { rectP(g, l - 40 - i * 14, b + i * 8, r - l + 80 + i * 28, 9); fillP(g, i % 2 ? '#a8a6a2' : '#bab8b4'); }
    rectP(g, l - 70, b + 22, r - l + 140, 4); fillP(g, 'rgba(255,255,255,0.6)');
  }

  function sfJunction(g, q, past) {
    var x = 1290, y = 560, w = 100, h = 150;
    // 电线杆（站舍与洋果子店之间）
    var px = 1488, ptop = 120, pb = 812;
    rectP(g, px - 9, ptop, 18, pb - ptop); fillP(g, K.lin(g, px - 9, 0, px + 9, 0, ['#8a8478', '#6a6458', '#4a4438']));
    if (q.model >= 1) { rectP(g, px - 40, ptop + 26, 80, 8); fillP(g, '#4a4438'); for (var k = 0; k < 3; k++) { K.ellipse(g, px - 30 + k * 30, ptop + 22, 4, 6); fillP(g, '#e8e4d8'); } }
    snowCap(g, q, [px - 10, ptop, px + 10, ptop], 6, { seed: 2 });
    // 引入线：从电线杆垂到墙上的导管
    var cy = 330;
    g.beginPath(); g.moveTo(px - 30, ptop + 22); g.quadraticCurveTo((px + x + 60) / 2, ptop + 120, x + 60, cy); strokeP(g, '#1a1a1a', 2.5);
    g.beginPath(); g.moveTo(px, ptop + 22); g.quadraticCurveTo((px + x + 70) / 2, ptop + 110, x + 70, cy); strokeP(g, '#1a1a1a', 2);
    g.beginPath(); g.moveTo(px + 30, ptop + 22); g.quadraticCurveTo(1700, ptop + 70, 1960, ptop + 40); strokeP(g, '#1a1a1a', 2);
    g.beginPath(); g.moveTo(px - 30, ptop + 22); g.quadraticCurveTo(1100, ptop + 40, 700, ptop - 10); strokeP(g, 'rgba(26,26,26,0.6)', 1.5);
    // 导管
    rectP(g, x + 58, cy, 14, y - cy); fillP(g, K.lin(g, x + 58, 0, x + 72, 0, ['#9a9a96', '#6a6a66']));
    // 箱体
    if (q.light >= 1) K.contact(g, x + w / 2 + 6, y + h + 4, w * 0.7, 10, 0.4);
    K.panel(g, q, x, y, w, h, { fill: '#8a9096', radius: 3, bevel: 3, light: ['rgba(255,255,255,0.18)', 'rgba(0,0,0,0.3)'] });
    rectP(g, x, y, w, h); grain(g, q, 'metal', 0.35, 64, 1, 1);
    K.poly(g, [x - 6, y, x + w + 6, y, x + w, y - 10, x, y - 10]); fillP(g, '#6a7076');
    if (q.model >= 1) {
      rectP(g, x + 8, y + 10, w - 16, h - 20); strokeP(g, 'rgba(40,44,48,0.6)', 2);
      rectP(g, x + w - 20, y + h / 2 - 10, 6, 20); fillP(g, '#3a3e42');
      K.panel(g, q, x + 18, y + 22, 56, 18, { fill: '#e8e6dc', light: false });
      sign(g, '电话', x + 46, y + 31, 11, '#222', { weight: 'bold' });
      if (q.model >= 2) { rectP(g, x + 26, y + 60, 40, 3); fillP(g, 'rgba(255,214,60,0.7)'); K.poly(g, [x + 46, y + 68, x + 54, y + 84, x + 38, y + 84]); fillP(g, '#f0c838'); }
    }
    // 箱底伸出的电缆
    g.beginPath(); g.moveTo(x + 30, y + h); g.quadraticCurveTo(x + 30, y + h + 30, x + 10, y + h + 40); strokeP(g, '#2a2a2a', 5);
    snowCap(g, q, [x - 6, y - 10, x + w + 6, y - 10], 9, { seed: 17 });
    drift(g, q, x - 10, x + w + 10, SF.base + 2, 22, 18, { shadow: false });
  }

  // 冰见洋果子店（广场右侧，立面朝向左边，按透视收向消失点）
  function sfShop(g, q, past) {
    var VX = SF.VX, VY = SF.VY;
    function P(x, y) { // 立面上：x 处、相对高度 y（近端 x=1920 时的设计坐标）
      var k = (x - VX) / (1920 - VX); return [x, VY + (y - VY) * k];
    }
    var xa = 1530, xb = 1940, top = 180, bot = 900, i;
    var A = P(xa, top), B = P(xb, top), Cc = P(xb, bot), D = P(xa, bot);
    // 墙体（两层木造，浅蓝灰的油漆剥落）
    K.poly(g, [A[0], A[1], B[0], B[1], Cc[0], Cc[1], D[0], D[1]]); paint(g, q, past ? '#c8ccc4' : '#a8aca8', 'wood', 0.4, 96, 0.6, 1.6);
    K.poly(g, [A[0], A[1], B[0], B[1], Cc[0], Cc[1], D[0], D[1]]); shadeLin(g, xa, 0, xb, 0, ['rgba(40,50,70,0.3)', 'rgba(0,0,0,0.05)']);
    // 屋檐与积雪
    var E1 = P(xa - 6, top - 10), E2 = P(xb, top - 10);
    K.poly(g, [E1[0], E1[1], E2[0], E2[1], E2[0], E2[1] + 30, E1[0], E1[1] + 18]); fillP(g, '#3a3632');
    snowCap(g, q, [E1[0], E1[1], E2[0], E2[1]], 22, { seed: 91, over: 10 });
    // 二楼窗
    for (i = 0; i < 2; i++) {
      var wa = P(1580 + i * 180, 260), wb = P(1680 + i * 180, 260), wc = P(1680 + i * 180, 380), wd = P(1580 + i * 180, 380);
      K.poly(g, [wa[0] - 6, wa[1] - 6, wb[0] + 6, wb[1] - 6, wc[0] + 6, wc[1] + 6, wd[0] - 6, wd[1] + 6]); fillP(g, '#e8e4d8');
      K.poly(g, [wa[0], wa[1], wb[0], wb[1], wc[0], wc[1], wd[0], wd[1]]); fillP(g, K.lin(g, 0, wa[1], 0, wd[1], past && i === 0 ? ['#ffd090', '#e0a060'] : ['#6a7484', '#3a4250']));
      var m1 = P(1630 + i * 180, 260), m2 = P(1630 + i * 180, 380); g.beginPath(); g.moveTo(m1[0], m1[1]); g.lineTo(m2[0], m2[1]); strokeP(g, '#e8e4d8', 4);
    }
    // 招牌「冰见洋果子」
    var s1 = P(1560, 420), s2 = P(1900, 420), s3 = P(1900, 490), s4 = P(1560, 490);
    K.poly(g, [s1[0], s1[1], s2[0], s2[1], s3[0], s3[1], s4[0], s4[1]]); fillP(g, past ? '#f4ecd8' : '#d0c8b4');
    K.poly(g, [s1[0], s1[1], s2[0], s2[1], s3[0], s3[1], s4[0], s4[1]]); strokeP(g, past ? '#8a2a24' : '#7a5a50', 4);
    g.save(); g.translate(s1[0], s1[1]);
    var kk = (s2[1] - s1[1]) / (s2[0] - s1[0]);
    g.transform(1, kk, 0, 1, 0, 0);
    var sw = s2[0] - s1[0], sh = s4[1] - s1[1];
    sign(g, '冰见洋果子', sw / 2, (s3[1] - s2[1]) / 2 + 2, 40 * (s3[1] - s2[1]) / 70, past ? '#a02a24' : 'rgba(140,70,60,0.75)', { weight: 'bold' });
    void sh;
    g.restore();
    if (!past && q.model >= 1) { // 褪色、剥落的痕迹
      var rr = RNG(17);
      for (i = 0; i < 6; i++) { var sp = P(1580 + rr() * 300, 430 + rr() * 50); K.ellipse(g, sp[0], sp[1], rr.range(6, 16), rr.range(3, 6)); fillP(g, 'rgba(190,184,170,0.7)'); }
    }
    // 雨篷（1997 年是红白条纹；现在褪成灰粉）
    var a1 = P(1560, 500), a2 = P(1920, 500), a3 = P(1920, 560), a4 = P(1560, 560);
    var aw = [a1[0], a1[1], a2[0], a2[1], a3[0] + 10, a3[1] + 18, a4[0] + 6, a4[1] + 12];
    K.poly(g, aw); fillP(g, past ? '#c83a34' : '#a08888');
    if (q.model >= 1) {
      for (i = 0; i < 8; i++) {
        if (i % 2) continue;
        var t0 = i / 8, t1 = (i + 1) / 8;
        K.poly(g, [lerp(a1[0], a2[0], t0), lerp(a1[1], a2[1], t0), lerp(a1[0], a2[0], t1), lerp(a1[1], a2[1], t1), lerp(a4[0] + 6, a3[0] + 10, t1), lerp(a4[1] + 12, a3[1] + 18, t1), lerp(a4[0] + 6, a3[0] + 10, t0), lerp(a4[1] + 12, a3[1] + 18, t0)]);
        fillP(g, past ? '#f4efe6' : '#c8c0b8');
      }
    }
    snowCap(g, q, [a1[0], a1[1], a2[0], a2[1]], 12, { seed: 93 });
    // 店面：卷帘门（现在）/ 亮着灯的橱窗与玻璃门（1997）
    var f1 = P(1570, 580), f2 = P(1910, 580), f3 = P(1910, 860), f4 = P(1570, 860);
    var front = [f1[0], f1[1], f2[0], f2[1], f3[0], f3[1], f4[0], f4[1]];
    if (past) {
      K.poly(g, front); fillP(g, '#4a3a2e');
      var w1 = P(1590, 600), w2 = P(1780, 600), w3 = P(1780, 800), w4 = P(1590, 800);
      K.poly(g, [w1[0], w1[1], w2[0], w2[1], w3[0], w3[1], w4[0], w4[1]]); fillP(g, K.lin(g, 0, w1[1], 0, w4[1], ['#fff0d0', '#ffd090', '#f0b070']));
      // 橱窗里的蛋糕（雾笛卷、圣诞蛋糕）
      if (q.model >= 1) {
        var rr2 = RNG(33);
        for (var row = 0; row < 2; row++) {
          var sh1 = P(1590, 690 + row * 80), sh2 = P(1780, 690 + row * 80);
          g.beginPath(); g.moveTo(sh1[0], sh1[1]); g.lineTo(sh2[0], sh2[1]); strokeP(g, '#c8a870', 3);
          for (i = 0; i < 5; i++) {
            var cp = P(1606 + i * 36, 688 + row * 80), ck = (cp[0] - SF.VX) / (1920 - SF.VX);
            if (row === 0 && i % 2 === 0) { K.ellipse(g, cp[0], cp[1] - 8 * ck, 14 * ck, 9 * ck); fillP(g, '#f6efe2'); K.ellipse(g, cp[0], cp[1] - 10 * ck, 9 * ck, 5 * ck); fillP(g, '#c89058'); }
            else { rectP(g, cp[0] - 12 * ck, cp[1] - 22 * ck, 24 * ck, 22 * ck); fillP(g, rr2.pick(['#fdf6ea', '#f4d8d0', '#e8d0a8'])); K.ellipse(g, cp[0], cp[1] - 26 * ck, 4 * ck, 4 * ck); fillP(g, '#d83a30'); }
          }
        }
      }
      if (q.light >= 1) K.glow(g, (w1[0] + w3[0]) / 2, (w1[1] + w3[1]) / 2, 220, '#ffc070', 0.35);
      // 玻璃门
      var d1 = P(1810, 600), d2 = P(1890, 600), d3 = P(1890, 850), d4 = P(1810, 850);
      K.poly(g, [d1[0], d1[1], d2[0], d2[1], d3[0], d3[1], d4[0], d4[1]]); fillP(g, K.lin(g, 0, d1[1], 0, d4[1], ['#ffe4b0', '#e8a868']));
      var dm = P(1850, 600), dn = P(1850, 850); g.beginPath(); g.moveTo(dm[0], dm[1]); g.lineTo(dn[0], dn[1]); strokeP(g, '#4a3a2e', 5);
      // 店前雪地上的光
      if (q.light >= 1) K.pool(g, 1740, 900, 260, 50, '#ffc070', 0.35);
    } else {
      K.poly(g, front); fillP(g, '#8a8e92');
      // 卷帘门的横纹
      g.save(); K.poly(g, front); g.clip();
      var n = K.byModel(q, 10, 22, 34);
      for (i = 0; i <= n; i++) {
        var yy = 580 + (860 - 580) * i / n, la = P(1570, yy), lb = P(1910, yy);
        g.beginPath(); g.moveTo(la[0], la[1]); g.lineTo(lb[0], lb[1]); strokeP(g, i % 2 ? 'rgba(40,44,50,0.45)' : 'rgba(220,224,230,0.3)', 2.5);
      }
      K.poly(g, front); grain(g, q, 'metal', 0.4, 64, 2, 0.5);
      // 锈与落书的痕迹
      if (q.model >= 1) {
        var r3 = RNG(41);
        for (i = 0; i < 9; i++) { var rp = P(1580 + r3() * 320, 600 + r3() * 250); K.ellipse(g, rp[0], rp[1], r3.range(8, 30), r3.range(4, 12)); fillP(g, 'rgba(120,70,40,0.25)'); }
        var nb = P(1680, 690), nb2 = P(1780, 690), nb3 = P(1780, 760), nb4 = P(1680, 760);
        K.poly(g, [nb[0], nb[1], nb2[0], nb2[1], nb3[0], nb3[1], nb4[0], nb4[1]]); fillP(g, '#e8e2d0');
        var nt = P(1730, 716);
        sign(g, '闭店告知', nt[0], nt[1], 13, '#333'); var nt2 = P(1730, 740); sign(g, '多年来承蒙关照', nt2[0], nt2[1], 9, '#555');
      }
      g.restore();
      var bb1 = P(1570, 860), bb2 = P(1910, 860), bb3 = P(1910, 872), bb4 = P(1570, 872);
      K.poly(g, [bb1[0], bb1[1], bb2[0], bb2[1], bb3[0], bb3[1], bb4[0], bb4[1]]); fillP(g, '#4a4e52');
    }
    // 店门前的雪（现在没人铲，积到卷帘门下）
    var s5 = P(1560, 880), s6 = P(1930, 880);
    driftLine(g, q, s5[0], s5[1] - 4, s6[0], s6[1] - 4, past ? 10 : 36, 97, { shadow: false });
  }

  // 路灯（左）
  function sfLamp(g, q, past) {
    var x = 282, b = 840;
    if (q.light >= 1) blueContact(g, x + 16, b + 2, 60, 10, 0.45);
    lampPost(g, q, x, b, 150, { lit: 1, pw: 14, hs: 1.2, head: 'shade', cone: 170, col: '#ffdca8' });
    snowCap(g, q, [x - 40, 145, x + 40, 145], 10, { seed: 21 });
    drift(g, q, x - 30, x + 30, b, 16, 22, { shadow: false });
    if (q.light >= 1) K.pool(g, x, b + 30, 230, 50, '#ffd8a0', 0.3);
  }

  // 广场的雪地、车辙与脚印；左下通往港口的坡道
  function sfGround(g, q, past) {
    var y0 = SF.base - 10;
    // 广场雪地（左侧在 x<360 处开始下坡）
    snowField(g, q, 0, y0, W, H - y0, { yh: SF.VY, seed: 77, fog: 120, amp: 0.7 });
    // 车辙：从玄关前绕到右下
    g.save(); g.lineCap = 'round';
    var ruts = [[900, 812, 980, 900, 1240, 1000, 1500, 1090], [1020, 812, 1080, 890, 1320, 980, 1600, 1090]];
    for (var i = 0; i < ruts.length; i++) {
      var R = ruts[i];
      g.beginPath(); g.moveTo(R[0], R[1]); g.bezierCurveTo(R[2], R[3], R[4], R[5], R[6], R[7]); strokeP(g, K.rgba(SN.shd, 0.4), 18 + i * 2);
      g.beginPath(); g.moveTo(R[0] + 3, R[1] + 3); g.bezierCurveTo(R[2] + 3, R[3] + 5, R[4] + 3, R[5] + 6, R[6] + 3, R[7] + 6); strokeP(g, 'rgba(255,255,255,0.55)', 4);
    }
    g.restore();
    // 脚印（从玄关走向镜头）
    if (q.model >= 1) {
      var r = RNG(12), n = K.byModel(q, 0, 30, 60);
      g.beginPath();
      for (i = 0; i < n; i++) { var t = i / n, fx = lerp(950, 820, t) + (i % 2 ? 10 : -10) * (1 + t) + r.range(-4, 4), fy = lerp(820, 1070, t), fr = lerp(5, 12, t); g.moveTo(fx + fr, fy); ellArc(g, fx, fy, fr, fr * 0.45, 0, 0, TAU); }
      fillP(g, K.rgba(SN.shd, 0.4));
    }
    // 坡道（左下）：路面向左下方降下去，外侧是白色护栏
    var road = [0, 868, 330, 846, 560, 1080, 0, 1080];
    K.poly(g, road); fillP(g, K.lin(g, 0, 846, 0, 1080, ['#b6bccc', '#9aa2b6']));
    K.poly(g, road); grain(g, q, 'noise', 0.25, 128);
    // 坡道上被压实的车辙
    g.beginPath(); g.moveTo(120, 860); g.quadraticCurveTo(220, 960, 260, 1080); g.moveTo(230, 852); g.quadraticCurveTo(340, 960, 410, 1080); strokeP(g, 'rgba(90,100,130,0.35)', 16);
    // 坡道与广场之间的雪埂
    g.beginPath(); g.moveTo(330, 846); g.quadraticCurveTo(450, 940, 560, 1080); strokeP(g, SN.hi, 18);
    if (q.light >= 1) { g.beginPath(); g.moveTo(340, 856); g.quadraticCurveTo(455, 950, 566, 1090); strokeP(g, K.rgba(SN.shd, 0.4), 6); }
    // 护栏：沿坡道外侧往左下降
    var posts = K.byModel(q, 4, 6, 8), i2, gx0 = 300, gy0 = 836, gx1 = 20, gy1 = 960;
    for (i2 = 0; i2 < posts; i2++) {
      var t2 = i2 / (posts - 1), gx = lerp(gx0, gx1, t2), gy = lerp(gy0, gy1, t2), gh = lerp(46, 80, t2);
      rectP(g, gx - 3 - t2 * 2, gy - gh, 6 + t2 * 4, gh); fillP(g, '#d8dce4');
      if (q.light >= 1) K.contact(g, gx + 4, gy, 14 + t2 * 10, 4, 0.3);
    }
    g.beginPath(); g.moveTo(gx0 + 6, gy0 - 42); g.lineTo(gx1 - 20, gy1 - 72); strokeP(g, '#eef0f4', 10);
    g.beginPath(); g.moveTo(gx0 + 6, gy0 - 36); g.lineTo(gx1 - 20, gy1 - 62); strokeP(g, 'rgba(80,90,110,0.4)', 3);
    snowCap(g, q, [gx1 - 20, gy1 - 78, gx0 + 6, gy0 - 47], 6, { seed: 31 });
    // 「雾笛港」指示牌
    rectP(g, 352, 742, 6, 110); fillP(g, '#6a6e76');
    K.panel(g, q, 300, 722, 120, 36, { fill: '#2a5aa0', bevel: 2, stroke: '#f0f0f0', lw: 2 });
    sign(g, '← 雾笛港', 360, 740, 17, '#fff', { weight: 'bold' });
    snowCap(g, q, [300, 722, 420, 722], 6, { seed: 33 });
  }

  function drawStationFront(g, q, v) {
    var past = v === 'past';
    sfBackground(g, q, past);
    // 站舍后面的远景：雪雾中的针叶林
    forestBand(g, q, { x0: 300, x1: 1700, base: 330, h: 60, color: '#6a7282', seed: 7, step: 16 });
    haze(g, 0, 250, W, 120, SN.haze, 0, 0.3);
    K.vgrad(g, 700, 620, W - 700, 180, [SN.haze, SN.base]);
    rectP(g, 0, 746, 760, 54); fillP(g, K.lin(g, 0, 746, 0, 800, ['#a8b0c0', SN.base]));
    sfGround(g, q, past);
    sfStation(g, q, past);
    sfShop(g, q, past);
    sfLamp(g, q, past);
    if (q.light >= 2) sparkle(g, q, 0, 850, W, 230, 260, 19);
    finish(g, q, { vig: 0.3 });
  }

  DM.HDBG.def('station_front', {
    outdoor: true,
    draw: function (g, q, v) { drawStationFront(g, q, v); },
    lights: function (v) {
      var L = [
        { x: 282, y: 175, r: 210, color: '#ffdca8', i: 0.6, flicker: 0.03, kind: 'lamp' },
        { x: 960, y: 700, r: 200, color: '#ffb860', i: 0.5, flicker: 0, kind: 'window' },
        { x: 960, y: 360, r: 110, color: '#ffc070', i: 0.35, flicker: 0, kind: 'window' },
        { x: 470, y: 654, r: 110, color: '#ffbe68', i: 0.35, flicker: 0, kind: 'window' },
        { x: 1290, y: 654, r: 110, color: '#ffbe68', i: 0.35, flicker: 0, kind: 'window' }
      ];
      if (v === 'past') L.push({ x: 1700, y: 700, r: 260, color: '#ffc070', i: 0.6, flicker: 0, kind: 'window' });
      return L;
    },
    key: { x: -0.2, color: '#e4e8f2', amb: '#5a6078', rim: 0.35 }
  });

  /* =================================================================
   * 转车台（共用）：直径 18 米的圆坑（深 1.2 米）、坑中的钢桥、桥北端的操纵小屋、桥栏上的彩灯、坑边的锁定销
   * 用地面平面的仿射映射：坑中心 (cx,cy)，半径映射到屏幕半轴 rx、ry；竖直方向 vs = rx/9 像素/米。
   * o = { cx, cy, rx, ry, ang(桥轴的地面角), lights, past, detail }
   * ================================================================= */
  function ttMap(o, gx, gy, h) { return [o.cx + o.rx * gx, o.cy - o.ry * gy - (h || 0) * o.rx / 9]; }
  // 桥上一点：轴向 t（-1..1，单位=半径）、横向 l（米）、高度 h（米）
  function ttB(o, t, l, h) {
    var c = Math.cos(o.ang), s = Math.sin(o.ang), L = l / 9;
    return ttMap(o, t * c - L * s, t * s + L * c, h);
  }
  function ttPoly(g, o, pts) { // pts: [t,l,h,...]
    g.beginPath();
    for (var i = 0; i < pts.length; i += 3) { var p = ttB(o, pts[i], pts[i + 1], pts[i + 2]); if (i) g.lineTo(p[0], p[1]); else g.moveTo(p[0], p[1]); }
    g.closePath();
  }
  function ttEll(g, o, rho, dy) { K.ellipse(g, o.cx, o.cy + (dy || 0), o.rx * rho, o.ry * rho); }

  function turntable(g, q, o) {
    var vs = o.rx / 9, dep = 1.2 * vs * (o.depK || 1.15), i, n;
    // 坑缘的混凝土压顶（外圈），上面积雪
    ttEll(g, o, 1.07); fillP(g, '#8a8c92');
    ttEll(g, o, 1.07); grain(g, q, 'noise', 0.4, 128);
    ttEll(g, o, 1.07); fillP(g, K.rgba(SN.base, 0.55));
    // 坑内
    g.save(); ttEll(g, o, 1.0); g.clip();
    ttEll(g, o, 1.0); fillP(g, '#3c3e46');
    // 后侧内壁（混凝土，自上而下变暗）
    g.beginPath(); ellArc(g, o.cx, o.cy, o.rx, o.ry, 0, PI, TAU); ellArc(g, o.cx, o.cy + dep, o.rx, o.ry, 0, TAU, PI, true); g.closePath();
    paint(g, q, '#6e7078', 'noise', 0.5, 96, 1, 2);
    g.beginPath(); ellArc(g, o.cx, o.cy, o.rx, o.ry, 0, PI, TAU); ellArc(g, o.cx, o.cy + dep, o.rx, o.ry, 0, TAU, PI, true); g.closePath();
    shadeLin(g, 0, o.cy - o.ry, 0, o.cy - o.ry + dep, ['rgba(0,0,0,0.05)', 'rgba(0,0,10,0.5)']);
    if (q.model >= 1) {
      g.beginPath(); n = K.byModel(q, 0, 14, 22);
      for (i = 1; i < n; i++) { var aw = PI + PI * i / n, wx = o.cx + o.rx * Math.cos(aw), wy = o.cy + o.ry * Math.sin(aw); g.moveTo(wx, wy); g.lineTo(wx, wy + dep); }
      strokeP(g, 'rgba(30,32,44,0.35)', Math.max(1, vs * 0.04));
    }
    g.beginPath(); ellArc(g, o.cx, o.cy + vs * 0.12, o.rx, o.ry, 0, PI, TAU); strokeP(g, 'rgba(230,234,242,0.55)', Math.max(1.5, vs * 0.06));
    // 坑底（积雪 + 碎石），圆形轨道（环轨），中心枢轴
    g.beginPath(); ellArc(g, o.cx, o.cy + dep, o.rx, o.ry, 0, 0, TAU); g.rect(o.cx - o.rx - 10, o.cy + dep, o.rx * 2 + 20, o.ry * 2);
    var floorG = K.lin(g, 0, o.cy + dep - o.ry, 0, o.cy + dep + o.ry, ['#9aa2b6', '#c4cad8']);
    ttEll(g, o, 1.0, dep); fillP(g, floorG);
    ttEll(g, o, 1.0, dep); grain(g, q, 'rock', 0.35, 64);
    if (q.light >= 1) { g.beginPath(); ellArc(g, o.cx, o.cy + dep, o.rx, o.ry, 0, PI, TAU); strokeP(g, 'rgba(40,44,70,0.5)', 10); }
    ttEll(g, o, 0.94, dep); strokeP(g, '#4a4440', Math.max(2, vs * 0.12));
    ttEll(g, o, 0.94, dep - 1.5); strokeP(g, 'rgba(210,214,224,0.75)', Math.max(1, vs * 0.04));
    K.ellipse(g, o.cx, o.cy + dep, o.rx * 0.06, o.ry * 0.06); fillP(g, '#3a3634');
    // 近侧坑壁投在坑底的阴影（月牙）：坑底比地面低
    g.save(); ttEll(g, o, 1.0); g.rect(o.cx - o.rx - 20, o.cy - o.ry - dep - 20, o.rx * 2 + 40, o.ry * 2 + dep * 2 + 40);
    K.ellipse(g, o.cx, o.cy - dep * 0.55, o.rx * 1.02, o.ry * 1.02); g.clip('evenodd');
    ttEll(g, o, 1.0); fillP(g, 'rgba(18,20,36,0.42)'); g.restore();
    // 坑壁的上缘阴影
    if (q.light >= 1) { g.beginPath(); ellArc(g, o.cx, o.cy, o.rx, o.ry, 0, 0, PI); strokeP(g, 'rgba(20,24,40,0.35)', vs * 0.5); }
    g.restore();
    // 坑缘线（内侧的亮边）
    ttEll(g, o, 1.0); strokeP(g, '#d8dce4', Math.max(2, vs * 0.08));
    ttEll(g, o, 1.07); strokeP(g, 'rgba(60,64,80,0.35)', Math.max(1.5, vs * 0.05));
    // ---------------- 桥 ----------------
    var hw = 1.6, gd = 1.0, tEnd = 0.985;
    var c = Math.cos(o.ang), s = Math.sin(o.ang), nearL = (c >= 0 ? -1 : 1) * hw;   // 朝向镜头的那一侧
    g.save(); ttEll(g, o, 1.0); g.clip();
    // 桥下的投影（坑底）
    if (q.light >= 1) { g.save(); ttEll(g, o, 1.0, dep); g.clip(); ttPoly(g, o, [-tEnd, -hw - 0.6, -1.2, tEnd, -hw - 0.6, -1.2, tEnd, hw + 0.6, -1.2, -tEnd, hw + 0.6, -1.2]); fillP(g, 'rgba(30,34,60,0.35)'); g.restore(); }
    // 主梁（近侧的侧面）：中间深、两端浅
    n = 12; var side = [];
    for (i = 0; i <= n; i++) { var t = -tEnd + 2 * tEnd * i / n; side.push(t, nearL, 0); }
    for (i = n; i >= 0; i--) { var t2 = -tEnd + 2 * tEnd * i / n, d2 = gd * (0.45 + 0.55 * (1 - Math.abs(t2))); side.push(t2, nearL, -d2); }
    ttPoly(g, o, side); paint(g, q, '#3a4a44', 'metal', 0.35, 64);
    ttPoly(g, o, side); shadeLin(g, 0, o.cy - o.ry, 0, o.cy + o.ry, ['rgba(255,255,255,0.06)', 'rgba(0,0,0,0.35)']);
    // 主梁上的加劲肋与铆钉
    if (q.model >= 1) {
      g.beginPath(); n = K.byModel(q, 0, 10, 16);
      for (i = 1; i < n; i++) { var tt = -tEnd + 2 * tEnd * i / n, dd = gd * (0.45 + 0.55 * (1 - Math.abs(tt))), a = ttB(o, tt, nearL, -0.05), b = ttB(o, tt, nearL, -dd + 0.05); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); }
      strokeP(g, 'rgba(20,28,24,0.7)', Math.max(1.5, vs * 0.08));
      var top0 = ttB(o, -tEnd, nearL, -0.1), top1 = ttB(o, tEnd, nearL, -0.1); g.beginPath(); g.moveTo(top0[0], top0[1]); g.lineTo(top1[0], top1[1]); strokeP(g, 'rgba(160,180,170,0.35)', Math.max(1, vs * 0.04));
    }
    // 两端的端梁（带锁定销孔）
    for (i = -1; i <= 1; i += 2) {
      ttPoly(g, o, [i * tEnd, -hw, 0, i * tEnd, hw, 0, i * tEnd, hw, -0.5, i * tEnd, -hw, -0.5]); fillP(g, '#2e3a34');
    }
    g.restore();
    // 桥面（木板 + 两条钢轨），积雪
    ttPoly(g, o, [-tEnd, -hw, 0, tEnd, -hw, 0, tEnd, hw, 0, -tEnd, hw, 0]); paint(g, q, '#5a4a3c', 'wood', 0.45, 64);
    ttPoly(g, o, [-tEnd, -hw * 0.95, 0, tEnd, -hw * 0.95, 0, tEnd, hw * 0.95, 0, -tEnd, hw * 0.95, 0]); fillP(g, K.rgba(SN.base, o.snow === undefined ? 0.6 : o.snow));
    var rl = [-0.54, 0.54];
    for (i = 0; i < 2; i++) {
      var r0 = ttB(o, -tEnd, rl[i], 0.05), r1 = ttB(o, tEnd, rl[i], 0.05);
      g.beginPath(); g.moveTo(r0[0], r0[1]); g.lineTo(r1[0], r1[1]); strokeP(g, '#3a3230', Math.max(2, vs * 0.12));
      g.beginPath(); g.moveTo(r0[0], r0[1] - 1); g.lineTo(r1[0], r1[1] - 1); strokeP(g, 'rgba(210,216,228,0.8)', Math.max(1, vs * 0.04));
    }
    // 栏杆（远侧先画，近侧后画）
    var hr = 1.05, posts = K.byModel(q, 6, 10, 14), cab = o.cabin !== false;
    function rail(L) {
      var tEnd2 = cab ? (o.cabT0 || 0.66) - 0.04 : tEnd;
      g.beginPath();
      for (var k = 0; k <= posts; k++) { var tp = -tEnd + (tEnd2 + tEnd) * k / posts, p0 = ttB(o, tp, L, 0), p1 = ttB(o, tp, L, hr); g.moveTo(p0[0], p0[1]); g.lineTo(p1[0], p1[1]); }
      var a0 = ttB(o, -tEnd, L, hr), a1 = ttB(o, tEnd2, L, hr), m0 = ttB(o, -tEnd, L, hr * 0.5), m1 = ttB(o, tEnd2, L, hr * 0.5);
      g.moveTo(a0[0], a0[1]); g.lineTo(a1[0], a1[1]); g.moveTo(m0[0], m0[1]); g.lineTo(m1[0], m1[1]);
      strokeP(g, '#2a3430', Math.max(1.5, vs * 0.07));
      if (q.light >= 1) { g.beginPath(); g.moveTo(a0[0], a0[1] - 1); g.lineTo(a1[0], a1[1] - 1); strokeP(g, 'rgba(240,244,250,0.7)', Math.max(1, vs * 0.05)); }
    }
    rail(-nearL);
    // 操纵小屋（桥北端）
    if (cab) ttCabin(g, q, o, nearL);
    rail(nearL);
    // 彩灯：从桥南端的灯杆拉到小屋屋顶
    if (o.lights) ttLights(g, q, o, nearL);
    return { dep: dep, nearL: nearL };
  }

  function ttCabin(g, q, o, nearL) {
    var t0 = o.cabT0 || 0.66, t1 = o.cabT1 || 0.95, w = 1.25, hw2 = o.cabH || 2.7, rh = hw2 + 0.75, wy0 = o.winY0 || 1.5, wy1 = o.winY1 || 2.2, vs = o.rx / 9, i;
    var c = Math.cos(o.ang), s = Math.sin(o.ang);
    // 侧面（朝镜头的长边）
    var Ls = nearL > 0 ? w : -w;
    var sideF = [t0, Ls, 0, t1, Ls, 0, t1, Ls, hw2, t0, Ls, hw2];
    // 朝桥中央的端面（t0 端）
    var endF = [t0, -w, 0, t0, w, 0, t0, w, hw2, t0, -w, hw2];
    var endVis = s > 0; // 远端小屋：朝中央的端面可见
    var wallCol = '#7a5a40', trim = '#e8e0cc';
    if (q.light >= 1) { ttPoly(g, o, [t0 - 0.03, -w - 0.3, 0, t1 + 0.03, -w - 0.3, 0, t1 + 0.03, w + 0.3, 0, t0 - 0.03, w + 0.3, 0]); fillP(g, 'rgba(30,30,50,0.35)'); }
    if (endVis) {
      ttPoly(g, o, endF); paint(g, q, K.shade(wallCol, -0.12), 'woodV', 0.5, 48);
      // 端面的门
      ttPoly(g, o, [t0, -w * 0.45, 0.05, t0, w * 0.45, 0.05, t0, w * 0.45, 2.05, t0, -w * 0.45, 2.05]); fillP(g, '#4a3424');
      var kn = ttB(o, t0, w * 0.3, 1.0); K.ellipse(g, kn[0], kn[1], vs * 0.06, vs * 0.06); fillP(g, '#c8a860');
      // 山墙
      ttPoly(g, o, [t0, -w - 0.15, hw2, t0, w + 0.15, hw2, t0, 0, rh]); fillP(g, K.shade(wallCol, -0.2));
    }
    ttPoly(g, o, sideF); paint(g, q, wallCol, 'woodV', 0.5, 48);
    ttPoly(g, o, sideF); shadeLin(g, 0, ttB(o, t0, Ls, hw2)[1], 0, ttB(o, t0, Ls, 0)[1], ['rgba(255,240,220,0.08)', 'rgba(0,0,0,0.25)']);
    // 侧面的两扇窗（高窗）
    var dt = (t1 - t0) / 29, wins = [[t0 + dt * 4, t0 + dt * 13], [t0 + dt * 17, t0 + dt * 26]];
    for (i = 0; i < 2; i++) {
      var a = wins[i][0], b = wins[i][1];
      ttPoly(g, o, [a - 0.008, Ls, wy0 - 0.08, b + 0.008, Ls, wy0 - 0.08, b + 0.008, Ls, wy1 + 0.08, a - 0.008, Ls, wy1 + 0.08]); fillP(g, trim);
      ttPoly(g, o, [a, Ls, wy0, b, Ls, wy0, b, Ls, wy1, a, Ls, wy1]);
      fillP(g, o.past ? '#3a4050' : K.lin(g, 0, ttB(o, a, Ls, wy1)[1], 0, ttB(o, a, Ls, wy0)[1], ['#ffd898', '#f0a860']));
      var m0 = ttB(o, (a + b) / 2, Ls, wy0), m1 = ttB(o, (a + b) / 2, Ls, wy1); g.beginPath(); g.moveTo(m0[0], m0[1]); g.lineTo(m1[0], m1[1]); strokeP(g, trim, Math.max(1.5, vs * 0.06));
      if (!o.past && q.light >= 1) { var wc = ttB(o, (a + b) / 2, Ls, (wy0 + wy1) / 2); K.glow(g, wc[0], wc[1], vs * 1.6, '#ffc070', 0.3); }
    }
    // 屋顶（沿桥轴的双坡），积雪
    var roofN = [t0 - 0.03, Ls * 1.15, hw2 - 0.05, t1 + 0.03, Ls * 1.15, hw2 - 0.05, t1 + 0.03, 0, rh, t0 - 0.03, 0, rh];
    ttPoly(g, o, roofN); fillP(g, '#4a3830');
    ttPoly(g, o, roofN); fillP(g, K.rgba(SN.base, 0.92));
    var e0 = ttB(o, t0 - 0.03, Ls * 1.15, hw2 - 0.05), e1 = ttB(o, t1 + 0.03, Ls * 1.15, hw2 - 0.05);
    g.beginPath(); g.moveTo(e0[0], e0[1]); g.lineTo(e1[0], e1[1]); strokeP(g, K.rgba(SN.shd, 0.6), Math.max(1.5, vs * 0.08));
    var rg0 = ttB(o, t0 - 0.03, 0, rh), rg1 = ttB(o, t1 + 0.03, 0, rh); g.beginPath(); g.moveTo(rg0[0], rg0[1]); g.lineTo(rg1[0], rg1[1]); strokeP(g, 'rgba(255,255,255,0.8)', Math.max(1.5, vs * 0.06));
    icicles(g, q, Math.min(e0[0], e1[0]), Math.max(e0[0], e1[0]), (e0[1] + e1[1]) / 2 + 2, vs * 0.5, 401, 1);
    // 烟囱（铁皮，冒着细烟）
    var ch0 = ttB(o, t0 + (t1 - t0) * 0.75, -Ls * 0.3, rh - 0.3), ch1 = ttB(o, t0 + (t1 - t0) * 0.75, -Ls * 0.3, rh + 0.9);
    rectP(g, ch1[0] - vs * 0.1, ch1[1], vs * 0.2, ch0[1] - ch1[1]); fillP(g, '#2a2a2c');
    rectP(g, ch1[0] - vs * 0.16, ch1[1] - vs * 0.08, vs * 0.32, vs * 0.12); fillP(g, '#2a2a2c');
    if (!o.past && q.light >= 1) { var sm = RNG(7); for (i = 0; i < K.byModel(q, 2, 4, 6); i++) K.blob(g, ch1[0] + i * vs * 0.25 + sm() * vs * 0.2, ch1[1] - vs * (0.3 + i * 0.35), vs * (0.25 + i * 0.12), '#e8ecf2', 0.25 - i * 0.03); }
  }

  function ttLights(g, q, o, nearL) {
    var vs = o.rx / 9, cols = ['#e03838', '#3ab050', '#f0c040', '#3a70e0'], i;
    // 南端的灯杆
    var pb = ttB(o, -0.95, nearL * 1.05, 0), pt = ttB(o, -0.95, nearL * 1.05, 2.6);
    g.beginPath(); g.moveTo(pb[0], pb[1]); g.lineTo(pt[0], pt[1]); strokeP(g, '#2a2a2c', Math.max(1.5, vs * 0.08));
    var ct = o.cabT0 || 0.66, ch = (o.cabH || 2.7) + 0.3, lines = [[-0.95, nearL * 1.05, 2.6, ct, nearL * 1.1, ch], [-0.95, nearL * 1.05, 2.6, ct, -nearL * 1.1, ch]];
    for (var L = 0; L < lines.length; L++) {
      var A = ttB(o, lines[L][0], lines[L][1], lines[L][2]), B = ttB(o, lines[L][3], lines[L][4], lines[L][5]), sag = vs * 0.9, mx = (A[0] + B[0]) / 2, my = (A[1] + B[1]) / 2 + sag * 2;
      g.beginPath(); g.moveTo(A[0], A[1]); g.quadraticCurveTo(mx, my, B[0], B[1]); strokeP(g, 'rgba(20,20,20,0.8)', Math.max(1, vs * 0.03));
      var n = K.byModel(q, 10, 18, 26), r = Math.max(2.2, vs * 0.11);
      for (i = 1; i < n; i++) {
        var t = i / n, bx = (1 - t) * (1 - t) * A[0] + 2 * (1 - t) * t * mx + t * t * B[0], by = (1 - t) * (1 - t) * A[1] + 2 * (1 - t) * t * my + t * t * B[1], cc = cols[(i + L) % 4];
        K.ellipse(g, bx, by + r, r * 0.7, r); fillP(g, cc);
        if (q.light >= 2) K.glow(g, bx, by + r, r * 4, cc, 0.4);
      }
    }
  }

  // 锁定销：坑边的一根带手柄的钢销
  function ttPin(g, q, x, y, s, inserted) {
    if (q.light >= 1) K.contact(g, x + 6 * s, y + 4 * s, 22 * s, 5 * s, 0.4);
    rectP(g, x - 14 * s, y - 6 * s, 28 * s, 10 * s); fillP(g, '#4a4a4e');
    rectP(g, x - 4 * s, y - 50 * s, 8 * s, 48 * s); fillP(g, K.lin(g, x - 4 * s, 0, x + 4 * s, 0, ['#a8aab0', '#6a6c72', '#3a3c42']));
    g.beginPath(); g.moveTo(x, y - 46 * s); g.lineTo(x + 18 * s, y - 56 * s); strokeP(g, '#d02a20', 5 * s);
    K.ellipse(g, x + 19 * s, y - 56 * s, 5 * s, 5 * s); fillP(g, '#d02a20');
    rectP(g, x - 9 * s, y - 14 * s, 18 * s, 6 * s); fillP(g, '#f0d040');
    void inserted;
  }

  /* =================================================================
   * 调车场 yard：从站舍二楼阳台俯瞰（地平线 y≈330）
   * 左：扇形车库；中：转车台（桥南北向停放）；后：货物仓库；右远：路堤上的信号所；右：保线小屋、侧线上的保线车、铁桶；前景：铁轨。
   * ================================================================= */
  var YD = { HY: 332 };
  var YD_TT = { cx: 920, cy: 742, rx: 330, ry: 112, ang: PI / 2 - 0.22 };

  function ydGroundTrack(g, q, P, w0, w1, o) {
    o = o || {};
    track(g, q, P, function (t) { return lerp(w0, w1, t); }, { sq: o.sq || 0.42, snow: o.snow === undefined ? 0.55 : o.snow, bed: 1.7, tieK: 0.9, tieT: 1.1, tieX: 1.3, railW: 0.1, step: 10, perp: o.perp });
  }

  function ydBack(g, q) {
    sky(g, q, { x: 0, y: 0, w: W, h: 400, seed: 63, gx: 0.6, gy: 0.4, gw: 0.2 });
    // 远处的海（北岸）与丘陵
    sea(g, q, 1000, 300, 920, 46, { far: '#a8b0bc', col: '#7a8696', near: '#6a7686', foam: 0.1, seed: 4 });
    hills(g, q, { base: 330, h: 70, color: '#7a8292', snow: '#aab2c0', seed: 33, amp: 20, freq: 0.005, waves: 1.2, bot: 420, shape: function (t) { return t < 0.55 ? 0.9 - t * 0.6 : 0.15 + (t - 0.55) * 0.3; }, trees: '#5a6272' });
    forestBand(g, q, { x0: 0, x1: 1100, base: function (t) { return 352 + t * 6; }, h: 34, color: '#56606e', seed: 4, step: 10 });
    snowField(g, q, 0, 340, W, 740, { yh: YD.HY, seed: 91, fog: 200, amp: 0.8, fogK: 0.7 });
  }

  // 扇形车库：围着转车台的弧形建筑，门朝转车台；6 个车位
  function ydRoundhouse(g, q) {
    var o = YD_TT, rIn = 1.5, rOut = 2.7, a0 = 122 * PI / 180, a1 = 186 * PI / 180, wallH = 5.2, n = 6, i;
    function G(rho, a, h) { return ttMap(o, rho * Math.cos(a), rho * Math.sin(a), h); }
    // 车库前的放射状轨道
    for (i = 0; i < n; i++) {
      var a = lerp(a0, a1, (i + 0.5) / n), p0 = G(1.08, a, 0), p1 = G(rIn + 0.02, a, 0);
      track(g, q, [p0[0], p0[1], p1[0], p1[1]], function (t) { return lerp(7, 7, t); }, { sq: 0.5, snow: 0.6, bed: 1.6, tieK: 1.1, tieT: 1.2, step: 6, railW: 0.12 });
    }
    // 南端墙（可见）
    var s0 = G(rIn, a1, 0), s1 = G(rOut, a1, 0), s2 = G(rOut, a1, wallH + 1.2), s3 = G(rIn, a1, wallH);
    K.poly(g, [s0[0], s0[1], s1[0], s1[1], s2[0], s2[1], s3[0], s3[1]]); paint(g, q, '#6a4a3a', 'noise', 0.5, 96);
    K.poly(g, [s0[0], s0[1], s1[0], s1[1], s2[0], s2[1], s3[0], s3[1]]); fillP(g, 'rgba(40,40,70,0.25)');
    // 屋顶（外高内低），积雪
    var roof = [], k, m = 16;
    for (k = 0; k <= m; k++) { var p = G(rIn - 0.04, lerp(a0, a1, k / m), wallH); roof.push(p[0], p[1]); }
    for (k = m; k >= 0; k--) { var p2 = G(rOut + 0.05, lerp(a0, a1, k / m), wallH + 1.2); roof.push(p2[0], p2[1]); }
    K.poly(g, roof); fillP(g, '#4a3a34');
    K.poly(g, roof); fillP(g, K.lin(g, 0, G(rOut, (a0 + a1) / 2, wallH)[1], 0, G(rIn, a1, wallH)[1], [SN.hi, SN.base, SN.sh]));
    // 屋脊上的天窗（采光 + 排烟）
    if (q.model >= 1) {
      for (i = 0; i < n; i++) {
        var aa = lerp(a0, a1, (i + 0.5) / n), v0 = G(2.0, aa - 0.05, wallH + 0.7), v1 = G(2.0, aa + 0.05, wallH + 0.7), v2 = G(2.0, aa + 0.05, wallH + 1.5), v3 = G(2.0, aa - 0.05, wallH + 1.5);
        K.poly(g, [v0[0], v0[1], v1[0], v1[1], v2[0], v2[1], v3[0], v3[1]]); fillP(g, '#3a3030');
        snowCap(g, q, [v3[0], v3[1], v2[0], v2[1]], 4, { seed: 500 + i });
      }
    }
    // 内侧墙（门墙）：只画朝向镜头的部分（a < 180°）
    for (i = 0; i < n; i++) {
      var aA = lerp(a0, a1, i / n), aB = lerp(a0, a1, (i + 1) / n);
      if (aA > PI) continue;
      var aBc = Math.min(aB, PI);
      var w0 = G(rIn, aA, 0), w1 = G(rIn, aBc, 0), w2 = G(rIn, aBc, wallH), w3 = G(rIn, aA, wallH);
      K.poly(g, [w0[0], w0[1], w1[0], w1[1], w2[0], w2[1], w3[0], w3[1]]); paint(g, q, '#7a5442', 'noise', 0.5, 96);
      // 车位大门（木门，上部玻璃）
      var am = (aA + aB) / 2, dA = am - (aB - aA) * 0.36, dB = Math.min(am + (aB - aA) * 0.36, PI);
      if (dB > dA) {
        var d0 = G(rIn, dA, 0), d1 = G(rIn, dB, 0), d2 = G(rIn, dB, wallH * 0.8), d3 = G(rIn, dA, wallH * 0.8);
        K.poly(g, [d0[0], d0[1], d1[0], d1[1], d2[0], d2[1], d3[0], d3[1]]); paint(g, q, i === 0 ? '#5a4030' : '#4a5a50', 'woodV', 0.5, 48);
        var g0 = G(rIn, dA, wallH * 0.62), g1 = G(rIn, dB, wallH * 0.62), g2 = G(rIn, dB, wallH * 0.76), g3 = G(rIn, dA, wallH * 0.76);
        K.poly(g, [g0[0], g0[1], g1[0], g1[1], g2[0], g2[1], g3[0], g3[1]]); fillP(g, '#3a4250');
        var mid0 = G(rIn, (dA + dB) / 2, 0), mid1 = G(rIn, (dA + dB) / 2, wallH * 0.8);
        g.beginPath(); g.moveTo(mid0[0], mid0[1]); g.lineTo(mid1[0], mid1[1]); strokeP(g, 'rgba(20,20,20,0.6)', 2);
        // 车位号
        if (q.model >= 1) { var np = G(rIn, (dA + dB) / 2, wallH * 0.9); sign(g, String(i + 1), np[0], np[1], 14, '#f0ece0', { weight: 'bold' }); }
      }
      if (q.light >= 1) { K.poly(g, [w3[0], w3[1], w2[0], w2[1], w2[0], w2[1] + 14, w3[0], w3[1] + 14]); fillP(g, 'rgba(0,0,0,0.3)'); }
    }
    // 屋檐积雪与冰柱
    var eave = [];
    for (k = 0; k <= m; k++) { var a2 = lerp(a0, Math.min(a1, PI), k / m), pe = G(rIn - 0.04, a2, wallH); eave.push(pe[0], pe[1]); }
    snowCap(g, q, eave, 10, { seed: 77, over: 6, drip: true });
    // 墙脚的雪
    var fr = G(rIn, a0, 0), to = G(rIn, PI, 0);
    driftLine(g, q, to[0], to[1] + 4, fr[0], fr[1] + 4, 10, 61, { shadow: false });
  }

  // 货物仓库（剧组器材间）
  function ydWarehouse(g, q) {
    var x0 = 808, x1 = 1196, base = 588, top = 420, i;
    if (q.light >= 1) blueContact(g, (x0 + x1) / 2 + 20, base + 6, (x1 - x0) * 0.6, 16, 0.4);
    // 装卸台
    rectP(g, x0 - 10, base - 26, x1 - x0 + 20, 30); paint(g, q, '#7a7672', 'noise', 0.4, 64);
    // 墙
    clapboard(g, q, x0, top, x1 - x0, base - 26 - top, { col: '#8a6a4e', step: 12 });
    // 大推拉门 ×3
    for (i = 0; i < 3; i++) {
      var dx = x0 + 30 + i * 122;
      rectP(g, dx, top + 44, 96, base - 26 - top - 44); paint(g, q, '#5a4434', 'woodV', 0.5, 48);
      g.beginPath(); g.moveTo(dx, top + 44); g.lineTo(dx + 96, base - 26); g.moveTo(dx + 96, top + 44); g.lineTo(dx, base - 26); strokeP(g, 'rgba(30,20,14,0.6)', 3);
      rectP(g, dx - 4, top + 38, 104, 6); fillP(g, '#2a2a2a');
    }
    // 中间那扇门开着一条缝，透出灯光（剧组在里面）
    rectP(g, x0 + 30 + 122 + 84, top + 46, 14, base - 26 - top - 48); fillP(g, '#ffd090');
    if (q.light >= 1) K.glow(g, x0 + 30 + 122 + 91, top + 110, 60, '#ffc070', 0.3);
    // 屋顶（坡面朝镜头，积雪）
    K.poly(g, [x0 - 24, top + 4, x1 + 24, top + 4, x1 - 6, top - 64, x0 + 6, top - 64]); fillP(g, '#4a3a34');
    K.poly(g, [x0 - 24, top + 4, x1 + 24, top + 4, x1 - 6, top - 64, x0 + 6, top - 64]); fillP(g, K.lin(g, 0, top - 64, 0, top + 4, [SN.hi, SN.base, SN.sh]));
    snowCap(g, q, [x0 - 24, top + 4, x1 + 24, top + 4], 9, { seed: 13, drip: true, over: 4 });
    icicles(g, q, x0 - 20, x1 + 20, top + 10, 18, 51, 1);
    // 山墙上的字
    if (q.model >= 1) sign(g, '雾笛站 货物', (x0 + x1) / 2, top + 24, 16, 'rgba(240,236,224,0.85)', { weight: 'bold' });
    // 剧组的转播车（仓库边）
    var vx = 1200, vb = 600;
    K.rr(g, vx, vb - 54, 120, 50, 6); fillP(g, '#e8e8e4'); rectP(g, vx, vb - 30, 120, 6); fillP(g, '#2a5aa0');
    rectP(g, vx + 90, vb - 50, 26, 16); fillP(g, '#3a4454');
    K.ellipse(g, vx + 22, vb - 2, 9, 9); fillP(g, '#1a1a1a'); K.ellipse(g, vx + 96, vb - 2, 9, 9); fillP(g, '#1a1a1a');
    snowCap(g, q, [vx + 2, vb - 54, vx + 118, vb - 54], 8, { seed: 15 });
    // 车顶的抛物面天线
    if (q.model >= 1) { K.ellipse(g, vx + 40, vb - 70, 14, 10, -0.4); fillP(g, '#d8d8d4'); }
  }

  // 信号所（远处路堤上）
  function ydSignalBox(g, q) {
    var x = 1680, base = 468, i;
    // 路堤
    K.poly(g, [1420, 500, 1560, 470, 1920, 440, 1920, 520, 1420, 540]); fillP(g, K.lin(g, 0, 440, 0, 540, [SN.base, SN.sh]));
    // 主线（沿路堤）
    track(g, q, [1380, 520, 1600, 480, 1920, 436], function (t) { return lerp(7, 5, t); }, { sq: 0.8, snow: 0.6, bed: 1.6, tieK: 1.2, step: 6 });
    // 建筑：一楼混凝土，二楼木造大窗
    rectP(g, x - 52, base - 56, 104, 56); paint(g, q, '#8a8884', 'noise', 0.4, 64);
    rectP(g, x - 60, base - 120, 120, 64); paint(g, q, '#7a5a42', 'woodV', 0.4, 48);
    for (i = 0; i < 4; i++) { rectP(g, x - 54 + i * 28, base - 112, 22, 30); fillP(g, i === 1 ? '#ffd8a0' : '#9aa6b8'); }
    if (q.light >= 1) K.glow(g, x - 15, base - 98, 40, '#ffc070', 0.35);
    K.poly(g, [x - 72, base - 118, x + 72, base - 118, x + 50, base - 150, x - 50, base - 150]); fillP(g, SN.base);
    snowCap(g, q, [x - 72, base - 118, x + 72, base - 118], 6, { seed: 70 });
    rectP(g, x + 30, base - 172, 7, 30); fillP(g, '#2a2a2a');
    if (q.light >= 1) K.blob(g, x + 40, base - 190, 16, '#e8ecf2', 0.3);
    // 外挂的楼梯
    g.beginPath(); g.moveTo(x + 60, base); g.lineTo(x + 86, base - 56); g.lineTo(x + 60, base - 60); strokeP(g, '#3a3a3a', 3);
    // 臂木信号机
    rectP(g, 1560, 360, 5, 112); fillP(g, '#3a3a3e');
    rectP(g, 1520, 374, 40, 8); fillP(g, '#c82a24'); rectP(g, 1530, 374, 8, 8); fillP(g, '#f0ece0');
    haze(g, 1380, 330, 540, 210, SN.haze, 0.25, 0.05);
  }

  // 保线小屋
  function ydMaintHut(g, q) {
    var x0 = 1336, x1 = 1504, base = 672, top = 548;
    if (q.light >= 1) blueContact(g, (x0 + x1) / 2 + 14, base + 4, 110, 12, 0.45);
    clapboard(g, q, x0, top, x1 - x0, base - top, { col: '#6a5a4a', step: 12 });
    // 门、小窗
    rectP(g, x0 + 20, top + 30, 50, base - top - 30); paint(g, q, '#3e4a44', 'woodV', 0.4, 48);
    rectP(g, x0 + 92, top + 30, 50, 36); fillP(g, '#3a4250'); rectP(g, x0 + 92, top + 30, 50, 36); strokeP(g, '#e0dccc', 3);
    // 屋顶（单坡），积雪
    K.poly(g, [x0 - 14, top + 2, x1 + 14, top + 2, x1 + 6, top - 40, x0 - 6, top - 30]); fillP(g, SN.base);
    snowCap(g, q, [x0 - 14, top + 2, x1 + 14, top + 2], 8, { seed: 93, drip: true });
    icicles(g, q, x0 - 10, x1 + 10, top + 8, 18, 52, 1);
    sign(g, '保线', x0 + 117, top + 84, 13, '#f0ece0', { weight: 'bold' });
    drift(g, q, x0 - 10, x1 + 10, base + 2, 14, 54, { shadow: false });
  }

  // 侧线上的保线车（木造车厢、铁栅窗、烟囱）
  function maintCar(g, q, x0, x1, base, sc, o) {
    o = o || {};
    var h = 130 * sc, wh = 22 * sc, top = base - wh - h, i;
    if (q.light >= 1) blueContact(g, (x0 + x1) / 2, base + 6 * sc, (x1 - x0) * 0.6, 14 * sc, 0.5);
    // 台车与车轮
    rectP(g, x0 + 10 * sc, base - wh - 6 * sc, x1 - x0 - 20 * sc, 10 * sc); fillP(g, '#1e1e20');
    var wx = [x0 + 50 * sc, x0 + 96 * sc, x1 - 96 * sc, x1 - 50 * sc];
    for (i = 0; i < wx.length; i++) { K.ellipse(g, wx[i], base - wh * 0.5, wh * 0.55, wh * 0.55); fillP(g, '#2a2a2c'); K.ellipse(g, wx[i], base - wh * 0.5, wh * 0.2, wh * 0.2); fillP(g, '#5a5a5e'); }
    // 车厢（木板，褪色的红褐）
    K.rr(g, x0, top, x1 - x0, h, 6 * sc); paint(g, q, '#7a3a2a', 'woodV', 0.5, 48);
    K.rr(g, x0, top, x1 - x0, h, 6 * sc); shadeLin(g, 0, top, 0, top + h, ['rgba(255,240,220,0.08)', 'rgba(0,0,0,0.3)']);
    if (q.model >= 1) { g.beginPath(); for (var bx = x0 + 14 * sc; bx < x1; bx += 14 * sc) { g.moveTo(bx, top + 6 * sc); g.lineTo(bx, top + h - 4 * sc); } strokeP(g, 'rgba(40,16,10,0.35)', 1.2); }
    // 铁栅窗 ×3
    for (i = 0; i < 3; i++) {
      var wxx = x0 + 40 * sc + i * (x1 - x0 - 80 * sc) / 3, ww = (x1 - x0 - 80 * sc) / 3 - 24 * sc;
      if (i === 1 && o.door) continue;
      rectP(g, wxx, top + 24 * sc, ww, 46 * sc); fillP(g, o.lit ? K.lin(g, 0, top + 24 * sc, 0, top + 70 * sc, ['#ffd090', '#e09858']) : '#2a3040');
      g.beginPath(); for (var bb = 1; bb < 6; bb++) { g.moveTo(wxx + ww * bb / 6, top + 24 * sc); g.lineTo(wxx + ww * bb / 6, top + 70 * sc); } strokeP(g, '#1a1a1a', 2.5 * sc);
      rectP(g, wxx, top + 24 * sc, ww, 46 * sc); strokeP(g, '#2a1a14', 3 * sc);
    }
    // 门（带挂锁）
    var dx = x0 + (x1 - x0) / 2 - 22 * sc;
    if (o.door) { rectP(g, dx, top + 16 * sc, 44 * sc, h - 20 * sc); paint(g, q, '#5a2a1e', 'woodV', 0.4, 48); rectP(g, dx + 34 * sc, top + 70 * sc, 8 * sc, 12 * sc); fillP(g, '#c8a860'); }
    // 圆弧车顶 + 积雪 + 烟囱
    K.poly(g, [x0 - 6 * sc, top + 4 * sc, x0 + 20 * sc, top - 10 * sc, x1 - 20 * sc, top - 10 * sc, x1 + 6 * sc, top + 4 * sc]); fillP(g, '#3a3030');
    rectP(g, x1 - 70 * sc, top - 46 * sc, 10 * sc, 38 * sc); fillP(g, '#222');
    snowCap(g, q, [x0 - 8 * sc, top + 2 * sc, x0 + 20 * sc, top - 10 * sc, x1 - 20 * sc, top - 10 * sc, x1 + 8 * sc, top + 2 * sc], 12 * sc, { seed: 61, drip: true });
    if (o.smoke && q.light >= 1) { for (i = 0; i < 4; i++) K.blob(g, x1 - 65 * sc + i * 12 * sc, top - (60 + i * 26) * sc, (14 + i * 6) * sc, '#e4e8ee', 0.25); }
    if (q.model >= 1) sign(g, '保线车 205', x0 + 60 * sc, top + h - 14 * sc, 10 * sc, 'rgba(240,236,224,0.8)');
  }

  // 生锈的铁桶
  function burnBarrel(g, q, x, base, s, o) {
    o = o || {};
    var w = 34 * s, h = 92 * s;
    if (q.light >= 1) blueContact(g, x + 8 * s, base + 2 * s, w * 1.3, 8 * s, 0.5);
    rectP(g, x - w, base - h, w * 2, h); paint(g, q, K.lin(g, x - w, 0, x + w, 0, ['#6a3a24', '#8a4a2a', '#5a2e1c', '#3a1e14']), 'rock', 0.5, 48);
    K.ellipse(g, x, base, w, w * 0.3); fillP(g, '#4a2818');
    g.beginPath(); g.moveTo(x - w, base - h * 0.33); g.lineTo(x + w, base - h * 0.33); g.moveTo(x - w, base - h * 0.66); g.lineTo(x + w, base - h * 0.66); strokeP(g, 'rgba(30,14,8,0.6)', 3 * s);
    // 熏黑的上缘与口
    rectP(g, x - w, base - h, w * 2, h * 0.25); fillP(g, 'rgba(20,16,14,0.55)');
    K.ellipse(g, x, base - h, w, w * 0.3); fillP(g, '#2a2420');
    K.ellipse(g, x, base - h + 2 * s, w * 0.85, w * 0.22); fillP(g, '#141010');
    if (o.ash) { K.ellipse(g, x, base - h + 4 * s, w * 0.7, w * 0.16); fillP(g, '#5a5450'); }
    // 桶边的雪
    drift(g, q, x - w, x + w, base + 2 * s, 9 * s, 12, { shadow: false });
  }

  function drawYard(g, q) {
    ydBack(g, q);
    // 远景的轨道（从调车场北口到信号所）
    ydGroundTrack(g, q, [960, 610, 1200, 520, 1420, 470], 9, 6);
    ydWarehouse(g, q);
    ydSignalBox(g, q);
    // 主线与侧线（前景右侧，自近而远收向信号所）
    ydGroundTrack(g, q, [1180, 1090, 1260, 900, 1340, 740, 1400, 620, 1430, 540], 34, 9, { sq: 0.36 });
    ydGroundTrack(g, q, [1560, 1090, 1580, 940, 1600, 820, 1620, 780], 34, 18, { sq: 0.36 });
    // 转车台出入的引入线（往南）
    var tE = ttMap(YD_TT, Math.cos(YD_TT.ang + PI) * 1.02, Math.sin(YD_TT.ang + PI) * 1.02, 0);
    ydGroundTrack(g, q, [tE[0], tE[1], tE[0] - 10, 930, tE[0] - 30, 1090], 12, 26, { sq: 0.36 });
    var tN = ttMap(YD_TT, Math.cos(YD_TT.ang) * 1.02, Math.sin(YD_TT.ang) * 1.02, 0);
    ydGroundTrack(g, q, [tN[0], tN[1], tN[0] + 10, 610], 9, 8, { sq: 0.5 });
    ydMaintHut(g, q);
    ydRoundhouse(g, q);
    turntable(g, q, { cx: YD_TT.cx, cy: YD_TT.cy, rx: YD_TT.rx, ry: YD_TT.ry, ang: YD_TT.ang, lights: true, snow: 0.7 });
    ydGroundTrack(g, q, [1440, 800, 1700, 796, 1960, 792], 13, 13, { sq: 1, perp: [0, 1] });
    maintCar(g, q, 1500, 1866, 788, 1.0, { door: true, smoke: true });
    burnBarrel(g, q, 1248, 828, 1.0);
    // 前景：横穿画面的站内线路
    ydGroundTrack(g, q, [-40, 1010, 600, 990, 1200, 975, 1960, 960], 32, 30, { sq: 1, perp: [-0.12, 1] });
    ydGroundTrack(g, q, [-40, 1080, 700, 1062, 1400, 1048, 1960, 1040], 34, 32, { sq: 1, perp: [-0.12, 1] });
    // 二楼阳台的栏杆顶（画面最下缘）
    rectP(g, 0, 1062, W, 18); fillP(g, '#3a2a20'); snowCap(g, q, [0, 1062, W, 1062], 10, { seed: 3 });
    if (q.light >= 2) sparkle(g, q, 0, 600, W, 480, 280, 41);
    haze(g, 0, 330, W, 200, SN.haze, 0.18, 0);
    finish(g, q, { vig: 0.3 });
  }

  DM.HDBG.def('yard', {
    outdoor: true,
    draw: function (g, q) { drawYard(g, q); },
    lights: [
      { x: 1051, y: 520, r: 90, color: '#ffc070', i: 0.4, flicker: 0, kind: 'window' },
      { x: 1665, y: 370, r: 60, color: '#ffc070', i: 0.35, flicker: 0, kind: 'window' },
      { x: 930, y: 640, r: 260, color: '#ff9070', i: 0.12, flicker: 0.1, kind: 'glow' }
    ],
    key: { x: -0.3, color: '#e2e6f0', amb: '#56607a', rim: 0.35 }
  });

  /* =================================================================
   * 转车台 turntable（近景，地平线 y≈470）
   * 左：扇形车库的一扇大门；中：圆坑、钢桥（桥栏的彩灯）、桥北端（右）的操纵小屋；左端坑边的锁定销。
   * ================================================================= */
  var TT_O = { cx: 960, cy: 772, rx: 800, ry: 168, ang: 0.63, cabT0: 0.40, cabT1: 0.74, cabH: 2.9, winY0: 1.8, winY1: 2.55 };

  function drawTurntable(g, q, v) {
    var i;
    sky(g, q, { x: 0, y: 0, w: W, h: 520, seed: 71, gx: 0.55, gy: 0.4, gw: 0.2 });
    hills(g, q, { base: 470, h: 60, color: '#7e8696', snow: '#aeb5c2', seed: 41, amp: 16, freq: 0.005, waves: 1.5, bot: 560, trees: '#5c6474' });
    forestBand(g, q, { x0: 300, x1: 1940, base: 488, h: 40, color: '#5a6472', seed: 8, step: 12 });
    snowField(g, q, 0, 470, W, 610, { yh: 440, seed: 17, fog: 160, amp: 0.8 });
    // 远景：货物仓库、信号所（雪雾中）
    g.save(); g.globalAlpha = 0.75;
    rectP(g, 1240, 420, 300, 72); fillP(g, '#7a6a5e'); K.poly(g, [1226, 424, 1554, 424, 1520, 392, 1260, 392]); fillP(g, SN.base);
    for (i = 0; i < 3; i++) { rectP(g, 1262 + i * 92, 440, 62, 52); fillP(g, '#5a4c42'); }
    rectP(g, 1700, 404, 60, 62); fillP(g, '#7a6250'); K.poly(g, [1690, 406, 1770, 406, 1756, 390, 1704, 390]); fillP(g, SN.base);
    rectP(g, 1708, 414, 44, 16); fillP(g, '#a8b0c0');
    g.restore();
    haze(g, 0, 380, W, 140, SN.haze, 0.1, 0.4);
    // 远处的轨道（转车台北侧的引入线）
    var nE = ttB(TT_O, 1.06, 0, 0);
    track(g, q, [nE[0], nE[1], 1760, 540, 1960, 500], function (t) { return lerp(14, 8, t); }, { sq: 0.7, snow: 0.6, bed: 1.6, tieK: 1.0, step: 8 });
    // 扇形车库方向的放射轨道
    var rays = [2.75, 3.05];
    for (i = 0; i < rays.length; i++) {
      var a = rays[i], p0 = ttMap(TT_O, Math.cos(a) * 1.06, Math.sin(a) * 1.06), p1 = ttMap(TT_O, Math.cos(a) * 1.5, Math.sin(a) * 1.5);
      track(g, q, [p0[0], p0[1], p1[0], p1[1]], function (t) { return lerp(18, 22, t); }, { sq: 0.6, snow: 0.6, bed: 1.6, tieK: 1.0, step: 8 });
    }
    // 南侧引入线（前景）
    var sE = ttB(TT_O, -1.06, 0, 0);
    track(g, q, [sE[0], sE[1], 220, 860, 120, 1100], function (t) { return lerp(26, 40, t); }, { sq: 0.5, snow: 0.55, bed: 1.6, tieK: 0.9, step: 8 });
    // 扇形车库（左）
    ttRoundhouseDoor(g, q);
    // 转车台
    var to = {}; for (var kk in TT_O) to[kk] = TT_O[kk]; to.lights = true; to.snow = 0.55;
    var r = turntable(g, q, to);
    // 锁定销（桥南端旁的坑边）
    var pe = ttB(TT_O, -1.0, 2.6, 0);
    ttPin(g, q, 336, 932, 1.3, true);
    void pe; void r;
    // 坑边前景的雪埂与脚印
    if (q.model >= 1) {
      var rr = RNG(9), n = K.byModel(q, 0, 16, 30);
      g.beginPath();
      for (i = 0; i < n; i++) { var t = i / n, fx = lerp(420, 300, t) + (i % 2 ? 12 : -12), fy = lerp(900, 1060, t), fr = lerp(9, 14, t); g.moveTo(fx + fr, fy); ellArc(g, fx, fy, fr, fr * 0.42, 0, 0, TAU); }
      fillP(g, K.rgba(SN.shd, 0.35));
    }
    if (q.light >= 2) sparkle(g, q, 0, 800, W, 280, 220, 61, function (x, y) { var dx = (x - TT_O.cx) / TT_O.rx, dy = (y - TT_O.cy) / TT_O.ry; return dx * dx + dy * dy > 1.2; });
    finish(g, q, { vig: 0.32 });
  }

  // 扇形车库的大门（画面左缘）
  function ttRoundhouseDoor(g, q) {
    var x0 = -20, x1 = 330, i;
    // 墙（砖），斜向收进
    var wall = [x0, 150, x1, 230, x1, 742, x0, 760];
    K.poly(g, wall); paint(g, q, '#7a4a3a', 'noise', 0.4, 96);
    if (q.model >= 1) {
      g.save(); K.poly(g, wall); g.clip(); g.beginPath();
      for (var yy = 160; yy < 760; yy += 16) { g.moveTo(x0, yy); g.lineTo(x1, yy + (230 - 150) * (1 - (yy - 150) / 610) * 0); }
      strokeP(g, 'rgba(50,28,20,0.35)', 1.5); g.restore();
    }
    // 门洞（拱顶）与对开木门（一扇半开，里面黑）
    var dx0 = 30, dx1 = 300, dtop = 300, db = 746;
    g.beginPath(); g.moveTo(dx0, db); g.lineTo(dx0, dtop + 60); g.quadraticCurveTo((dx0 + dx1) / 2, dtop - 40, dx1, dtop + 70); g.lineTo(dx1, db); g.closePath();
    fillP(g, '#141418');
    // 门里隐约的蒸汽机车（K12-7）车头
    if (q.model >= 1) {
      K.ellipse(g, 200, 520, 70, 80); fillP(g, '#1e1e24');
      K.ellipse(g, 200, 520, 48, 56); fillP(g, '#26262c');
      K.ellipse(g, 200, 460, 12, 10); fillP(g, '#3a3a40');
      rectP(g, 150, 600, 100, 20); fillP(g, '#3a1a18');
    }
    // 左扇门（关着）
    K.poly(g, [dx0, db, dx0, dtop + 60, 130, dtop + 20, 130, db]); paint(g, q, '#4a5a50', 'woodV', 0.5, 64);
    g.beginPath(); g.moveTo(dx0, dtop + 120); g.lineTo(130, db); g.moveTo(130, dtop + 80); g.lineTo(dx0, db); strokeP(g, 'rgba(20,30,24,0.6)', 4);
    // 右扇门（半开，朝外转）
    K.poly(g, [dx1, db, dx1, dtop + 70, 380, dtop + 110, 380, db + 26]); paint(g, q, '#4a5a50', 'woodV', 0.5, 64);
    K.poly(g, [dx1, db, dx1, dtop + 70, 380, dtop + 110, 380, db + 26]); fillP(g, 'rgba(0,0,0,0.25)');
    if (q.light >= 1) K.ao(g, dx0, dtop, dx1 - dx0, db - dtop, 30, 0.4, 'lr');
    // 门上的号牌
    K.panel(g, q, 130, dtop - 50, 60, 36, { fill: '#f0ece0', light: false, stroke: '#333', lw: 2 });
    sign(g, '1', 160, dtop - 32, 24, '#222', { weight: 'bold' });
    // 屋檐与积雪
    K.poly(g, [x0 - 10, 150, x1 + 40, 230, x1 + 40, 214, x0 - 10, 120]); fillP(g, '#3a3030');
    snowCap(g, q, [x0 - 10, 122, x1 + 40, 212], 20, { seed: 7, drip: true });
    icicles(g, q, x0, x1 + 30, 170, 40, 77, 1);
    // 墙脚的雪
    driftLine(g, q, x0, 762, x1 + 60, 748, 24, 79, { shadow: false });
    for (i = 0; i < 0; i++);
  }

  DM.HDBG.def('turntable', {
    outdoor: true,
    draw: function (g, q, v) { drawTurntable(g, q, v); },
    lights: [
      { x: 1395, y: 460, r: 120, color: '#ffc070', i: 0.45, flicker: 0.05, kind: 'window' },
      { x: 900, y: 600, r: 520, color: '#ff9070', i: 0.12, flicker: 0.1, kind: 'glow' }
    ],
    key: { x: -0.3, color: '#e2e6f0', amb: '#56607a', rim: 0.35 }
  });

  /* =================================================================
   * 海岸与灯塔：共用的岩石、悬崖、灯塔
   * ================================================================= */
  // 一块带积雪的岩石：不规则多边形，亮面朝左上，顶上压雪
  function rock(g, q, x, y, rw, rh, seed, o) {
    o = o || {};
    var r = RNG(seed), n = K.byModel(q, 7, 10, 13), pts = [], i, top = [];
    for (i = 0; i < n; i++) {
      var a = PI + i / (n - 1) * PI, k = r.range(0.78, 1.1);
      pts.push(x + Math.cos(a) * rw * k, y + Math.sin(a) * rh * k * (i === 0 || i === n - 1 ? 0.15 : 1));
    }
    pts.push(x + rw * 0.95, y + rh * 0.12, x - rw * 0.95, y + rh * 0.12);
    var col = o.col || '#4a4a52';
    K.poly(g, pts); paint(g, q, K.lin(g, x - rw, y - rh, x + rw, y, [K.shade(col, 0.25), col, K.shade(col, -0.45)]), 'rock', 0.7, 72);
    if (q.model >= 1) { // 裂缝
      g.beginPath();
      for (i = 0; i < K.byModel(q, 0, 2, 4); i++) { var sx = x + r.range(-0.6, 0.6) * rw, sy = y - r.range(0.2, 0.8) * rh; g.moveTo(sx, sy); g.lineTo(sx + r.range(-0.2, 0.2) * rw, sy + r.range(0.2, 0.5) * rh); }
      strokeP(g, 'rgba(10,10,20,0.45)', Math.max(1.5, rw * 0.02));
    }
    if (o.snow !== false) {
      for (i = 2; i < n * 2 - 4; i += 2) top.push(pts[i], pts[i + 1]);
      snowCap(g, q, top, Math.max(4, rh * (o.snow || 0.16)), { seed: seed + 3, over: rw * 0.05 });
    }
    if (o.wet && q.light >= 1) { K.poly(g, [x - rw, y - rh * 0.05, x + rw, y - rh * 0.05, x + rw, y + rh * 0.12, x - rw, y + rh * 0.12]); fillP(g, 'rgba(20,24,34,0.45)'); }
  }
  // 悬崖面：pts 是外轮廓（闭合多边形），带层理与积雪的岩架
  function cliff(g, q, pts, o) {
    o = o || {};
    var col = o.col || '#4c4a50', i, r = RNG(o.seed || 9);
    var bx0 = 1e9, bx1 = -1e9, by0 = 1e9, by1 = -1e9;
    for (i = 0; i < pts.length; i += 2) { bx0 = Math.min(bx0, pts[i]); bx1 = Math.max(bx1, pts[i]); by0 = Math.min(by0, pts[i + 1]); by1 = Math.max(by1, pts[i + 1]); }
    K.poly(g, pts); paint(g, q, K.lin(g, bx0, by0, bx1, by1, [K.shade(col, 0.2), col, K.shade(col, -0.35)]), 'rock', 0.8, 110, 1, 1.6);
    g.save(); K.poly(g, pts); g.clip();
    // 层理（斜向的岩层）与雪的岩架
    var n = K.byModel(q, 5, 10, 16), ledges = [];
    g.beginPath();
    for (i = 0; i < n; i++) {
      var y0 = by0 + (by1 - by0) * (i + r()) / n, sl = o.dip || 0.12, x0 = bx0 - 20, x1 = bx1 + 20, P = [];
      for (var x = x0; x <= x1; x += 40) P.push(x, y0 + (x - x0) * sl + (fbm(x * 0.01, i, 2, o.seed || 9) - 0.5) * 50);
      smoothPath(g, P, false, true); ledges.push(P);
    }
    strokeP(g, 'rgba(14,14,22,0.4)', 3);
    if (q.model >= 1) for (i = 0; i < ledges.length; i += 2) {
      var Lp = ledges[i], seg = [];
      for (var k = 0; k < Lp.length; k += 2) if (fbm(Lp[k] * 0.006, i * 1.7, 2, 31) > 0.5) seg.push(Lp[k], Lp[k + 1]); else if (seg.length >= 6) { snowCap(g, q, seg, 7, { seed: i * 7 + k, over: 4 }); seg = []; } else seg = [];
      if (seg.length >= 6) snowCap(g, q, seg, 7, { seed: i * 7 + 99, over: 4 });
    }
    // 竖向的雪沟
    if (q.model >= 1) {
      for (i = 0; i < K.byModel(q, 0, 4, 8); i++) {
        var gx = bx0 + (bx1 - bx0) * r(), gy = by0 + (by1 - by0) * r() * 0.6, gl = (by1 - by0) * r.range(0.15, 0.4);
        g.beginPath(); g.moveTo(gx, gy); g.quadraticCurveTo(gx + r.range(-30, 30), gy + gl * 0.5, gx + r.range(-20, 20), gy + gl);
        strokeP(g, K.rgba(SN.base, 0.5), r.range(4, 10));
      }
    }
    if (q.light >= 1) { K.poly(g, pts); shadeLin(g, bx0, 0, bx1, 0, ['rgba(255,255,255,0.05)', 'rgba(20,20,50,0.3)']); }
    g.restore();
  }
  // 浪花沿岸线
  function surf(g, q, P, w, seed) {
    var r = RNG(seed);
    g.beginPath(); smoothPath(g, P, false, true); strokeP(g, 'rgba(236,240,246,0.85)', w);
    if (q.model >= 1) {
      g.beginPath();
      for (var i = 0; i < P.length - 2; i += 2) { var x = P[i], y = P[i + 1]; if (r() < 0.6) { g.moveTo(x, y + w); g.lineTo(x + r.range(20, 60), y + w * r.range(1.5, 3)); } }
      strokeP(g, 'rgba(230,236,244,0.45)', Math.max(1.5, w * 0.35));
    }
  }

  // 灯塔：o = { cx, base, top(塔身顶 = 瞭望廊底), wb, wt, gal(瞭望廊宽), lh(灯笼高), lit, door, s(细部比例) }
  function lighthouse(g, q, o) {
    var cx = o.cx, b = o.base, t = o.top, wb = o.wb, wt = o.wt, s = o.s || 1, i;
    var body = [cx - wb / 2, b, cx + wb / 2, b, cx + wt / 2, t, cx - wt / 2, t];
    // 塔身：白色，圆柱的明暗（左亮右暗，暗部偏蓝）
    K.poly(g, body); paint(g, q, K.lin(g, cx - wb / 2, 0, cx + wb / 2, 0, ['#c8ccd6', '#f2f3f6', '#e6e8ee', '#b4bacb', '#8a92aa']), 'paper', 0.35, 128);
    if (q.model >= 1) {
      // 水平的接缝与污渍
      g.save(); K.poly(g, body); g.clip();
      g.beginPath(); var nn = K.byModel(q, 0, 8, 14);
      for (i = 1; i < nn; i++) { var yy = lerp(b, t, i / nn), hw = lerp(wb, wt, i / nn) / 2; g.moveTo(cx - hw, yy); g.quadraticCurveTo(cx, yy + 6 * s, cx + hw, yy); }
      strokeP(g, 'rgba(90,96,120,0.18)', 1.5 * s);
      var rs = RNG(o.seed || 11);
      for (i = 0; i < K.byModel(q, 0, 6, 12); i++) { var sx = cx + rs.range(-0.4, 0.4) * wb, sy = lerp(t, b, rs.range(0.1, 0.9)); K.blob(g, sx, sy + 30 * s, 26 * s, '#7a6a5a', 0.12); rectP(g, sx - 2 * s, sy, 4 * s, rs.range(30, 90) * s); fillP(g, 'rgba(110,96,80,0.12)'); }
      g.restore();
    }
    // 小窗（竖向一列）
    var nw = o.windows === undefined ? 3 : o.windows;
    for (i = 0; i < nw; i++) {
      var wy = lerp(b, t, (i + 1) / (nw + 1.3)), ww = 14 * s;
      K.rr(g, cx - ww, wy - 26 * s, ww * 2, 46 * s, ww); fillP(g, '#3a4252');
      if (q.light >= 1) { K.rr(g, cx - ww, wy - 26 * s, ww * 2, 46 * s, ww); strokeP(g, 'rgba(255,255,255,0.6)', 2 * s); }
    }
    // 瞭望廊：底部托架、廊板、栏杆
    var gw = o.gal / 2, gy = t, gth = 14 * s;
    if (q.model >= 1) {
      g.beginPath();
      for (i = -4; i <= 4; i++) { var bx = cx + i * wt / 9; g.moveTo(bx, gy + gth); g.lineTo(bx + (bx - cx) * 0.25, gy + gth); g.lineTo(bx, gy + gth + 34 * s); }
      strokeP(g, '#3a3e48', 3 * s);
    }
    K.ellipse(g, cx, gy + gth * 0.5, gw, gth * 0.9); fillP(g, '#2e323c');
    rectP(g, cx - gw, gy - gth * 0.4, gw * 2, gth); fillP(g, K.lin(g, cx - gw, 0, cx + gw, 0, ['#3a3e48', '#5a606c', '#2a2e38']));
    snowCap(g, q, [cx - gw, gy - gth * 0.4, cx + gw, gy - gth * 0.4], 6 * s, { seed: 3, over: 3 * s });
    var rh = 42 * s, ry = gy - gth * 0.4;
    // 灯笼（玻璃罩 + 圆顶）
    var lw = wt * 0.42, lh = o.lh || 90 * s, lb = ry - 12 * s;
    rectP(g, cx - lw - 6 * s, lb, lw * 2 + 12 * s, 12 * s); fillP(g, '#2a2e38');
    rectP(g, cx - lw, lb - lh, lw * 2, lh); fillP(g, o.lit ? K.lin(g, 0, lb - lh, 0, lb, ['#fff4d8', '#ffd890', '#e8b060']) : K.lin(g, cx - lw, 0, cx + lw, 0, ['#8a96aa', '#c8d2e0', '#6a7488']));
    g.beginPath(); for (i = 1; i < 4; i++) { var mx = cx - lw + lw * 2 * i / 4; g.moveTo(mx, lb - lh); g.lineTo(mx, lb); } g.moveTo(cx - lw, lb - lh * 0.5); g.lineTo(cx + lw, lb - lh * 0.5); strokeP(g, '#2a2e38', 2.5 * s);
    if (o.lit && q.light >= 1) K.glow(g, cx, lb - lh * 0.5, lw * 5, '#ffe0a0', 0.4);
    g.beginPath(); g.moveTo(cx - lw - 8 * s, lb - lh); g.quadraticCurveTo(cx - lw * 0.6, lb - lh - lw * 0.9, cx, lb - lh - lw * 0.95); g.quadraticCurveTo(cx + lw * 0.6, lb - lh - lw * 0.9, cx + lw + 8 * s, lb - lh); g.closePath();
    fillP(g, K.lin(g, cx - lw, 0, cx + lw, 0, ['#8a3a34', '#6a2a26', '#3a1a18']));
    snowCap(g, q, [cx - lw * 0.9, lb - lh - lw * 0.35, cx - lw * 0.4, lb - lh - lw * 0.8, cx, lb - lh - lw * 0.92], 5 * s, { seed: 8, over: 2 });
    rectP(g, cx - 2 * s, lb - lh - lw * 0.95 - 22 * s, 4 * s, 22 * s); fillP(g, '#2a2a2a');
    K.ellipse(g, cx, lb - lh - lw * 0.95 - 24 * s, 7 * s, 7 * s); fillP(g, '#3a3a3a');
    // 栏杆（在灯笼前面）
    g.beginPath();
    var np = K.byModel(q, 8, 14, 20);
    for (i = 0; i <= np; i++) { var px = cx - gw + gw * 2 * i / np; g.moveTo(px, ry); g.lineTo(px, ry - rh); }
    g.moveTo(cx - gw, ry - rh); g.lineTo(cx + gw, ry - rh); g.moveTo(cx - gw, ry - rh * 0.5); g.lineTo(cx + gw, ry - rh * 0.5);
    strokeP(g, '#2a2e38', 2.5 * s);
    if (q.light >= 1) { g.beginPath(); g.moveTo(cx - gw, ry - rh - 1.5 * s); g.lineTo(cx + gw, ry - rh - 1.5 * s); strokeP(g, 'rgba(240,244,250,0.75)', 2 * s); }
    // 塔门
    if (o.door) {
      var d = o.door;
      K.rr(g, d[0] - 10 * s, d[1] - 10 * s, d[2] + 20 * s, d[3] + 10 * s, (d[2] + 20 * s) / 2); fillP(g, '#d8dce4');
      g.beginPath(); g.moveTo(d[0], d[1] + d[3]); g.lineTo(d[0], d[1] + d[2] / 2); g.arc(d[0] + d[2] / 2, d[1] + d[2] / 2, d[2] / 2, PI, TAU); g.lineTo(d[0] + d[2], d[1] + d[3]); g.closePath();
      paint(g, q, '#2a4a5a', 'woodV', 0.45, 64);
      if (q.model >= 1) { rectP(g, d[0] + d[2] * 0.75, d[1] + d[3] * 0.5, 8 * s, 14 * s); fillP(g, '#b09050'); g.beginPath(); g.moveTo(d[0] + d[2] / 2, d[1] + d[2] * 0.3); g.lineTo(d[0] + d[2] / 2, d[1] + d[3]); strokeP(g, 'rgba(10,20,30,0.5)', 2 * s); }
      if (q.light >= 1) K.ao(g, d[0], d[1], d[2], d[3], 16 * s, 0.35, 'tlr');
      // 门楣上的小雨棚
      K.poly(g, [d[0] - 26 * s, d[1] - 14 * s, d[0] + d[2] + 26 * s, d[1] - 14 * s, d[0] + d[2] + 16 * s, d[1] - 34 * s, d[0] - 16 * s, d[1] - 34 * s]); fillP(g, '#5a606c');
      snowCap(g, q, [d[0] - 28 * s, d[1] - 30 * s, d[0] + d[2] + 28 * s, d[1] - 30 * s], 10 * s, { seed: 41, drip: true });
      icicles(g, q, d[0] - 22 * s, d[0] + d[2] + 22 * s, d[1] - 12 * s, 26 * s, 23, 1);
    }
    // 基座（石砌）
    if (o.plinth) {
      var ph = o.plinth;
      K.poly(g, [cx - wb / 2 - 20 * s, b + ph, cx + wb / 2 + 20 * s, b + ph, cx + wb / 2 + 10 * s, b, cx - wb / 2 - 10 * s, b]); paint(g, q, '#8a8a90', 'rock', 0.5, 64);
      snowCap(g, q, [cx - wb / 2 - 14 * s, b + 2, cx + wb / 2 + 14 * s, b + 2], 8 * s, { seed: 5 });
    }
    return { lb: lb, lh: lh, lw: lw };
  }

  // 小木屋（渔具仓 / 值守员小屋）：正面 + 侧面，单坡或双坡顶
  function shack(g, q, o) {
    var x = o.x, b = o.base, w = o.w, h = o.h, d = o.d || w * 0.35, rh = o.rh || h * 0.45, s = o.s || 1, i;
    var col = o.col || '#6a5a4c', sideCol = K.shade(col, -0.25);
    if (q.light >= 1) blueContact(g, x + w * 0.6, b + 6 * s, w * 0.8, 16 * s, 0.45);
    // 侧面（右，透视收缩）
    var sk = o.skew || 0.32, sx0 = x + w, sx1 = x + w + d, sy = -d * sk;
    K.poly(g, [sx0, b, sx1, b + sy, sx1, b + sy - h, sx0, b - h]); paint(g, q, sideCol, 'wood', 0.45, 48);
    K.poly(g, [sx0, b - h, sx1, b + sy - h, sx1, b + sy - h - rh * 0.1, (sx0 + sx1) / 2, b + sy / 2 - h - rh, sx0, b - h]); fillP(g, K.shade(sideCol, -0.1));
    // 正面（山墙朝前）
    K.poly(g, [x, b, x + w, b, x + w, b - h, x + w / 2, b - h - rh, x, b - h]); paint(g, q, col, 'woodV', 0.55, 48);
    if (q.model >= 1) { g.beginPath(); for (var bx = x + 16 * s; bx < x + w; bx += 16 * s) { g.moveTo(bx, b); g.lineTo(bx, b - h - rh * (1 - Math.abs(bx - x - w / 2) / (w / 2))); } strokeP(g, 'rgba(30,20,14,0.3)', 1.5 * s); }
    // 门窗
    if (o.door) { var dd = o.door; rectP(g, dd[0], dd[1], dd[2], dd[3]); fillP(g, o.doorCol || '#1a1a1e'); if (o.doorAjar) { K.poly(g, [dd[0], dd[1], dd[0] + dd[2] * 0.55, dd[1] + 8 * s, dd[0] + dd[2] * 0.55, dd[1] + dd[3] + 6 * s, dd[0], dd[1] + dd[3]]); paint(g, q, K.shade(col, -0.15), 'woodV', 0.5, 48); } }
    if (o.win) { var wn = o.win; windowLit(g, q, wn[0], wn[1], wn[2], wn[3], { lit: o.winLit || 0, frame: '#3a3028', mull: [2, 2] }); }
    // 屋顶的雪（两坡）
    var ov = 14 * s;
    K.poly(g, [x - ov, b - h + 6 * s, x + w / 2, b - h - rh - 6 * s, x + w / 2 + d, b - h - rh - 6 * s + sy, x - ov + d, b - h + 6 * s + sy]); fillP(g, K.lin(g, 0, b - h - rh, 0, b - h, [SN.hi, SN.base]));
    K.poly(g, [x + w / 2, b - h - rh - 6 * s, x + w + ov, b - h + 6 * s, x + w + ov + d, b - h + 6 * s + sy, x + w / 2 + d, b - h - rh - 6 * s + sy]); fillP(g, K.lin(g, 0, b - h - rh, 0, b - h, [SN.base, SN.sh]));
    snowCap(g, q, [x - ov, b - h + 6 * s, x + w / 2, b - h - rh - 6 * s, x + w + ov, b - h + 6 * s], 12 * s, { seed: o.seed || 4, over: 4 * s, drip: true });
    icicles(g, q, x + w * 0.05, x + w * 0.95, b - h + 10 * s, 20 * s, (o.seed || 4) + 9, 0.8);
    if (o.chimney) { var ch = o.chimney; rectP(g, ch[0], ch[1], 14 * s, 50 * s); fillP(g, '#2a2a2c'); snowCap(g, q, [ch[0] - 2, ch[1], ch[0] + 16 * s, ch[1]], 5 * s, { seed: 2 }); }
    drift(g, q, x - 10 * s, x + w + d * 0.5, b + 2 * s, 22 * s, (o.seed || 4) + 2, { shadow: false });
  }

  /* =================================================================
   * 海岸小路 cape_path：阴天的海、右边岬角上的灯塔、左边的渔具仓、左下的沙滩
   * ================================================================= */
  function drawCapePath(g, q) {
    var i;
    sky(g, q, { x: 0, y: 0, w: W, h: 500, seed: 84, gx: 0.42, gy: 0.55, gw: 0.24 });
    // 远处的海岸线（对岸淡淡的山）
    hills(g, q, { base: 484, h: 36, color: '#8a92a2', snow: '#b6bcc8', seed: 51, amp: 10, freq: 0.004, waves: 0.8, bot: 490, shape: function (t) { return t < 0.4 ? 0.3 + t : 0.2; } });
    sea(g, q, 0, 482, W, 360, { far: '#9aa2b0', col: '#5c6a7c', near: '#3e4a5a', foam: 0.45, seed: 23 });
    // 陆地：左边俯瞰海的雪坡，向右升成岬角（灯塔在岬顶）
    var edge = [-20, 664, 140, 636, 320, 626, 520, 640, 700, 670, 860, 690, 1000, 700, 1100, 688, 1220, 646, 1340, 604, 1500, 568, 1700, 556, 1940, 540];
    g.save(); K.poly(g, edge.concat([1940, 1100, -20, 1100])); g.clip();
    snowField(g, q, 0, 520, W, 560, { yh: 470, seed: 27, fog: 160, amp: 0.7 });
    g.restore();
    // 岬角的海侧：岩礁与拍岸的浪
    surf(g, q, [1040, 694, 1120, 680, 1220, 640, 1340, 598, 1500, 562, 1700, 550, 1940, 534], 4, 3);
    rock(g, q, 1180, 668, 60, 30, 91, { col: '#4a4850' });
    rock(g, q, 1330, 616, 80, 36, 92, { col: '#46454c' });
    rock(g, q, 1800, 560, 90, 30, 93, { col: '#4a4850' });
    // 远处的灯塔与值守员小屋
    lighthouse(g, q, { cx: 1580, base: 560, top: 214, wb: 74, wt: 52, gal: 92, lh: 38, s: 0.42, windows: 3, seed: 5 });
    rectP(g, 1650, 524, 60, 34); fillP(g, '#6a5a4c'); K.poly(g, [1644, 526, 1716, 526, 1680, 504]); fillP(g, SN.base);
    drift(g, q, 1520, 1720, 562, 10, 94, { shadow: false });
    // 雪坡的上缘（俯瞰海的一道雪檐）
    g.beginPath(); smoothPath(g, edge, false, true); strokeP(g, 'rgba(255,255,255,0.8)', 3);
    // 左下：沙滩（涨潮会淹）：湿沙、残雪、浪
    var beach = [-20, 860, 200, 850, 420, 880, 640, 940, 800, 1020, 840, 1100, -20, 1100];
    K.poly(g, beach); paint(g, q, K.lin(g, 0, 850, 0, 1100, ['#7a7068', '#5a524c']), 'noise', 0.5, 96);
    if (q.model >= 1) { g.save(); K.poly(g, beach); g.clip(); var rb = RNG(15); for (i = 0; i < K.byModel(q, 0, 12, 24); i++) K.blob(g, rb() * 800, 880 + rb() * 200, rb.range(20, 60), SN.base, 0.6); g.restore(); }
    g.save(); g.beginPath(); smoothPath(g, [-20, 962, 120, 958, 260, 972, 400, 994, 520, 1030, 580, 1080], false, true); g.lineTo(580, 1100); g.lineTo(-20, 1100); g.closePath(); g.clip();
    sea(g, q, -20, 950, 620, 150, { far: '#5a6676', col: '#4a5666', near: '#3a4452', foam: 0.7, seed: 31 });
    g.restore();
    surf(g, q, [-20, 962, 120, 958, 260, 972, 400, 994, 520, 1030, 580, 1080], 5, 7);
    surf(g, q, [-20, 1010, 140, 1004, 300, 1030, 420, 1070], 3, 9);
    // 漂流木
    g.save(); g.translate(520, 910); g.rotate(0.18); K.rr(g, -90, -8, 180, 16, 8); paint(g, q, '#6a5a4a', 'wood', 0.5, 48); g.restore();
    snowCap(g, q, [440, 896, 520, 908, 600, 922], 5, { seed: 22 });
    // 渔具仓（废弃，门半开）
    shack(g, q, { x: 110, base: 752, w: 250, h: 170, d: 70, rh: 90, col: '#5e5248', door: [150, 640, 80, 112], doorAjar: true, win: [262, 640, 60, 46], seed: 6 });
    if (q.model >= 1) {
      // 墙上挂的渔网与浮球
      g.beginPath(); for (i = 0; i < 6; i++) { g.moveTo(246 + i * 8, 600); g.quadraticCurveTo(250 + i * 8, 640, 244 + i * 10, 700); } for (i = 0; i < 5; i++) { g.moveTo(244, 610 + i * 18); g.lineTo(300, 612 + i * 18); }
      strokeP(g, 'rgba(60,70,60,0.55)', 1.5);
      var fc = ['#c84a2a', '#e0a030', '#c84a2a'];
      for (i = 0; i < 3; i++) { K.ellipse(g, 70 + i * 26, 748 - (i % 2) * 8, 14, 13); fillP(g, fc[i]); snowCap(g, q, [56 + i * 26, 742 - (i % 2) * 8, 84 + i * 26, 742 - (i % 2) * 8], 4, { seed: i + 30 }); }
      // 倒扣的小船
      K.poly(g, [380, 760, 400, 730, 520, 724, 560, 744, 540, 764]); fillP(g, '#3a5a6a'); snowCap(g, q, [384, 742, 400, 726, 520, 720, 556, 740], 9, { seed: 12, drip: true });
    }
    // 小路：从前景中央蜿蜒向右上的岬角
    var pathC = [820, 1100, 860, 1000, 960, 920, 1100, 860, 1260, 810, 1400, 770, 1520, 730];
    var pw = function (t) { return lerp(150, 26, t); };
    var L = [], R = [], D = densify(pathC, 30), m = D.length / 2;
    for (i = 0; i < m; i++) {
      var a = Math.max(0, i - 1), b2 = Math.min(m - 1, i + 1), dx = D[b2 * 2] - D[a * 2], dy = D[b2 * 2 + 1] - D[a * 2 + 1], l = Math.sqrt(dx * dx + dy * dy) || 1, ww = pw(i / (m - 1));
      L.push(D[i * 2] - dy / l * ww * 0.5, D[i * 2 + 1] + dx / l * ww * 0.18); R.push(D[i * 2] + dy / l * ww * 0.5, D[i * 2 + 1] - dx / l * ww * 0.18);
    }
    K.poly(g, L.concat(revPts(R))); fillP(g, K.rgba(SN.sh, 0.55));
    if (q.model >= 1) {
      var rf = RNG(19), nf = K.byModel(q, 0, 22, 36);
      g.beginPath();
      for (i = 0; i < nf; i++) { var t = i / nf, p = polyAt(D, t), fw = pw(t) * 0.09, side = i % 2 ? 1 : -1; g.moveTo(p[0] + side * fw * 1.5 + fw, p[1]); ellArc(g, p[0] + side * fw * 1.5, p[1], fw, fw * 0.4, 0, 0, TAU); void rf; }
      fillP(g, K.rgba(SN.shd, 0.3));
    }
    g.beginPath(); smoothPath(g, L, false, true); strokeP(g, 'rgba(255,255,255,0.6)', 2);
    // 沿路的木桩与绳子
    var stakes = [[1010, 880, 54], [1160, 834, 40], [1300, 796, 30], [1420, 764, 22]];
    g.beginPath();
    for (i = 0; i < stakes.length; i++) { var sk = stakes[i]; g.moveTo(sk[0], sk[1]); g.lineTo(sk[0], sk[1] - sk[2]); }
    strokeP(g, '#3a3028', 5);
    g.beginPath(); for (i = 0; i < stakes.length - 1; i++) { var s0 = stakes[i], s1 = stakes[i + 1]; g.moveTo(s0[0], s0[1] - s0[2] * 0.85); g.quadraticCurveTo((s0[0] + s1[0]) / 2, (s0[1] + s1[1]) / 2 - s0[2] * 0.5, s1[0], s1[1] - s1[2] * 0.85); }
    strokeP(g, 'rgba(60,50,40,0.7)', 1.5);
    for (i = 0; i < stakes.length; i++) { var sc = stakes[i]; snowCap(g, q, [sc[0] - 4, sc[1] - sc[2], sc[0] + 4, sc[1] - sc[2]], 4, { seed: i + 50 }); }
    // 前景右下的岩石
    rock(g, q, 1700, 1060, 260, 130, 71, { col: '#45444c' });
    rock(g, q, 1460, 1080, 140, 70, 72, { col: '#4a4a52' });
    if (q.light >= 2) sparkle(g, q, 600, 720, 1100, 360, 200, 33);
    finish(g, q, { vig: 0.3 });
  }

  DM.HDBG.def('cape_path', {
    outdoor: true,
    draw: function (g, q) { drawCapePath(g, q); },
    lights: [],
    key: { x: -0.2, color: '#e4e8f0', amb: '#5a6478', rim: 0.3 }
  });

  /* =================================================================
   * 雾笛灯塔（塔下）：仰视的白色灯塔，塔门、塔下岩石、右侧值守员小屋、左下小路
   * ================================================================= */
  function drawLighthouse(g, q) {
    var i;
    sky(g, q, { x: 0, y: 0, w: W, h: 760, seed: 91, gx: 0.25, gy: 0.35, gw: 0.22 });
    // 左边的海（低地平线）
    sea(g, q, 0, 700, 800, 160, { far: '#a2aab8', col: '#68768a', near: '#4a5668', foam: 0.4, seed: 41 });
    sea(g, q, 1100, 700, 820, 120, { far: '#a2aab8', col: '#68768a', near: '#4a5668', foam: 0.4, seed: 43 });
    // 岬顶的雪地
    var ground = [-20, 800, 300, 770, 600, 752, 960, 744, 1300, 752, 1600, 770, 1940, 760, 1940, 1100, -20, 1100];
    K.poly(g, ground); fillP(g, SN.base);
    snowField(g, q, 0, 740, W, 340, { yh: 700, seed: 37, fog: 90, amp: 0.8 });
    g.save(); K.poly(g, [-20, 700, 1940, 700, 1940, 760, 1600, 770, 1300, 752, 960, 744, 600, 752, 300, 770, -20, 800]); g.clip();
    sea(g, q, 0, 700, W, 160, { far: '#a2aab8', col: '#68768a', near: '#4a5668', foam: 0.4, seed: 41 });
    g.restore();
    g.beginPath(); smoothPath(g, [-20, 800, 300, 770, 600, 752, 960, 744, 1300, 752, 1600, 770, 1940, 760], false, true); strokeP(g, 'rgba(255,255,255,0.75)', 3);
    // 值守员小屋（右）
    shack(g, q, { x: 1340, base: 832, w: 330, h: 200, d: 110, rh: 110, col: '#6a5c50', door: [1380, 700, 80, 132], doorCol: '#3a3430', win: [1500, 704, 110, 72], chimney: [1580, 560], seed: 17, skew: 0.22 });
    // 电话线杆（铁路专用电话）
    rectP(g, 1820, 520, 10, 330); fillP(g, '#3a3028');
    g.beginPath(); g.moveTo(1790, 540); g.lineTo(1860, 540); strokeP(g, '#3a3028', 6);
    g.beginPath(); g.moveTo(1795, 540); g.quadraticCurveTo(1740, 610, 1680, 650); g.moveTo(1855, 540); g.quadraticCurveTo(1900, 560, 1940, 572); strokeP(g, 'rgba(30,30,34,0.8)', 1.5);
    snowCap(g, q, [1788, 538, 1862, 538], 4, { seed: 12 });
    // 灯塔（仰视：塔身向上收）
    lighthouse(g, q, { cx: 960, base: 880, top: 196, wb: 396, wt: 296, gal: 548, lh: 130, s: 1.6, windows: 2, door: [906, 706, 108, 176], seed: 9 });
    if (q.light >= 1) K.contact(g, 980, 884, 260, 30, 0.35);
    // 塔下的岩石（前景左中）
    rock(g, q, 560, 1000, 200, 150, 81, { col: '#46454e' });
    rock(g, q, 820, 1050, 170, 100, 82, { col: '#4c4b54' });
    rock(g, q, 1040, 1080, 110, 70, 83, { col: '#4a4952' });
    rock(g, q, 440, 1080, 110, 60, 84, { col: '#4a4952' });
    // 左下的小路（脚印）
    K.poly(g, [-20, 1100, -20, 950, 120, 920, 260, 900, 380, 910, 330, 960, 220, 1020, 140, 1100]); fillP(g, K.rgba(SN.sh, 0.5));
    if (q.model >= 1) {
      g.beginPath();
      for (i = 0; i < K.byModel(q, 0, 10, 16); i++) { var t = i / 16, fx = lerp(40, 330, t) + (i % 2 ? 14 : -14), fy = lerp(1060, 910, t), fr = lerp(18, 9, t); g.moveTo(fx + fr, fy); ellArc(g, fx, fy, fr, fr * 0.4, 0, 0, TAU); }
      fillP(g, K.rgba(SN.shd, 0.45));
    }
    if (q.light >= 2) sparkle(g, q, 0, 760, W, 320, 220, 77);
    finish(g, q, { vig: 0.32 });
  }

  DM.HDBG.def('lighthouse', {
    outdoor: true,
    draw: function (g, q) { drawLighthouse(g, q); },
    lights: [],
    key: { x: -0.35, color: '#e6eaf2', amb: '#5a6478', rim: 0.35 }
  });

  /* =================================================================
   * 瞭望廊 lighthouse_top：中央的灯笼（大透镜），左边望海，右边是雾；栏杆、铁格栅的廊板
   * ================================================================= */
  function fresnel(g, q, cx, cy, rw, rh, lit) {
    var i, n = K.byModel(q, 5, 9, 14);
    // 透镜：上中下三段（中间的折射带 + 上下的棱镜环），玻璃的蜂巢光
    K.rr(g, cx - rw, cy - rh, rw * 2, rh * 2, rw * 0.3);
    fillP(g, K.lin(g, cx - rw, 0, cx + rw, 0, lit ? ['#c8a868', '#fff0c8', '#ffe8a8', '#b89058'] : ['#6a7888', '#c8d4e0', '#a8b8c8', '#5a6878']));
    g.save(); K.rr(g, cx - rw, cy - rh, rw * 2, rh * 2, rw * 0.3); g.clip();
    g.beginPath();
    for (i = 1; i < n; i++) { var y = cy - rh + rh * 2 * i / n; if (Math.abs(y - cy) < rh * 0.18) continue; g.moveTo(cx - rw, y); g.quadraticCurveTo(cx, y + (y - cy) * 0.15, cx + rw, y); }
    strokeP(g, lit ? 'rgba(140,100,40,0.5)' : 'rgba(40,50,70,0.5)', Math.max(1.5, rh * 0.012));
    g.beginPath();
    for (i = 1; i < K.byModel(q, 3, 5, 7); i++) { var x = cx - rw + rw * 2 * i / K.byModel(q, 3, 5, 7); g.moveTo(x, cy - rh); g.lineTo(x, cy + rh); }
    strokeP(g, 'rgba(60,50,40,0.5)', Math.max(2, rw * 0.02));
    // 中央的牛眼（圆形透镜）
    K.ellipse(g, cx, cy, rw * 0.32, rh * 0.18); fillP(g, lit ? '#fffbe8' : '#d8e2ee');
    for (i = 1; i <= 3; i++) { K.ellipse(g, cx, cy, rw * 0.32 * (1 + i * 0.35), rh * 0.18 * (1 + i * 0.35)); strokeP(g, lit ? 'rgba(200,150,60,0.5)' : 'rgba(90,110,140,0.45)', 2); }
    if (q.light >= 1) { K.poly(g, [cx - rw * 0.6, cy - rh, cx - rw * 0.35, cy - rh, cx - rw * 0.8, cy + rh, cx - rw * 1.05, cy + rh]); fillP(g, 'rgba(255,255,255,0.18)'); }
    g.restore();
    if (lit && q.light >= 1) K.glow(g, cx, cy, rw * 2.2, '#ffe6b0', 0.45);
  }

  function drawLighthouseTop(g, q) {
    var i, HY = 420;
    sky(g, q, { x: 0, y: 0, w: W, h: HY + 20, seed: 95, gx: 0.2, gy: 0.5, gw: 0.25 });
    // 海（左）与雾（右）
    sea(g, q, 0, HY, W, 400, { far: '#a6aebb', col: '#66748a', near: '#485468', foam: 0.5, seed: 53 });
    // 左远：半岛的海岸线（雾笛的方向，雪白的陆地）
    var coast = ridge(-20, 640, 20, function (t) { return HY + 2 + t * t * 26; }, 8, 7, 0.01);
    if (q.model >= 1) { g.save(); rectP(g, 0, 0, 700, HY + 20); g.clip(); forestBand(g, q, { x0: 0, x1: 420, base: function (t) { return HY + 10 + t * t * 18; }, h: 16, color: '#8a92a0', seed: 3, step: 8 }); g.restore(); }
    K.poly(g, coast.concat([640, HY + 34, -20, HY + 44])); fillP(g, K.lin(g, 0, HY, 0, HY + 44, ['#c4c9d3', '#a2aab8']));
    g.beginPath(); smoothPath(g, [-20, HY + 44, 300, HY + 40, 640, HY + 34], false, true); strokeP(g, 'rgba(236,240,246,0.6)', 2);
    // 浓雾：右侧大片的雾团，从海面滚来
    var rf = RNG(61), nb = K.byModel(q, 10, 22, 36);
    for (i = 0; i < nb; i++) { var fx = lerp(1150, 2000, rf()), fy = lerp(140, 700, rf()), fr = rf.range(120, 300) * (0.6 + (fx - 1150) / 1700); K.blob(g, fx, fy, fr, i % 3 ? '#e2e6ec' : '#cfd4dc', 0.38); }
    g.fillStyle = K.lin(g, 1100, 0, 1920, 0, [[0, 'rgba(220,224,232,0)'], [0.4, 'rgba(220,224,232,0.55)'], [1, 'rgba(226,230,236,0.92)']]); g.fillRect(1100, 0, 820, 820);
    haze(g, 0, HY - 60, W, 120, SN.haze, 0, 0.3);
    // 远处的护航线浮标/渔船灯（左海面上一点红）
    // 栏杆：两侧近、中间远（绕到灯笼后面）
    function railY(x) { var t = (x - 960) / 960; return 640 - 70 * (1 - t * t); }
    function railB(x) { var t = (x - 960) / 960; return 800 - 120 * (1 - t * t); }
    var np = K.byModel(q, 14, 26, 38);
    g.beginPath();
    for (i = 0; i <= np; i++) { var px = i / np * W; g.moveTo(px, railB(px)); g.lineTo(px, railY(px)); }
    strokeP(g, '#2a2e36', 5);
    for (var k = 0; k < 3; k++) {
      g.beginPath(); for (var xx = 0; xx <= W; xx += 40) { var yy = lerp(railY(xx), railB(xx), k * 0.42); if (xx) g.lineTo(xx, yy); else g.moveTo(xx, yy); }
      strokeP(g, '#2a2e36', k ? 5 : 12);
    }
    if (q.light >= 1) { g.beginPath(); for (xx = 0; xx <= W; xx += 40) { if (xx) g.lineTo(xx, railY(xx) - 5); else g.moveTo(xx, railY(xx) - 5); } strokeP(g, 'rgba(240,244,250,0.6)', 3); }
    // 扶手上的雪
    var cap = []; for (xx = 0; xx <= W; xx += 60) cap.push(xx, railY(xx) - 4);
    snowCap(g, q, cap, 8, { seed: 9, over: 0, drip: true });
    // 灯笼（中央）：基座（铁）、玻璃罩（斜向的格子）、圆顶
    var cx = 960, gT = 150, gB = 580, gw = 236;
    // 基座墙（下段，深色的铁板与小门）
    K.poly(g, [cx - gw - 24, gB, cx + gw + 24, gB, cx + gw + 30, 820, cx - gw - 30, 820]); paint(g, q, K.lin(g, cx - gw, 0, cx + gw, 0, ['#5a606a', '#7a808a', '#4a505a', '#30343c']), 'metal', 0.4, 64);
    if (q.model >= 1) { g.beginPath(); for (i = -3; i <= 3; i++) { g.moveTo(cx + i * gw / 3.5, gB + 4); g.lineTo(cx + i * gw / 3.4, 820); } strokeP(g, 'rgba(20,22,28,0.45)', 2); }
    rectP(g, cx - 56, 640, 112, 180); paint(g, q, '#3a4048', 'metal', 0.4, 64); rectP(g, cx - 56, 640, 112, 180); strokeP(g, '#22262c', 4);
    K.ellipse(g, cx + 36, 730, 6, 6); fillP(g, '#b09050');
    rectP(g, cx - gw - 30, gB - 14, gw * 2 + 60, 18); fillP(g, '#2a2e36');
    // 玻璃罩
    var glass = K.lin(g, cx - gw, 0, cx + gw, 0, ['#7a8aa0', '#b8c6d6', '#e0e8f0', '#9aaabc', '#5a6a80']);
    rectP(g, cx - gw, gT, gw * 2, gB - gT - 14); fillP(g, glass);
    fresnel(g, q, cx, (gT + gB) / 2 - 6, gw * 0.56, (gB - gT) * 0.4, false);
    // 玻璃的反光（映着天空），斜向的格子（螺旋窗框）
    g.save(); rectP(g, cx - gw, gT, gw * 2, gB - gT - 14); g.clip();
    if (q.light >= 1) { K.poly(g, [cx - gw, gT, cx - gw * 0.55, gT, cx - gw * 0.85, gB, cx - gw * 1.3, gB]); fillP(g, 'rgba(240,244,250,0.3)'); K.poly(g, [cx + gw * 0.3, gT, cx + gw * 0.45, gT, cx + gw * 0.2, gB, cx + gw * 0.05, gB]); fillP(g, 'rgba(240,244,250,0.18)'); }
    g.beginPath();
    for (i = -6; i <= 6; i++) { var x0 = cx + i * gw / 3; g.moveTo(x0, gT); g.lineTo(x0 + 160, gB); g.moveTo(x0, gT); g.lineTo(x0 - 160, gB); }
    strokeP(g, '#2a2e36', 5);
    if (q.light >= 1) { g.beginPath(); for (i = -6; i <= 6; i++) { var x1 = cx + i * gw / 3 - 2; g.moveTo(x1, gT); g.lineTo(x1 + 160, gB); } strokeP(g, 'rgba(255,255,255,0.25)', 1.5); }
    g.restore();
    if (q.light >= 1) shadeLin(g, cx - gw, 0, cx + gw, 0, ['rgba(0,0,0,0)', 'rgba(0,0,0,0)', 'rgba(20,24,40,0.3)']);
    rectP(g, cx - gw, gT, gw * 2, gB - gT - 14); strokeP(g, '#2a2e36', 6);
    // 圆顶
    g.beginPath(); g.moveTo(cx - gw - 20, gT + 4); g.quadraticCurveTo(cx - gw * 0.7, gT - 70, cx, gT - 76); g.quadraticCurveTo(cx + gw * 0.7, gT - 70, cx + gw + 20, gT + 4); g.closePath();
    fillP(g, K.lin(g, cx - gw, 0, cx + gw, 0, ['#9a4038', '#7a2e2a', '#4a1c1a']));
    snowCap(g, q, [cx - gw - 14, gT - 4, cx - gw * 0.6, gT - 56, cx - gw * 0.1, gT - 72], 10, { seed: 4 });
    rectP(g, cx - 5, gT - 116, 10, 42); fillP(g, '#2a2a2e'); K.ellipse(g, cx, gT - 118, 14, 14); fillP(g, '#3a3a40');
    icicles(g, q, cx - gw - 16, cx + gw + 16, gT + 6, 26, 73, 1);
    // 廊板（铁格栅），往外略低
    var floor = [0, 820, W, 820, W, H, 0, H];
    K.poly(g, floor); paint(g, q, K.lin(g, 0, 820, 0, H, ['#4a4e58', '#3a3e46']), 'metal', 0.4, 64);
    if (q.model >= 1) {
      g.beginPath();
      for (i = -40; i <= 40; i++) { var bx = cx + i * 40; g.moveTo(cx + i * 22, 820); g.lineTo(bx + (bx - cx) * 0.6, H); }
      for (i = 0; i < 10; i++) { var gy = 820 + Math.pow(i / 10, 1.4) * 260; g.moveTo(0, gy); g.lineTo(W, gy); }
      strokeP(g, 'rgba(16,18,24,0.6)', 3);
    }
    // 格栅上的雪（被风吹到边上）
    driftLine(g, q, -20, 846, 760, 836, 22, 11, { shadow: false });
    driftLine(g, q, 1180, 836, 1940, 846, 20, 12, { shadow: false });
    if (q.light >= 1) { K.contact(g, cx, 826, gw + 60, 24, 0.4); K.ao(g, 0, 820, W, 260, 60, 0.3, 'b'); }
    finish(g, q, { vig: 0.3 });
  }

  DM.HDBG.def('lighthouse_top', {
    outdoor: true,
    draw: function (g, q) { drawLighthouseTop(g, q); },
    lights: [],
    key: { x: -0.4, color: '#e6eaf2', amb: '#5a6478', rim: 0.35 }
  });

  /* =================================================================
   * 鸣岬·落石棚：沿铁轨看进混凝土棚洞，前段塌落（巨石与雪埋住轨道）；左边线路标识牌，右边悬崖
   * ================================================================= */
  function drawRockShed(g, q) {
    var i, VX = 1000, VY = 560;
    sky(g, q, { x: 0, y: 0, w: W, h: 620, seed: 101, gx: 0.15, gy: 0.5, gw: 0.2 });
    sea(g, q, 0, 560, 700, 200, { far: '#9aa2b0', col: '#5a687a', near: '#45525f', foam: 0.5, seed: 61 });
    // 左边的海边雪坡
    snowField(g, q, 0, 630, W, 450, { yh: 560, seed: 41, fog: 60, amp: 0.7 });
    g.save(); K.poly(g, [-20, 560, 700, 560, 700, 700, 560, 700, 420, 650, 200, 640, -20, 660]); g.clip(); sea(g, q, 0, 560, 700, 200, { far: '#9aa2b0', col: '#5a687a', near: '#45525f', foam: 0.5, seed: 61 }); g.restore();
    // 右：悬崖（高耸，覆盖到画面顶部）
    cliff(g, q, [1480, 1100, 1500, 880, 1460, 700, 1520, 520, 1500, 300, 1560, 120, 1540, -20, 1940, -20, 1940, 1100], { seed: 33, col: '#45434b', dip: 0.25 });
    // 棚洞后方：山体（棚顶上方的斜坡与雪）
    K.poly(g, [500, 300, 760, 210, 1100, 150, 1520, 120, 1500, 300, 1460, 360, 500, 360]); paint(g, q, K.lin(g, 0, 120, 0, 360, ['#d8dce6', '#b8bfcc']), 'noise', 0.3, 128);
    if (q.model >= 1) { var rr = RNG(5); for (i = 0; i < K.byModel(q, 0, 8, 14); i++) rock(g, q, lerp(560, 1440, rr()), lerp(220, 330, rr()), rr.range(30, 70), rr.range(20, 40), 200 + i, { col: '#5a5860' }); }
    // ---- 棚洞（混凝土） ----
    // 棚洞口的内部（黑暗，深处远远的一点灰光）
    var mouth = [560, 360, 1460, 360, 1460, 900, 560, 900];
    K.poly(g, mouth); fillP(g, K.rad(g, VX, VY, 20, 700, [[0, '#4a4e58'], [0.15, '#22242a'], [1, '#0e0f12']]));
    // 内部的柱列透视（左侧开口一侧的柱子逐渐变小）
    if (q.model >= 1) {
      g.beginPath();
      for (i = 1; i < 9; i++) { var t = 1 - Math.pow(0.72, i), x = lerp(580, VX - 60, t), yt = lerp(380, VY - 40, t), yb = lerp(900, VY + 40, t); g.moveTo(x, yt); g.lineTo(x, yb); }
      strokeP(g, 'rgba(120,124,136,0.35)', 10);
      g.beginPath();
      for (i = 1; i < 9; i++) { var t2 = 1 - Math.pow(0.72, i), y2 = lerp(380, VY - 40, t2), xl = lerp(560, VX - 60, t2), xr = lerp(1460, VX + 70, t2); g.moveTo(xl, y2); g.lineTo(xr, y2); }
      strokeP(g, 'rgba(80,84,96,0.35)', 6);
    }
    // 远处的轨道（洞内，渐暗）
    track(g, q, [VX, VY + 60, 1000, 900], function (t) { return lerp(8, 60, t); }, { sq: 0.4, snow: 0.2, bed: 1.6, tieK: 1.0, step: 10, perp: [1, 0], bedCol: '#2a2a2c', shine: 'rgba(140,146,160,0.5)' });
    // 前沿：顶板（厚混凝土梁）——左半边断裂，斜着垂下
    K.poly(g, [520, 300, 1500, 300, 1500, 372, 520, 372]); paint(g, q, K.lin(g, 0, 300, 0, 372, ['#a8a8ac', '#7a7a80']), 'noise', 0.5, 96);
    snowCap(g, q, [520, 300, 1500, 300], 26, { seed: 7, over: 20, drip: true });
    // 右侧的挡土墙（混凝土墙贴着悬崖）
    K.poly(g, [1400, 372, 1500, 372, 1500, 940, 1400, 900]); paint(g, q, '#7a7a80', 'noise', 0.5, 96);
    K.poly(g, [1400, 372, 1500, 372, 1500, 940, 1400, 900]); fillP(g, 'rgba(20,20,40,0.25)');
    // 左侧的柱子（海侧），前两根：第一根折断
    rectP(g, 560, 372, 64, 500); paint(g, q, '#8a8a90', 'noise', 0.5, 96);
    rectP(g, 560, 372, 64, 500); shadeLin(g, 560, 0, 624, 0, ['rgba(255,255,255,0.1)', 'rgba(0,0,0,0.3)']);
    // 塌下来的一段顶板（斜插在轨道上）
    K.poly(g, [640, 372, 1160, 372, 1160, 420, 760, 860, 690, 846, 650, 800]); fillP(g, '#55555c');
    K.poly(g, [640, 372, 1160, 372, 690, 846, 600, 820, 610, 780, 580, 760]); paint(g, q, K.lin(g, 640, 372, 700, 840, ['#a4a4aa', '#7a7a80', '#5a5a60']), 'noise', 0.5, 96);
    if (q.model >= 1) {
      // 断面露出的钢筋
      g.beginPath(); for (i = 0; i < 7; i++) { var bx = 1160, by = 380 + i * 7; g.moveTo(bx, by); g.lineTo(bx + 18 + (i % 3) * 10, by - 8 + (i % 2) * 14); }
      for (i = 0; i < 6; i++) { var cx2 = 600 + i * 16, cy2 = 770 + i * 12; g.moveTo(cx2, cy2); g.lineTo(cx2 - 22, cy2 + 10 + (i % 2) * 12); }
      strokeP(g, '#5a3a2a', 3);
      // 裂缝
      g.beginPath(); g.moveTo(900, 380); g.lineTo(860, 460); g.lineTo(890, 520); g.lineTo(820, 600); g.moveTo(1060, 380); g.lineTo(1000, 440); g.lineTo(1010, 470); strokeP(g, 'rgba(20,20,26,0.6)', 3);
    }
    snowCap(g, q, [640, 372, 1160, 372], 14, { seed: 19, over: 6 });
    snowCap(g, q, [580, 760, 640, 380], 8, { seed: 18, over: 2 });
    // 巨石与雪堆：埋住轨道
    var pile = [520, 940, 600, 820, 700, 760, 820, 700, 960, 690, 1100, 720, 1240, 760, 1360, 800, 1460, 860, 1520, 940];
    K.poly(g, pile); fillP(g, SN.base);
    rock(g, q, 760, 860, 170, 130, 301, { col: '#4c4a52', snow: 0.2 });
    rock(g, q, 1280, 880, 150, 110, 302, { col: '#46444c', snow: 0.22 });
    rock(g, q, 1040, 820, 120, 90, 303, { col: '#504e56', snow: 0.25 });
    rock(g, q, 920, 920, 90, 60, 304, { col: '#48464e' });
    rock(g, q, 1150, 930, 70, 46, 305, { col: '#4c4a52' });
    rock(g, q, 640, 930, 60, 40, 306, { col: '#4a4850' });
    drift(g, q, 520, 1500, 950, 40, 307, { shadow: true });
    // 前景的轨道（从巨石堆下伸出来），积雪
    track(g, q, [1000, 930, 1000, 1100], function (t) { return lerp(150, 230, t); }, { sq: 1, snow: 0.7, bed: 0, tieK: 0.7, tieT: 1.3, step: 12, perp: [1, 0], railW: 0.07 });
    drift(g, q, 760, 900, 1090, 26, 309, { shadow: false }); drift(g, q, 1100, 1250, 1096, 20, 310, { shadow: false });
    // 左：线路标识牌（白底黑字的公里牌）
    var sx = 200;
    rectP(g, sx - 6, 470, 12, 380); fillP(g, '#3a3a3e');
    K.panel(g, q, sx - 70, 404, 140, 150, { fill: '#eeeee8', light: ['rgba(255,255,255,0.1)', 'rgba(0,0,0,0.2)'], stroke: '#2a2a2a', lw: 3 });
    sign(g, '雾笛线', sx, 432, 22, '#222', { weight: 'bold' });
    sign(g, '鸣岬', sx, 476, 34, '#222', { weight: 'bold' });
    sign(g, '33K 600M', sx, 522, 20, '#222');
    snowCap(g, q, [sx - 72, 404, sx + 72, 404], 10, { seed: 4, over: 6 });
    drift(g, q, sx - 60, sx + 60, 852, 24, 9, { shadow: false });
    // 前景左下：海边的岩石
    rock(g, q, 260, 1060, 260, 100, 311, { col: '#44434a' });
    if (q.light >= 2) sparkle(g, q, 500, 700, 1000, 380, 140, 45);
    haze(g, 0, 0, W, 600, SN.haze, 0.05, 0.12);
    finish(g, q, { vig: 0.34 });
  }

  DM.HDBG.def('rock_shed', {
    outdoor: true,
    draw: function (g, q) { drawRockShed(g, q); },
    lights: [],
    key: { x: -0.3, color: '#e2e6ee', amb: '#525c70', rim: 0.3 }
  });

  /* =================================================================
   * 夜行列车「雾笛号」train_ext：雪中的线路，左边是斜对镜头的柴油机车（中央驾驶室、前后长机罩），
   * 后面拖着蓝色卧铺车厢向右远去，车窗亮着暖光。常态光照（阴沉的雪天），夜由滤镜处理。
   * ================================================================= */
  // 车厢侧面的透视：u∈[0,1] 沿车列方向，返回屏幕 x 与上下边
  var TR = { x0: 720, x1: 1960, top0: 404, top1: 470, bot0: 756, bot1: 700, k: 0.9 };
  function trX(u) { return TR.x0 + (TR.x1 - TR.x0) * u * (1 + TR.k) / (1 + TR.k * u); }
  function trY(y0, y1, x) { return lerp(y0, y1, (x - TR.x0) / (TR.x1 - TR.x0)); }
  function trYv(x, v) { return lerp(trY(TR.top0, TR.top1, x), trY(TR.bot0, TR.bot1, x), v); } // v: 0=车顶 1=车底

  function trCars(g, q) {
    var i, j, cars = [[0, 0.3], [0.31, 0.6], [0.61, 0.88], [0.89, 1.2]];
    for (i = 0; i < cars.length; i++) {
      var a = trX(cars[i][0]), b = trX(cars[i][1]);
      // 车体
      K.poly(g, [a, trYv(a, 0.06), b, trYv(b, 0.06), b, trYv(b, 0.86), a, trYv(a, 0.86)]);
      paint(g, q, K.lin(g, 0, trYv(a, 0), 0, trYv(a, 0.86), ['#3a4a8a', '#24326e', '#1a2452']), 'metal', 0.3, 64);
      // 奶油色的细线（两条）
      g.beginPath(); g.moveTo(a, trYv(a, 0.62)); g.lineTo(b, trYv(b, 0.62)); g.moveTo(a, trYv(a, 0.68)); g.lineTo(b, trYv(b, 0.68));
      strokeP(g, '#e8e0c8', Math.max(1.5, 4 * (1 - cars[i][0] * 0.4)));
      // 车顶（圆弧，积雪）
      K.poly(g, [a, trYv(a, 0.06), a + 8, trYv(a, 0) - 4, b + 6, trYv(b, 0) - 4, b, trYv(b, 0.06)]); fillP(g, '#4a5068');
      snowCap(g, q, [a, trYv(a, 0.03), b, trYv(b, 0.03)], 10 * (1 - cars[i][0] * 0.4), { seed: 70 + i, over: 2 });
      // 车窗（一排，亮着暖光，有的拉着帘子）
      var nw = K.byModel(q, 6, 9, 11), rw = RNG(80 + i);
      for (j = 0; j < nw; j++) {
        var u0 = lerp(cars[i][0], cars[i][1], (j + 0.25) / nw), u1 = lerp(cars[i][0], cars[i][1], (j + 0.8) / nw), wa = trX(u0), wb = trX(u1);
        if (wb > W + 20) break;
        var lit = rw() < 0.82, cur = rw() < 0.4;
        K.poly(g, [wa, trYv(wa, 0.2), wb, trYv(wb, 0.2), wb, trYv(wb, 0.48), wa, trYv(wa, 0.48)]);
        fillP(g, lit ? (cur ? '#e8a868' : K.lin(g, 0, trYv(wa, 0.2), 0, trYv(wa, 0.48), ['#ffe0a8', '#f0b070'])) : '#2a3040');
        if (lit && q.light >= 1) K.glow(g, (wa + wb) / 2, trYv(wa, 0.34), (wb - wa) * 1.2, '#ffc070', 0.22);
        if (cur && lit && q.model >= 1) { g.beginPath(); for (var c = 1; c < 5; c++) { var cx = lerp(wa, wb, c / 5); g.moveTo(cx, trYv(cx, 0.2)); g.lineTo(cx, trYv(cx, 0.48)); } strokeP(g, 'rgba(160,90,40,0.4)', 1.5); }
        // 窗下沿的雪
        if (q.model >= 1) { g.beginPath(); g.moveTo(wa, trYv(wa, 0.48)); g.lineTo(wb, trYv(wb, 0.48)); strokeP(g, 'rgba(240,244,252,0.8)', 3 * (1 - u0 * 0.4)); }
      }
      // 车门（车厢的一端）
      var da = trX(cars[i][1] - 0.035), db = trX(cars[i][1] - 0.012);
      K.poly(g, [da, trYv(da, 0.14), db, trYv(db, 0.14), db, trYv(db, 0.84), da, trYv(da, 0.84)]); fillP(g, '#1c2650');
      K.poly(g, [da + 2, trYv(da, 0.22), db - 2, trYv(db, 0.22), db - 2, trYv(db, 0.4), da + 2, trYv(da, 0.4)]); fillP(g, i === 0 ? '#ffd8a0' : '#3a4560');
      // 车下：转向架与车底设备
      var ub = trYv(a, 0.86), ue = trYv(b, 0.86), hb = (trYv(a, 1) - trYv(a, 0.86));
      K.poly(g, [a + 10, ub, b - 6, ue, b - 6, ue + hb * 0.9, a + 10, ub + hb * 0.9]); fillP(g, '#16181e');
      var bg = [0.1, 0.85];
      for (j = 0; j < 2; j++) {
        var bu = lerp(cars[i][0], cars[i][1], bg[j]), bx = trX(bu), bw = (trX(bu + 0.05) - bx), by = trYv(bx, 0.9);
        rectP(g, bx - bw * 0.6, by, bw * 1.2, hb * 0.9); fillP(g, '#22242a');
        K.ellipse(g, bx - bw * 0.3, by + hb * 0.7, bw * 0.22, hb * 0.3); fillP(g, '#0e0f12');
        K.ellipse(g, bx + bw * 0.3, by + hb * 0.7, bw * 0.22, hb * 0.3); fillP(g, '#0e0f12');
      }
      // 车厢连接处的风挡
      if (i < cars.length - 1) { var ga = trX(cars[i][1]), gb2 = trX(cars[i + 1][0]); K.poly(g, [ga, trYv(ga, 0.12), gb2, trYv(gb2, 0.12), gb2, trYv(gb2, 0.86), ga, trYv(ga, 0.86)]); fillP(g, '#101218'); }
    }
    // 侧面的反光（天光）
    if (q.light >= 1) { K.poly(g, [TR.x0, trYv(TR.x0, 0.06), W, trYv(W, 0.06), W, trYv(W, 0.16), TR.x0, trYv(TR.x0, 0.16)]); fillP(g, 'rgba(220,230,255,0.12)'); }
    // 车侧的铭牌（白底，「寝台」字样）
    if (q.model >= 1) { var nx = trX(0.13); K.panel(g, q, nx, trYv(nx, 0.52), 70, 22, { fill: '#e8e4d8', light: false }); sign(g, '雾笛号', nx + 35, trYv(nx, 0.52) + 11, 14, '#1a2452', { weight: 'bold' }); }
  }

  // 柴油机车（斜对镜头）：前机罩的端面、中央的驾驶室、车身侧面
  function trLoco(g, q) {
    var i;
    var red = '#b4432a', redD = '#7a2a1a', grey = '#d8d4cc';
    // 车身侧面（从前端面右边缘向右远去，到 x=720）
    // 前机罩侧面
    K.poly(g, [508, 548, 720, 568, 720, 760, 508, 770]); paint(g, q, K.lin(g, 0, 548, 0, 770, [K.shade(red, -0.1), redD]), 'metal', 0.3, 64);
    g.beginPath(); g.moveTo(508, 690); g.lineTo(720, 690); strokeP(g, grey, 6);
    if (q.model >= 1) { // 机罩侧面的百叶窗
      g.beginPath(); for (i = 0; i < 8; i++) { var lx = 530 + i * 22; g.moveTo(lx, 580); g.lineTo(lx, 660); } strokeP(g, 'rgba(40,10,6,0.5)', 3);
    }
    // 驾驶室侧面（比机罩高、全宽）
    K.poly(g, [560, 392, 700, 412, 700, 570, 560, 556]); paint(g, q, K.lin(g, 0, 392, 0, 570, [K.shade(red, -0.05), redD]), 'metal', 0.3, 64);
    K.poly(g, [576, 420, 640, 428, 640, 488, 576, 480]); fillP(g, '#ffd8a0');
    if (q.light >= 1) K.glow(g, 608, 454, 60, '#ffc070', 0.2);
    // 驾驶室前面（端面，比机罩宽）
    K.poly(g, [236, 388, 560, 392, 560, 556, 236, 556]); paint(g, q, K.lin(g, 236, 0, 560, 0, [K.shade(red, 0.15), red, K.shade(red, -0.05)]), 'metal', 0.3, 64);
    // 前窗（两扇）
    K.poly(g, [262, 410, 390, 410, 386, 478, 266, 478]); fillP(g, K.lin(g, 0, 410, 0, 478, ['#4a5468', '#2a3040']));
    K.poly(g, [406, 410, 534, 410, 530, 478, 410, 478]); fillP(g, K.lin(g, 0, 410, 0, 478, ['#4a5468', '#2a3040']));
    if (q.light >= 1) { K.poly(g, [270, 412, 300, 412, 280, 476, 268, 476]); fillP(g, 'rgba(255,255,255,0.18)'); }
    // 雨刷
    g.beginPath(); g.moveTo(330, 476); g.lineTo(300, 430); g.moveTo(474, 476); g.lineTo(444, 430); strokeP(g, '#1a1a1a', 3);
    // 驾驶室顶（积雪）与屋顶的喇叭
    K.poly(g, [228, 392, 250, 372, 560, 372, 700, 394, 700, 412, 560, 392]); fillP(g, '#5a5a60');
    snowCap(g, q, [228, 388, 250, 370, 560, 370, 700, 392], 14, { seed: 31, over: 6, drip: true });
    rectP(g, 470, 344, 40, 16); fillP(g, '#2a2a2c');
    // 前机罩的端面（窄，在驾驶室前面）
    var fx0 = 292, fx1 = 508, ft = 540, fb = 770;
    K.poly(g, [fx0, ft, fx1, ft + 8, fx1, fb, fx0, fb]); paint(g, q, K.lin(g, fx0, 0, fx1, 0, [K.shade(red, 0.2), red, K.shade(red, -0.1)]), 'metal', 0.3, 64);
    // 灰色的带（端面下部）与号牌
    rectP(g, fx0, 690, fx1 - fx0, 30); fillP(g, grey);
    if (q.model >= 1) { K.panel(g, q, 350, 724, 100, 26, { fill: '#d8d4c8', light: false, stroke: '#222', lw: 2 }); sign(g, 'DD 1037', 400, 737, 15, '#222', { weight: 'bold', font: 'sans-serif' }); }
    // 机罩顶的雪
    K.poly(g, [fx0 - 6, ft + 2, fx0 + 10, ft - 14, fx1 + 8, ft - 8, 720, 552, 720, 568, fx1, ft + 8]); fillP(g, SN.base);
    snowCap(g, q, [fx0 - 6, ft - 2, fx0 + 10, ft - 16, fx1 + 8, ft - 8, 720, 552], 12, { seed: 33, over: 4 });
    // 前照灯（端面上部中央）与两侧的尾灯/标志灯
    K.rr(g, 372, 572, 56, 56, 10); fillP(g, '#2a2a2c');
    K.ellipse(g, 400, 600, 22, 22); fillP(g, '#fffbe8');
    K.ellipse(g, 400, 600, 12, 12); fillP(g, '#ffffff');
    if (q.light >= 1) { K.glow(g, 400, 600, 240, '#fff2d0', 0.55); K.glow(g, 400, 600, 70, '#ffffff', 0.6); }
    if (q.light >= 2) K.shaft(g, [400, 590, 400, 612, -40, 900, -40, 360], '#fff4d8', 0.1, 400, 600, 0, 600);
    K.ellipse(g, 318, 656, 12, 12); fillP(g, '#3a1a14'); K.ellipse(g, 482, 656, 12, 12); fillP(g, '#3a1a14');
    // 扶手（白）
    g.beginPath(); g.moveTo(300, 560); g.lineTo(300, 690); g.moveTo(500, 566); g.lineTo(500, 690); strokeP(g, '#e8e4dc', 4);
    // 端梁、排障器（铲雪器，压着雪）、车钩
    K.poly(g, [220, 770, 580, 770, 600, 790, 200, 790]); fillP(g, '#1e1e22');
    K.poly(g, [230, 790, 570, 790, 520, 820, 280, 820]); fillP(g, '#2a2a2e');
    K.poly(g, [240, 800, 560, 800, 520, 826, 280, 826]); fillP(g, K.rgba(SN.base, 0.85));
    rectP(g, 380, 760, 40, 26); fillP(g, '#3a3a3e');
    // 车侧走行部
    K.poly(g, [520, 770, 720, 760, 720, 800, 520, 810]); fillP(g, '#16181e');
    for (i = 0; i < 3; i++) { K.ellipse(g, 560 + i * 54, 796, 20, 16); fillP(g, '#0e0f12'); }
    // 侧面上的雪痕（暴风雪的吹痕）
    if (q.model >= 1) {
      var rs = RNG(41); g.beginPath();
      for (i = 0; i < K.byModel(q, 0, 30, 60); i++) { var sx = rs.range(240, 700), sy = rs.range(400, 760); g.moveTo(sx, sy); g.lineTo(sx + rs.range(8, 26), sy + rs.range(1, 4)); }
      strokeP(g, 'rgba(236,240,248,0.5)', 2);
    }
  }

  function drawTrainExt(g, q) {
    var i;
    sky(g, q, { x: 0, y: 0, w: W, h: 620, seed: 111, top: '#4a5062', hor: '#a8aebc', dark: '#3e4454', mid: '#6a7080', lit: '#c8ccd6', gx: 0.7, gy: 0.6, gw: 0.2, dens: 0.08 });
    // 远处的针叶林（被风雪遮得发白）
    hills(g, q, { base: 560, h: 80, color: '#8a90a0', snow: '#a8aebb', seed: 61, amp: 14, freq: 0.006, waves: 1.0, bot: 640 });
    forestBand(g, q, { x0: -20, x1: 1940, base: function (t) { return 600 - t * 20; }, h: 70, color: '#6a7282', seed: 13, step: 14 });
    haze(g, 0, 380, W, 260, '#b4bac6', 0.05, 0.55);
    // 雪地
    snowField(g, q, 0, 600, W, 480, { yh: 560, seed: 71, fog: 140, amp: 0.7 });
    // 列车所在的轨道（被雪埋得只剩轨顶）
    track(g, q, [-240, 1130, -20, 990, 200, 850, 400, 802, 720, 776, 1300, 740, 1960, 704], function (t) { return lerp(80, 12, Math.sqrt(t)); }, { sq: 0.5, snow: 0.85, bed: 1.4, tieK: 1.0, step: 12, railW: 0.08 });
    // 车厢（从后往前画）、机车
    if (q.light >= 1) blueContact(g, 1300, 760, 760, 26, 0.45);
    trCars(g, q);
    trLoco(g, q);
    // 线路边的电线杆与雪中的标志
    var poles = [[1500, 780, 300], [1760, 760, 240]];
    for (i = 0; i < poles.length; i++) { var p = poles[i]; rectP(g, p[0] - 5, p[1] - p[2], 10, p[2]); fillP(g, '#3a3634'); rectP(g, p[0] - 30, p[1] - p[2] + 14, 60, 6); fillP(g, '#3a3634'); }
    g.beginPath(); g.moveTo(1400, 500); g.quadraticCurveTo(1630, 520, 1760, 534); g.quadraticCurveTo(1860, 540, 1960, 530); strokeP(g, 'rgba(30,30,34,0.6)', 1.5);
    // 前景：吹积的雪
    driftLine(g, q, -40, 1000, 900, 940, 50, 21, { shadow: false });
    driftLine(g, q, 1000, 920, 1960, 900, 40, 22, { shadow: false });
    // 风雪：横飞的雪线 + 近处的大雪片
    if (q.model >= 1) flakes(g, q, 260, 9, 0, 0, W, H, 0.5, 9);
    flakes(g, q, 90, 10, 0, 0, W, H, 0.8);
    haze(g, 0, 0, W, 500, '#c0c6d2', 0.12, 0);
    finish(g, q, { vig: 0.38 });
  }

  DM.HDBG.def('train_ext', {
    outdoor: true,
    draw: function (g, q) { drawTrainExt(g, q); },
    lights: [
      { x: 400, y: 600, r: 260, color: '#fff2d0', i: 0.6, flicker: 0.02, kind: 'lamp' },
      { x: 608, y: 454, r: 70, color: '#ffc070', i: 0.3, flicker: 0, kind: 'window' },
      { x: 1100, y: 560, r: 420, color: '#ffc070', i: 0.18, flicker: 0.03, kind: 'glow' },
      { x: 1600, y: 560, r: 300, color: '#ffc070', i: 0.12, flicker: 0.03, kind: 'glow' }
    ],
    key: { x: 0.2, color: '#d8deec', amb: '#4a5470', rim: 0.4 }
  });

  /* =================================================================
   * 标题 title：雪夜的终点站。左边停着夜行列车（车窗亮着），右边是月台雨棚与灯，
   * 轨道尽头的车挡在前景中央；路灯顶上停着一只猫头鹰的剪影。画面中央上部留给标题字。
   * ================================================================= */
  function drawTitle(g, q) {
    var i, VX = 960, VY = 600;
    nightSky(g, q, { h: 700, top: '#070a18', hor: '#24304e', cloud: '#2a3352', cloudLit: '#4a587a', mx: 0.5, my: 0.15, cover: 0.55, stars: 0, seed: 21 });
    // 远处的山影与林
    hills(g, q, { base: 600, h: 70, color: '#141a2c', snow: '#2a3450', seed: 71, amp: 16, freq: 0.005, waves: 1.1, bot: 660 });
    forestBand(g, q, { x0: -20, x1: 1940, base: 616, h: 46, color: '#0e1322', seed: 15, step: 12 });
    // 地面（雪，夜）
    snowField(g, q, 0, 600, W, 480, { yh: 580, seed: 91, fog: 80, amp: 0.6, hi: '#8a96b8', base: '#6a7698', sh: '#4a5476', shd: '#343c5a', haze: '#3a4462' });
    // 轨道：两条，汇向消失点；右边那条在前景以车挡结束
    track(g, q, [VX - 30, VY + 6, 520, 1100], function (t) { return lerp(4, 120, t); }, { sq: 0.12, snow: 0.5, bed: 1.6, tieK: 0.7, step: 12, perp: [1, 0], bedCol: '#2a2e3c', shine: 'rgba(190,200,230,0.7)', railCol: '#1a1c24' });
    track(g, q, [VX + 10, VY + 6, 1040, 900], function (t) { return lerp(4, 82, t); }, { sq: 0.12, snow: 0.5, bed: 1.6, tieK: 0.7, step: 12, perp: [1, 0], bedCol: '#2a2e3c', shine: 'rgba(190,200,230,0.7)', railCol: '#1a1c24' });
    // 右：月台（高出地面）与雨棚
    K.poly(g, [VX + 60, VY, 1960, 860, 1960, 900, VX + 60, VY + 6]); fillP(g, '#2a2e3e');
    K.poly(g, [VX + 60, VY, 1960, 860, 1960, 600, VX + 60, VY - 2]); fillP(g, K.lin(g, 0, VY, 0, 860, ['#4a5272', '#6a7494']));
    g.beginPath(); g.moveTo(VX + 60, VY); g.lineTo(1960, 860); strokeP(g, 'rgba(220,210,140,0.6)', 3);
    // 雨棚：屋檐线、柱子
    var cvx = function (x) { return VY - 60 - (x - VX) * 0.26; };
    K.poly(g, [VX + 50, cvx(VX + 50), 1960, cvx(1960), 1960, cvx(1960) - 70, VX + 50, cvx(VX + 50) - 4]); fillP(g, '#141826');
    snowCap(g, q, [VX + 50, cvx(VX + 50) - 4, 1960, cvx(1960) - 70], 14, { seed: 3, over: 4, hi: '#c8d2ec', col: '#8a96b8', sh: '#5a6488' });
    for (i = 0; i < 5; i++) { var t = Math.pow(i / 4, 1.6), px = lerp(1060, 1900, t), pb = VY + (px - VX) * 0.27, pw = lerp(6, 18, t); rectP(g, px - pw / 2, cvx(px), pw, pb - cvx(px)); fillP(g, '#1a1e2c'); }
    // 雨棚下的灯（暖光）与彩灯
    for (i = 0; i < 4; i++) {
      var t2 = Math.pow((i + 0.5) / 4, 1.5), lx = lerp(1040, 1820, t2), ly = cvx(lx) + 10, ls = lerp(0.4, 1.2, t2);
      rectP(g, lx - 20 * ls, ly, 40 * ls, 8 * ls); fillP(g, '#fff2d0');
      if (q.light >= 1) { K.glow(g, lx, ly + 4, 120 * ls, '#ffd8a0', 0.35); K.pool(g, lx, ly + 130 * ls, 120 * ls, 30 * ls, '#ffd8a0', 0.2); }
    }
    if (q.model >= 1) {
      var cols = ['#e04040', '#40c060', '#f0c040', '#4080f0'], nb = K.byModel(q, 0, 24, 40);
      for (i = 0; i < nb; i++) { var tb = i / nb, bx = lerp(1000, 1960, Math.pow(tb, 1.3)), by = cvx(bx) + 4 + Math.sin(tb * PI * 8) * 6 * tb; K.ellipse(g, bx, by, 3 + tb * 3, 4 + tb * 3); fillP(g, cols[i % 4]); if (q.light >= 2) K.glow(g, bx, by, 16 + tb * 14, cols[i % 4], 0.4); }
    }
    // 左：夜行列车（车尾朝向镜头的侧面，蓝色车体，车窗亮）
    var tx = function (x) { return [lerp(VY - 70, 260, (VX - 60 - x) / (VX - 60)), lerp(VY + 6, 980, (VX - 60 - x) / (VX - 60))]; };
    K.poly(g, [VX - 80, tx(VX - 80)[0], -20, tx(-20)[0], -20, tx(-20)[1], VX - 80, tx(VX - 80)[1]]); fillP(g, K.lin(g, 0, 260, 0, 980, ['#1a2448', '#141c3a', '#0c1024']));
    // 车顶的雪
    snowCap(g, q, [-20, tx(-20)[0], VX - 80, tx(VX - 80)[0]], 18, { seed: 12, over: 0, hi: '#c8d2ec', col: '#8a96b8', sh: '#5a6488' });
    // 车窗：从近（左）到远（右），亮着
    var nwin = K.byModel(q, 7, 10, 14);
    for (i = 0; i < nwin; i++) {
      var u0 = 1 - Math.pow(1 - i / nwin, 0.55), u1 = 1 - Math.pow(1 - (i + 0.62) / nwin, 0.55);
      var xa = lerp(-20, VX - 90, u0), xb = lerp(-20, VX - 90, u1);
      var ya = tx(xa), yb = tx(xb);
      var wt = function (yy, v) { return lerp(yy[0], yy[1], v); };
      K.poly(g, [xa, wt(ya, 0.22), xb, wt(yb, 0.22), xb, wt(yb, 0.45), xa, wt(ya, 0.45)]);
      fillP(g, i % 4 === 2 ? '#c88850' : K.lin(g, 0, wt(ya, 0.22), 0, wt(ya, 0.45), ['#ffe4b0', '#f0b070']));
      if (q.light >= 1) K.glow(g, (xa + xb) / 2, wt(ya, 0.34), (xb - xa) * 1.4, '#ffc070', 0.28);
    }
    // 车厢的奶油色细线
    g.beginPath(); g.moveTo(-20, lerp(tx(-20)[0], tx(-20)[1], 0.62)); g.lineTo(VX - 80, lerp(tx(VX - 80)[0], tx(VX - 80)[1], 0.62)); strokeP(g, 'rgba(232,224,200,0.7)', 4);
    // 地上被车窗照亮的雪
    if (q.light >= 1) K.pool(g, 300, 1010, 360, 50, '#ffc070', 0.2);
    // 车挡（前景右中）：钢轨弯起的架子，红灯
    var bx0 = 980, bb = 900;
    g.beginPath(); g.moveTo(bx0 - 80, bb); g.lineTo(bx0 - 70, bb - 90); g.lineTo(bx0 + 70, bb - 90); g.lineTo(bx0 + 80, bb); g.moveTo(bx0 - 70, bb - 90); g.lineTo(bx0 - 20, bb); g.moveTo(bx0 + 70, bb - 90); g.lineTo(bx0 + 20, bb);
    strokeP(g, '#1a1c24', 10);
    rectP(g, bx0 - 90, bb - 110, 180, 30); fillP(g, '#c8c4b8'); g.beginPath(); for (i = 0; i < 6; i++) { g.moveTo(bx0 - 90 + i * 36, bb - 80); g.lineTo(bx0 - 66 + i * 36, bb - 110); } strokeP(g, '#c03028', 8);
    snowCap(g, q, [bx0 - 92, bb - 110, bx0 + 92, bb - 110], 12, { seed: 5, hi: '#c8d2ec', col: '#8a96b8', sh: '#5a6488' });
    K.ellipse(g, bx0, bb - 136, 12, 12); fillP(g, '#ff5040'); rectP(g, bx0 - 3, bb - 124, 6, 16); fillP(g, '#1a1c24');
    if (q.light >= 1) K.glow(g, bx0, bb - 136, 90, '#ff4030', 0.45);
    drift(g, q, bx0 - 110, bx0 + 110, bb + 6, 24, 6, { shadow: false, hi: '#9aa6c8', base: '#6a7698' });
    // 右前：路灯，顶上停着猫头鹰（剪影）
    var lp = lampPost(g, q, 1720, 1000, 520, { head: 'shade', hs: 1.1, pole: '#141826', col: '#ffe0a8', glowK: 1.4, cone: 140 });
    if (q.light >= 1) K.pool(g, 1720, 1000, 260, 44, '#ffd8a0', 0.25);
    void lp;
    // 猫头鹰：站在灯罩顶上
    var ox = 1722, oy = 512;
    g.beginPath();
    g.moveTo(ox - 18, oy); g.quadraticCurveTo(ox - 30, oy - 40, ox - 20, oy - 70); g.lineTo(ox - 22, oy - 86); g.lineTo(ox - 10, oy - 76);
    g.quadraticCurveTo(ox, oy - 80, ox + 10, oy - 76); g.lineTo(ox + 22, oy - 86); g.lineTo(ox + 20, oy - 70); g.quadraticCurveTo(ox + 30, oy - 40, ox + 18, oy);
    g.closePath(); fillP(g, '#06080e');
    g.beginPath(); g.moveTo(ox - 8, oy); g.lineTo(ox - 14, oy + 14); g.moveTo(ox + 8, oy); g.lineTo(ox + 14, oy + 14); strokeP(g, '#06080e', 4);
    K.ellipse(g, ox - 8, oy - 62, 3.5, 3.5); fillP(g, '#f0b040'); K.ellipse(g, ox + 8, oy - 62, 3.5, 3.5); fillP(g, '#f0b040');
    if (q.light >= 2) { K.glow(g, ox - 8, oy - 62, 10, '#ffc040', 0.6); K.glow(g, ox + 8, oy - 62, 10, '#ffc040', 0.6); }
    // 落雪
    if (q.model >= 1) flakes(g, q, 280, 31, 0, 0, W, H, 0.55);
    flakes(g, q, 60, 32, 0, 0, W, H, 0.85);
    finish(g, q, { vig: 0.45 });
  }

  DM.HDBG.def('title', {
    outdoor: true,
    draw: function (g, q) { drawTitle(g, q); },
    lights: [
      { x: 1720, y: 540, r: 160, color: '#ffe0a8', i: 0.45, flicker: 0.04, kind: 'lamp' },
      { x: 980, y: 764, r: 80, color: '#ff4030', i: 0.4, flicker: 0, kind: 'lamp' },
      { x: 420, y: 560, r: 420, color: '#ffc070', i: 0.18, flicker: 0.03, kind: 'glow' }
    ],
    key: { x: 0.3, color: '#aab4d8', amb: '#1e2640', rim: 0.45 }
  });

  /* =================================================================
   * 墓地 grave（东京，冬日早晨）：晴空、低斜的晨光；七濑家的墓（台石两层 + 竿石）、两侧的花筒、供品；
   * 背后成排的墓与卒塔婆木牌、光秃的树、远处的楼；前景是铺石的小路。
   * ================================================================= */
  function graveStone(g, q, cx, base, s, o) {
    o = o || {};
    var st = o.col || '#8a8c90', dk = K.shade(st, -0.35), lt = K.shade(st, 0.25), sd = o.side || 0.22, i;
    function block(x0, x1, y0, y1, dep) { // 正面 + 右侧面 + 顶面（晨光从左）
      var d = dep * sd;
      K.poly(g, [x1, y1, x1 + d, y1 - d * 0.5, x1 + d, y0 - d * 0.5, x1, y0]); fillP(g, dk);
      K.poly(g, [x0, y0, x1, y0, x1 + d, y0 - d * 0.5, x0 + d, y0 - d * 0.5]); fillP(g, lt);
      rectP(g, x0, y0, x1 - x0, y1 - y0); paint(g, q, K.lin(g, x0, 0, x1, 0, [lt, st, K.shade(st, -0.1)]), 'fine', 0.5, 64);
      if (q.light >= 1) { g.beginPath(); g.moveTo(x0, y0 + 1); g.lineTo(x1, y0 + 1); strokeP(g, 'rgba(255,250,236,0.6)', 2 * s); }
    }
    // 外框的基座（低矮的石框）
    block(cx - 230 * s, cx + 230 * s, base - 40 * s, base, 80 * s);
    // 下台石、上台石
    block(cx - 170 * s, cx + 170 * s, base - 120 * s, base - 40 * s, 120 * s);
    block(cx - 120 * s, cx + 120 * s, base - 200 * s, base - 120 * s, 90 * s);
    // 竿石（立着的石柱）
    var x0 = cx - 72 * s, x1 = cx + 72 * s, y0 = base - 560 * s, y1 = base - 200 * s;
    block(x0, x1, y0, y1, 72 * s);
    // 抛光面的天空反射
    if (q.light >= 1) { K.poly(g, [x0 + 10 * s, y0, x0 + 40 * s, y0, x0 + 14 * s, y1, x0, y1]); fillP(g, 'rgba(220,232,250,0.12)'); }
    // 刻字（竖排）：七濑家之墓
    var txt = o.text || '七濑家之墓', fs = 44 * s;
    for (i = 0; i < txt.length; i++) {
      var ty = y0 + 70 * s + i * fs * 1.25;
      if (q.light >= 1) sign(g, txt.charAt(i), cx + 1.5 * s, ty + 1.5 * s, fs, 'rgba(255,255,255,0.25)', { weight: 'bold' });
      sign(g, txt.charAt(i), cx, ty, fs, 'rgba(30,30,34,0.85)', { weight: 'bold' });
    }
    return { top: y0, x0: x0, x1: x1 };
  }

  function sotoba(g, q, x, base, h, n, seed) {
    var r = RNG(seed), i;
    for (i = 0; i < n; i++) {
      var bx = x + i * 16, bh = h * r.range(0.85, 1.05), lean = r.range(-0.04, 0.04);
      g.save(); g.translate(bx, base); g.rotate(lean);
      K.poly(g, [-7, 0, 7, 0, 7, -bh + 14, 0, -bh, -7, -bh + 14]); paint(g, q, K.lin(g, -7, 0, 7, 0, ['#d8ccb4', '#b8a888']), 'woodV', 0.4, 48);
      if (q.model >= 1) { g.beginPath(); for (var k = 0; k < 4; k++) { g.moveTo(-7, -bh + 24 + k * 8); g.lineTo(-4, -bh + 22 + k * 8); g.moveTo(7, -bh + 24 + k * 8); g.lineTo(4, -bh + 22 + k * 8); } strokeP(g, 'rgba(60,40,20,0.5)', 1.5); rectP(g, -1.5, -bh + 40, 3, bh * 0.6); fillP(g, 'rgba(30,24,20,0.35)'); }
      g.restore();
    }
  }

  function flowerHolder(g, q, x, base, s, seed) {
    var r = RNG(seed), i;
    // 石造的花筒
    rectP(g, x - 26 * s, base - 70 * s, 52 * s, 70 * s); paint(g, q, K.lin(g, x - 26 * s, 0, x + 26 * s, 0, ['#a8aaae', '#8a8c90', '#5a5c60']), 'fine', 0.5, 64);
    K.ellipse(g, x, base - 70 * s, 26 * s, 7 * s); fillP(g, '#3a3c40');
    // 花：菊（黄、白）、一点红，和绿叶
    var cols = ['#f0d040', '#f4f2e8', '#c83a3a', '#e8c030', '#f8f6f0'];
    for (i = 0; i < K.byModel(q, 5, 8, 11); i++) {
      var a = -PI / 2 + r.range(-0.6, 0.6), L = r.range(80, 130) * s, fx = x + Math.cos(a) * L * 0.6, fy = base - 70 * s + Math.sin(a) * L;
      g.beginPath(); g.moveTo(x + r.range(-6, 6) * s, base - 70 * s); g.quadraticCurveTo((x + fx) / 2, fy + L * 0.4, fx, fy); strokeP(g, '#3a5a2a', 2.5 * s);
      K.ellipse(g, fx - 10 * s, fy + 20 * s, 12 * s, 5 * s, -0.6); fillP(g, '#3a6a30');
      var c = cols[i % cols.length], pr = r.range(12, 18) * s;
      K.ellipse(g, fx, fy, pr, pr * 0.8); fillP(g, c);
      if (q.model >= 1) { g.beginPath(); for (var k = 0; k < 8; k++) { var ka = k / 8 * TAU; g.moveTo(fx, fy); g.lineTo(fx + Math.cos(ka) * pr, fy + Math.sin(ka) * pr * 0.8); } strokeP(g, 'rgba(0,0,0,0.12)', 1); }
      if (q.light >= 1) K.ellipse(g, fx - pr * 0.3, fy - pr * 0.3, pr * 0.4, pr * 0.3); if (q.light >= 1) fillP(g, 'rgba(255,255,240,0.35)');
    }
  }

  function drawGrave(g, q) {
    var i, r;
    // 晴朗的冬日晨空（淡蓝 → 地平线的暖白）
    rectP(g, 0, 0, W, 700); fillP(g, K.lin(g, 0, 0, 0, 700, ['#7aa0cc', '#a8c4e0', '#e4e8ec', '#f4ead8']));
    if (q.light >= 1) K.glow(g, 120, 360, 700, '#fff0d0', 0.45, 'source-over');
    if (q.model >= 1) { r = RNG(5); for (i = 0; i < K.byModel(q, 0, 5, 9); i++) K.blob(g, r() * W, 80 + r() * 200, r.range(80, 180), '#ffffff', 0.18); }
    // 远处的楼群（淡淡的，晨雾里）
    r = RNG(9);
    for (i = 0; i < K.byModel(q, 10, 18, 26); i++) {
      var bx = r() * W, bw = r.range(60, 160), bh = r.range(80, 260);
      rectP(g, bx, 560 - bh, bw, bh + 40); fillP(g, mixc('#b8c0cc', '#e8e4dc', r() * 0.5));
      if (q.model >= 1) { g.beginPath(); for (var yy = 560 - bh + 14; yy < 590; yy += 16) { g.moveTo(bx + 6, yy); g.lineTo(bx + bw - 6, yy); } strokeP(g, 'rgba(120,130,150,0.25)', 2); }
    }
    haze(g, 0, 380, W, 220, '#eee8de', 0, 0.75);
    // 树（光秃的榉树与一棵常绿的柏）
    bareTree(g, q, 300, 700, 560, 3, '#4a4038');
    bareTree(g, q, 1620, 700, 620, 7, '#4a4038');
    K.poly(g, [1400, 690, 1430, 420, 1470, 320, 1510, 420, 1540, 690]); fillP(g, '#2e4430');
    if (q.model >= 1) { r = RNG(11); for (i = 0; i < 30; i++) K.blob(g, 1470 + r.range(-50, 50), 360 + r() * 320, r.range(14, 30), i % 2 ? '#3a5a3a' : '#243a26', 0.8); }
    // 后排的墓（成排的竿石，矮墙）与卒塔婆
    rectP(g, 0, 640, W, 240); fillP(g, K.lin(g, 0, 640, 0, 880, ['#c8c4bc', '#a8a49c', '#9a968e']));
    if (q.tex > 0) { rectP(g, 0, 720, W, 160); grain(g, q, 'rock', 0.35, 64); }
    r = RNG(13);
    var backs = [60, 240, 420, 1300, 1480, 1700, 1860];
    for (i = 0; i < backs.length; i++) {
      var s0 = r.range(0.34, 0.42), bcol = ['#6a6c72', '#8a8a86', '#5a5c62', '#9a968e'][i % 4];
      graveStone(g, q, backs[i], 720, s0, { col: bcol, text: ['田中家之墓', '佐藤家', '南无阿弥陀佛', '小林家之墓', '先祖代代之墓', '和', '山本家'][i] });
      if (i % 2 === 0) sotoba(g, q, backs[i] + 80 * s0, 690, 190, 3 + (i % 3), 20 + i);
    }
    // 七濑家墓区：石框内铺着白色砂砾
    K.poly(g, [600, 800, 1320, 800, 1380, 870, 540, 870]); fillP(g, '#d8d4cc');
    if (q.tex > 0) { K.poly(g, [600, 800, 1320, 800, 1380, 870, 540, 870]); grain(g, q, 'rock', 0.4, 40); }
    // 背后的卒塔婆（七濑家）
    sotoba(g, q, 1140, 600, 300, 3, 41);
    // 七濑家的墓
    if (q.light >= 1) { K.poly(g, [980, 840, 1500, 830, 1560, 870, 1000, 876]); fillP(g, 'rgba(60,70,110,0.25)'); }
    graveStone(g, q, 960, 840, 1.0, { col: '#5a5c62', text: '七濑家之墓' });
    // 花筒（左右），左边的在锚点 flowers 里
    flowerHolder(g, q, 760, 836, 0.9, 51);
    flowerHolder(g, q, 1160, 836, 0.9, 52);
    // 供品（台石前）：一盒切好的瑞士卷（雾笛卷）与一罐热咖啡
    var ox = 1000, oy = 836;
    K.poly(g, [ox - 70, oy, ox + 40, oy, ox + 56, oy - 10, ox - 54, oy - 10]); fillP(g, '#f2f0ea');
    K.rr(g, ox - 64, oy - 40, 96, 30, 14); fillP(g, K.lin(g, 0, oy - 40, 0, oy - 10, ['#e8c890', '#c89050']));
    if (q.model >= 1) { K.ellipse(g, ox - 64 + 10, oy - 25, 10, 14); fillP(g, '#fbf4e4'); g.beginPath(); ellArc(g, ox - 54, oy - 25, 6, 9, 0, 0, TAU * 0.8); strokeP(g, '#b87838', 2); for (i = 0; i < 3; i++) { K.blob(g, ox - 40 + i * 24, oy - 40, 6, '#ffffff', 0.7); } }
    rectP(g, ox + 50, oy - 56, 26, 52); fillP(g, K.lin(g, ox + 50, 0, ox + 76, 0, ['#8a4a2a', '#c07040', '#6a3a20']));
    rectP(g, ox + 50, oy - 56, 26, 6); fillP(g, '#c8c8cc');
    if (q.light >= 1) { K.contact(g, ox - 10, oy + 2, 90, 6, 0.4); }
    // 线香（香炉与一缕烟）
    rectP(g, 920, 754, 80, 26); fillP(g, '#4a4c50');
    if (q.model >= 1) { g.beginPath(); for (i = 0; i < 5; i++) { g.moveTo(940 + i * 9, 756); g.lineTo(942 + i * 9, 726); } strokeP(g, '#6a4a2a', 1.5); for (i = 0; i < 5; i++) K.ellipse(g, 942 + i * 9, 726, 1.5, 1.5); fillP(g, '#ff6030'); }
    if (q.light >= 1) { g.beginPath(); g.moveTo(960, 724); g.bezierCurveTo(940, 680, 990, 640, 970, 590); g.bezierCurveTo(950, 550, 1000, 520, 990, 470); strokeP(g, 'rgba(230,234,240,0.35)', 3); }
    // 手桶与柄杓（右后）
    rectP(g, 1300, 770, 50, 60); paint(g, q, '#8a6a44', 'woodV', 0.4, 48); g.beginPath(); g.moveTo(1300, 790); g.lineTo(1350, 790); g.moveTo(1300, 816); g.lineTo(1350, 816); strokeP(g, '#3a3a3a', 3);
    g.beginPath(); g.moveTo(1316, 770); g.lineTo(1300, 680); strokeP(g, '#9a7a50', 4);
    // 小路（铺石）与晨光的长影
    K.poly(g, [0, 860, W, 860, W, H, 0, H]); fillP(g, K.lin(g, 0, 860, 0, H, ['#b4aea4', '#8a847a']));
    if (q.model >= 1) {
      g.beginPath();
      for (i = 0; i < 8; i++) { var y0 = 860 + Math.pow(i / 8, 1.3) * 220; g.moveTo(0, y0); g.lineTo(W, y0); }
      for (i = -12; i <= 12; i++) { g.moveTo(960 + i * 80, 860); g.lineTo(960 + i * 200, H); }
      strokeP(g, 'rgba(70,64,56,0.35)', 2);
    }
    if (q.tex > 0) { rectP(g, 0, 860, W, 220); grain(g, q, 'rock', 0.5, 80); }
    // 霜（石缝里的白）
    if (q.model >= 1) { r = RNG(17); g.beginPath(); for (i = 0; i < K.byModel(q, 0, 60, 120); i++) { var fx = r() * W, fy = 862 + r() * 216; g.moveTo(fx + 3, fy); g.arc(fx, fy, r.range(1, 3), 0, TAU); } fillP(g, 'rgba(240,244,250,0.5)'); }
    if (q.light >= 1) {
      // 晨光从左低处来：长长的影子向右
      K.poly(g, [1040, 862, 1560, 876, 1920, 960, 1920, 1000, 1100, 880]); fillP(g, 'rgba(50,60,100,0.22)');
      K.vignette(g, W, H, 0.25, 0.5);
      g.save(); g.globalCompositeOperation = 'lighter'; rectP(g, 0, 0, W, H); fillP(g, K.lin(g, 0, 0, W, 0, ['rgba(255,220,170,0.12)', 'rgba(255,220,170,0)'])); g.restore();
    }
  }

  DM.HDBG.def('grave', {
    outdoor: true,
    draw: function (g, q) { drawGrave(g, q); },
    lights: [],
    key: { x: -0.7, color: '#fff0d8', amb: '#7a88a8', rim: 0.3 }
  });

  /* =================================================================
   * 地图 map：雾笛半岛的手绘线路略图（旧纸）。各地点按 DM.AREAS 的坐标（×4）摆放。
   * 引擎把节点按钮放在 (x,y) 向右下展开，所以本图不在节点右下写字。
   * ================================================================= */
  var MAP_P = { station: [944, 656], platform: [1168, 600], yard: [1008, 448], signal: [1048, 264], front: [888, 824], coast: [1408, 416], lighthouse: [1728, 208], rockshed: [192, 688], elsewhere: [80, 1000] };
  (function () { // 若数据里有 AREAS，则以数据为准
    var A = DM.AREAS; if (!A) return;
    for (var k in MAP_P) if (A[k] && A[k].map) MAP_P[k] = [A[k].map[0] * 4, A[k].map[1] * 4];
  })();

  function drawMap(g, q) {
    var i, r, P = MAP_P;
    var ink = '#3a2e22', inkL = 'rgba(58,46,34,0.55)', sea = '#c8d0c8', paper = '#e8dcc0';
    // 纸
    rectP(g, 0, 0, W, H); paint(g, q, paper, 'paper', 0.6, 128);
    // 海（淡淡的灰绿）
    var coast = [-40, 1120, -40, 830, 60, 790, 110, 740, 140, 690, 200, 640, 300, 572, 420, 480, 560, 392, 700, 306, 820, 220, 930, 158, 1060, 130, 1180, 166, 1290, 252, 1370, 340, 1460, 372, 1560, 318, 1650, 236, 1700, 176, 1780, 156, 1820, 210, 1760, 320, 1660, 430, 1580, 552, 1510, 690, 1420, 810, 1300, 890, 1170, 950, 1080, 990, 1040, 1040, 990, 1120];
    rectP(g, 0, 0, W, H); fillP(g, K.rgba(sea, 0.55));
    // 海岸的水线（一圈圈平行于海岸的细线）
    var nl = K.byModel(q, 3, 6, 9);
    for (i = nl; i >= 1; i--) { g.beginPath(); smoothPath(g, coast, true, true); strokeP(g, i % 2 ? 'rgba(70,90,96,0.35)' : K.rgba(paper, 0.9), i * 14); }
    // 陆地
    g.beginPath(); smoothPath(g, coast, true, true); fillP(g, paper);
    g.beginPath(); smoothPath(g, coast, true, true); grain(g, q, 'paper', 0.5, 128);
    g.beginPath(); smoothPath(g, coast, true, true); strokeP(g, ink, 3.5);
    // 山（毛羽状的晕渲：沿山脊画短线）
    var ridges = [[380, 600, 520, 520, 660, 470, 760, 400], [1180, 300, 1260, 380, 1300, 470], [560, 760, 680, 700, 760, 640]];
    if (q.model >= 1) {
      r = RNG(3); g.beginPath();
      for (i = 0; i < ridges.length; i++) {
        var R = densify(ridges[i], 10);
        for (var k = 0; k < R.length; k += 2) { var L = r.range(14, 34); g.moveTo(R[k], R[k + 1]); g.lineTo(R[k] + r.range(-6, 6), R[k + 1] + L); g.moveTo(R[k], R[k + 1]); g.lineTo(R[k] + r.range(-4, 4), R[k + 1] - L * 0.5); }
      }
      strokeP(g, inkL, 1.5);
    }
    // 树林（小小的针叶树记号）
    r = RNG(7);
    var forests = [[300, 760, 260, 160], [500, 520, 300, 160], [700, 330, 240, 120], [1200, 640, 240, 180], [1300, 420, 120, 140], [360, 900, 360, 120]];
    g.beginPath();
    for (i = 0; i < forests.length; i++) {
      var f = forests[i], n = K.byModel(q, 8, 20, 34);
      for (var j = 0; j < n; j++) { var tx = f[0] + r() * f[2], ty = f[1] + r() * f[3]; g.moveTo(tx, ty - 12); g.lineTo(tx + 6, ty); g.lineTo(tx - 6, ty); g.closePath(); g.moveTo(tx, ty); g.lineTo(tx, ty + 4); }
    }
    strokeP(g, inkL, 1.5);
    // 道路（细实线）与海岸小路（点线）
    g.beginPath(); smoothPath(g, [P.front[0], P.front[1], 960, 900, 1020, 980, 1060, 1010], false, true); smoothPath(g, [P.front[0], P.front[1], 700, 860, 520, 940, 300, 1020, 100, 1090], false, false); strokeP(g, ink, 2);
    g.save(); if (g.setLineDash) g.setLineDash([8, 9]);
    g.beginPath(); smoothPath(g, [P.station[0] + 40, P.station[1] - 30, 1120, 520, 1260, 470, P.coast[0], P.coast[1], 1540, 340, 1640, 260, P.lighthouse[0] - 10, P.lighthouse[1] + 10], false, true); strokeP(g, ink, 2.5);
    if (g.setLineDash) g.setLineDash([]); g.restore();
    // 町（雾笛町）的房子：小黑块
    r = RNG(9); g.beginPath();
    for (i = 0; i < K.byModel(q, 10, 18, 26); i++) { var hx = 880 + r() * 160, hy = 924 + r() * 80; g.rect(hx, hy, r.range(8, 16), r.range(6, 12)); }
    fillP(g, ink);
    // 港（防波堤）
    g.beginPath(); g.moveTo(1060, 1010); g.lineTo(1130, 1040); g.lineTo(1150, 1070); strokeP(g, ink, 4);
    // 铁路：黑白相间的带子（旧式铁道图）
    var rail = [-40, 1010, 90, 900, 150, 780, P.rockshed[0], P.rockshed[1], 290, 600, 450, 500, 640, 380, 820, 290, 960, 246, P.signal[0], P.signal[1], 1074, 340, P.yard[0] + 6, P.yard[1], 990, 540, 1010, 590, 1090, 604, P.platform[0] + 20, 606];
    g.beginPath(); smoothPath(g, rail, false, true); strokeP(g, ink, 9);
    g.save(); if (g.setLineDash) g.setLineDash([16, 16]);
    g.beginPath(); smoothPath(g, rail, false, true); strokeP(g, paper, 5);
    if (g.setLineDash) g.setLineDash([]); g.restore();
    // 车挡
    g.beginPath(); g.moveTo(P.platform[0] + 22, 590); g.lineTo(P.platform[0] + 22, 622); strokeP(g, ink, 4);
    // 落石棚（隧道记号：两道括号）
    g.beginPath(); g.moveTo(P.rockshed[0] - 30, P.rockshed[1] - 40); g.quadraticCurveTo(P.rockshed[0] - 14, P.rockshed[1], P.rockshed[0] - 26, P.rockshed[1] + 40); g.moveTo(P.rockshed[0] + 22, P.rockshed[1] - 44); g.quadraticCurveTo(P.rockshed[0] + 36, P.rockshed[1] - 4, P.rockshed[0] + 26, P.rockshed[1] + 36); strokeP(g, ink, 3);
    // 调车场：转车台（圆）与扇形车库（扇）
    var ty0 = P.yard;
    K.ellipse(g, ty0[0] - 50, ty0[1] - 10, 22, 22); strokeP(g, ink, 2.5);
    g.beginPath(); g.moveTo(ty0[0] - 72, ty0[1] - 10); g.arc(ty0[0] - 50, ty0[1] - 10, 56, PI * 0.75, PI * 1.25); g.arc(ty0[0] - 50, ty0[1] - 10, 30, PI * 1.25, PI * 0.75, true); g.closePath(); fillP(g, inkL);
    // 站舍、信号所、灯塔、值守小屋、渔具仓的记号
    rectP(g, P.station[0] - 30, P.station[1] - 16, 60, 30); fillP(g, ink);
    rectP(g, P.signal[0] - 34, P.signal[1] - 10, 18, 18); fillP(g, ink);
    rectP(g, P.yard[0] + 26, P.yard[1] - 46, 34, 20); fillP(g, inkL); // 仓库
    // 灯塔：星形记号 + 光芒
    var lx = P.lighthouse[0], ly = P.lighthouse[1];
    g.beginPath(); for (i = 0; i < 10; i++) { var a = -PI / 2 + i * PI / 5, rr = i % 2 ? 7 : 16; if (i) g.lineTo(lx + Math.cos(a) * rr, ly + Math.sin(a) * rr); else g.moveTo(lx + Math.cos(a) * rr, ly + Math.sin(a) * rr); } g.closePath(); fillP(g, ink);
    g.beginPath(); for (i = 0; i < 5; i++) { var a2 = -PI * 0.9 + i * 0.22; g.moveTo(lx + Math.cos(a2) * 26, ly + Math.sin(a2) * 26); g.lineTo(lx + Math.cos(a2) * 52, ly + Math.sin(a2) * 52); } strokeP(g, inkL, 2);
    rectP(g, P.coast[0] - 40, P.coast[1] + 6, 12, 10); fillP(g, ink); // 渔具仓
    // 地名（海里、山里；不放在节点的右下方）
    function lab(t, x, y, sz, col, o) { sign(g, t, x, y, sz, col || ink, o || {}); }
    lab('雾  笛  湾', 1600, 900, 40, 'rgba(58,46,34,0.6)', { font: '"Songti SC","STSong","SimSun",serif' });
    lab('北   之   海', 760, 100, 40, 'rgba(58,46,34,0.6)');
    lab('鸣岬', 120, 640, 26, ink, { weight: 'bold' });
    lab('雾笛岬', 1650, 120, 26, ink, { weight: 'bold' });
    lab('雾笛町', 820, 990, 22, ink);
    lab('雾笛港', 1190, 1010, 20, ink);
    lab('← 往港川 41 km', 300, 960, 22, ink);
    // 旧纸的污渍、折痕、边缘的焦黄
    if (q.light >= 1) {
      r = RNG(21);
      for (i = 0; i < K.byModel(q, 0, 5, 9); i++) K.blob(g, r() * W, r() * H, r.range(60, 160), '#a07840', 0.08);
      g.beginPath(); g.moveTo(W / 2, 0); g.lineTo(W / 2 + 6, H); g.moveTo(0, H / 2 + 4); g.lineTo(W, H / 2 - 6); strokeP(g, 'rgba(120,96,60,0.18)', 3);
      g.beginPath(); g.moveTo(W / 2 + 3, 0); g.lineTo(W / 2 + 9, H); strokeP(g, 'rgba(255,250,236,0.25)', 2);
      K.vignette(g, W, H, 0.45, 0.5);
      g.save(); g.globalCompositeOperation = 'multiply'; rectP(g, 0, 0, W, H); fillP(g, K.rad(g, W / 2, H / 2, H * 0.4, W * 0.62, [[0, 'rgba(255,255,255,0)'], [1, 'rgba(170,120,60,0.45)']])); g.restore();
    }
    // 图廓（双线框）
    rectP(g, 24, 24, W - 48, H - 48); strokeP(g, ink, 4);
    rectP(g, 36, 36, W - 72, H - 72); strokeP(g, inkL, 1.5);
    // 左上的图题框
    K.panel(g, q, 60, 56, 460, 170, { fill: K.rgba(paper, 0.92), light: false, stroke: ink, lw: 3 });
    lab('雾 笛 半 岛', 290, 112, 52, ink, { weight: 'bold' });
    lab('雾笛线 沿线略图', 290, 168, 24, ink);
    // 比例尺
    rectP(g, 150, 198, 280, 8); strokeP(g, ink, 2); rectP(g, 150, 198, 140, 8); fillP(g, ink);
    lab('0', 150, 216, 14, ink); lab('1 km', 430, 216, 14, ink);
    // 右下的指北针
    var cx = 1790, cy = 950;
    K.ellipse(g, cx, cy, 56, 56); strokeP(g, ink, 2);
    K.poly(g, [cx, cy - 70, cx + 14, cy, cx, cy + 70, cx - 14, cy]); strokeP(g, ink, 2);
    K.poly(g, [cx, cy - 70, cx + 14, cy, cx - 14, cy]); fillP(g, ink);
    K.poly(g, [cx - 70, cy, cx, cy - 10, cx + 70, cy, cx, cy + 10]); strokeP(g, inkL, 1.5);
    lab('北', cx, cy - 92, 24, ink, { weight: 'bold' });
  }

  DM.HDBG.def('map', {
    outdoor: false,
    draw: function (g, q) { drawMap(g, q); },
    lights: [],
    key: { x: -0.3, color: '#fff4e0', amb: '#8a7a60', rim: 0 }
  });

})(typeof window !== 'undefined' ? window : globalThis);
