/* Fixed-direction, tap-to-exit parking. Classic red-car levels are independent. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.ParkingAllOut = api;
})(globalThis, function () {
  'use strict';
  const SIZE = 6;
  const position = v => v.orient === 'H' ? v.col : v.row;
  const directions = { H: ['←', '→'], V: ['↑', '↓'] };
  const cardinal = { '←': ['左','left'], '→': ['右','right'], '↑': ['上','up'], '↓': ['下','down'] };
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
  // Assign a fixed facing by peeling cars from the existing levels. Prefer a route
  // that depended on another car leaving; keep the original layout and level order.
  function face(initial, variant = 0) {
    const result = initial.map(v => ({...v}));
    const open = result.map((car, i) => limits(result, i));
    const left = result.slice();
    while (left.length) {
      const choices = [];
      for (let i = 0; i < left.length; i++) {
        const car = left[i], j = result.indexOf(car), { low, high } = limits(left, i);
        if (low === 0) choices.push({ i, dir: -1, waits: open[j].low !== 0, travel: position(car), tie: (j + variant) % result.length });
        if (high === SIZE - car.len) choices.push({ i, dir: 1, waits: open[j].high !== SIZE - car.len, travel: SIZE - car.len - position(car), tie: (j + variant) % result.length });
      }
      if (!choices.length) return null;
      choices.sort((a,b) => Number(b.waits)-Number(a.waits) || b.travel-a.travel || a.tie-b.tie || a.dir-b.dir);
      const {i,dir} = choices[0];
      left[i].dir = dir;
      left.splice(i, 1);
    }
    return result;
  }
  function tryExit(cars, idx) {
    const car = cars[idx];
    if (!car || ![-1, 1].includes(car.dir)) return { cars, exited:false, gap:0, travel:0 };
    const { low, high } = limits(cars, idx), pos = position(car);
    const forward = car.dir > 0;
    const gap = forward ? high - pos : pos - low;
    const exited = forward ? high === SIZE - car.len : low === 0;
    return { cars:exited ? cars.filter((_,i) => i !== idx) : cars, exited, gap,
      travel:exited ? (forward ? SIZE - pos : pos + car.len) * car.dir : 0 };
  }
  const won = cars => cars.length === 0;
  function vehicleSvg(car) {
    const vertical = car.orient === 'V';
    const rotation = vertical ? (car.dir > 0 ? 'translate(80 0) rotate(90)' : 'translate(0 180) rotate(-90)') :
      (car.dir < 0 ? 'translate(180 80) rotate(180)' : '');
    return '<svg viewBox="0 0 '+(vertical?'80 180':'180 80')+'" preserveAspectRatio="none" aria-hidden="true" focusable="false"><g transform="'+rotation+'">'+
      '<path fill="#080d12" d="M29 7h25v9H29zm95 0h25v9h-25zM29 64h25v9H29zm95 0h25v9h-25z"/>'+
      '<path fill="currentColor" stroke="#0a121a" stroke-width="2" d="M20 11h132c14 0 22 10 22 22v14c0 12-8 22-22 22H20C9 69 4 63 4 52V28c0-11 5-17 16-17z"/>'+
      '<path fill="#12232f" d="M39 20h74l22 10v20l-22 10H39l-16-10V30z"/>'+
      '<path fill="currentColor" d="M49 24h47l14 8v16l-14 8H49z"/>'+
      '<path fill="#eff8fc" d="M160 20h8v9h-10zm-2 31h10v9h-8z"/>'+
      '<path fill="#9b293e" d="M8 22h7v10H8zm0 26h7v10H8z"/>'+
      '<path fill="none" stroke="#102333" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" d="M141 40h23m-8-7 8 7-8 7"/>'+
      '<path class="allout-spark" fill="none" stroke="#ffe3a1" stroke-width="4" stroke-linecap="round" d="M166 38l10-7m-9 9h10m-11 2 10 7"/>'+
      '</g></svg>';
  }
  function mount(levels, host) {
    const $ = id => document.getElementById(id), board = $('allout-board');
    const palette = ['#64d3c2','#efae71','#8faaf5','#dda9ed','#d9d286','#ed90a1','#98c8eb','#a6d48d'];
    let index = 0, cars = [], undo = [], active = null, initialized = false;
    try {
      const saved = Number(localStorage.getItem('better-parking-allout-stage-v1'));
      if (Number.isInteger(saved) && saved >= 0 && saved < levels.length) index = saved;
    } catch (_) {}
    const zh = () => (document.documentElement.lang || navigator.language).toLowerCase().startsWith('zh');
    const msg = (cn, en) => zh() ? cn : en;
    const status = (cn,en,impact=false) => {
      const el = $('allout-feedback');
      el.textContent = msg(cn,en); el.classList.toggle('impact', impact);
    };
    function repaint() {
      const clear = won(cars);
      $('allout-stage').textContent = msg('第 ' + (index+1) + ' 关','Level ' + (index+1));
      $('allout-count').textContent = msg('剩余 '+cars.length+' 辆',cars.length+' left');
      $('allout-next').hidden = !clear || index+1>=levels.length;
      $('allout-undo').disabled = !undo.length;
      board.classList.toggle('cleared', clear);
      board.replaceChildren(...cars.map(car => {
        const b = document.createElement('button');
        b.type='button'; b.className='allout-car';
        b.style.setProperty('--x',car.col); b.style.setProperty('--y',car.row);
        b.style.setProperty('--w',car.orient==='H'?car.len:1);
        b.style.setProperty('--h',car.orient==='V'?car.len:1);
        b.style.setProperty('--car',car.color);
        const [cn,en]=cardinal[directions[car.orient][car.dir>0?1:0]];
        b.setAttribute('aria-label',msg('车辆 '+car.number+'，向'+cn+'开','Vehicle '+car.number+', heads '+en));
        b.innerHTML=vehicleSvg(car);
        b.onclick=()=>attempt(car.id,b);
        return b;
      }));
    }
    const transform = (car,px) => 'translate'+(car.orient==='H'?'X':'Y')+'('+px+'px)';
    function stopAnimation(){
      const prev=active; active=null;
      if(prev?.animation)prev.animation.cancel();
    }
    function attempt(id,b) {
      if(active)return;
      const idx=cars.findIndex(v=>v.id===id), car=cars[idx];
      if(!car)return;
      const r=tryExit(cars,idx), reduced=typeof matchMedia==='function'&&matchMedia('(prefers-reduced-motion: reduce)').matches;
      const focused=document.activeElement===b;
      if(!r.exited)status('前面有车，先移开它','Another car is in the way',true);
      const token={animation:null};active=token;
      const finish=()=>{
        if(active!==token)return;
        active=null;
        if(!r.exited){b.classList.remove('bump');return;}
        undo.push(cars);cars=r.cars;repaint();
        status(won(cars)?'全部开出，过关！':'已驶出一辆',won(cars)?'Lot cleared!':'Vehicle exited');
        if(focused)(won(cars)?($('allout-next').hidden?$('allout-reset'):$('allout-next')):board.querySelector('button'))?.focus();
      };
      if(reduced||typeof b.animate!=='function'){finish();return;}
      const unit=board.clientWidth/SIZE;
      if(r.exited){
        b.classList.add('driving');
        token.animation=b.animate([{transform:transform(car,0)},{transform:transform(car,r.travel*unit)}],
          {duration:Math.min(460,230+Math.abs(r.travel)*27),easing:'cubic-bezier(.45,.02,.76,.76)',fill:'forwards'});
      }else{
        b.classList.add('bump');
        const touch=car.dir*(r.gap*unit+Math.min(5,unit*.12));
        token.animation=b.animate([{transform:transform(car,0)},{transform:transform(car,touch),offset:.58},
          {transform:transform(car,Math.max(0,Math.abs(touch)-4)*car.dir),offset:.73},{transform:transform(car,0)}],
          {duration:320,easing:'linear'});
      }
      token.animation.onfinish=finish;
    }
    function start() {
      if(!levels.length)return;
      stopAnimation();undo=[];
      const setup=face(levels[index].vehicles,index);
      if(!setup){cars=[];repaint();$('allout-next').hidden=true;status('这一关无法载入','Level unavailable',true);return;}
      cars=setup.map((v,i)=>({...v,id:'v'+i,number:i+1,color:v.target?'#ef8588':palette[i%palette.length]}));
      initialized=true;
      try { localStorage.setItem('better-parking-allout-stage-v1',String(index)); } catch (_) {}
      repaint();status('点车，沿车头方向驶出','Tap a car to drive it forward');
    }
    $('allout-undo').onclick=()=>{
      const prev=undo.pop();if(!prev)return;stopAnimation();cars=prev;repaint();status('已恢复上一辆','Last vehicle restored');
    };
    $('allout-reset').onclick=start;
    $('allout-next').onclick=()=>{if(won(cars)&&index+1<levels.length){index++;start();}};
    $('allout-back').onclick=()=>{stopAnimation();host.back();};
    function localize(){
      const labels={
       'btn-allout':['清空停车场','Clear the lot'],'btn-play':['经典红车关卡','Classic red-car levels'],
       'parking-tagline':['清空所有车辆，或挑战经典红车关卡。','Clear every vehicle or play the original red-car puzzles.'],
       'allout-heading':['清空停车场','Clear the lot'],'allout-back':['‹ 返回','‹ Back'],'allout-undo':['撤销','Undo'],'allout-reset':['重来','Reset'],
       'allout-next':['下一关','Next'],'allout-tip':['箭头就是车头。没有护栏，清空所有车辆过关。','Arrows show the heading. No barriers: move every vehicle out.'],
      };
      for(const [id,[cn,en]] of Object.entries(labels))$(id).textContent=msg(cn,en);
      board.setAttribute('aria-label',msg('停车场，点击车辆尝试驶出','Parking lot, tap a vehicle to attempt to exit'));
    }
    localize();
    return {open(){localize();if(!initialized)start();else{repaint();if(won(cars))status('全部开出，过关！','Lot cleared!');}},localize};
  }
  return { face, tryExit, won, mount };
});
