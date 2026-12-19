/* Better Game: offline home shelf only. Upstream games, paths and saves are unchanged. */
(function(){
  "use strict";
  const grid=document.getElementById("games-grid");
  if(!grid||document.getElementById("better-shelf"))return;
  const storageKey="better.web48.recent.v1";
  const titleLink=/^[a-z0-9-]+\/$/;
  const touchGuide=Object.freeze({
  "2048": "在棋盘滑动合并同数，先把最大的数留在一角。",
  "ant-flap": "轻点续飞，先穿过 5 对柱子。",
  "ant-jump": "往左右拖动对准下一块平台，先爬到 10 米。",
  "block-drop": "用底部按钮左右挪、旋转和下落，先消一整行。",
  "breakout": "拖挡板接球；球还在板上时轻点发球，先清掉最下面一排砖。",
  "paddle-duel": "拖挡板拦球，先在简单难度赢一球。",
  "stack-tower": "方块对齐时点一下，先连着叠稳 5 层。",
  "whack-a-mole": "只点冒头的目标，试着连续命中 5 次。",
  "snake": "滑动转向，先吃 3 颗果子而不撞墙或咬到自己。",
  "tic-tac-toe": "点空格下棋，第一局先试着抢中心或角。",
  "connect-four": "点一列落子，试试造出两个不同位置的连四机会。",
  "minesweeper": "短按揭开，长按插旗；先用 9×9 试出一块安全区。",
  "memory-match": "点两张配对，先记住一对翻错的位置，等下一次用上。",
  "star-defender": "拖动战机走位，先守住第一波。",
  "dino-run": "按跳跃越过障碍，必要时按住低身，先过 3 个障碍。",
  "piano-tap": "跟着黑键下落及时点中，不用抢点空白区域。",
  "cross-road": "点按或滑动迈步，先等车间出现空当，再过第一条车道。",
  "slide-puzzle": "拖或点与空位相邻的数字块，从 3×3 拼好第一排。",
  "fruit-slice": "按住滑过水果，先试一次连切，注意避开炸弹。",
  "bubble-shooter": "拖动瞄准再松手，先凑出一组同色泡泡。",
  "sudoku": "点空白格，再点数字键；先补一个只有唯一答案的格。",
  "merge-drop": "左右移动落点再松手，先让相同水果合并一次。",
  "water-sort": "点起始试管，再点目标试管，先装出一管同色。",
  "slingshot": "向后拉弹丸、松手，先用小力度修正方向。",
  "helix-drop": "左右拖动转塔，先让球对准缺口，别碰危险色。",
  "gem-match": "交换相邻宝石凑三颗，先找一个能接着再消一组的位置。",
  "maze-muncher": "用方向键或滑动转弯，先吃一条短通道的豆子再绕开追兵。",
  "air-hockey": "拖球拍在己方半场挡球，用偏一点的击球线路试试反弹。",
  "reversi": "点有提示的位置落子，先拿角，不只追求一手翻得多。",
  "battleship": "布完船或点随机布阵，再点开战去试射敌方格子。",
  "sokoban": "用方向按钮或滑动推箱子，推之前先想它最后从哪侧进目标。",
  "lights-out": "点一格会影响相邻灯，先试着熄掉一整行。",
  "hanoi": "先点塔上的顶盘，再点目标柱；大盘不能放在小盘上。",
  "pipe-connect": "轻点转动管块，从入口沿着能接上的管路找出口。",
  "rush-hour": "只能沿车身方向拖车，先确认挡在出口前的是哪辆。",
  "mahjong-link": "点两张相同牌；先从外边缘开始找能连过去的一对。",
  "nonogram": "按行列提示填格，先解决数字总长刚好占满的一行。",
  "checkers": "点自己的棋子，再点可走的格；先看看有没有必须吃的子。",
  "snakes-ladders": "点掷骰走棋，先认清哪些格子上梯、哪些会滑下去。",
  "hoop-shot": "拖动瞄准再松手，第一球观察落点、下一球只微调力度。",
  "mini-golf": "反方向拉球、松手，先用轻杆避开障碍。",
  "helicopter": "按住上升，松手下降，试着让机身留在通道中间。",
  "balloon-pop": "直接点气球，先命中一个，再追下一串。",
  "simon-says": "等灯光和声音提示完，再按原来的顺序复现。",
  "gomoku": "轻点棋盘落子，先留心对面有没有未封住的一排三子。",
  "mancala": "点己方棋坑撒种，试让最后一粒刚好落进自己的得分槽。",
  "bowling": "拖动瞄准并松手出球，第一投先尝试打中头瓶。",
  "penalty-kick": "直接点球门分区射门；当守门员时，也点要扑向的分区。"
});
  const quickGroups=[
    [["snake","先稳稳吃到三颗果子","Eat three fruit without trapping yourself."],
     ["breakout","先用板边改变球路","Use the edge of the paddle to change the ball angle."],
     ["cross-road","先过第一排车道","Make it past the first lane of traffic."],
     ["piano-tap","先跟上第一串黑键","Keep up with the first run of dark tiles."]],
    [["2048","先把最大的格子留在角上","Keep the largest tile tucked into a corner."],
     ["water-sort","先把一整管变成同色","Finish one tube of a single color."],
     ["sokoban","先想好箱子最后一步再推","Plan the last push before you move a box."],
     ["lights-out","先观察按一个灯会影响谁","Notice which neighbors a press changes."]],
    [["reversi","先别急着吃多，试试占角","Try taking a corner instead of chasing early pieces."],
     ["connect-four","做一个对面挡不完的双威胁","Build two winning lines they cannot both block."],
     ["mancala","试一手让最后一颗落进自己的得分槽","Try to end a move in your own store."],
     ["gomoku","先找对方有没有连成三颗","Check for an opponent's three-in-a-row threat."]]
  ];
  const isZh=()=>/^zh/i.test(window.WG?.current?.()||document.documentElement.lang);
  const lang=(zh,en)=>isZh()?zh:en;
  const node=(tag,cls,parent)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(parent)parent.appendChild(e);return e;};
  const box=node("section");box.id="better-shelf";box.setAttribute("aria-labelledby","better-shelf-title");
  grid.before(box);
  const head=node("h3","",box);head.id="better-shelf-title";
  const intro=node("p","",box);
  const row=node("div","better-row",box);
  const searchRow=node("div","better-search",row);
  const search=node("input","",searchRow);search.type="search";search.autocomplete="off";search.maxLength=80;
  const clear=node("button","",searchRow);clear.type="button";
  const next=node("button","",row);next.type="button";
  const picks=node("div","better-picks",box);
  const recentTitle=node("small","",box);
  const recentRow=node("div","better-recent",box);
  const guide=node("details","better-guide",box);
  const guideTitle=node("summary","",guide);
  const guideRow=node("div","better-row",guide);
  const guideSelect=node("select","",guideRow);
  const guidePlay=node("a","",guideRow);
  const tip=node("p","",guide);tip.setAttribute("role","status");
  const status=node("p","better-result",box);status.setAttribute("role","status");status.setAttribute("aria-live","polite");
  let recents=[];
  try{
    const a=JSON.parse(localStorage.getItem(storageKey)||"[]");
    if(Array.isArray(a))recents=a.filter(x=>typeof x==="string"&&/^[a-z0-9-]+$/.test(x)).slice(0,4);
  }catch(_){}
  const day=new Date(), offset=day.getFullYear()*366+day.getMonth()*31+day.getDate();
  let rotation=0, queued=false;
  function cards(){
    const m=new Map();
    for(const a of grid.querySelectorAll(".card")){
      const href=a.getAttribute("href")||"";
      if(!titleLink.test(href))continue;
      const id=href.slice(0,-1);
      m.set(id,{id,href,a,name:a.querySelector(".name")?.textContent.trim()||id});
    }
    return m;
  }
  function record(id){
    recents=[id,...recents.filter(x=>x!==id)].slice(0,4);
    try{localStorage.setItem(storageKey,JSON.stringify(recents));}catch(_){}
  }
  function item(container,game,note){
    const a=node("a","",container);
    a.href=game.href;
    a.dataset.betterGame=game.id;
    node("b","",a).textContent=game.name;
    if(note)node("small","",a).textContent=note;
  }
  function showTip(){
    const game=cards().get(guideSelect.value);
    if(!game)return;
    tip.textContent=isZh()?(touchGuide[game.id]||""):(game.a.querySelector(".desc")?.textContent||"");
    guidePlay.href=game.href;guidePlay.dataset.betterGame=game.id;
    guidePlay.textContent=lang("玩这一款","Open game");
  }
  function fillGuide(m){
    const selection=guideSelect.value;
    const options=[];
    for(const g of m.values()){
      const option=node("option");option.value=g.id;option.textContent=g.name;options.push(option);
    }
    guideTitle.textContent=lang("48 款触屏指南","Touch controls for all 48");
    guideSelect.setAttribute("aria-label",lang("选择游戏查看触屏指南","Select a game for touch tips"));
    if(options.length!==guideSelect.options.length||options.some((o,i)=>o.value!==guideSelect.options[i]?.value||o.textContent!==guideSelect.options[i]?.textContent)){
      guideSelect.replaceChildren(...options);
      if(m.has(selection))guideSelect.value=selection;
    }
    showTip();
  }
  function shelves(){
    head.textContent=lang("换个玩法","Try a different kind of game");
    intro.textContent=lang("一款练反应，一款动脑，一款跟电脑过招。点开就玩，不联网。","One reflex game, one puzzle and one strategy game. Open any to play offline.");
    search.placeholder=lang("搜 48 款游戏","Search all 48 games");
    search.setAttribute("aria-label",search.placeholder);
    clear.textContent=lang("清除","Clear");
    next.textContent=lang("换三款","Pick three more");
    recentTitle.textContent=lang("最近打开（不等于续玩存档）","Recently opened (not a saved session)");
    const m=cards();picks.replaceChildren();recentRow.replaceChildren();fillGuide(m);
    quickGroups.forEach((group,i)=>{
      const [id,zh,en]=group[(offset+rotation+i)%group.length], game=m.get(id);
      if(game)item(picks,game,lang(zh,en));
    });
    for(const slug of recents){const game=m.get(slug);if(game)item(recentRow,game);}
    recentTitle.hidden=recentRow.childElementCount===0;
    recentRow.hidden=recentTitle.hidden;
  }
  function filter(){
    const q=search.value.normalize("NFKC").trim().toLocaleLowerCase();
    let shown=0;
    for(const g of cards().values()){
      const visible=!q || (g.name+" "+g.id+" "+(g.a.querySelector(".desc")?.textContent||"")).normalize("NFKC").toLocaleLowerCase().includes(q);
      g.a.dataset.betterQuery=visible?"show":"hide";
      if(visible&&!g.a.classList.contains("hidden"))shown++;
    }
    clear.hidden=!q;
    status.textContent=q ? lang(shown?"当前分类找到 "+shown+" 款":"当前分类没有匹配。试试「全部」。",shown?shown+" matches in this category":"No matches in this category; try All.") : "";
  }
  function refresh(){
    if(queued)return;
    queued=true;
    queueMicrotask(()=>{queued=false;shelves();filter();});
  }
  new MutationObserver(refresh).observe(grid,{childList:true,attributes:true,attributeFilter:["class"],subtree:true});
  window.WG?.onChange?.(refresh);
  guideSelect.addEventListener("change",showTip);
  search.addEventListener("input",filter);
  clear.addEventListener("click",()=>{search.value="";filter();search.focus();});
  next.addEventListener("click",()=>{rotation++;shelves();});
  box.addEventListener("click",e=>{const a=e.target.closest("a[data-better-game]");if(a&&cards().has(a.dataset.betterGame))record(a.dataset.betterGame);});
  grid.addEventListener("click",e=>{const a=e.target.closest("a.card");const href=a?.getAttribute("href")||"";if(titleLink.test(href))record(href.slice(0,-1));});
  window.addEventListener("pageshow",refresh);
  refresh();
})();
