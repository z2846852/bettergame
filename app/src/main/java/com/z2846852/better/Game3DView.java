package com.z2846852.better;

import android.content.Context;
import android.content.SharedPreferences;
import android.opengl.GLES20;
import android.opengl.GLSurfaceView;
import android.opengl.Matrix;
import android.os.SystemClock;
import android.view.MotionEvent;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.FloatBuffer;
import javax.microedition.khronos.egl.EGLConfig;
import javax.microedition.khronos.opengles.GL10;

/** Actual GLES 2.0: vertex/normal shaders, depth buffer, 3D camera and
 * procedural, multi-level 3D cosmic zoom. No baked frames, WebView or 2D fake. */
public final class Game3DView extends GLSurfaceView {
    public interface StatusListener {void onStatus(String status);}
    public interface SelectionListener {void onSelection(String text);}
    private final Scene renderer;
    private final boolean maze;
    private volatile boolean paused=false,autoOrbit=false;
    private volatile float lookX=0,lookY=0,moveX=0,moveY=0;
    private volatile int objectDensity=110;
    private volatile float deltaYaw=0,deltaPitch=0;
    private volatile double deltaOctaves=0;
    private volatile StatusListener statusListener;
    private volatile Runnable winListener;
    private volatile SelectionListener selectionListener;
    private final UniverseBookmarks bookmarks;
    private final SharedPreferences bookmarkPrefs;
    private volatile long selectedLevel=0;
    private volatile int selectedIndex=-1;
    private volatile boolean orbitGesture=false;
    private volatile float panDeltaX=0,panDeltaZ=0;
    private final SharedPreferences expeditionPrefs;
    private final UniverseSurvey survey;
    private volatile java.util.function.IntConsumer explorationCue;
    private final boolean reducedMotion=android.os.Build.VERSION.SDK_INT>=26
            && !android.animation.ValueAnimator.areAnimatorsEnabled();
    private float lastX,lastY,lastPinch=0,lastTwoX,lastTwoY;
    private float touchStartX,touchStartY;private boolean dragged=false;
    public Game3DView(Context context,boolean mazeMode){
        super(context);maze=mazeMode;
        bookmarkPrefs=context.getSharedPreferences("better_universe_favorites",0);
        bookmarks=UniverseBookmarks.parse(bookmarkPrefs.getString("stars",""));
        expeditionPrefs=context.getSharedPreferences("better_exploration",0);
        survey=new UniverseSurvey(expeditionPrefs.getInt("survey_samples",0));
        setEGLContextClientVersion(2);
        setPreserveEGLContextOnPause(true);
        setEGLConfigChooser(8,8,8,8,16,0);
        renderer=new Scene();setRenderer(renderer);
        setRenderMode(GLSurfaceView.RENDERMODE_CONTINUOUSLY);
        setContentDescription(maze?"3D 后室迷宫，双摇杆探索":"3D 层级宇宙，可双指连续缩放");
    }
    public void setPaused(boolean b){paused=b;}
    public void setWinListener(Runnable action){winListener=action;}
    public void setStatusListener(StatusListener status){statusListener=status;}
    public void setSelectionListener(SelectionListener listener){selectionListener=listener;}
    public void setExplorationCue(java.util.function.IntConsumer listener){explorationCue=listener;}
    private void cue(int value){java.util.function.IntConsumer l=explorationCue;if(l!=null)post(()->l.accept(value));}
    MazeExpedition mazeRun(){return renderer.expedition;}
    String mazeStatus(){MazeExpedition r=mazeRun();return "第 "+(r.floor+1)+" 层 · 继电器 "+r.powered()+"/2 · "+(r.open()?"出口已开启":"靠近任意两台");}
    String surveyStatus(){return survey.taskText();}
    private void status(String value){StatusListener l=statusListener;if(l!=null)post(()->l.onStatus(value));}
    void nextMazeOrRetry(){
        MazeExpedition old=mazeRun();
        if(old!=null&&old.escaped()&&old.floor<MazeExpedition.FLOOR_COUNT-1) loadMaze(old.floor+1);
        else if(old!=null&&old.escaped()) loadMaze(0);
        else if(old!=null) loadMaze(old.floor);
    }
    void focusSurveyLayer(){
        if(maze||paused)return;
        long target=survey.layer();
        queueEvent(()->{renderer.logZoom=target*UniverseMath.OCTAVES+.68;
            renderer.panX=renderer.panY=renderer.panZ=0;
            renderer.azimuth=.70f; renderer.elevation=.30f;
            selectedIndex=-1; notifySelection();status(surveyStatus()+" · 点发光标记");
        });
    }
    String scanSelected(){
        if(maze||paused)return "请先继续漫游";
        int index=selectedIndex; long level=selectedLevel;
        if(index<0)return "先点一颗有发光标记的星体";
        if(!survey.record(level,index))return surveyStatus()+" · 选对应层的标记";
        int count=survey.completed();
        expeditionPrefs.edit().putInt("survey_samples", count).apply();
        cue(count%3==0?2:1);
        return (count%3==0?"测绘航程完成":"样本已登记")+" · "+surveyStatus();
    }
    public float playerX(){return renderer.playerX;}
    public float playerZ(){return renderer.playerZ;}
    public float playerYaw(){return renderer.yaw;}
    public boolean setOrbitGesture(boolean enabled){orbitGesture=enabled;return enabled;}
    public boolean orbitGesture(){return orbitGesture;}
    public int favoritesCount(){synchronized(bookmarks){return bookmarks.count();}}
    public boolean hasSelection(){return selectedIndex>=0;}
    public String selectedName(){return !hasSelection()?"未选中天体":
            "星体 "+selectedLevel+"/"+selectedIndex;}
    public String selectedDescription(){
        return !hasSelection()?(maze?"左摇杆移动，右摇杆转向":surveyStatus()):
          "星体 "+selectedLevel+"/"+selectedIndex+
          " · 当前层 "+UniverseMath.levelName(selectedLevel)+
          (isSelectedFavorite()?" · ★":"")+
          (UniverseSurvey.eligible(survey.completed(),selectedLevel,selectedIndex)?" · 可测绘":"");
    }
    public boolean isSelectedFavorite(){
        synchronized(bookmarks){
            return selectedIndex>=0&&bookmarks.contains(selectedLevel,selectedIndex);
        }
    }
    public boolean toggleSelectedFavorite(){
        if(selectedIndex<0)return false;
        synchronized(bookmarks){
            boolean added=bookmarks.toggle(selectedLevel,selectedIndex);
            bookmarkPrefs.edit().putString("stars",bookmarks.serialize()).apply();
            notifySelection();return added;
        }
    }
    public java.util.ArrayList<String> favoriteKeys(){
        synchronized(bookmarks){return bookmarks.list();}
    }
    public void focusFavorite(String key){
        try{
            long level=UniverseBookmarks.level(key);
            int index=UniverseBookmarks.index(key);
            selectedLevel=level;selectedIndex=index;
            queueEvent(()->{
                renderer.logZoom=level*UniverseMath.OCTAVES+.33;
                float scale=(float)UniverseMath.absoluteScale(renderer.logZoom,level);
                renderer.panX=(float)UniverseMath.displayCoordinate(renderer.logZoom,level,index,0);
                renderer.panY=(float)UniverseMath.displayCoordinate(renderer.logZoom,level,index,1);
                renderer.panZ=(float)UniverseMath.displayCoordinate(renderer.logZoom,level,index,2);
            });
            notifySelection();
        }catch(RuntimeException ignored){}
    }
    private void notifySelection(){
        SelectionListener l=selectionListener;
        if(l!=null)post(()->l.onSelection(selectedDescription()));
    }
    public void resetMaze(){if(maze)loadMaze(mazeRun().floor);}
    private void loadMaze(int floor){
        queueEvent(()->{renderer.playerX=1.5f;renderer.playerZ=1.5f;
            renderer.yaw=(float)Math.PI;renderer.pitch=0;renderer.time=0;
            renderer.expedition=new MazeExpedition(floor);
            expeditionPrefs.edit().putInt("maze_current_floor",floor).apply();
            status(mazeStatus());});
    }
    public void resetUniverse(){queueEvent(()->{
        renderer.logZoom=0;renderer.azimuth=.70f;renderer.elevation=.30f;
        renderer.time=0;renderer.panX=renderer.panY=renderer.panZ=0;});
        selectedIndex=-1;notifySelection();
    }
    public void setLook(float x,float y){lookX=x;lookY=y;}
    public void setMove(float x,float y){moveX=x;moveY=y;}
    public void applyGyroYaw(float radians){
        // Small gyro correction, not a second movement system.
        deltaYaw+=Math.max(-.06f,Math.min(.06f,radians));
    }
    public void setControl(int type,boolean active){
        // Compatibility with older four-button controls.
        if(type==0)lookX=active?1:0;
        else if(type==3)lookX=active?-1:0;
        else if(type==1)moveY=active?-1:0;
        else if(type==2)moveY=active?1:0;
    }
    public void addCube(int count){objectDensity=Math.max(30,Math.min(260,objectDensity+count*20));}
    public boolean toggleAutoRotate(){autoOrbit=!autoOrbit;return autoOrbit;}
    public void zoomBy(double octaves){
        final float amount=(float)Math.max(-2,Math.min(2,octaves));
        queueEvent(()->renderer.applyUniverseGesture(amount,0,0,
                renderer.surfaceW*.5f,renderer.surfaceH*.5f));
    }
    @Override public boolean onTouchEvent(MotionEvent e){
        int action=e.getActionMasked();
        if(action==MotionEvent.ACTION_DOWN){
            lastX=e.getX();lastY=e.getY();lastPinch=0;
            touchStartX=lastX;touchStartY=lastY;dragged=false;return true;
        }
        if(action==MotionEvent.ACTION_POINTER_DOWN&&e.getPointerCount()>=2){
            dragged=true;lastPinch=(float)Math.hypot(
                    e.getX(0)-e.getX(1),e.getY(0)-e.getY(1));
            lastTwoX=(e.getX(0)+e.getX(1))*.5f;
            lastTwoY=(e.getY(0)+e.getY(1))*.5f;return true;
        }
        if(action==MotionEvent.ACTION_MOVE){
            if(!maze&&e.getPointerCount()>=2){
                float mx=(e.getX(0)+e.getX(1))*.5f;
                float my=(e.getY(0)+e.getY(1))*.5f;
                float length=(float)Math.hypot(
                        e.getX(0)-e.getX(1),e.getY(0)-e.getY(1));
                float zoom=0;
                if(lastPinch>10&&length>10){
                    zoom=(float)(Math.log(length/lastPinch)/Math.log(2));
                    zoom=Math.max(-.48f,Math.min(.48f,zoom));
                }
                final float dz=zoom,dx=mx-lastTwoX,dy=my-lastTwoY;
                queueEvent(()->renderer.applyUniverseGesture(dz,dx,dy,mx,my));
                lastPinch=length;lastTwoX=mx;lastTwoY=my;
            }else{
                float dx=e.getX()-lastX,dy=e.getY()-lastY;
                if(Math.hypot(e.getX()-touchStartX,e.getY()-touchStartY)>12)
                    dragged=true;
                if(maze||orbitGesture){
                    deltaYaw+=dx*.005f;
                    if(!maze)deltaPitch+=dy*.004f;
                }else{
                    final float x=e.getX(),y=e.getY();
                    queueEvent(()->renderer.applyUniverseGesture(0,dx,dy,x,y));
                }
                lastX=e.getX();lastY=e.getY();
            }
            return true;
        }
        if(action==MotionEvent.ACTION_POINTER_UP){
            lastPinch=0;
            int remaining=1-e.getActionIndex();
            if(remaining>=0&&remaining<e.getPointerCount()){
                lastX=e.getX(remaining);lastY=e.getY(remaining);
                touchStartX=lastX;touchStartY=lastY;
            }
            return true;
        }
        if(action==MotionEvent.ACTION_UP||action==MotionEvent.ACTION_CANCEL){
            if(!maze&&!dragged&&action==MotionEvent.ACTION_UP){
                final float x=e.getX(),y=e.getY();
                queueEvent(()->renderer.pickObject(x,y));
            }
            lastPinch=0;return true;
        }
        return true;
    }
    private final class Scene implements Renderer {
        private volatile MazeExpedition expedition = maze
                ?new MazeExpedition(expeditionPrefs.getInt("maze_current_floor",0)):null;
        private int program,posAttr,normalAttr,mvpUni,modelUni,colorUni,patternUni,eyeUni,fogUni,timeUni;
        private FloatBuffer cube,sphere;
        private int cubeVertices,sphereVertices;
        private final float[] projection=new float[16],view=new float[16],world=new float[16];
        private final float[] mv=new float[16],mvp=new float[16];
        private long lastNs,lastStatus;
        private float time=0,pitch=0;
        private volatile float playerX=1.5f,playerZ=1.5f,yaw=(float)Math.PI;
        private float panX=0,panY=0,panZ=0;
        private int surfaceW=1,surfaceH=1;
        /** Gesture mutations run on the GL thread, in event order.
         * Convert finger movement to the camera's right/up basis.
         */
        private void applyUniverseGesture(float zoomDelta,float dragX,float dragY,
                                          float fingerX,float fingerY){
            if(paused)return;
            float unit=(float)(2*9.1*Math.tan(Math.toRadians(31.5))
                    /Math.max(1,surfaceH));
            float ca=(float)Math.cos(azimuth),sa=(float)Math.sin(azimuth);
            float ce=(float)Math.cos(elevation),se=(float)Math.sin(elevation);
            float rightX=ca,rightZ=-sa;
            float upX=-se*sa,upY=ce,upZ=-se*ca;
            panX-=rightX*dragX*unit;
            panZ-=rightZ*dragX*unit;
            panX+=upX*dragY*unit;
            panY+=upY*dragY*unit;
            panZ+=upZ*dragY*unit;
            if(zoomDelta!=0){
                double before=logZoom;
                logZoom=Math.max(-10000,Math.min(10000,logZoom+zoomDelta));
                float factor=(float)Math.pow(2,Math.max(-.5,
                        Math.min(.5,logZoom-before)));
                float fx=(fingerX-surfaceW*.5f)*unit;
                float fy=(fingerY-surfaceH*.5f)*unit;
                float bias=(factor-1)*.18f;
                panX+=rightX*fx*bias-upX*fy*bias;
                panY-=upY*fy*bias;
                panZ+=rightZ*fx*bias-upZ*fy*bias;
            }
            panX=Math.max(-5,Math.min(5,panX));
            panY=Math.max(-3,Math.min(3,panY));
            panZ=Math.max(-5,Math.min(5,panZ));
        }
        private float azimuth=.70f,elevation=.30f;
        private float drawOpacity=1f;
        private double logZoom=0;
        private final String vertexShader=
                "attribute vec3 aPosition; attribute vec3 aNormal;"+
                "uniform mat4 uMVP;uniform mat4 uModel;"+
                "varying vec3 vNormal;varying vec3 vWorld;"+
                "void main(){vWorld=(uModel*vec4(aPosition,1.)).xyz;"+
                "vNormal=mat3(uModel)*aNormal;gl_Position=uMVP*vec4(aPosition,1.);}";
        private final String fragmentShader=
                "precision mediump float;varying vec3 vNormal;varying vec3 vWorld;"+
                "uniform vec4 uColor; uniform float uPattern;uniform float uFog;"+
                "uniform vec3 uEye; uniform float uTime;"+
                "void main(){vec3 n=normalize(vNormal);"+
                "vec3 light=normalize(vec3(-.35,.85,.48));"+
                "float diffuse=max(dot(n,light),0.);"+
                "vec3 col=uColor.rgb*(.45+.55*diffuse);"+
                "if(uPattern>.5&&uPattern<1.5){"+
                "float stripe=sin(vWorld.y*17.)*.035;"+
                "float seams=step(.955,fract(vWorld.x*2.3+vWorld.z*2.3));"+
                "col*=.92+stripe-.05*seams;}"+
                "if(uPattern>1.5){"+
                "float fuzz=sin(vWorld.x*29.)*sin(vWorld.z*33.);"+
                "col*=.90+.08*fuzz;}"+
                "if(uFog>.5){float dist=distance(vWorld.xz,uEye.xz);"+
                "float haze=smoothstep(2.,10.,dist);"+
                "col=mix(col,vec3(.32,.31,.18),haze*.62);}"+
                "gl_FragColor=vec4(col,uColor.a);}";
        private FloatBuffer buffer(float[] data){
            ByteBuffer bytes=ByteBuffer.allocateDirect(data.length*4).order(ByteOrder.nativeOrder());
            FloatBuffer b=bytes.asFloatBuffer();b.put(data);b.position(0);return b;
        }
        @Override public void onSurfaceCreated(GL10 gl,EGLConfig conf){
            program=link(vertexShader,fragmentShader);
            posAttr=GLES20.glGetAttribLocation(program,"aPosition");
            normalAttr=GLES20.glGetAttribLocation(program,"aNormal");
            mvpUni=GLES20.glGetUniformLocation(program,"uMVP");
            modelUni=GLES20.glGetUniformLocation(program,"uModel");
            colorUni=GLES20.glGetUniformLocation(program,"uColor");
            patternUni=GLES20.glGetUniformLocation(program,"uPattern");
            eyeUni=GLES20.glGetUniformLocation(program,"uEye");
            fogUni=GLES20.glGetUniformLocation(program,"uFog");
            timeUni=GLES20.glGetUniformLocation(program,"uTime");
            float[] cv=Geometry3D.cubeVertices(),sv=Geometry3D.sphereVertices();
            cube=buffer(cv);cubeVertices=cv.length/6;
            sphere=buffer(sv);sphereVertices=sv.length/6;
            GLES20.glEnable(GLES20.GL_DEPTH_TEST);
            GLES20.glDepthFunc(GLES20.GL_LEQUAL);
            GLES20.glEnable(GLES20.GL_BLEND);
            GLES20.glBlendFunc(GLES20.GL_SRC_ALPHA,GLES20.GL_ONE_MINUS_SRC_ALPHA);
            GLES20.glClearColor(.07f,.085f,.057f,1);
            lastNs=0;
        }
        @Override public void onSurfaceChanged(GL10 gl,int w,int h){
            surfaceW=Math.max(1,w);surfaceH=Math.max(1,h);
            GLES20.glViewport(0,0,w,h);
            Matrix.perspectiveM(projection,0,maze?96:63,(float)w/Math.max(1,h),.06f,140f);
        }
        @Override public void onDrawFrame(GL10 gl){
            long now=SystemClock.elapsedRealtimeNanos();
            float dt=lastNs==0?0:Math.min(.045f,(now-lastNs)/1e9f);lastNs=now;
            float dYaw=deltaYaw,dPitch=deltaPitch;
            double dOctaves=deltaOctaves;
            deltaYaw=0;deltaPitch=0;deltaOctaves=0;
            if(!paused)time+=dt;
            if(maze){
                if(!paused&&!expedition.escaped()){
                    yaw+=dYaw;
                    // Previous sign inverted both horizontal look directions.
                    yaw+=lookX*dt*2.1f;
                    pitch=Math.max(-.30f,Math.min(.35f,pitch-lookY*dt*.65f));
                    float forward=-moveY,side=moveX;
                    float amount=dt*2.02f;
                    float dx=((float)Math.sin(yaw)*forward+
                            (float)Math.cos(yaw)*side)*amount;
                    float dz=(-(float)Math.cos(yaw)*forward+
                            (float)Math.sin(yaw)*side)*amount;
                    if(MazeModel.canStand(expedition.walls,playerX+dx,playerZ,.18))playerX+=dx;
                    if(MazeModel.canStand(expedition.walls,playerX,playerZ+dz,.18))playerZ+=dz;
                    int event=expedition.step(playerX,playerZ,dt);
                    if(event==MazeExpedition.RELAY){cue(1);status(mazeStatus());}
                    else if(event==MazeExpedition.OPEN){cue(2);status(mazeStatus());}
                    else if(event==MazeExpedition.LOCKED)status("出口未通电 · 去地图上的方形继电器");
                    else if(event==MazeExpedition.EXIT){
                        int elapsed=(int)Math.ceil(expedition.runSeconds),floor=expedition.floor;
                        int old=expeditionPrefs.getInt("maze_best_"+floor,Integer.MAX_VALUE);
                        if(elapsed<old)expeditionPrefs.edit().putInt("maze_best_"+floor,elapsed).apply();
                        cue(2); status("已逃脱 · "+elapsed+" 秒 · 最佳 "+Math.min(old,elapsed)+" 秒");
                        Runnable win=winListener;if(win!=null)post(win);
                    }
                }
                // Third-person wide-angle follow camera. Retreat behind the
                // avatar along a collision-tested ray. This keeps the lens
                // from moving into solid geometry near a wall.
                float fx=(float)Math.sin(yaw),fz=-(float)Math.cos(yaw);
                float follow=MazeModel.followDistance(expedition.walls,playerX,playerZ,yaw);
                float cameraX=playerX-fx*follow;
                float cameraZ=playerZ-fz*follow;
                Matrix.setLookAtM(view,0,cameraX,1.38f,cameraZ,
                        playerX+fx*.52f,.78f+(float)Math.sin(pitch)*.4f,
                        playerZ+fz*.52f,0,1,0);
            }else{
                azimuth+=dYaw;
                elevation=Math.max(-.12f,Math.min(1.25f,elevation+dPitch));
                // Zoom/pan arrive through ordered GL-thread gestures.
                if(!paused&&autoOrbit)azimuth+=dt*.06f;
                float distance=9.1f;
                Matrix.setLookAtM(view,0,
                        distance*(float)Math.cos(elevation)*(float)Math.sin(azimuth),
                        distance*(float)Math.sin(elevation),
                        distance*(float)Math.cos(elevation)*(float)Math.cos(azimuth),
                        0,0,0,0,1,0);
            }
            GLES20.glClearColor(maze?.155f:.015f,maze?.145f:.022f,maze?.085f:.068f,1);
            GLES20.glClear(GLES20.GL_COLOR_BUFFER_BIT|GLES20.GL_DEPTH_BUFFER_BIT);
            GLES20.glUseProgram(program);
            GLES20.glUniform1f(fogUni,maze?1:0);
            GLES20.glUniform3f(eyeUni,playerX,.79f,playerZ);
            GLES20.glUniform1f(timeUni,time);
            if(maze)drawMaze();else drawUniverse();
            if(!maze&&now-lastStatus>600000000L){
                lastStatus=now;StatusListener l=statusListener;
                if(l!=null){
                    long level=UniverseMath.level(logZoom);
                    String label="当前 "+level+" 层 · "+surveyStatus();
                    post(()->l.onStatus(label));
                }
            }
        }
        private void drawMaze(){
            for(int z=0;z<MazeModel.height();z++)for(int x=0;x<MazeModel.width();x++){
                boolean wall=MazeModel.wall(expedition.walls,x,z);
                if(!wall){
                    float v=(x+z)%3==0?.97f:1.0f;
                    drawCube(x+.5f,-.055f,z+.5f,.999f,.11f,.999f,
                            .32f*v,.32f*v,.19f*v,0,2);
                    drawCube(x+.5f,2.01f,z+.5f,.999f,.12f,.999f,
                            .68f,.69f,.48f,0,0);
                    if((x+z)%3==0){
                        float flicker=reducedMotion?.88f:.84f+.11f*(float)Math.sin(time*7+x*1.4);
                        drawCube(x+.5f,1.945f,z+.5f,.55f,.025f,.15f,
                                .96f*flicker,.97f*flicker,.75f*flicker,0,0);
                    }
                }else{
                    float v=(x*17+z*23)%5==0?.95f:1.0f;
                    drawCube(x+.5f,.97f,z+.5f,.997f,1.91f,.997f,
                            .73f*v,.69f*v,.36f*v,0,1);
                    drawCube(x+.5f,.13f,z+.5f,1.0f,.14f,1.0f,
                            .45f,.39f,.24f,0,0);
                }
            }
            // Readable third-person avatar instead of a disembodied camera.
            // The model remains visible near corridors and when turning.
            drawCube(playerX,.39f,playerZ,.29f,.71f,.25f,
                    .23f,.66f,.82f,yaw*57.29578f,0);
            drawSphere(playerX,.91f,playerZ,.18f,.18f,.18f,
                    .96f,.82f,.59f,0,0);
            drawCube(playerX,.56f,playerZ,.31f,.10f,.31f,
                    .13f,.28f,.42f,yaw*57.29578f,0);
            int[] goal=MazeModel.exit();float gx=goal[0]+.5f,gz=goal[1]+.5f;
            boolean open=expedition.open();
            float gateR=open?.25f:1f,gateG=open?.92f:.54f,gateB=open?.73f:.22f;
            for(int dir=-1;dir<=1;dir+=2)
                drawCube(gx+dir*.32f,.57f,gz,.085f,1.07f,.12f,gateR,gateG,gateB,0,0);
            drawCube(gx,1.10f,gz,.74f,.10f,.12f,gateR,gateG,gateB,0,0);
            if(!open)drawCube(gx,.62f,gz,.54f,.075f,.12f,gateR,gateG,gateB,0,0);
            else drawSphere(gx,.47f,gz,.28f,.28f,.28f,gateR,gateG,gateB,0,0);
            for(int i=0;i<3;i++){
                boolean powered=expedition.has(i);
                float x=expedition.cols[i]+.5f,z=expedition.rows[i]+.5f;
                drawCube(x,.18f,z,.42f,.26f,.42f,.16f,.24f,.27f,0,0);
                for(int j=0;j<=i;j++)drawCube(x+(j-i*.5f)*.105f,.41f,z,
                        .07f,.19f,.10f,powered?.31f:.96f,powered?.96f:.68f,.53f,0,0);
            }
        }
        private void drawUniverse(){
            final double absolute=logZoom/UniverseMath.OCTAVES;
            final long stage=(long)Math.floor(absolute);
            final int density=objectDensity,task=survey.completed();
            // Each absolute-level population follows the same continuous
            // world scale 2^(zoom - 3*level), with a smooth visibility window.
            // No abrupt random population replacement at integer boundaries.
            // Render distant layers first for stable transparent blending.
            for(int offset=-2;offset<=3;offset++){
                long level=stage+offset;
                float fade=(float)UniverseMath.visibility(logZoom,level);
                if(fade<=.002f)continue;
                float scale=(float)UniverseMath.absoluteScale(logZoom,level);
                // Bounded display coordinates keep objects in view.
                drawOpacity=fade;
                int n=offset>=2?Math.max(20,density/2):density;
                for(int i=0;i<n;i++){
                    float x=(float)UniverseMath.displayCoordinate(
                            logZoom,level,i,0)-panX;
                    float y=(float)UniverseMath.displayCoordinate(
                            logZoom,level,i,1)-panY;
                    float z=(float)UniverseMath.displayCoordinate(
                            logZoom,level,i,2)-panZ;
                    float size=(float)UniverseMath.displayRadius(logZoom,level,i);
                    float hue=(float)UniverseMath.sample(level,i,4);
                    float r=.25f+.68f*hue;
                    float g=.45f+.35f*(1-hue);
                    float b=.54f+.39f*(1-hue*.5f);
                    if(size>.002f&&size<18){
                        if(level==selectedLevel&&i==selectedIndex){
                            drawOpacity=Math.max(.65f,fade);
                            drawSphere(x,y,z,size*1.24f,size*1.24f,
                                    size*1.24f,1.0f,.91f,.30f,0,0);
                            drawOpacity=fade;
                        }else drawSphere(x,y,z,size,size,size,r,g,b,0,0);
                        if (fade > .12f && UniverseSurvey.eligible(task,level,i)) {
                            drawOpacity=Math.max(.62f,fade);
                            int lines=UniverseSurvey.signature(task)+1;
                            for(int k=0;k<lines;k++)drawCube(x+(k-(lines-1)*.5f)*size*.56f,
                                    y+size*1.30f,z,.075f+size*.14f,.07f+size*.18f,.08f,1f,.77f,.31f,0,0);
                            drawOpacity=fade;
                        }
                    }
                }
            }
            drawOpacity=1;
        }
        private void pickObject(float touchX,float touchY){
            if(maze)return;
            float[] pv=new float[16],clip=new float[4],pos=new float[4];
            Matrix.multiplyMM(pv,0,projection,0,view,0);
            long stage=UniverseMath.level(logZoom);
            float best=55f*55f;
            long hitLevel=0;int hitIndex=-1;
            for(int offset=-2;offset<=3;offset++){
                long level=stage+offset;
                if(UniverseMath.visibility(logZoom,level)<.12)continue;
                float scale=(float)UniverseMath.absoluteScale(logZoom,level);
                int n=offset>=2?Math.max(20,objectDensity/2):objectDensity;
                for(int i=0;i<n;i++){
                    float x=(float)UniverseMath.displayCoordinate(
                            logZoom,level,i,0)-panX;
                    float y=(float)UniverseMath.displayCoordinate(
                            logZoom,level,i,1)-panY;
                    float z=(float)UniverseMath.displayCoordinate(
                            logZoom,level,i,2)-panZ;
                    pos[0]=x;pos[1]=y;pos[2]=z;pos[3]=1;
                    Matrix.multiplyMV(clip,0,pv,0,pos,0);
                    if(clip[3]<=.05f)continue;
                    float sx=(clip[0]/clip[3]+1)*surfaceW*.5f;
                    float sy=(1-clip[1]/clip[3])*surfaceH*.5f;
                    float dx=sx-touchX,dy=sy-touchY;
                    float sq=dx*dx+dy*dy;
                    if(sq<best){best=sq;hitLevel=level;hitIndex=i;}
                }
            }
            if(hitIndex>=0){
                selectedLevel=hitLevel;selectedIndex=hitIndex;
                notifySelection();
            }
        }

        private void drawCube(float x,float y,float z,float sx,float sy,float sz,
                              float r,float g,float b,float rotation,int material){
            drawObject(cube,cubeVertices,x,y,z,sx,sy,sz,r,g,b,rotation,material);
        }
        private void drawSphere(float x,float y,float z,float sx,float sy,float sz,
                                float r,float g,float b,float rotation,int material){
            drawObject(sphere,sphereVertices,x,y,z,sx,sy,sz,r,g,b,rotation,material);
        }
        private void drawObject(FloatBuffer geometry,int count,
                                float x,float y,float z,float sx,float sy,float sz,
                                float r,float g,float b,float rotation,int pattern){
            Matrix.setIdentityM(world,0);
            Matrix.translateM(world,0,x,y,z);
            Matrix.rotateM(world,0,rotation,0,1,0);
            Matrix.scaleM(world,0,sx,sy,sz);
            Matrix.multiplyMM(mv,0,view,0,world,0);
            Matrix.multiplyMM(mvp,0,projection,0,mv,0);
            GLES20.glUniformMatrix4fv(modelUni,1,false,world,0);
            GLES20.glUniformMatrix4fv(mvpUni,1,false,mvp,0);
            GLES20.glUniform4f(colorUni,r,g,b,drawOpacity);
            GLES20.glUniform1f(patternUni,pattern);
            geometry.position(0);
            GLES20.glVertexAttribPointer(posAttr,3,GLES20.GL_FLOAT,false,24,geometry);
            geometry.position(3);
            GLES20.glVertexAttribPointer(normalAttr,3,GLES20.GL_FLOAT,false,24,geometry);
            GLES20.glEnableVertexAttribArray(posAttr);
            GLES20.glEnableVertexAttribArray(normalAttr);
            GLES20.glDrawArrays(GLES20.GL_TRIANGLES,0,count);
        }
        private int shader(int kind,String source){
            int id=GLES20.glCreateShader(kind);
            GLES20.glShaderSource(id,source);GLES20.glCompileShader(id);
            int[] success=new int[1];GLES20.glGetShaderiv(id,GLES20.GL_COMPILE_STATUS,success,0);
            if(success[0]==0){
                String log=GLES20.glGetShaderInfoLog(id);GLES20.glDeleteShader(id);
                throw new RuntimeException("GL shader compile: "+log);
            }
            return id;
        }
        private int link(String vertex,String fragment){
            int vs=shader(GLES20.GL_VERTEX_SHADER,vertex),fs=shader(GLES20.GL_FRAGMENT_SHADER,fragment);
            int id=GLES20.glCreateProgram();GLES20.glAttachShader(id,vs);
            GLES20.glAttachShader(id,fs);GLES20.glLinkProgram(id);
            int[] ok=new int[1];GLES20.glGetProgramiv(id,GLES20.GL_LINK_STATUS,ok,0);
            GLES20.glDeleteShader(vs);GLES20.glDeleteShader(fs);
            if(ok[0]==0)throw new RuntimeException("GL program: "+GLES20.glGetProgramInfoLog(id));
            return id;
        }
    }
}
