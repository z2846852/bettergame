(function (root) {
  'use strict';
  var P = {
    skyTop: '#BEEAFB', skyBottom: '#FFF3D6',
    skyLight: '#9FE0F7', skyMid: '#4FB8E8', skyDeep: '#1F6FA6',
    greenLight: '#C9EE8B', green: '#6BC96A', greenDeep: '#2B7F5B',
    pinkLight: '#FFE0E8', pink: '#FF9FB4', pinkDeep: '#D8627E',
    honeyLight: '#FFE08A', honey: '#FFC23D', honeyDeep: '#C77A12',
    cream: '#FFF6E2', panel: '#FFFDF5', panelAlt: '#FFE9B8',
    panelLine: '#D9BC8C', panelLineSoft: '#EFDDB8', btnLine: '#C7A97B',
    ink: '#3A2E45', inkSoft: '#6B5648', inkWeak: '#7A6455', inkDeep: '#2A1A0E',
    danger: '#E8503F', dangerDeep: '#C93B2E', heal: '#4DC06A', shield: '#4FA8E8',
    arcane: '#A57BD8', gold: '#FFC23D', goldDeep: '#C77A12',
    farHill: '#CFE9B0', midHill: '#A6D98B', cloud: '#FFFFFF', cloudShade: '#DFF3FB',
    shadow: '#6B4A2F', hpBar: '#F79A7E', foe: '#8E7FA8', foeLight: '#B9A8D6'
  };
  if (typeof module === 'object' && module.exports) module.exports = P;
  if (root) root.V4Palette = P;
  if (typeof document !== 'undefined' && document.documentElement) {
    var st = document.documentElement.style;
    Object.keys(P).forEach(function (k) {
      var name = '--' + k.replace(/[A-Z]/g, function (m) { return '-' + m.toLowerCase(); });
      st.setProperty(name, P[k]);
    });
  }
})(typeof self !== 'undefined' ? self : this);
