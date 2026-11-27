/* DARK MOOD Ⅲ《终点站审判》角色 HD 配置（格式见 js/hd/chars.js 顶部注释）
 * 2005 年 12 月北方半岛的终点站：除室内工作的人（甜点师、门房）外，所有人都穿冬装；回忆角色（1997）按当年的样子。
 * 与证据相关的外观要点必须画出：律深灰大衣 + 灰围巾 + 口袋里的明信片；小夜只有右手戴白手套、红围巾、红笔记本；
 * 铃的小火车发夹与手背烫疤；鹤见的怀表；大泽的旧站长帽与白手套；辻的摄影马甲与相机背带；夜枭的鸮面具与额前旧站徽。
 */
(function (root) {
  'use strict';
  var DM = root.DM = root.DM || {};
  var HC = DM.HDChar;
  if (!HC || !HC.def) return;
  var D = function (id, o) { HC.def(id, o); };

  // ---------- 主角组 ----------
  // 律（27）：短乱黑发、锐利蓝眼、深灰长呢大衣 + 藏青高领 + 灰色针织围巾，胸袋露出明信片一角
  D('ritsu', {
    sex: 'm', age: 27, height: 176, skin: '#f1d2b8', face: 'sharp',
    hair: { style: 'short_messy', color: '#2a2f3a' },
    eyes: { shape: 'sharp', color: '#3a5a8a' }, brows: { shape: 'sharp' },
    outfit: { k: 'overcoat', c: '#3a3d44', inner: 'turtle', c2: '#2a3550' },
    acc: [{ k: 'scarf', c: '#8a8c92' }, { k: 'postcard_pocket', side: 1, x: 0.5, y: 0.62 }],
    pose: { think: 'chin' },
    expr: { smile: { mouth: 'smirk', eye: { open: 0.9, lowUp: 0.08 } } }
  });
  // 小夜（25）：比齐肩略长的黑直发、驼色牛角扣大衣、红围巾、只有右手戴白手套、红色笔记本
  D('sayo', {
    sex: 'f', age: 25, height: 160, skin: '#f6dcc8', blush: 0.2,
    hair: { style: 'shoulder_straight', color: '#15151c', side: { k: 'lock', len: 1.35, w: 0.18 }, back: { k: 'long', len: 0.55, w: 1.25 } },
    eyes: { shape: 'round', color: '#7a3040' }, brows: { shape: 'thin' },
    outfit: { k: 'duffle', c: '#c8b48a', c2: '#8a2a3a', inner: 'sweater' },
    acc: [{ k: 'muffler', c: '#c0282c' }, { k: 'glove_right', c: '#fbfbfd' }],
    hold: { k: 'notebook', c: '#b02838', side: -1, glove: '#fbfbfd' },
    expr: { smile: { eye: { mode: 'happy' }, mouth: 'smile', blush: 0.4 } }
  });

  // ---------- 终点站酒店 ----------
  // 铃（18）：浅栗色短波波头 + 红色小火车发夹、白色双排扣甜点师服 + 浅褐色沾面粉的围裙、拿打蛋器（手背有小烫疤）
  D('rin', {
    sex: 'f', age: 18, height: 154, skin: '#f8e0cc', blush: 0.28,
    hair: { style: 'bob', color: '#8a5a3a', bangs: { k: 'spiky', n: [6, 9, 11], len: 0.46, part: 0.25 } },
    eyes: { shape: 'big', color: '#6a4028' }, brows: { shape: 'soft' },
    outfit: { k: 'pastry', c: '#f4f2ee', scarfC: '#e8a030', apron: '#c8a880', flour: 1.2, flourJ: 1 },
    acc: [{ k: 'train_clip', c: '#d03a30', side: 1 }],
    hold: { k: 'whisk', side: 1, burn: 1 },
    expr: { smile: { eye: { mode: 'happy' }, mouth: 'grin', blush: 0.5 }, sad: { blush: 0.3 }, surprise: { blush: 0.5 } }
  });
  // 鹤见（58）：灰色背头 + 金丝眼镜、驼色三件套 + 酒红领带、披着毛领深褐大衣、手里摊着打开的怀表
  D('tsurumi', {
    sex: 'm', age: 58, height: 172, skin: '#ecc8a8', build: 0.5, face: 'square',
    hair: { style: 'grey_slick', color: '#8a8680' },
    eyes: { shape: 'proud', color: '#3a3028' }, brows: { shape: 'straight', t: 1.1 },
    acc: [{ k: 'glasses', shape: 'rect', c: '#c8a040', glare: ['dark', 'think'] }],
    outfit: { k: 'fur_suit', c: '#a8865a', c2: '#f0ece0', c3: '#7a2a2a', c4: '#4a3a2c', fur: '#d8ccb4' },
    hold: { k: 'pocket_watch', side: 1, c: '#d8b048' },
    expr: { smile: { mouth: 'grin' }, normal: { mouth: 'smile_closed' } }
  });
  // 大泽（66）：白色短发、藏青站长制服长大衣 + 金扣、旧站长帽（两道金带）、白手套、旧记事本
  D('osawa', {
    sex: 'm', age: 66, height: 168, skin: '#d8b090', face: 'old',
    hair: { style: 'cropped', color: '#e0ddd8' },
    eyes: { shape: 'old_kind', color: '#2a2420' }, brows: { shape: 'straight', color: '#c8c4bc' },
    marks: ['liver_spots'],
    outfit: { k: 'railway', c: '#1e2a48', c2: '#e8e4dc', c3: '#1a2238', coat: 1, stripes: 1 },
    acc: [{ k: 'station_cap', c: '#1e2a48', stripes: 2, worn: 1 }, { k: 'gloves', c: '#fbfbfd' }],
    hold: { k: 'notebook', c: '#6a5038', side: 1 },
    expr: { smile: { mouth: 'smile_closed', eye: { open: 0.7 } }, normal: { eye: { open: 0.85 } } }
  });
  // 相马（46）：光头、浓眉、魁梧，白色厨师服卷起袖子、藏青围裙沾面粉、擀面杖
  D('soma', {
    sex: 'm', age: 46, height: 182, skin: '#d8a880', build: 1, face: 'square',
    hair: { style: 'buzz', color: '#c89a78', hl: 0.12 },
    eyes: { shape: 'jolly', color: '#2a1a10' }, brows: { shape: 'bushy', color: '#2a1a10' },
    marks: ['stubble'], facialHair: '#3a2a20',
    outfit: { k: 'pastry', c: '#f0eee8', apron: '#2e3a56', flour: 1.4, sleeveC: '#d8a880', cuffC: '#f0eee8', name: false },
    hold: { k: 'rolling_pin', side: 1, flour: 1 },
    expr: { smile: { eye: { mode: 'happy' }, mouth: 'grin' }, normal: { mouth: 'smile_closed' } }
  });
  // 浜田（61）：蓬松的褐色烫发、碎花粉色开衫 + 米色衬衫、胸前挂着老花镜、格子围裙
  D('hamada', {
    sex: 'f', age: 61, height: 152, skin: '#ecc8b0', build: 0.3, face: 'round',
    hair: { style: 'perm', color: '#6a4030' },
    eyes: { shape: 'narrow', color: '#3a2a20' }, brows: { shape: 'thin' },
    marks: ['mole'],
    outfit: { k: 'floral_cardigan', c: '#b8607a', c2: '#e8d8c0' },
    acc: ['glasses_hang', { k: 'apron', c: '#e8dcc8', check: '#a05050', y: 0.62 }],
    expr: { smile: { mouth: 'grin', eye: { mode: 'happy' } }, think: { mouth: 'side' } }
  });

  // ---------- 客人 ----------
  // 桐生（37）：乱糟糟的中长黑发、无框眼镜、胡茬、黑色皮夹克 + 深灰 T 恤、胸袋露出烟盒
  D('kiryu', {
    sex: 'm', age: 37, height: 180, skin: '#e4c4a8', face: 'long',
    hair: { style: 'side_part', color: '#1e1c1c', vol: 0.08, bangs: { k: 'swept', len: 0.62, part: -0.45, n: [3, 4, 5] }, side: { k: 'lock', len: 0.55, w: 0.15 }, back: { k: 'spiky', len: 0.08 } },
    eyes: { shape: 'tired', color: '#2a2a2a' }, brows: { shape: 'straight' },
    marks: ['stubble'], facialHair: '#5a5450',
    acc: [{ k: 'glasses', shape: 'rect', c: '#b8b8c0', rimless: 1, glare: ['dark', 'think'] }, { k: 'cig_pack', x: -0.5, y: 0.6 }],
    outfit: { k: 'leather', c: '#1a1a1e', c2: '#4a4a52' },
    expr: { smile: { mouth: 'smirk', eye: { open: 0.8 } }, normal: { eye: { open: 0.85 } } }
  });
  // 东云（34）：棒球帽、红色羽绒背心 + 深灰连帽衫、胸前别着对讲机、卷起的台本
  D('shinonome', {
    sex: 'm', age: 34, height: 174, skin: '#e8c8a8',
    hair: { style: 'cap', color: '#2a221c' },
    eyes: { shape: 'sharp', color: '#2a2018' }, brows: { shape: 'sharp', t: 1.15 },
    acc: [{ k: 'cap', c: '#2a2a30', visor: '#1a1a1e' }, { k: 'walkie', side: -1, x: 0.42, y: 0.42 }],
    outfit: { k: 'down_vest', c: '#b8382a', c2: '#3a3a40', sleeveC: '#3a3a40' },
    sprite: { legC: '#2a2c36', shoe: '#e8e4dc' },
    hold: { k: 'script', side: 1 },
    expr: { smile: { mouth: 'grin' }, angry: { mouth: 'grit' } }
  });
  // 佐仓（29）：高马尾、橄榄绿工装夹克 + 黑 T 恤、半指手套、肩扛摄像机、胸袋里的镜头清洁工具
  D('sakura', {
    sex: 'f', age: 29, height: 164, skin: '#f0d0b8',
    hair: { style: 'ponytail', color: '#2a1e18', extras: [{ k: 'ponytail', len: 1.0, side: 1 }] },
    eyes: { shape: 'half', color: '#3a2a20' }, brows: { shape: 'straight', t: 0.9 },
    outfit: { k: 'work', c: '#5a6a48', c2: '#2a2a2a' },
    acc: [{ k: 'lens_brush', side: 1, x: 0.46, y: 0.6 }],
    hold: { k: 'shoulder_cam', side: -1, fingerless: '#2a2a2e' },
    expr: { smile: { mouth: 'smile_closed', eye: { open: 0.6 } }, normal: { mouth: 'neutral' } }
  });
  // 宫下（30）：乱蓬蓬的黑发、苍白、粗黑框眼镜、灰色连帽衫 + 黑色派克、抱着合上的笔记本电脑、潜水表
  D('miyashita', {
    sex: 'm', age: 30, height: 170, skin: '#f2e0d4', build: -0.5, face: 'long',
    hair: { style: 'short_ragged', color: '#161418', bangs: { k: 'messy', len: 0.6, part: 0.1, irr: 1.5, n: [6, 9, 12] } },
    eyes: { shape: 'lazy', color: '#2a2a30', bags: 1 }, brows: { shape: 'soft' },
    acc: [{ k: 'glasses', shape: 'rect', c: '#101014', thick: 1, glare: ['dark', 'think', 'angry'] }],
    outfit: { k: 'parka_open', c: '#24242a', c2: '#6a6a72' },
    hold: { k: 'laptop', side: 1, c: '#1e1e24', dive: '#d03a30', sticker: '#7a6ad0' },
    expr: { smile: { mouth: 'smirk' }, normal: { mouth: 'neutral', eye: { open: 0.72 } } }
  });
  // 辻（41）：头巾、圆脸、红色摄影马甲上挂满铁道徽章、胸前一台单反（背带红黑）、手握 Hi8
  D('tsuji', {
    sex: 'm', age: 41, height: 166, skin: '#e8c4a0', build: 0.4, face: 'round',
    hair: { style: 'bandana', color: '#3a3028' },
    eyes: { shape: 'round', color: '#2a2018' }, brows: { shape: 'normal', t: 1.1 },
    acc: [{ k: 'bandana', c: '#2a4a7a' }, { k: 'slr', mode: 'neck', dx: -0.1, strapC: '#1e1e22', strapC2: '#c03030' }],
    outfit: { k: 'photo_vest', c: '#c03a32', c2: '#e0d8c8', sleeveC: '#e0d8c8' },
    hold: { k: 'hi8', side: 1 },
    expr: { smile: { mouth: 'grin', eye: { mode: 'happy' } } }
  });
  // 刈谷（52）：深色毛线帽下露出灰发、长黑大衣 + 灰毛衣、黑皮手套、黑色警察手册
  D('kariya', {
    sex: 'm', age: 52, height: 178, skin: '#d8b496', face: 'square',
    hair: { style: 'cropped', color: '#6a6a66', grey: 0.4 },
    eyes: { shape: 'stern', color: '#2a2420' }, brows: { shape: 'straight', t: 1.2 },
    marks: ['stubble'],
    acc: [{ k: 'knit_hat', c: '#2a2c30', pom: false }, { k: 'gloves', c: '#1a1614' }],
    outfit: { k: 'overcoat', c: '#1c1e22', inner: 'sweater', c2: '#5a5a60' },
    hold: { k: 'notebook', c: '#141416', side: 1 },
    expr: { smile: { mouth: 'smile_closed', eye: { open: 0.75 } }, normal: { eye: { open: 0.85 } } }
  });
  // 葵（23）：披肩长卷发 + 两侧小侧马尾、白色毛绒耳罩、粉色羽绒服 + 白高领、举着卡片相机
  D('aoi', {
    sex: 'f', age: 23, height: 158, skin: '#fbe4d6', blush: 0.3,
    hair: { style: 'side_ups', color: '#4a2a2a', tieC: '#f08ab8' },
    eyes: { shape: 'big', color: '#6a3040', lash: '#2a1018' }, brows: { shape: 'thin' },
    acc: [{ k: 'fluffy_earmuffs', c: '#fbfaf8', band: '#f6b0cc' }],
    outfit: { k: 'puffer', c: '#f08ab8', c2: '#ffffff' },
    hold: { k: 'digicam', side: 1, c: '#e8e8f0', c2: '#f08ab8' },
    expr: { smile: { eye: { mode: 'happy' }, mouth: 'grin', blush: 0.5 }, normal: { mouth: 'smile_closed' } }
  });

  // ---------- 夜枭 ----------
  // 夜枭：深褐兜帽斗篷遮住一切身形；白褐羽毛鸮面具，额前一枚旧站徽。面具不变，情绪只看眼孔里的红光与兜帽的阴影
  D('owl', {
    sex: 'f', age: 30, height: 164, build: 0.35, skin: '#2a2420',
    hair: { style: 'none' }, hood: { c: '#2a2420' },
    mask: { k: 'owl', c: '#f2ece0', c2: '#8a5a34', c3: '#4a2e1a' },
    glow: { c: '#ff3a28' },
    outfit: { k: 'cloak', c: '#2a2420', clasp: '#7a6a48' },
    sprite: { legs: 'robe' }
  });

  // ---------- 回忆（1997）/ 其他 ----------
  // 修司（51，1997）：花白短发、和律一样温和而疲惫的眼睛、灰色长大衣 + 深灰围巾、牛皮纸信封
  D('shuji', {
    sex: 'm', age: 51, height: 180, skin: '#e4c4a8', face: 'long',
    hair: { style: 'neat_short', color: '#7a7a78', grey: 0.5 },
    eyes: { shape: 'tired', color: '#3a4a6a' }, brows: { shape: 'soft', t: 1.1 },
    outfit: { k: 'overcoat', c: '#6a6c72', inner: 'suit', c2: '#2a2e3a' },
    acc: [{ k: 'scarf', c: '#3e4046' }],
    hold: { k: 'envelope', side: 1, c: '#b8905a' },
    expr: { smile: { mouth: 'smile_closed', eye: { open: 0.7, lowUp: 0.12 } }, normal: { eye: { open: 0.82 } } }
  });
  // 朔（20，1997）：整齐短发、藏青站员冬季制服、站员帽（一道金带）、白手套
  D('saku', {
    sex: 'm', age: 20, height: 174, skin: '#f0d4bc',
    hair: { style: 'short_neat', color: '#1e1a18' },
    eyes: { shape: 'gentle', color: '#3a2a20' }, brows: { shape: 'soft' },
    outfit: { k: 'railway', c: '#22304a', c2: '#e8e4dc', c3: '#1a2238' },
    acc: [{ k: 'station_cap', c: '#22304a', stripes: 1 }, { k: 'gloves', c: '#fbfbfd' }],
    expr: { smile: { mouth: 'smile', eye: { mode: 'happy' } } }
  });
  // 小女孩（10，1997 的铃）：浅栗色波波头、红色连帽牛角扣大衣、白毛线连指手套，抱着系红丝带的蛋糕盒
  D('young_rin', {
    sex: 'f', age: 10, height: 132, skin: '#fae4d2', blush: 0.35, face: 'child',
    hair: { style: 'bob', color: '#8a5a3a', bangs: { k: 'spiky', n: [6, 8, 10], len: 0.5, part: 0.1 } },
    eyes: { shape: 'big', color: '#6a4028' }, brows: { shape: 'soft' },
    outfit: { k: 'duffle', c: '#d0383a', c2: '#f0e0c8', inner: 'sweater' },
    hold: { k: 'cake_box', mitten: '#f4f0e8', ribbon: '#c82838' },
    expr: { smile: { eye: { mode: 'happy' }, mouth: 'grin', blush: 0.5 } }
  });
  // 冰见周作（50）：灰色短发 + 小胡子、慈祥的笑眼、白色甜点师服 + 红领巾、高高的甜点师帽
  D('shusaku', {
    sex: 'm', age: 50, height: 170, skin: '#e8c4a0', face: 'round', yOff: 46,
    hair: { style: 'short_neat', color: '#7a6a5a', grey: 0.45 },
    eyes: { shape: 'kind', color: '#3a2a1a' }, brows: { shape: 'soft', t: 1.1 },
    marks: ['mustache'], facialHair: '#6a5a4a',
    outfit: { k: 'pastry', c: '#f2f0ea', scarfC: '#b83030', name: false },
    acc: [{ k: 'toque', c: '#f8f6f2', h: 0.46 }],
    expr: { smile: { eye: { mode: 'happy' }, mouth: 'smile' }, normal: { mouth: 'smile_closed' } }
  });
  // 列车长（50）：藏青制服 + 制帽（三道金带）、白手套、剪票钳
  D('conductor', {
    sex: 'm', age: 50, height: 170, skin: '#e4c4a4',
    hair: { style: 'cap', color: '#3a3a3a', grey: 0.3 },
    eyes: { shape: 'narrow', color: '#2a2a2a' }, brows: { shape: 'straight' },
    outfit: { k: 'railway', c: '#1e2840', c2: '#e8e4dc', c3: '#8a2a2a', stripes: 1 },
    acc: [{ k: 'station_cap', c: '#1e2840', stripes: 3 }, { k: 'gloves', c: '#fbfbfd' }],
    hold: { k: 'punch', side: 1 },
    expr: { smile: { mouth: 'smile_closed' } }
  });
  // 道警（40）：警帽、深蓝冬季派克（毛领）、肩头的警用电台
  D('officer', {
    sex: 'm', age: 40, height: 175, skin: '#e0c0a0', face: 'square',
    hair: { style: 'cap', color: '#2a2a2a' },
    eyes: { shape: 'stern', color: '#2a2a2a' }, brows: { shape: 'straight', t: 1.2 },
    outfit: { k: 'parka', c: '#1e2a40', fur: '#4a4a48' },
    acc: [{ k: 'police_cap', c: '#1e2a40' }, { k: 'walkie', side: -1, shoulder: 1 }],
    expr: { smile: { mouth: 'smile_closed' } }
  });
  // 藤原（录音）：只有声音。万一被调用，画成穿旧藏青制服的老播音员
  D('fujiwara', {
    sex: 'f', age: 60, height: 156, skin: '#ecd0b8', face: 'old',
    hair: { style: 'old_bun', color: '#8a8480', grey: 0.5 },
    eyes: { shape: 'old_kind', color: '#3a3028' }, brows: { shape: 'thin' },
    outfit: { k: 'railway', c: '#2a3450', c2: '#e8e4dc', c3: '#8a2a3a' },
    expr: { smile: { mouth: 'smile_closed' } }
  });
})(typeof window !== 'undefined' ? window : globalThis);
