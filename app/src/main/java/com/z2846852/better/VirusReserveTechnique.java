package com.z2846852.better;

import java.util.ArrayList;
import static com.z2846852.better.VirusRebuildEquipment.*;

/** The second press is earned by the first shot, never an automatic extra attack. */
final class VirusReserveTechnique {
    private static final String[] NAMES={"换轨追射","导电跳链","碎冰齐射"};
    private static final float WINDOW=3.2f, TAP_GUARD=.22f, TRACK_SHIFT=36f, LEAP=113f;
    private final ArrayList<VirusModel.Virus> tagged=new ArrayList<>(6);
    private VirusModel.Virus conductor;
    private float left, guard, originX, originY;
    private int weapon, wave, level, anchorPass;

    void reset() { left=guard=0;tagged.clear();conductor=null; }
    void tick(float dt) {
        if (left<=0) return;
        left=Math.max(0,left-dt);guard=Math.max(0,guard-dt);
        if (left==0) reset();
    }
    void tag(VirusModel.Virus v) { tagged.add(v); }

    void prime(VirusModel m,int selected,VirusModel.Virus anchor) {
        if ((selected==RAIL&&tagged.size()<2)||(selected==CRYO&&tagged.size()<2)
                ||(selected==ARC&&anchor==null)) { reset();return; }
        weapon=selected;wave=m.wave();level=m.level;left=WINDOW;guard=TAP_GUARD;
        if (selected==ARC) { conductor=anchor;anchorPass=anchor.passes;tag(anchor);originX=anchor.x;originY=anchor.y; }
        else { originX=m.shipX;originY=m.shipY; }
    }

    boolean active(VirusModel m) {
        if (left<=0 || m.state!=VirusModel.RUNNING || m.wave()!=wave || m.level!=level) return false;
        if (weapon!=CRYO) return true;
        for (VirusModel.Virus v:tagged) if (shatterable(m,v)) return true;
        return false;
    }
    String name() { return NAMES[weapon]; }
    float seconds() { return left; }

    ActionState state(VirusModel m) {
        if (guard>0) return ActionState.FOLLOW_ARMING;
        if (weapon==RAIL) {
            if (Math.abs(m.shipX-originX)<TRACK_SHIFT) return ActionState.CHANGE_LANE;
            for (VirusModel.Virus v:m.viruses) if (!tagged.contains(v)&&inRail(m,v)) return ActionState.READY;
            return ActionState.AIM_NEW;
        }
        if (weapon==ARC) {
            updateAnchor(m);
            return nextLink(m,originX,originY,tagged)!=null?ActionState.READY:ActionState.WAIT_CHAIN;
        }
        return ActionState.READY; // active() has verified a marked, living target.
    }

    private void updateAnchor(VirusModel m) {
        // A defeated or recycled caster leaves its discharge exactly where it was hit.
        if (conductor!=null&&conductor.passes==anchorPass&&onScreen(conductor)&&m.viruses.contains(conductor)) {
            originX=conductor.x;originY=conductor.y;
        }
    }

    private static boolean shatterable(VirusModel m,VirusModel.Virus v) {
        return v.reserveIce>0f&&onScreen(v)&&m.viruses.contains(v);
    }
    private static VirusModel.Virus nextLink(VirusModel m,float x,float y,ArrayList<VirusModel.Virus> used) {
        VirusModel.Virus next=null;float min=LEAP*LEAP;
        for (VirusModel.Virus v:m.viruses) {
            if (!onScreen(v)||used.contains(v)) continue;
            float d=distance2(v,x,y);if (d<min) { next=v;min=d; }
        }
        return next;
    }

    /** Called only after state()==READY. Snapshots isolate split spawns from this attack. */
    int fire(VirusModel m,int base) {
        int hits=0;
        if (weapon==RAIL) {
            ArrayList<VirusModel.Virus> line=new ArrayList<>();
            for (VirusModel.Virus v:m.viruses) if (!tagged.contains(v)&&inRail(m,v)) line.add(v);
            line.sort((a,b)->Float.compare(b.y,a.y));
            m.weaponSerial[VirusModel.LASER]++;
            m.effect(VirusModel.FX_SIDE+VirusModel.LASER-1,m.shipX,m.shipY,m.shipX,Math.max(44f,m.shipY-435f),17f,.40f,0xFF72F7FF);
            for(int i=0;i<Math.min(4,line.size());i++) if (applyDamage(m,line.get(i),base)) hits++;
        } else if (weapon==ARC) {
            updateAnchor(m);
            float x=originX,y=originY;
            ArrayList<VirusModel.Virus> chain=new ArrayList<>(tagged);
            int first=chain.size();
            // Resolve whole chain before damage so killing a splitter never hits its fresh children.
            for (int i=0;i<3;i++) {
                VirusModel.Virus v=nextLink(m,x,y,chain);if(v==null)break;
                chain.add(v);x=v.x;y=v.y;
            }
            x=originX;y=originY;m.weaponSerial[VirusModel.CHAIN]++;
            for(int i=first;i<chain.size();i++){
                VirusModel.Virus v=chain.get(i);
                m.effect(VirusModel.FX_SIDE+VirusModel.CHAIN-1,x,y,v.x,v.y,11f,.40f,0xFFFFDC71);
                x=v.x;y=v.y;VirusRoleCombat.jam(v,1f);
                if(applyDamage(m,v,Math.max(1,base*(4-i+first)/5)))hits++;
            }
        } else {
            m.weaponSerial[VirusModel.FROST]++;
            for(VirusModel.Virus v:tagged) {
                if(!shatterable(m,v))continue;
                v.reserveIce=0; // Never cancel slow from another weapon.
                m.effect(VirusModel.FX_STAR,v.x,v.y,v.r*3.1f,.32f,0xFFE4FEFF);
                if(applyDamage(m,v,base+base/2)) hits++;
            }
        }
        reset();return hits;
    }
}
