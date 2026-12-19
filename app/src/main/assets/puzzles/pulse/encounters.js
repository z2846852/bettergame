/* Standalone stage rules and tactical actions. No persistent state or UI. */
(function(root){
'use strict';
const CHALLENGES = ['全员生还','六回合内','存活四人','四回合内','全员半血以上','八回合内'];
const MAP = [
  ['潮声初试','我方前排受浪涌加持，伤害提高 25%。',0],
  ['潮汐壁障','敌方两名前排带盾入场，先破盾再集火。',1],
  ['沉船秘宝','敌方治疗者会额外治疗受伤最重的队友。',2],
  ['逆流而上','我方后排攻击增强，前排负责拖住。',3],
  ['风暴之眼','双方攻击满血目标时，第一击更重。',1],
  ['海峡封锁','海湾领主每次行动后为残血友军加盾。',5],
  ['荆棘小径','敌人挨打后反弹少量伤害，护盾可以吸收。',2],
  ['树顶猎手','敌方后排更加致命，优先标记远处的敌人。',1],
  ['百花泉','双方的治疗效果提升一半。',0],
  ['雾隐孢子','敌人首回合在攻击后，给我方最强者施加虚弱。',2],
  ['林中火种','我方越少人，幸存者的反击越猛。',1],
  ['古树之心','领主每次行动后从我方前排汲取生命。',5],
  ['冰川裂缝','攻击带盾目标时，伤害提高五成。',1],
  ['极光共振','我方治疗者行动后，给最虚弱的队友加盾。',4],
  ['封冻水面','全场治疗减半，护盾收益提高五成。',2],
  ['镜面折射','我方连锁与群攻角色攻击时威力更强。',3],
  ['雪线危机','敌人雪崩般压进，第三回合起攻击上升。',1],
  ['永冻王庭','领主受击后会给自己叠一层冰甲。',5],
  ['余烬行军','我方单体强攻和破甲角色攻击大幅提升。',1],
  ['沙漠蜃景','敌方后排带盾，我方前排获得攻击加成。',2],
  ['炽热绿洲','每次治疗附带等量额外生命回复。',0],
  ['双星凌日','我方奇数回合占优，敌方偶数回合占优。',3],
  ['落日追猎','对生命低于一半的目标造成额外伤害。',2],
  ['砂海巨兽','领主血量低于一半后，每次出手波及我方全体。',5],
  ['长夜序幕','我方全员带盾入场，敌人首回合更强。',0],
  ['逐月之战','双方后排都能打出更重的攻击。',1],
  ['暗潮回响','敌方击中虚弱目标时会为自己回血。',2],
  ['天幕破碎','双方队员攻击时都会先击穿护盾。',3],
  ['星光守望','我方每次击倒敌人都会为队友恢复生命。',0],
  ['日蚀之主','领主随阵亡的敌人变强，半血后还会汲取生命。',5]
].map(([name,rule,goal],i)=>({n:i+1,name,rule,goal,challenge:CHALLENGES[goal]}));
// This new spirit layer never renames, replaces or consumes a teammate.
const GUARDS=[
  ['潮甲龟','潮壁','guard',.18,'全队立刻获得 18% 护盾','#62e5ec'],
  ['逐焰狐','追焰','bolt',2.85,'集火一名敌人，附加虚弱','#ff9c49'],
  ['春枝鹿','花息','life',.20,'全队恢复 20% 生命','#a1f994'],
  ['星帷鸮','星锁','hex',1.1,'打击并虚弱所有后排','#e4a2ff'],
  ['闪电猞','连电','arc',1.45,'电击三名敌人，优先集火目标','#ffe283'],
  ['森棘豚','铁森','guard',.29,'保护前排，增加 29% 护盾','#c6ed71'],
  ['霜刃豹','霜牙','snipe',3.65,'绕过前排，追击最虚弱的后排','#87e1ff'],
  ['苍岚隼','风刃','wave',2.0,'横扫敌方前排，双倍伤害','#8eb4ff'],
  ['日冕鹤','黎明','life',.15,'全队恢复 15% 生命并净化虚弱','#ffed9a'],
  ['熔岩犀','焚甲','pierce',2.55,'先碎盾，再重击集火目标','#ff8445'],
  ['弦月狼','月蚀','finish',2.15,'斩击残血敌人，半血以下伤害翻倍','#bed7ff'],
  ['蚀夜龙','终夜','storm',1.05,'全体伤害，虚弱敌方最强者','#d998ff']
].map(([name,skill,kind,k,desc,color],id)=>({name,skill,kind,k,desc,color,id}));
function options(stage) {
  // A different attack / support pairing at each encounter. The third slot
  // is an alternate answer to the local rule, not a paid unlock.
  return [
    [1,0,2],[9,2,7],[6,3,0],[4,2,7],[1,0,11],[9,2,4],
    [0,8,7],[3,6,5],[2,1,8],[8,4,0],[7,2,10],[3,1,5],
    [9,7,0],[8,2,10],[5,0,1],[4,7,11],[3,2,6],[9,0,10],
    [1,9,2],[7,6,0],[2,8,11],[5,10,4],[10,2,0],[8,9,1],
    [0,7,3],[6,11,5],[8,1,3],[7,6,4],[10,2,9],[1,11,8]
  ][stage-1];
}
function mark(stage,turns,units) {
  const living=units.slice(0,5).filter(u=>u.hp>0);
  return [living.length===5,turns<=6,living.length>=4,turns<=4,
    living.length===5&&living.every(u=>u.hp*2>=u.max),turns<=8][MAP[stage-1].goal];
}
function initial(stage,allies,foes) {
  const protect=(arr,f)=>arr.forEach(u=>u.shield=Math.floor(u.max*f));
  if(stage===2)protect(foes.slice(0,2),.24);
  if(stage===20)protect(foes.slice(2),.18);
  if(stage===25)protect(allies,.28);
}
function factor(stage,a,t,turn,own) {
  const player=a.slot<5, back=a.slot%5>=2;
  switch(stage){
    case 1: return player&&!back?1.25:1;
    case 4: return player&&back?1.45:1;
    case 5: return t.hp===t.max?1.3:1;
    case 8: return !player&&back?1.2:1;
    case 11:return player?1+(5-own.length)*.22:1;
    case 13:return t.shield?1.5:1;
    case 16:return player&&[4,7,11].includes(a.id)?1.6:1;
    case 17:return !player&&turn>=3?1.17:1;
    case 19:return player&&[1,9].includes(a.id)?1.55:1;
    case 20:return player&&!back?1.25:1;
    case 22:return (turn%2===1)===player?1.38:1;
    case 23:return t.hp*2<t.max?1.45:1;
    case 25:return !player&&turn===1?1.4:1;
    case 26:return back?1.5:1;
    case 30:return a.leader?1+(5-own.length)*.12:1;
    default:return 1;
  }
}
// Each tell names its counter and the row it actually affects. The first
// warning is a regular action in rounds 1, 3, 5 ...; the next turn is the strike.
// Only pre-existing stage-specific attacks are replaced, never player actions.
const TACTICS={
  6:{slot:5,mode:'break',aim:'lane',name:'海甲冲撞',tip:'锁定首领，用焚甲破掉蓄力甲；冲撞会瞄准右前排。',retry:'先点首领锁定，看到「蓄力」再用焚甲。',k:1.5,alt:'右前排'},
  8:{slot:7,mode:'control',aim:'rearOne',name:'树冠猎击',tip:'猎手盯血量比例最低的后排。用星锁让后排猎手虚弱，或把能撑住的人放后排。',retry:'用星锁虚弱后排猎手；也可把站得住的人放在后排。',k:1.5,alt:'后排'},
  12:{slot:5,mode:'cover',aim:'lane',name:'根须汲取',tip:'古树盯右前排。铁森先保护前排，生命损失越少，领主回得越少。',retry:'右前排放护甲队员，预警后再开铁森。',k:1.48,alt:'右前排',drain:true},
  18:{slot:5,mode:'break',aim:'front',name:'冰甲碾压',tip:'看到冰甲蓄力就点首领，焚甲打断它的前排横扫。',retry:'焚甲留给首领冰甲，不要第一拍就用掉。',k:1.05,alt:'前排'},
  24:{slot:5,mode:'cover',aim:'all',name:'砂暴震荡',tip:'首领压到半血后会预告全场砂暴。全队攒甲，或事后用黎明抬血。',retry:'半血前留一次黎明，等砂暴打完再补全队生命。',k:.57,alt:'全队',low:true},
  30:{slot:5,mode:'control',aim:'rear',name:'日蚀反噬',tip:'第三回合起盯后排。锁定首领后用追焰虚弱，可打断这一击。',retry:'追焰别交给前排杂兵，等日蚀首领亮预警再锁定。',k:.78,alt:'后排',begin:3,drain:true}
};
const tactic=stage=>TACTICS[stage]||null;
const api={MAP,GUARDS,options,mark,initial,factor,tactic};
if(typeof module!=='undefined')module.exports=api;else root.Encounters=api;
})(this);

