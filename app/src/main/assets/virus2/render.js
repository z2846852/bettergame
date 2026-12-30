/* Virus 2 – illustrated adventure. Local art is optional; original procedural primitives are fallbacks.
 * No game-state mutation, external network, fonts or old-game dependencies. */
(function (g) {
  'use strict';
  const V2 = g.V2 = g.V2 || {};
  const TAU = Math.PI * 2, W = 480, H = 800;
  const C = {ink:'#07131e',mint:'#76fbe0',ice:'#c7fff6',cyan:'#4de2ff',coral:'#ff705f',red:'#ff4362',gold:'#ffd67c',violet:'#c5a1ff',green:'#85efa6',paper:'#edffff'};
  const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
  const num=(v,d=0)=>Number.isFinite(v)?v:d;
  const round=(ctx,x,y,w,h,r=6)=>{r=Math.min(r,w/2,h/2);ctx.beginPath();ctx.moveTo(x+r,y);ctx.arcTo(x+w,y,x+w,y+h,r);ctx.arcTo(x+w,y+h,x,y+h,r);ctx.arcTo(x,y+h,x,y,r);ctx.arcTo(x,y,x+w,y,r);ctx.closePath();};
  function poly(ctx,n,r,rot=0){ctx.beginPath();for(let i=0;i<n;i++){let a=rot+i*TAU/n;let x=Math.cos(a)*r,y=Math.sin(a)*r;i?ctx.lineTo(x,y):ctx.moveTo(x,y);}ctx.closePath();}
  function circle(ctx,x,y,r){ctx.beginPath();ctx.arc(x,y,Math.max(.01,r),0,TAU);}
  function fmt(v){v=Math.max(0,num(v));if(v>=1e12)return(v/1e12).toFixed(v>=1e13?0:1)+'T';if(v>=1e9)return(v/1e9).toFixed(v>=1e10?0:1)+'B';if(v>=1e6)return(v/1e6).toFixed(v>=1e7?0:1)+'M';if(v>=1e3)return(v/1e3).toFixed(v>=1e4?0:1)+'k';return String(Math.ceil(v));}
  const typeColor=t=>({mote:C.coral,dart:C.gold,bulwark:C.cyan,medic:C.green,volatile:C.red,prism:C.violet,queen:C.coral,lantern:C.gold,drift:C.cyan}[t]||C.coral);
  const effects={fire:['#ffad79','灼烧'],frost:['#9bdeff','减速'],shock:['#d5adff','感电'],fracture:['#ffd785','破甲'],physical:['#e0fff0','']};
  const statusKeys=['fire','frost','shock','fracture'];
  const ART_CELLS=['player','mote','dart','bulwark','medic','volatile','prism','queen','lantern','drift','xp','heal','energy','chest','attack','ring'];
  const weaponColor=t=>t==='arc'?C.cyan:t==='lance'?'#f7a6db':t==='nova'?'#ff987c':t==='mine'?C.gold:/orbit|blade/.test(t||'')?C.mint:/implos|singul|seed/.test(t||'')?C.violet:C.gold;

  class Renderer {
    constructor(canvas) {
      this.canvas=canvas;this.ctx=canvas.getContext('2d',{alpha:false});
      if(!this.ctx)throw new Error('Virus 2 needs Canvas 2D');
      this.t=0;this.fx=[];this.dust=[];this.float=[];this.telegraphs=[];this.shake=0;this.flash=0;this.breachFlash=0;this.shipTrail=[];this.seed=23719;this.hitSerial=0;this.focusHit=null;
      this.options={};this.background=null;this.oldW=0;this.oldH=0;
      for(let i=0;i<68;i++)this.dust.push({x:this.rand()*W,y:this.rand()*H,r:.5+this.rand()*1.4,s:7+this.rand()*24,a:.12+this.rand()*.4});
      this.resize();this.art=Object.create(null);this.spriteCells=null;this.loadArtwork();
    }
    loadArtwork(){
      if(typeof g.Image!=='function')return;
      const backdrop=new g.Image();backdrop.onload=()=>{if(backdrop.naturalWidth&&backdrop.naturalHeight)this.art.arena=backdrop;};backdrop.src='art/arena.webp';
      const atlas=new g.Image();atlas.onload=()=>{
        const iw=atlas.naturalWidth,ih=atlas.naturalHeight;if(iw<16||ih<16)return;
        const cw=iw/4,ch=ih/4;
        const cells=Object.create(null);for(let i=0;i<ART_CELLS.length;i++){const col=i%4,row=Math.floor(i/4),x0=Math.floor(col*cw),y0=Math.floor(row*ch);cells[ART_CELLS[i]]=[x0,y0,Math.floor((col+1)*cw)-x0,Math.floor((row+1)*ch)-y0];}
        // Trim the transparent gutter once. The atlas itself stays lossless on disk;
        // cropping avoids scaling the collision feel by whatever padding art generated.
        try{const buffer=g.document.createElement('canvas');buffer.width=iw;buffer.height=ih;
          const ctx=buffer.getContext('2d',{willReadFrequently:true});ctx.drawImage(atlas,0,0);
          const data=ctx.getImageData(0,0,iw,ih).data;
          for(const key of ART_CELLS){const [sx,sy,w,h]=cells[key];let x0=w,y0=h,x1=-1,y1=-1;
            for(let yy=0;yy<h;yy++)for(let xx=0;xx<w;xx++)if(data[((sy+yy)*iw+sx+xx)*4+3]>15){x0=Math.min(x0,xx);x1=Math.max(x1,xx);y0=Math.min(y0,yy);y1=Math.max(y1,yy);}
            if(x1>=x0&&y1>=y0){x0=Math.max(0,x0-3);y0=Math.max(0,y0-3);x1=Math.min(w-1,x1+3);y1=Math.min(h-1,y1+3);cells[key]=[sx+x0,sy+y0,x1-x0+1,y1-y0+1];}else delete cells[key];
          }
        }catch(_){/* Same-origin Android asset handler supports alpha reads; untrimmed cells also work. */}
        this.spriteCells=cells;this.art.atlas=atlas;
      };atlas.src='art/sprites.png';
    }
    sprite(name,x,y,size){
      const image=this.art.atlas,cell=this.spriteCells?.[name];if(!image||!cell)return false;
      const [sx,sy,sw,sh]=cell,scale=size/Math.max(sw,sh),w=sw*scale,h=sh*scale;
      this.ctx.drawImage(image,sx,sy,sw,sh,x-w/2,y-h/2,w,h);return true;
    }
    rand(){this.seed=(Math.imul(this.seed,1664525)+1013904223)>>>0;return this.seed/4294967296;}
    resize(){
      const rect=this.canvas.getBoundingClientRect?this.canvas.getBoundingClientRect():null;
      const cssW=rect&&rect.width>0?rect.width:W, cssH=rect&&rect.height>0?rect.height:H;
      const dpr=Math.min(2,Math.max(1,num(g.devicePixelRatio,1)));
      const width=Math.round(cssW*dpr),height=Math.round(cssH*dpr);
      if(this.canvas.width!==width)this.canvas.width=width;
      if(this.canvas.height!==height)this.canvas.height=height;
      this.scale=Math.min(width/W,height/H);this.ox=(width-W*this.scale)/2;this.oy=(height-H*this.scale)/2;
      this.oldW=width;this.oldH=height;
    }
    burst(x,y,color,n=12,power=1){
      if(this.low)n=Math.ceil(n*.45);
      for(let i=0;i<n;i++){const a=this.rand()*TAU,s=(40+this.rand()*130)*power,life=.15+this.rand()*.32;this.fx.push({type:'spark',x,y,vx:Math.cos(a)*s,vy:Math.sin(a)*s,life,max:life,color,r:1.6+this.rand()*2.5});}
      if(this.fx.length>700)this.fx.splice(0,this.fx.length-700);
    }
    ring(x,y,color,r=45,life=.32,type='ring'){this.fx.push({type,x,y,color,r,life,max:life});}
    damageSlot(x,y,crit,serial,player){
      // Keep complete readouts inside the arena, not just the center of the glyphs.
      // Search only around the real impact; faraway enemies must not look hit.
      const margin=crit?43:35,first=serial%2?1:-1;let best,bestCost=Infinity;
      for(const dy of [0,-23,-46,20])for(const off of [0,32,-32,57,-57]){
        const dx=off*first,cx=clamp(x+dx,margin,W-margin),cy=clamp(y-14+dy,34,H-18);
        let cost=Math.abs(dx)*.19+Math.abs(dy)*.26;
        for(const f of this.float){if(!f.amount||f.life<.09)continue;const ox=43-Math.abs(f.x-cx),oy=24-Math.abs(f.y-cy);if(ox>0&&oy>0)cost+=ox*oy*(f.critical?1.45:1);}
        if(player&&Math.abs(player.x-cx)<29&&Math.abs(player.y-cy)<25)cost+=3200;
        if(cost<bestCost){bestCost=cost;best={x:cx,y:cy,margin};}
      }return best;
    }
    consume(events,world){
      let flashes=0,hits=0,muzzles=0;const busy=world.enemies?.length>55,run=!!world.run;
      for(const e of events||[]){if(!e)continue;const x=num(e.x,W/2),y=num(e.y,H/2),kind=String(e.kind||''),color=typeColor(kind);
        switch(e.type){
          case 'shot':case 'fire':if(run&&++muzzles>3)break;this.fx.push({type:'muzzle',x,y,color:C.ice,life:.07,max:.07,r:12});break;
          case 'hit':if(run){
            if(!(e.value>0))break;
            const serial=++this.hitSerial,isCrit=e.critical===true,col=(effects[e.element]||effects.physical)[0],amount=e.amount??e.value;
            // Prefer high-value critical readouts. Small independent groups share a short local stack.
            if(++hits<=(isCrit?12:busy?5:8)&&this.float.length<(isCrit?28:23)){
              const gutter=(serial%3)-1,slot=this.damageSlot(x,y,isCrit,serial,world.player);
              this.float.push({x:slot.x,y:slot.y,margin:slot.margin,vx:gutter*6,life:isCrit?.72:.55,max:isCrit?.72:.55,
                size:isCrit?25:15,color:isCrit?'#ffdf7c':col,value:fmt(amount),critical:isCrit,amount:true,
                label:isCrit?'暴击':(e.status||''),mult:e.multiplier});
            }
            if(Number.isFinite(e.hp))this.focusHit={x,y,hp:e.hp,max:e.maxHp,t:this.t+.62};
            if(hits<4){this.burst(x,y,col,isCrit?7:2,isCrit?.9:.42);this.ring(x,y,col,isCrit?22:10,.11,'flash');}
            break;
          }this.burst(x,y,C.gold,busy?2:5,.45);this.ring(x,y,C.paper,12,.10,'flash');if(num(e.value)>0&&this.float.filter(f=>Math.hypot(f.x-x,f.y-y)<35&&f.life>.3).length===0)this.float.push({x,y:y-12,value:fmt(e.value),color:C.paper,life:.46,max:.46,size:13});break;
          case 'evolution':this.ring(x,y,C.gold,230,.65);this.burst(x,y,C.gold,28,1.8);break;
          case 'kill':if(run&&(busy||++flashes>2)){this.burst(x,y,color,5,.75);this.ring(x,y,color,20,.18);break;}this.burst(x,y,color,run?14:28,1.4);this.ring(x,y,color,66,.4);this.ring(x,y,C.paper,27,.16,'flash');this.fx.push({type:'shock',x,y,color,r:48,life:.23,max:.23});this.shake=Math.max(this.shake,2.6);break;
          case 'leak':if(run)break;this.breachFlash=.55;this.ring(x,H-12,C.coral,48,.35);break;
          case 'wall-bounce':this.burst(x,y,C.gold,8,.65);break;
          case 'slice':this.ring(x,y,C.mint,24,.16);break;
          case 'burst':this.ring(x,y,C.violet,95,.45,'inward');this.burst(x,y,C.violet,22,1.4);break;
          case 'player-hit':this.burst(x,y,C.coral,23,1.5);this.ring(x,y,C.coral,68,.36);this.shake=Math.max(this.shake,8);this.flash=.20;break;
          case 'graze':this.ring(x,y,C.mint,25,.22);break;
          case 'pickup':this.burst(x,y,kind==='heal'?C.green:C.mint,8,.6);this.ring(x,y,C.mint,26,.3);break;
          case 'skill':this.ring(x,y,weaponColor(kind),135,.5);this.shake=Math.max(this.shake,3);break;
          case 'chain':this.ring(x,y,C.gold,28,.18);break;
          case 'orbit':this.ring(x,y,C.mint,45,.26);break;
          case 'implosion':this.ring(x,y,C.violet,110,.5,'inward');this.burst(x,y,C.violet,20,1.2);break;
          case 'blast':this.ring(x,y,C.red,Math.max(40,num(e.value,65)),.42);this.burst(x,y,C.coral,26,1.4);break;
          case 'heal':this.ring(x,y,C.green,35,.45);break;
          case 'shield':this.ring(x,y,C.cyan,42,.4);break;
          case 'spawn':if(run&&busy)break;this.ring(x,y,color,35,.4,'inward');break;
          case 'telegraph':this.telegraphs.push({x,y,kind,life:clamp(num(e.value,.7),.15,4),max:clamp(num(e.value,.7),.15,4),tx:num(world.player&&world.player.x,W/2),ty:num(world.player&&world.player.y,H*.8)});break;
          case 'bossPhase':this.ring(x,y,C.coral,120,.7);break;
          case 'upgrade-picked':this.burst(x,y,C.mint,25,1.1);this.ring(x,y,C.mint,80,.6);break;
          case 'victory':this.burst(W/2,H*.4,C.gold,60,2);this.ring(W/2,H*.4,C.gold,230,.8);break;
        }
      }
      if(this.fx.length>440)this.fx.splice(0,this.fx.length-440);
      if(this.float.length>28)this.float.splice(0,this.float.length-28);
      if(this.telegraphs.length>32)this.telegraphs.splice(0,this.telegraphs.length-32);
    }
    frame(world,dt,events,options={}){
      if(!world)return;dt=clamp(num(dt,1/60),0,.05);this.options=options;this.low=!!(options.lowMotion||options.reducedMotion);
      this.t+=dt;this.runFrame=!!world.run;this.consume(events,world);
      for(const f of this.fx){f.life-=dt;if(f.type==='spark'){f.x+=f.vx*dt;f.y+=f.vy*dt;f.vx*=Math.exp(-dt*4);f.vy*=Math.exp(-dt*4);}}
      for(const f of this.float){f.life-=dt;f.y-=dt*(f.critical?30:38);f.x=clamp(f.x+dt*num(f.vx),f.margin||25,W-(f.margin||25));}
      for(const f of this.telegraphs)f.life-=dt;
      this.fx=this.fx.filter(f=>f.life>0);this.float=this.float.filter(f=>f.life>0);this.telegraphs=this.telegraphs.filter(f=>f.life>0);
      this.shake*=Math.exp(-dt*16);this.flash=Math.max(0,this.flash-dt);this.breachFlash=Math.max(0,this.breachFlash-dt);
      const c=this.ctx;if(this.oldW!==this.canvas.width||this.oldH!==this.canvas.height)this.resize();
      c.setTransform(1,0,0,1,0,0);c.globalAlpha=1;c.fillStyle='#06111a';c.fillRect(0,0,this.canvas.width,this.canvas.height);
      c.setTransform(this.scale,0,0,this.scale,this.ox,this.oy);c.save();c.beginPath();c.rect(0,0,W,H);c.clip();
      if(!this.low&&this.shake>.1)c.translate(Math.sin(this.t*111)*this.shake,Math.cos(this.t*97)*this.shake*.6);
      this.drawBackground(world);
      this.drawTelegraphs(world);
      this.drawWeaponFx(world,false);
      for(const p of world.pickups||[])this.drawPickup(p);
      for(const b of world.bullets||[])if(b.team==='player')this.drawBullet(b);
      for(const e of world.enemies||[])if(!e.dead&&num(e.hp,1)>0)this.drawEnemy(e);
      if(world.run)this.drawTargetReadouts(world);

      if(world.player){
        this.drawPlayer(world.player);
        if(world.run&&world.pilot!=='star'){
          const fox=world.pilot==='fox';
          c.save();c.translate(world.player.x,world.player.y-17);
          c.fillStyle=fox?'#ffaf61':'#fff5ef';c.strokeStyle='#795661';c.lineWidth=1.3;
          for(const side of [-1,1]){
            c.beginPath();
            if(fox){c.moveTo(side*4,1);c.lineTo(side*13,-9);c.lineTo(side*14,5);c.closePath();}
            else c.ellipse(side*7,-4,3.4,10,side*.3,0,TAU);
            c.fill();c.stroke();
          }
          c.restore();
        }
      }
      this.drawWeaponFx(world,true);
      this.drawEffects();
      for(const b of world.bullets||[])if(b.team!=='player')this.drawBullet(b);
      if(world.run){
        const p=world.player;
        if(world.friendUntil>world.stageTime)this.sprite('lantern',p.x+30,p.y,24);
        if(options.boxes){
          c.save();c.lineWidth=1.4;
          for(const e of [...world.enemies,...world.bullets.filter(b=>b.team==='enemy')]){
            c.strokeStyle='#ff5268';circle(c,e.x,e.y,e.r);c.stroke();
          }
          c.strokeStyle='#9dffbb';circle(c,p.x,p.y,p.magnet*V2.runs.stats(world).magnet*world.tuning.magnet);c.stroke();c.restore();
        }
        c.save();circle(c,p.x,p.y,p.hitRadius);c.strokeStyle='#29344b';c.lineWidth=3;c.stroke();
        c.strokeStyle='#fffddd';c.lineWidth=1.6;c.stroke();c.restore();
      }
      if(!world.run&&this.breachFlash>0){c.fillStyle=`rgba(255,90,91,${this.breachFlash*.75})`;c.fillRect(0,H-5,W,5);c.font='700 12px sans-serif';c.fillStyle='#ffc9b8';c.textAlign='center';c.fillText('防线受损',W/2,H-16);}
      if(this.flash>0&&!this.low){c.strokeStyle=`rgba(255,80,90,${this.flash*2.7})`;c.lineWidth=12;c.strokeRect(6,6,W-12,H-12);}
      c.restore();c.globalAlpha=1;c.setTransform(1,0,0,1,0,0);
    }
    drawBackground(world){const c=this.ctx,t=this.low?0:this.t;
      const themes=[['#102d38','#0a1925','#16373a','65,178,181'],['#302234','#181628','#332335','161,109,190'],['#352922','#1d1a21','#343029','198,144,83'],['#142736','#111c2a','#1c3448','83,145,195']];
      const zone={fuse:0,ribbon:3,guard:3,garden:0,prism:1,harbor:0,alarm:2,crown:1};
      const theme=themes[world.run&&Number.isInteger(zone[world._waveSpec?.key])
        ?zone[world._waveSpec.key]:Math.floor(Math.max(0,num(world.level,1)-1)/3)%themes.length];
      const art=this.art.arena;
      if(art){
        const scale=Math.max(W/art.naturalWidth,H/art.naturalHeight),dw=art.naturalWidth*scale,dh=art.naturalHeight*scale;
        c.fillStyle='#4d7566';c.fillRect(0,0,W,H);
        c.drawImage(art,(W-dw)/2-9+8*Math.sin(t*.24),(H-dh)/2-12+10*Math.cos(t*.19),dw+18,dh+24);
        if(!this.low){
          for(let i=0;i<25;i++){
            const x=(i*137+Math.sin(t*.65+i)*23+W)%W,y=(i*61+t*(10+i%6*3))%H;
            c.fillStyle=['#fff1addd','#ffe1e4bb','#a4ffe3aa'][world.wave%3]||'#ffffffaa';
            c.beginPath();c.ellipse(x,y,1.6,4,Math.sin(t+i)*1.7,0,TAU);c.fill();
          }
        }
        // Keep real firing lanes and numbers legible over the scene without flattening
        // its art. Subtle biomes tint the painted stage, not gameplay coordinates.
        const tint=['rgba(31,73,63,.10)','rgba(51,44,78,.16)','rgba(111,63,45,.13)','rgba(42,73,95,.13)'];
        const index=world.run&&Number.isInteger(zone[world._waveSpec?.key])?zone[world._waveSpec.key]:Math.floor(Math.max(0,num(world.level,1)-1)/3)%themes.length;
        c.fillStyle=tint[index];c.fillRect(0,0,W,H);return;
      }
      const sky=c.createLinearGradient(0,0,0,H);sky.addColorStop(0,theme[0]);sky.addColorStop(.48,theme[1]);sky.addColorStop(1,theme[2]);c.fillStyle=sky;c.fillRect(0,0,W,H);
      const glow=c.createRadialGradient(365,185,8,365,185,330);glow.addColorStop(0,`rgba(${theme[3]},.17)`);glow.addColorStop(1,`rgba(${theme[3]},0)`);c.fillStyle=glow;c.fillRect(0,0,W,H);
      // Large, slow membranes create parallax depth, never a gameplay grid.
      for(let i=0;i<5;i++){let yy=(t*(6+i)+i*223)%1240-220,xx=i%2?W+62:-52,rr=142+(i%3)*22;c.save();c.translate(xx,yy);c.rotate(i*.8);c.fillStyle=`rgba(${theme[3]},.025)`;c.strokeStyle=`rgba(${theme[3]},.12)`;c.lineWidth=1.4;circle(c,0,0,rr);c.fill();c.stroke();circle(c,0,0,rr-9);c.strokeStyle=`rgba(${theme[3]},.045)`;c.stroke();for(let j=0;j<7;j++){let a=j*TAU/7;c.fillStyle=`rgba(${theme[3]},.07)`;c.beginPath();c.ellipse(Math.cos(a)*rr*.71,Math.sin(a)*rr*.71,19,7,a,0,TAU);c.fill();}c.restore();}
      for(const p of this.dust){const y=(p.y+t*p.s)%H;c.globalAlpha=p.a;c.fillStyle='#7cbbbd';circle(c,p.x,y,p.r);c.fill();}c.globalAlpha=1;
      const edge=c.createLinearGradient(0,0,W,0);edge.addColorStop(0,'rgba(2,10,17,.25)');edge.addColorStop(.18,'rgba(2,10,17,0)');edge.addColorStop(.82,'rgba(2,10,17,0)');edge.addColorStop(1,'rgba(2,10,17,.25)');c.fillStyle=edge;c.fillRect(0,0,W,H);
      c.strokeStyle=`rgba(${theme[3]},.24)`;c.lineWidth=2;for(let i=0;i<8;i++){let y=48+i*102;c.beginPath();c.moveTo(9,y);c.lineTo(9,y+15);c.moveTo(W-9,y);c.lineTo(W-9,y+15);c.stroke();}
    }
    drawTelegraphs(world){const c=this.ctx,live=[];
      for(const e of world.enemies||[]){if(e.dead)continue;for(const f of (e.telegraphs||(e.telegraph?[e.telegraph]:[])))if(num(f.remaining)>0)live.push({x:num(f.x,e.x),y:num(f.y,e.y),kind:f.kind,life:f.remaining,max:Math.max(.01,num(f.total,1)),tx:num(f.toX,W/2),ty:num(f.toY,H),width:num(f.width,40),radius:num(f.radius,70)});}
      const fields=live.length?live:this.telegraphs;
      for(const f of fields){const p=clamp(1-f.life/f.max,0,1),a=.20+p*.32;c.save();c.strokeStyle=this.art.arena?`rgba(142,50,56,${.7+p*.25})`:`rgba(255,119,96,${a+.18})`;c.fillStyle=`rgba(255,82,80,${a*.16})`;c.lineWidth=this.art.arena?2.6:2;c.setLineDash([7,8]);c.lineDashOffset=this.low?0:-this.t*18;
        if(f.kind==='lane'){const width=num(f.width,40);c.fillRect(f.x-width/2,0,width,H);c.beginPath();c.moveTo(f.x,0);c.lineTo(f.x,H);c.stroke();c.setLineDash([]);c.fillStyle=C.coral;for(let y=70;y<H;y+=115){c.beginPath();c.moveTo(f.x-5,y);c.lineTo(f.x,y+7);c.lineTo(f.x+5,y);c.stroke();}}
        else if(f.kind==='aim'){c.beginPath();c.moveTo(f.x,f.y);c.lineTo(f.tx,f.ty);c.stroke();circle(c,f.tx,f.ty,16);c.stroke();}
        else {circle(c,f.x,f.y,num(f.radius,70)*(.4+p*.6));c.fill();c.stroke();}c.restore();}
    }
    drawEnemy(e){const c=this.ctx,r=Math.max(9,num(e.r,22))*(this.runFrame?(e.type==='drift'?1.39:1.29):1.2),x=num(e.x),y=num(e.y),type=e.type||'mote',color=typeColor(type),t=this.low?0:this.t;
      if(e.elite){
        c.save();c.strokeStyle='#ffda80';c.lineWidth=2.7;c.setLineDash([7,5]);circle(c,x,y,r+6);c.stroke();c.setLineDash([]);c.font='700 11px sans-serif';c.textAlign='center';c.fillStyle='#ffdf8f';c.strokeStyle='#14242a';c.lineWidth=3;const label=e.eliteName||'精英';c.strokeText(label,x,y-r-20);c.fillText(label,x,y-r-20);c.restore();
      }
      const key=type==='skate'?'dart':type,size=2*r;
      if(this.art.atlas&&this.spriteCells?.[key]){
        c.save();const bob=e.boss||e.elite?0:Math.sin(t*2.4+num(e.id))*1.2;
        // Compact ground shadow anchors each hostile to the exact simulation point.
        c.fillStyle='rgba(41,50,48,.27)';c.beginPath();c.ellipse(x,y+r*.6,r*.77,r*.28,0,0,TAU);c.fill();
        const impact=this.low?0:clamp(num(e.flash)/.09,0,1);
        c.save();c.translate(x,y);c.scale(1+.15*impact,1-.18*impact);c.translate(-x,-y);
        this.sprite(key,x,y+bob,size*(type==='queen'?1.15:1));
        c.restore();
        if(impact){c.fillStyle='rgba(255,250,211,'+impact*.48+')';circle(c,x,y,r*.88);c.fill();}
        if(e.flash>0){c.globalAlpha=.85;c.strokeStyle='#fff4c9';c.lineWidth=1.6;circle(c,x,y,r+.8);c.stroke();c.globalAlpha=1;}
        if(num(e.shield)>0||e.shielded){c.strokeStyle='#b2f5ff';c.lineWidth=2.4;circle(c,x,y,r+4);c.stroke();c.globalAlpha=.48;c.strokeStyle='#3c86a9';c.lineWidth=1.4;circle(c,x,y,r+7);c.stroke();c.globalAlpha=1;}
        if(!this.runFrame&&e.breachCost>0&&type!=='queen'){c.strokeStyle='#fff2bd';c.lineWidth=2;c.beginPath();c.moveTo(x-5,y-r-9);c.lineTo(x,y-r-4);c.lineTo(x+5,y-r-9);c.stroke();}
        c.restore();
        if(!this.runFrame&&(e.hp<e.maxHp||type==='queen'||type==='bulwark')){
          const bw=Math.max(24,r*1.85),by=y-r-12;c.fillStyle='#513c38';round(c,x-bw/2-1,by-1,bw+2,6,3);c.fill();c.fillStyle=color;round(c,x-bw/2,by,Math.max(1,bw*clamp(e.hp/e.maxHp,0,1)),4,2);c.fill();
          if(type==='queen'){c.font='700 11px sans-serif';c.textAlign='center';c.fillStyle=C.paper;c.fillText(fmt(e.hp),x,by-5);}
        }
        return;
      }
      if(type==='drift'){
        // Distinguish these optional swarms from breach carriers by silhouette.
        // No shadow, per-instance gradients, text or tiny health bars on drones.
        const lean=clamp(num(e.flow)*1.6,-4,4);
        if(this.runFrame){c.strokeStyle='#467584';c.lineWidth=1.25;c.beginPath();c.moveTo(x-r*.56,y-r*.46);c.lineTo(x-r*.93,y-r*.8);c.moveTo(x+r*.55,y-r*.44);c.lineTo(x+r*.96,y-r*.78);c.stroke();}
        c.fillStyle=e.flash>0?'#edffff':'#2b6979';c.strokeStyle='#8ddcde';c.lineWidth=1.4;
        c.beginPath();c.moveTo(x+lean,y-r*.82);c.quadraticCurveTo(x+r,y-r*.34,x+r*.72,y+r*.40);
        c.lineTo(x,y+r);c.lineTo(x-r*.72,y+r*.40);c.quadraticCurveTo(x-r,y-r*.34,x+lean,y-r*.82);
        c.closePath();c.fill();c.stroke();c.fillStyle='#dbfff3';if(this.runFrame){c.beginPath();c.ellipse(x,y-r*.03,r*.32,r*.2,0,0,TAU);c.fill();c.fillStyle='#235160';c.fillRect(x-1.4,y-r*.2,2.8,r*.32);}else c.fillRect(x-1.8,y-1.4,3.6,2.8);
        if(num(e.shield)>0){c.strokeStyle=C.cyan;circle(c,x,y,r+3);c.stroke();}return;
      }
      if(type==='skate'){
        c.save();c.translate(x,y);c.fillStyle=e.flash>0?'#fff5c6':'#914831';c.strokeStyle='#ffa56e';c.lineWidth=2;
        c.beginPath();c.moveTo(0,r*1.18);c.lineTo(-r,-r*.8);c.lineTo(0,-r*.3);c.lineTo(r,-r*.8);c.closePath();c.fill();c.stroke();
        c.strokeStyle='#ffedbd';for(let i=0;i<2;i++){c.beginPath();c.moveTo(-r*.40,-r*.6+i*5);
          c.lineTo(0,-r*.6+i*5+4);c.lineTo(r*.40,-r*.6+i*5);c.stroke();}
        if(num(e.shield)>0){c.strokeStyle=C.cyan;circle(c,0,0,r+3);c.stroke();}c.restore();return;
      }
      if(type==='lantern'){
        c.save();c.translate(x,y);c.strokeStyle=C.gold;c.lineWidth=2;c.fillStyle='#624524';
        poly(c,6,r,Math.PI/6);c.fill();c.stroke();c.strokeStyle='#ffe6a0';circle(c,0,0,r*.47);c.stroke();
        c.fillStyle=C.paper;poly(c,4,r*.27,0);c.fill();c.beginPath();
        c.moveTo(-r*.62,r*.86);c.lineTo(-r*.31,r*1.19);c.moveTo(r*.62,r*.86);c.lineTo(r*.31,r*1.19);c.stroke();
        if(num(e.shield)>0){c.strokeStyle=C.cyan;circle(c,0,0,r+4);c.stroke();}c.restore();return;
      }
      c.save();c.translate(x,y);const turn=type==='prism'?t*.35:type==='volatile'?-t*.24:Math.sin(t*1.7+num(e.id))*.07;c.rotate(turn);
      c.shadowColor='rgba(0,0,0,.7)';c.shadowBlur=10;c.shadowOffsetY=5;
      const fill=c.createRadialGradient(-r*.3,-r*.4,0,0,0,r*1.2);fill.addColorStop(0,type==='medic'?'#2c785d':type==='bulwark'?'#28687c':type==='prism'?'#634c84':type==='dart'?'#886039':'#853f49');fill.addColorStop(1,'#172c39');c.fillStyle=fill;c.strokeStyle=color;c.lineWidth=2.4;
      if(type==='dart'){c.beginPath();c.moveTo(0,r*1.22);c.quadraticCurveTo(-r*.26,r*.4,-r*.85,-r*.8);c.lineTo(0,-r*.43);c.lineTo(r*.85,-r*.8);c.quadraticCurveTo(r*.26,r*.4,0,r*1.22);c.closePath();}
      else if(type==='bulwark'){poly(c,6,r*1.12,Math.PI/6);}
      else if(type==='prism'){poly(c,4,r*1.18,0);}
      else if(type==='queen'){for(let i=0;i<6;i++){c.save();c.rotate(i*TAU/6);c.fillStyle='#642e44';round(c,r*.58,-r*.23,r*.72,r*.46,r*.2);c.fill();c.stroke();c.restore();}circle(c,0,0,r);}
      else {c.beginPath();const points=type==='volatile'?20:60;for(let i=0;i<=points;i++){const a=i/points*TAU;const rr=r*(type==='volatile'?(i%2?.78:1.18):(1+.06*Math.sin(a*7)));const px=Math.cos(a)*rr,py=Math.sin(a)*rr;i?c.lineTo(px,py):c.moveTo(px,py);}c.closePath();}
      c.fill();c.stroke();c.shadowBlur=0;c.shadowOffsetY=0;
      // Membrane vacuoles give each organism depth, not a flat icon.
      if(type!=='dart'&&type!=='prism'){for(let j=0;j<7;j++){const a=j*TAU/7+.2;c.fillStyle='rgba(255,255,255,.09)';c.beginPath();c.ellipse(Math.cos(a)*r*.69,Math.sin(a)*r*.69,r*.13,r*.065,a+.4,0,TAU);c.fill();}}
      c.strokeStyle='rgba(255,255,255,.19)';c.lineWidth=1.4;circle(c,-r*.04,-r*.04,r*.72);c.stroke();
      if(type==='medic'){c.fillStyle=C.green;round(c,-r*.48,-r*.12,r*.96,r*.24,2);c.fill();round(c,-r*.12,-r*.48,r*.24,r*.96,2);c.fill();}
      else if(type==='bulwark'){c.fillStyle='#b7f6ff';c.beginPath();c.moveTo(-r*.34,-r*.34);c.lineTo(r*.34,-r*.34);c.lineTo(r*.28,r*.12);c.lineTo(0,r*.41);c.lineTo(-r*.28,r*.12);c.closePath();c.fill();c.fillStyle='#2b6171';circle(c,0,-r*.05,r*.12);c.fill();}
      else if(type==='volatile'){c.strokeStyle=C.gold;c.lineWidth=Math.max(2,r*.09);c.beginPath();c.moveTo(-r*.15,-r*.45);c.lineTo(-r*.23,r*.02);c.lineTo(r*.15,-r*.06);c.lineTo(r*.06,r*.43);c.stroke();}
      else if(type==='prism'){c.strokeStyle=C.paper;c.lineWidth=2;c.beginPath();c.moveTo(-r*.4,r*.28);c.lineTo(0,-r*.38);c.lineTo(r*.4,r*.28);c.closePath();c.stroke();}
      else if(type==='queen'){c.fillStyle=C.gold;for(let i=0;i<3;i++){circle(c,(i-1)*r*.35,-r*.14,r*.09);c.fill();}c.strokeStyle=C.coral;c.lineWidth=3;c.beginPath();c.arc(0,r*.48,r*.26,Math.PI*1.15,Math.PI*1.85);c.stroke();}
      else {c.fillStyle='#06131e';c.beginPath();c.ellipse(-r*.24,-r*.06,r*.17,r*.22,0,0,TAU);c.ellipse(r*.24,-r*.06,r*.17,r*.22,0,0,TAU);c.fill();c.fillStyle=C.paper;circle(c,-r*.21,-r*.11,r*.055);c.fill();circle(c,r*.27,-r*.11,r*.055);c.fill();}
      // Separate shield silhouette so protected targets never look damageable.
      if(num(e.shield)>0||e.shielded){c.strokeStyle=C.cyan;c.lineWidth=3.2;c.globalAlpha=.72;circle(c,0,0,r+7);c.stroke();c.globalAlpha=.18;c.fillStyle=C.cyan;circle(c,0,0,r+7);c.fill();c.globalAlpha=1;}
      if(e.breachCost>0&&!this.runFrame&&type!=='queen'){
        // A pair of down-strokes distinguishes mandatory intercepts even with
        // colour vision deficiency. Ambient swarms have no braces.
        c.strokeStyle='#ffd18c';c.lineWidth=2.4;c.beginPath();
        c.moveTo(-6,-r-11);c.lineTo(0,-r-7);c.lineTo(6,-r-11);c.stroke();
      }
      c.restore();
      const hp=num(e.hp),max=Math.max(1,num(e.maxHp,1));if(!this.runFrame&&(hp<max||type==='queen'||type==='bulwark')){
        const bw=Math.max(24,r*1.85),by=y-r-13;c.fillStyle='#04101a';round(c,x-bw/2-1,by-1,bw+2,6,3);c.fill();c.fillStyle=color;round(c,x-bw/2,by,Math.max(1,bw*clamp(hp/max,0,1)),4,2);c.fill();
        if(type==='queen'){c.font='700 11px sans-serif';c.textAlign='center';c.fillStyle=C.paper;c.fillText(fmt(hp),x,by-5);}}
    }
    drawTargetReadouts(world){
      const c=this.ctx,now=world.stageTime||0,px=world.player?.x||240,py=world.player?.y||640,used=new Set();let allowance=6;
      for(const e of world.enemies){
        if(e.dead||!e.hp||e.y<22||e.y>780)continue;
        const ss=e.statuses,states=ss?statusKeys.filter(k=>ss[k]>now):[];
        const priority=e.elite||e.boss||e.type==='queen',near=Math.abs(e.x-px)+Math.abs(e.y-py)<260;
        if(!priority&&(!(near||states.length||e.flash>0)||allowance<=0))continue;
        const x=clamp(e.x,23,457),y=clamp(e.y-(e.r||10)*1.24-10,22,771),tile=Math.floor(x/55)+9*Math.floor(y/27);
        if(!priority&&used.has(tile))continue;used.add(tile);if(!priority)allowance--;
        const col=priority?C.gold:'#b6d4d9',w=priority?52:26;
        c.save();c.fillStyle='#0a1620';c.fillRect(x-w/2-1,y-2,w+2,5);c.fillStyle=states.length?effects[states[0]][0]:col;c.fillRect(x-w/2,y-1,Math.max(1,w*clamp(e.hp/Math.max(1,e.maxHp),0,1)),3);
        c.textAlign='center';c.textBaseline='bottom';c.font=priority?'bold 11px sans-serif':'bold 9px sans-serif';c.lineWidth=2.8;c.strokeStyle='#0a1620';c.fillStyle=col;
        const hp=priority?fmt(e.hp)+'/'+fmt(e.maxHp):fmt(e.hp);c.strokeText(hp,x,y-2);c.fillText(hp,x,y-2);
        if(states.length){const st=states.slice(0,2).map(k=>effects[k][1]+(k==='fire'&&e.burnStacks>1?'×'+e.burnStacks:'')).join('·');c.font='bold 9px sans-serif';c.textBaseline='top';c.fillStyle=effects[states[0]][0];c.strokeText(st,x,y+3);c.fillText(st,x,y+3);}c.restore();
      }
    }
    drawPlayer(p){const c=this.ctx,x=num(p.x,W/2),y=num(p.y,H*.8),t=this.low?0:this.t,inv=num(p.invuln)>0||num(p.invulnerable)>0;c.save();c.translate(x,y);c.scale(1.16,1.16);
      if(this.art.atlas&&this.spriteCells?.player){
        // Don't place the illustrated character's outline in front of genuine hostile
        // bullets. Ground halo is the real body centre; wings/staff are decorative.
        c.fillStyle='rgba(35,56,48,.33)';c.beginPath();c.ellipse(0,15,17,6,0,0,TAU);c.fill();
        this.sprite('player',0,Math.sin(t*5)*1.5,44);
        c.strokeStyle='rgba(253,255,218,.85)';c.lineWidth=1.3;circle(c,0,0,Math.max(3,num(p.hitRadius,8))/1.16);c.stroke();
        if(inv){c.strokeStyle='#fffbbb';c.lineWidth=2.2;circle(c,0,0,29);c.stroke();}
        if(num(p.shield)>0){c.strokeStyle='#a4ffe1';c.lineWidth=2.2;c.beginPath();c.arc(0,0,27,Math.PI*1.12,Math.PI*1.88);c.stroke();}
        c.restore();return;
      }
      if(inv){c.strokeStyle='rgba(118,251,224,.75)';c.lineWidth=2;circle(c,0,0,31);c.stroke();}if(num(p.shield)>0){c.strokeStyle='rgba(118,251,224,.42)';c.lineWidth=2;c.beginPath();c.arc(0,0,29,Math.PI*1.12,Math.PI*1.88);c.stroke();}
      c.globalAlpha=.7;const flame=35+(this.low?0:Math.sin(t*51)*7);const trail=c.createLinearGradient(0,12,0,12+flame);trail.addColorStop(0,'#65f6db');trail.addColorStop(1,'rgba(68,233,216,0)');c.fillStyle=trail;c.beginPath();c.moveTo(-5,10);c.quadraticCurveTo(-3,28,0,12+flame);c.quadraticCurveTo(3,28,5,10);c.closePath();c.fill();c.globalAlpha=1;
      c.shadowBlur=15;c.shadowColor='rgba(55,238,216,.4)';c.fillStyle='#3aa89f';c.strokeStyle='#b6fff0';c.lineWidth=1.8;c.beginPath();c.moveTo(0,-24);c.bezierCurveTo(6,-13,13,-6,22,10);c.lineTo(8,7);c.lineTo(4,16);c.lineTo(-4,16);c.lineTo(-8,7);c.lineTo(-22,10);c.bezierCurveTo(-13,-6,-6,-13,0,-24);c.closePath();c.fill();c.stroke();c.shadowBlur=0;
      c.fillStyle='#153942';c.beginPath();c.moveTo(0,-17);c.lineTo(7,8);c.lineTo(0,4);c.lineTo(-7,8);c.closePath();c.fill();c.fillStyle=C.ice;circle(c,0,-3,4);c.fill();
      // Pale core outline shows the simulation hit radius; broad wings are decorative.
      c.globalAlpha=.38;c.strokeStyle=C.paper;c.lineWidth=1;circle(c,0,0,Math.max(3,num(p.hitRadius,8))/1.16);c.stroke();c.globalAlpha=1;
      c.strokeStyle=C.mint;c.lineWidth=1;c.beginPath();c.moveTo(-15,3);c.lineTo(-10,0);c.moveTo(15,3);c.lineTo(10,0);c.stroke();c.restore();
    }
    drawBullet(b){const c=this.ctx,x=num(b.x),y=num(b.y),r=Math.max(1.7,num(b.r,3)),enemy=b.team!=='player',kind=String(b.kind||''),angle=Math.atan2(num(b.vy,-1),num(b.vx));c.save();c.translate(x,y);
      if(enemy){c.fillStyle='#07131e';circle(c,0,0,r+2.1);c.fill();c.fillStyle=C.coral;circle(c,0,0,r);c.fill();c.fillStyle='#ffe2ab';circle(c,-r*.15,-r*.2,r*.43);c.fill();}
      else {c.rotate(angle+Math.PI/2);c.fillStyle=/orbit|blade/.test(kind)?C.mint:/implos|seed/.test(kind)?C.violet:/bank|rico|shard|echo/.test(kind)?C.gold:C.ice;
        if(/blade/.test(kind)){poly(c,3,r+5,-Math.PI/2);c.fill();}
        else if(/seed/.test(kind)){circle(c,0,0,r+2);c.fill();c.strokeStyle=C.violet;c.lineWidth=1;circle(c,0,0,r+6);c.stroke();}
        else {
          const alpha=this.options.opacity??1;
          c.fillStyle=({frost:'#8fefff',fire:'#ff9851',shock:'#ffd558',fracture:'#e0a8ff'})[b.hitMeta?.element]||weaponColor(kind);
          c.globalAlpha=.25*alpha;c.beginPath();c.ellipse(0,6,r,14,0,0,TAU);c.fill();
          c.globalAlpha=alpha;circle(c,0,0,r);c.fill();c.strokeStyle='#fff4ce';c.lineWidth=1.3;c.stroke();
          c.fillStyle='#fff';circle(c,-r*.2,-r*.28,r*.36);c.fill();}}
      c.restore();}
    drawPickup(p){const c=this.ctx,x=num(p.x),y=num(p.y),kind=p.kind||'energy',r=Math.max(6,num(p.r,8));c.save();c.translate(x,y);if(!this.low)c.translate(0,Math.sin(this.t*5+x)*2);const color=/heal|health/.test(kind)?C.green:/coin|score/.test(kind)?C.gold:C.mint;
      if(kind==='chest'){
        c.strokeStyle=p.item?.color||C.gold;c.lineWidth=3;circle(c,0,0,21+2*Math.sin(this.t*5));c.stroke();
        c.fillStyle='#fff4bd';c.font='bold 12px sans-serif';c.textAlign='center';c.fillText(p.item?.rarity||'宝箱',0,-26);
      }
      const spriteKey=/heal|health/.test(kind)?'heal':/xp|experience/.test(kind)?'xp':/relic|chest|gear/.test(kind)?'chest':'energy';
      if(this.sprite(spriteKey,0,0,r*2.5)){c.restore();return;}
      c.fillStyle='#102f36';c.strokeStyle=color;c.lineWidth=1.7;poly(c,4,r*1.2,0);c.fill();c.stroke();c.fillStyle=color;if(/heal|health/.test(kind)){c.fillRect(-r*.55,-r*.14,r*1.1,r*.28);c.fillRect(-r*.14,-r*.55,r*.28,r*1.1);}else {poly(c,4,r*.37,0);c.fill();}c.restore();}
    drawWeaponFx(world,front){const c=this.ctx;
      for(const f of world.weaponFx||[]){const type=String(f.type||''),kind=String(f.kind||type),x=num(f.x),y=num(f.y),r=Math.max(5,num(f.r,35)),a=clamp(num(f.life,1)/Math.max(.01,num(f.maxLife,1)),0,1),color=weaponColor(kind);c.save();c.globalAlpha=a*(this.options.opacity??1);c.strokeStyle=color;c.fillStyle=color;
        if(f.points&&front){c.lineWidth=2.6;c.shadowBlur=this.low?0:9;c.shadowColor=color;c.beginPath();for(let i=0;i<f.points.length;i++){let q=f.points[i],qx=Array.isArray(q)?q[0]:q.x,qy=Array.isArray(q)?q[1]:q.y;i?c.lineTo(qx,qy):c.moveTo(qx,qy);}c.stroke();}
        else if(type==='pulse-wave'&&!front){c.globalAlpha=.62*(this.options.opacity??1);c.lineWidth=2;if(f.returning)c.setLineDash([7,4]);circle(c,x,y,r);c.stroke();c.globalAlpha=.23*(this.options.opacity??1);circle(c,x,y,Math.max(2,r-5));c.stroke();}
        else if(type==='orbit'&&front){c.translate(x,y);c.rotate(num(f.angle));c.shadowColor=C.mint;c.shadowBlur=this.low?0:12;c.beginPath();c.moveTo(-r*1.4,-r*.6);c.quadraticCurveTo(r*1.6,-r*1.3,r*1.2,r*.6);c.quadraticCurveTo(r*.2,0,-r*1.4,-r*.6);c.fill();c.shadowBlur=0;c.strokeStyle=C.paper;c.lineWidth=1.4;c.beginPath();c.moveTo(-r*.8,-r*.5);c.lineTo(r*.8,-r*.4);c.stroke();}
        else if(type==='sweep'&&front){c.translate(x,y);c.rotate(this.low?0:this.t*5);c.lineWidth=3;c.setLineDash([r*.5,r*.55]);circle(c,0,0,r);c.stroke();}
        else if(type==='seed'&&!front){const progress=clamp(num(f.progress),0,1);c.globalAlpha=.12*(this.options.opacity??1);circle(c,x,y,r);c.fill();c.globalAlpha=.5*(this.options.opacity??1);c.lineWidth=1.5;circle(c,x,y,r);c.setLineDash([3,9]);c.stroke();c.setLineDash([]);c.lineWidth=3;c.beginPath();c.arc(x,y,r*.28,-Math.PI/2,-Math.PI/2+TAU*progress);c.stroke();c.fillStyle='#080e1c';circle(c,x,y,Math.max(4,r*.12));c.fill();}
        else if(type==='implosion'&&!front){c.globalAlpha=a*.14*(this.options.opacity??1);circle(c,x,y,r);c.fill();c.globalAlpha=a*.9*(this.options.opacity??1);c.lineWidth=3;circle(c,x,y,r*(.1+.9*a));c.stroke();circle(c,x,y,r*(.1+.55*a));c.stroke();c.fillStyle='#080e1c';circle(c,x,y,Math.max(5,r*.15*a));c.fill();}
        else if(type==='bank'&&front){c.lineWidth=3;circle(c,x,y,r*(1-a*.6));c.stroke();}c.restore();}
    }
    drawEffects(){const c=this.ctx;
      for(const f of this.fx){const a=clamp(f.life/f.max,0,1);c.save();c.globalAlpha=a;c.strokeStyle=f.color;c.fillStyle=f.color;
        if(f.type==='spark'){c.lineWidth=f.r;c.lineCap='round';c.beginPath();c.moveTo(f.x,f.y);c.lineTo(f.x-f.vx*.035,f.y-f.vy*.035);c.stroke();}
        else if(f.type==='shock'){const rr=f.r*(1.25-a*.8);c.globalAlpha=a*.72;c.lineWidth=2;c.beginPath();for(let i=0;i<12;i++){const angle=i*TAU/12,rad=i%2?rr*.22:rr;c.lineTo(f.x+Math.cos(angle)*rad,f.y+Math.sin(angle)*rad*.72);}c.closePath();c.fill();c.fillStyle=C.paper;circle(c,f.x,f.y,9*a);c.fill();}
        else if(f.type==='flash'){c.globalAlpha=a*.6;circle(c,f.x,f.y,f.r*(1.2-a*.5));c.fill();}
        else if(f.type==='muzzle'){c.globalAlpha=a;c.beginPath();c.moveTo(f.x,f.y-f.r);c.lineTo(f.x+3,f.y+2);c.lineTo(f.x-3,f.y+2);c.closePath();c.fill();}
        else {const r=f.type==='inward'?f.r*(.2+.8*a):f.r*(1-a*.7);c.lineWidth=1+a*3;circle(c,f.x,f.y,r);c.stroke();}c.restore();}
      c.textAlign='center';c.textBaseline='middle';for(const f of this.float){c.globalAlpha=clamp(f.life/.15,0,1);c.font=`800 ${f.size}px sans-serif`;c.lineWidth=f.critical?4:3;c.strokeStyle='#07131e';c.strokeText(f.value,f.x,f.y,70);c.fillStyle=f.color;c.fillText(f.value,f.x,f.y,70);
        if(f.label){const label=f.label+(f.critical&&Number.isFinite(f.mult)&&f.mult>1?' ×'+Number(f.mult.toFixed(1)):'');c.font='800 9px sans-serif';c.lineWidth=2.8;c.strokeText(label,f.x,f.y-f.size*.73);c.fillText(label,f.x,f.y-f.size*.73);}
      }c.globalAlpha=1;c.textBaseline='alphabetic';
    }
    destroy(){this.fx=[];this.float=[];this.telegraphs=[];}
  }
  Renderer.palette=C;Renderer.formatNumber=fmt;V2.Renderer=Renderer;
})(typeof window!=='undefined'?window:globalThis);
