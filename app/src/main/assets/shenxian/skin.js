/* 画风偏好独立于角色/进度存档。角色 id、品质、拥有状态、战斗 seed 不因换肤改变。 */
(function (w) {
  'use strict';
  var KEY = 'better.shenxian.skin.v1';
  var chosen = 'q';
  try { if (w.localStorage.getItem(KEY) === 'classic') chosen = 'classic'; } catch (e) { /* 无存储时使用内存 */ }

  var roles = {
    '护': { symbol: '⬟', color: '#396db3', label: '护盾' },
    '斗': { symbol: '◆', color: '#b74940', label: '近战' },
    '术': { symbol: '✦', color: '#784aa0', label: '法术' },
    '射': { symbol: '◎', color: '#936322', label: '远程' },
    '辅': { symbol: '✚', color: '#247856', label: '辅助' }
  };
  function set(mode) {
    if (mode !== 'classic' && mode !== 'q') return false;
    chosen = mode;
    try { w.localStorage.setItem(KEY, chosen); } catch (e) { /* 本次游玩仍生效 */ }
    w.document.documentElement.dataset.skin = chosen;
    return true;
  }
  function art(file, mode) {
    return 'art/' + ((mode || chosen) === 'q' ? 'q/' : '') + file;
  }
  w.document.documentElement.dataset.skin = chosen;
  w.SXSkin = { mode: function () { return chosen; }, set: set, art: art,
    roleInfo: function (role) { return roles[role] || null; } };
})(window);
