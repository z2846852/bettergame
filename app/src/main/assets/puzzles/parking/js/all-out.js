/* Open-perimeter mode. The original red-car campaign and save keys stay intact. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.ParkingAllOut = api;
})(globalThis, function () {
  'use strict';
  const SIZE = 6;
  const position = v => v.orient === 'H' ? v.col : v.row;
  const copy = cars => cars.map(v => ({ ...v }));
  function limits(cars, idx) {
    const v = cars[idx], horizontal = v.orient === 'H', lane = horizontal ? v.row : v.col;
    const blocked = new Set();
    for (let i = 0; i < cars.length; i++) {
      if (i === idx) continue;
      const w = cars[i];
      for (let k = 0; k < w.len; k++) {
        const r = w.row + (w.orient === 'V' ? k : 0), c = w.col + (w.orient === 'H' ? k : 0);
        if ((horizontal ? r : c) === lane) blocked.add(horizontal ? c : r);
      }
    }
    let low = position(v), high = low;
    while (low > 0 && !blocked.has(low - 1)) low--;
    while (high + v.len < SIZE && !blocked.has(high + v.len)) high++;
    return { low, high };
  }
  function slide(cars, idx, delta) {
    const v = cars[idx];
    if (!v || !Number.isInteger(delta) || !delta) return { cars, exited: false };
    const { low, high } = limits(cars, idx);
    const target = position(v) + delta;
    if ((target < 0 && low === 0) || (target > SIZE - v.len && high === SIZE - v.len)) {
      return { cars: cars.filter((_, i) => i !== idx), exited: true };
    }
    const to = Math.min(high, Math.max(low, target));
    if (to === position(v)) return { cars, exited: false };
    const next = copy(cars);
    next[idx][v.orient === 'H' ? 'col' : 'row'] = to;
    return { cars: next, exited: false };
  }
  const won = cars => cars.length === 0;
  // Removing an unobstructed car cannot make any of the other moves illegal.
  // If every exit is blocked, search for the shortest set of lane shifts to open one.
  function clearPlan(initial, maxStates = 10000) {
    let cars = copy(initial);
    const moves = [];
    while (cars.length) {
      const states = [{ cars, path: [] }];
      const seen = new Set();
      let found = null;
      for (let q = 0; q < states.length && q < maxStates && !found; q++) {
        const state = states[q], current = state.cars;
        for (let i = 0; i < current.length; i++) {
          const v = current[i], { low, high } = limits(current, i), pos = position(v);
          const delta = low === 0 ? -pos - 1 : high === SIZE - v.len ? SIZE - v.len - pos + 1 : 0;
          if (delta) {
            found = { cars: slide(current, i, delta).cars, path: [...state.path, [i, delta]] };
            break;
          }
          for (let to = low; to <= high && states.length < maxStates; to++) {
            if (to === pos) continue;
            const next = slide(current, i, to - pos).cars;
            const key = next.map(position).join(',');
            if (seen.has(key)) continue;
            seen.add(key);
            states.push({ cars: next, path: [...state.path, [i, to - pos]] });
          }
        }
      }
      if (!found) return null;
      moves.push(...found.path);
      cars = found.cars;
    }
    return moves;
  }
  function mount(levels, host) {
    const $ = id => document.getElementById(id);
    const board = $('allout-board');
    const palette = ['#60a5fa','#4ade80','#fbbf24','#c084fc','#38bdf8','#fb923c','#f472b6','#a3e635'];
    let index = 0, cars = [], undo = [], selected = '', pointer = null;
    try {
      const value = Number(localStorage.getItem('better-parking-allout-stage-v1'));
      index = Number.isInteger(value) && value >= 0 && value < levels.length ? value : 0;
    } catch (_) {}
    const zh = () => (document.documentElement.lang || navigator.language).toLowerCase().startsWith('zh');
    const msg = (cn, en) => zh() ? cn : en;
    function repaint() {
      const clear = won(cars), v = cars.find(c => c.id === selected);
      $('allout-stage').textContent = msg('清空停车场 · 第 ' + (index + 1) + ' 关', 'Clear the lot · Level ' + (index + 1));
      $('allout-count').textContent = clear ? msg('全部开出！', 'All clear!') : msg('剩余 ' + cars.length + ' 辆', cars.length + ' vehicles left');
      $('allout-next').hidden = !clear || index + 1 >= levels.length;
      $('allout-undo').disabled = !undo.length;
      $('allout-prev-move').disabled = !v;
      $('allout-next-move').disabled = !v;
      $('allout-prev-move').textContent = v?.orient === 'V' ? '↑' : '←';
      $('allout-next-move').textContent = v?.orient === 'V' ? '↓' : '→';
      const buttons = cars.map(car => {
        const b = document.createElement('button');
        b.type = 'button'; b.className = 'allout-car ' + (car.orient === 'V' ? 'vertical' : 'horizontal');
        b.style.setProperty('--x',car.col); b.style.setProperty('--y',car.row);
        b.style.setProperty('--w',car.orient === 'H' ? car.len : 1);
        b.style.setProperty('--h',car.orient === 'V' ? car.len : 1);
        b.style.setProperty('--car',car.color);
        b.setAttribute('aria-label',msg('第 ' + car.number + ' 辆车', 'Vehicle ' + car.number));
        b.setAttribute('aria-pressed',String(car.id === selected));
        b.textContent = car.orient === 'H' ? '↔' : '↕';
        b.addEventListener('click', () => { selected = car.id; selectControls(); });
        b.addEventListener('pointerdown', e => {
          if (!e.isPrimary || e.button !== 0) return;
          selected = car.id; selectControls();
          const { low, high } = limits(cars, cars.findIndex(k => k.id === car.id));
          const unit = board.clientWidth / SIZE, pos = position(car);
          pointer = { id: e.pointerId, car: car.id, x: e.clientX, y: e.clientY,
            min: (low - pos - (low === 0 ? .35 : 0)) * unit,
            max: (high - pos + (high === SIZE - car.len ? .35 : 0)) * unit };
          b.setPointerCapture(e.pointerId);
        });
        b.addEventListener('pointermove', e => {
          if (!pointer || pointer.id !== e.pointerId) return;
          const raw = car.orient === 'H' ? e.clientX - pointer.x : e.clientY - pointer.y;
          const amount = Math.min(pointer.max, Math.max(pointer.min, raw));
          b.style.transform = car.orient === 'H' ? 'translateX(' + amount + 'px)' : 'translateY(' + amount + 'px)';
        });
        b.addEventListener('pointerup', e => {
          b.style.transform = '';
          if (!pointer || pointer.id !== e.pointerId) return;
          const p = pointer; pointer = null;
          const units = (car.orient === 'H' ? e.clientX - p.x : e.clientY - p.y) / (board.clientWidth / SIZE);
          if (Math.abs(units) >= .33) {
            const sign = Math.sign(units);
            const { low, high } = limits(cars,cars.findIndex(k => k.id === p.car));
            const pos = position(car), edge = sign < 0 ? pos - low : high - pos;
            const delta = sign * Math.max(1, Math.abs(units) > edge + .32 ? edge + 1 : Math.round(Math.abs(units)));
            apply(p.car, delta);
          }
        });
        b.addEventListener('pointercancel', () => { pointer = null; b.style.transform = ''; });
        b.dataset.car = car.id;
        return b;
      });
      board.replaceChildren(...buttons);
    }
    function selectControls() {
      const v = cars.find(c => c.id === selected);
      for (const b of board.querySelectorAll('button')) b.setAttribute('aria-pressed',String(b.dataset.car === selected));
      $('allout-prev-move').disabled = !v; $('allout-next-move').disabled = !v;
      $('allout-prev-move').textContent = v?.orient === 'V' ? '↑' : '←';
      $('allout-next-move').textContent = v?.orient === 'V' ? '↓' : '→';
    }
    function apply(id, delta) {
      const r = slide(cars, cars.findIndex(v => v.id === id), delta);
      if (r.cars === cars) return;
      undo.push({ cars, selected });
      cars = r.cars;
      if (r.exited) selected = '';
      repaint();
    }
    function start() {
      pointer = null; selected = ''; undo = [];
      cars = levels[index].vehicles.map((v, i) => ({ ...v,id:'v'+i,number:i+1,color:palette[i%palette.length] }));
      try { localStorage.setItem('better-parking-allout-stage-v1',String(index)); } catch (_) {}
      repaint();
    }
    $('allout-prev-move').onclick = () => apply(selected, -1);
    $('allout-next-move').onclick = () => apply(selected, 1);
    $('allout-undo').onclick = () => {
      const prev = undo.pop(); if (!prev) return; ({ cars, selected } = prev); repaint();
    };
    $('allout-reset').onclick = start;
    $('allout-next').onclick = () => { if (won(cars) && index + 1 < levels.length) { index++; start(); } };
    $('allout-back').onclick = host.back;
    board.addEventListener('keydown', e => {
      const v = cars.find(c => c.id === selected || c.id === e.target.dataset.car);
      if (!v) return;
      const dirs = v.orient === 'H' ? ['ArrowLeft','ArrowRight'] : ['ArrowUp','ArrowDown'];
      if (!dirs.includes(e.key)) return;
      e.preventDefault(); apply(v.id, dirs.indexOf(e.key) === 0 ? -1 : 1);
    });
    function localize() {
      const labels = {
        'btn-allout': ['清空停车场','Clear the lot'],
        'btn-play': ['经典红车关卡','Classic red-car levels'],
        'parking-tagline': ['清空所有车辆，或挑战经典红车关卡。','Clear every vehicle or play the original red-car puzzles.'],
        'allout-back': ['‹ 返回','‹ Back'],
        'allout-undo': ['撤销','Undo'],
        'allout-reset': ['重来','Reset'],
        'allout-next': ['下一关','Next'],
        'allout-tip': ['没有护栏。沿车身方向拖出边缘；也可点车后用箭头。清空才算过关。','No barriers. Drag along the vehicle’s lane and out of the lot, or use the arrows. Clear every vehicle to win.'],
      };
      for (const [id,[cn,en]] of Object.entries(labels)) $(id).textContent = msg(cn,en);
    }
    localize();
    return { open() { localize(); if (!cars.length && !undo.length) start(); else repaint(); }, localize };
  }
  return { limits, slide, won, clearPlan, mount };
});
