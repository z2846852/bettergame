package com.z2846852.better;

import android.graphics.Canvas;
import android.graphics.DashPathEffect;
import android.graphics.Paint;
import android.graphics.Path;

/** Lane geometry is read from the simulation, not independently predicted here. */
final class VirusGateArt {
    private final Paint pen=new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Path path=new Path();
    private final DashPathEffect dash=new DashPathEffect(new float[]{6,6},0);

    void draw(Canvas c,VirusModel model,boolean motion){
        c.save();c.clipRect(0,44,VirusModel.W,VirusModel.H);
        for(VirusModel.Virus v:model.viruses){
            VirusGateFormation gate=v.gate;
            if(gate.pattern==0||gate.state==VirusGateFormation.SPENT||v.y+v.r<44)continue;
            boolean winding=gate.state==VirusGateFormation.WINDUP;
            boolean strike=gate.state==VirusGateFormation.STRIKE;
            if(winding||strike){
                for(int i=0;i<gate.pattern;i++){
                    float x=gate.lanes[i],half=gate.halfWidth(),y=gate.originY;
                    fill(strike?0xA5FFE6BE:0x42EA6A42);
                    c.drawRect(x-half,y,x+half,VirusModel.H,pen);
                    stroke(strike?0xECFFF8C2:0xEFFFA86D,strike?3f:1.8f,!strike);
                    c.drawLine(x-half,y,x-half,VirusModel.H,pen);
                    c.drawLine(x+half,y,x+half,VirusModel.H,pen);
                    // Chevrons encode direction with shape as well as color; no strobes.
                    stroke(strike?0xF5FFF6E5:0xC9FFD191,2,false);
                    float shift=motion&&winding?16*(1-gate.clock/gate.duration):0;
                    for(float yy=y+18+shift;yy<VirusModel.H-10;yy+=58){
                        c.drawLine(x-5,yy,x,yy+5,pen);c.drawLine(x,yy+5,x+5,yy,pen);
                    }
                    if(winding){
                        stroke(0xAFFFF1B2,1.6f,false);
                        c.drawLine(v.x,v.y,x,y,pen);
                    }
                }
            }
            boolean broken=gate.state==VirusGateFormation.BROKEN;
            int col=broken?VirusGateFormation.TEAL:VirusGateFormation.AMBER;
            // Always identify the caster above its sprite; reserve the label for the
            // actual cast, not every frame of a crowded battle.
            float by=Math.max(57,v.y-v.r-13),bx=VirusModel.clamp(v.x,38,VirusModel.W-38);
            if(winding||broken){
                fill(0xF01C2134);c.drawRoundRect(bx-31,by-9,bx+31,by+9,6,6,pen);
                fill(col);pen.setTextSize(10);pen.setTextAlign(Paint.Align.CENTER);
                c.drawText(broken?"已断闸":gate.pattern==1?"锁线 · 打断":gate.pattern==2?"双闸 · 打断":"三闸 · 打断",bx,by+3,pen);
                if(winding){
                    fill(0xff75482f);c.drawRect(bx-24,by+6,bx+24,by+8,pen);
                    fill(0xffffdd99);c.drawRect(bx-24,by+6,bx-24+48f*gate.armor/gate.armorMax,by+8,pen);
                }
            }else if(!strike){
                path.reset();path.moveTo(bx,by-5);path.lineTo(bx+5,by);
                path.lineTo(bx,by+5);path.lineTo(bx-5,by);path.close();
                fill(0xff513027);c.drawPath(path,pen);stroke(col,2,false);c.drawPath(path,pen);
            }
        }
        c.restore();
    }

    private void fill(int col){pen.setStyle(Paint.Style.FILL);pen.setColor(col);pen.setPathEffect(null);}
    private void stroke(int col,float width,boolean dotted){
        pen.setStyle(Paint.Style.STROKE);pen.setColor(col);pen.setStrokeWidth(width);
        pen.setPathEffect(dotted?dash:null);
    }
}
