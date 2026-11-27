/* HD 美术脚本清单（按顺序注入；缺失的文件会被跳过） */
(function (root) {
  var DM = root.DM = root.DM || {};
  DM.HD_FILES = [
    'js/hd/kit.js',
    'js/hd/provider.js',
    'js/hd/chars.js',          // 角色生成器（与前两部相同，第三部可能扩展了服装/配饰）
    'js/hd/cast.js',           // 本作角色配置
    'js/hd/bg_outdoor.js',     // 户外：标题、地图、夜行列车、月台、站前、调车场、转车台、海岸、灯塔、瞭望廊、落石棚、墓地
    'js/hd/bg_station.js',     // 站舍室内：候车室（审判）、站长室、餐厅、甜点工房、办公室、走廊、客房、小卖部、卧铺车厢
    'js/hd/bg_yard.js',        // 调车场与其他室内：操纵小屋、扇形车库、保线小屋、保线车、货物仓库、信号所、值守小屋、洋果子店
    'js/hd/icons.js',          // 证据图标（前两部）
    'js/hd/icons3.js'          // 证据图标（第三部新增）
  ];
  DM.PX_FILES = [];            // 没有像素版美术；老设备请用「低」画质预设
})(typeof window !== 'undefined' ? window : globalThis);
