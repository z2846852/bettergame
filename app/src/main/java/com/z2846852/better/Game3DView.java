package com.z2846852.better;

import android.content.Context;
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

/** Real GPU 3D: GLES2 shaders, normal-based lighting, z-buffer and 3D matrices. */
public final class Game3DView extends GLSurfaceView {
    private final Scene renderer;
    private final boolean maze;
    private volatile boolean paused=false,autoOrbit=true,turnLeft,turnRight,forward,backward;
    private volatile int cubeCount=12;
    private volatile float deltaYaw=0,deltaPitch=0,deltaZoom=0;
    private volatile Runnable onWin;
    private boolean goalSignaled=false;
    private float lastX,lastY,lastPinch=0;
    public Game3DView(Context context,boolean mazeMode){
        super(context);maze=mazeMode;
        setEGLContextClientVersion(2);
        setPreserveEGLContextOnPause(true);
        renderer=new Scene();setRenderer(renderer);
        setRenderMode(GLSurfaceView.RENDERMODE_CONTINUOUSLY);
    }
    public void setPaused(boolean value){paused=value;}
    public void setWinListener(Runnable listener){onWin=listener;}
    public void resetMaze(){queueEvent(()->{renderer.playerX=1.5f;renderer.playerZ=1.5f;renderer.yaw=(float)Math.PI;goalSignaled=false;});}
    public void setControl(int type,boolean active){
        if(type==0)turnLeft=active;else if(type==1)forward=active;
        else if(type==2)backward=active;else if(type==3)turnRight=active;
    }
    public void addCube(int n){cubeCount=Math.max(2,Math.min(36,cubeCount+n));}
    public boolean toggleAutoRotate(){autoOrbit=!autoOrbit;return autoOrbit;}
    @Override public boolean onTouchEvent(MotionEvent e){
        int action=e.getActionMasked();
        if(action==MotionEvent.ACTION_DOWN){lastX=e.getX();lastY=e.getY();lastPinch=0;return true;}
        if(action==MotionEvent.ACTION_MOVE){
            if(e.getPointerCount()>1&&!maze){
                float dx=e.getX(0)-e.getX(1),dy=e.getY(0)-e.getY(1);
                float dist=(float)Math.hypot(dx,dy);
                if(lastPinch>0)deltaZoom+= (lastPinch-dist)*.014f;
                lastPinch=dist;
            }else{
                float dx=e.getX()-lastX,dy=e.getY()-lastY;
                deltaYaw+=dx*.006f;
                if(!maze)deltaPitch+=dy*.004f;
                lastX=e.getX();lastY=e.getY();
            }
            return true;
        }
        if(action==MotionEvent.ACTION_UP||action==MotionEvent.ACTION_CANCEL){lastPinch=0;return true;}
        return true;
    }
    private final class Scene implements GLSurfaceView.Renderer {
        private int program,positionAttr,normalAttr,mvpUni,modelUni,colorUni;
        private FloatBuffer mesh;
        private final float[] projection=new float[16],view=new float[16],world=new float[16],mv=new float[16],mvp=new float[16];
        private int vertices;
        private long lastNs;
        private float t=0,playerX=1.5f,playerZ=1.5f,yaw=(float)Math.PI;
        private float azimuth=0.65f,elevation=0.42f,zoom=9.0f;
        private final String vs="attribute vec3 aPosition; attribute vec3 aNormal; uniform mat4 uMVP; uniform mat4 uModel; varying vec3 vNormal; varying vec3 vWorld; void main(){ vec4 world=uModel*vec4(aPosition,1.0); vWorld=world.xyz; vNormal=mat3(uModel)*aNormal; gl_Position=uMVP*vec4(aPosition,1.0); }";
        private final String fs="precision mediump float; varying vec3 vNormal; varying vec3 vWorld; uniform vec4 uColor; void main(){ vec3 n=normalize(vNormal); vec3 lightDir=normalize(vec3(-0.52,0.87,0.66)); float diff=max(dot(n,lightDir),0.0); float ambient=0.40; vec3 rgb=uColor.rgb*(ambient+0.60*diff); rgb+=vec3(0.08,0.12,0.15)*max(0.0,1.0-length(vWorld.xz)*0.06); gl_FragColor=vec4(rgb,uColor.a); }";
        @Override public void onSurfaceCreated(GL10 gl,EGLConfig config){
            program=link(vs,fs);
            positionAttr=GLES20.glGetAttribLocation(program,"aPosition");
            normalAttr=GLES20.glGetAttribLocation(program,"aNormal");
            mvpUni=GLES20.glGetUniformLocation(program,"uMVP");
            modelUni=GLES20.glGetUniformLocation(program,"uModel");
            colorUni=GLES20.glGetUniformLocation(program,"uColor");
            float[] cube=Geometry3D.cubeVertices();vertices=cube.length/6;
            ByteBuffer bytes=ByteBuffer.allocateDirect(cube.length*4).order(ByteOrder.nativeOrder());
            mesh=bytes.asFloatBuffer();mesh.put(cube);mesh.position(0);
            GLES20.glEnable(GLES20.GL_DEPTH_TEST);
            GLES20.glDepthFunc(GLES20.GL_LEQUAL);
            GLES20.glClearColor(.025f,.055f,.103f,1.0f);
            lastNs=0;
        }
        @Override public void onSurfaceChanged(GL10 gl,int w,int h){
            GLES20.glViewport(0,0,w,h);
            Matrix.perspectiveM(projection,0,63,(float)w/Math.max(1,h),.08f,100f);
        }
        @Override public void onDrawFrame(GL10 gl){
            long now=SystemClock.elapsedRealtimeNanos();
            float dt=lastNs==0?0:Math.min(.045f,(now-lastNs)/1e9f);lastNs=now;
            float dYaw=deltaYaw,dPitch=deltaPitch,dZoom=deltaZoom;
            deltaYaw=deltaPitch=deltaZoom=0;
            if(maze){
                if(!paused)t+=dt;
                yaw+=dYaw;
                if(!paused){
                    if(turnLeft)yaw+=1.8f*dt;
                    if(turnRight)yaw-=1.8f*dt;
                    float step=(forward?1:0)-(backward?1:0);
                    float dx=(float)Math.sin(yaw)*step*dt*1.65f;
                    float dz=-(float)Math.cos(yaw)*step*dt*1.65f;
                    if(MazeModel.canStand(playerX+dx,playerZ,.18))playerX+=dx;
                    if(MazeModel.canStand(playerX,playerZ+dz,.18))playerZ+=dz;
                    if(!goalSignaled&&MazeModel.reachedExit(playerX,playerZ)){
                        goalSignaled=true;
                        Runnable done=onWin;
                        if(done!=null)post(done);
                    }
                }
                Matrix.setLookAtM(view,0,playerX,.72f,playerZ,
                        playerX+(float)Math.sin(yaw),.72f,
                        playerZ-(float)Math.cos(yaw),0,1,0);
            }else{
                azimuth+=dYaw;elevation=Math.max(.12f,Math.min(1.32f,elevation+dPitch));
                zoom=Math.max(4.0f,Math.min(19.0f,zoom+dZoom));
                if(!paused && autoOrbit){azimuth+=dt*.20f;t+=dt;}
                float horizontal=(float)(zoom*Math.cos(elevation));
                Matrix.setLookAtM(view,0,
                        horizontal*(float)Math.sin(azimuth),
                        1.0f+(float)(zoom*Math.sin(elevation)),
                        horizontal*(float)Math.cos(azimuth),
                        0,0.5f,0,0,1,0);
            }
            GLES20.glClear(GLES20.GL_COLOR_BUFFER_BIT|GLES20.GL_DEPTH_BUFFER_BIT);
            GLES20.glUseProgram(program);
            mesh.position(0);
            GLES20.glVertexAttribPointer(positionAttr,3,GLES20.GL_FLOAT,false,24,mesh);
            mesh.position(3);
            GLES20.glVertexAttribPointer(normalAttr,3,GLES20.GL_FLOAT,false,24,mesh);
            GLES20.glEnableVertexAttribArray(positionAttr);
            GLES20.glEnableVertexAttribArray(normalAttr);
            if(maze)drawMaze();else drawOrbit();
            GLES20.glDisableVertexAttribArray(positionAttr);
            GLES20.glDisableVertexAttribArray(normalAttr);
        }
        private void drawMaze(){
            for(int row=0;row<MazeModel.height();row++)for(int col=0;col<MazeModel.width();col++){
                boolean wall=MazeModel.wall(col,row);
                float color=((row+col)%2==0)?0.80f:0.74f;
                drawCube(col+.5f,-.12f,row+.5f,1,.22f,1,
                        .11f*color,.31f*color,.39f*color,0);
                if(wall){
                    drawCube(col+.5f,.58f,row+.5f,.98f,1.35f,.98f,
                            .28f,.40f,.62f,0);
                    drawCube(col+.5f,1.27f,row+.5f,.93f,.05f,.93f,
                            .14f,.71f,.72f,0);
                }
            }
            // Landmark exit: floating green beacon and a small support plinth.
            drawCube(7.5f,.18f,7.5f,.52f,.4f,.52f,.18f,.80f,.49f,t);
            drawCube(7.5f,.80f+(float)Math.sin(t*2)*.10f,7.5f,.30f,.72f,.30f,
                    .18f,1.0f,.65f,t*.9f);
            // Four waypoints in corridors, to help players judge perspective.
            drawCube(1.5f,.16f,3.5f,.16f,.25f,.16f,.92f,.70f,.33f,t);
            drawCube(3.5f,.16f,5.5f,.16f,.25f,.16f,.92f,.70f,.33f,t);
        }
        private void drawOrbit(){
            drawCube(0,-.28f,0,6.6f,.3f,6.6f,.12f,.25f,.31f,0);
            drawCube(0,-.04f,0,2.3f,.13f,2.3f,.18f,.66f,.75f,0);
            drawCube(0,.71f,0,.90f,1.0f,.90f,.95f,.62f,.35f,t*1.1f);
            for(int i=0;i<cubeCount;i++){
                double phase=i*Math.PI*2/Math.max(1,cubeCount);
                float ring=i%3==0?2.25f:1.4f;
                float x=ring*(float)Math.cos(phase+t*(i%2==0?.4f:-.24f));
                float z=ring*(float)Math.sin(phase+t*(i%2==0?.4f:-.24f));
                float y=.50f+(float)Math.sin(t*1.3f+i*.85f)*.26f;
                float size=.28f+(i%4)*.12f;
                float r=.32f+(i%4)*.14f,g=.46f+((i+2)%4)*.12f,b=.70f;
                drawCube(x,y,z,size,size*1.35f,size,r,g,b,t*60f+i*25f);
            }
        }
        private void drawCube(float x,float y,float z,float sx,float sy,float sz,
                              float r,float g,float b,float rotation){
            Matrix.setIdentityM(world,0);
            Matrix.translateM(world,0,x,y,z);
            Matrix.rotateM(world,0,rotation,0,1,0);
            Matrix.scaleM(world,0,sx,sy,sz);
            Matrix.multiplyMM(mv,0,view,0,world,0);
            Matrix.multiplyMM(mvp,0,projection,0,mv,0);
            GLES20.glUniformMatrix4fv(modelUni,1,false,world,0);
            GLES20.glUniformMatrix4fv(mvpUni,1,false,mvp,0);
            GLES20.glUniform4f(colorUni,r,g,b,1);
            GLES20.glDrawArrays(GLES20.GL_TRIANGLES,0,vertices);
        }
        private int shader(int kind,String source){
            int id=GLES20.glCreateShader(kind);
            GLES20.glShaderSource(id,source);GLES20.glCompileShader(id);
            int[] result=new int[1];GLES20.glGetShaderiv(id,GLES20.GL_COMPILE_STATUS,result,0);
            if(result[0]==0){String log=GLES20.glGetShaderInfoLog(id);GLES20.glDeleteShader(id);throw new RuntimeException("GL shader compile: "+log);}
            return id;
        }
        private int link(String vertex,String fragment){
            int a=shader(GLES20.GL_VERTEX_SHADER,vertex),b=shader(GLES20.GL_FRAGMENT_SHADER,fragment);
            int prog=GLES20.glCreateProgram();GLES20.glAttachShader(prog,a);GLES20.glAttachShader(prog,b);
            GLES20.glLinkProgram(prog);
            int[] ok=new int[1];GLES20.glGetProgramiv(prog,GLES20.GL_LINK_STATUS,ok,0);
            GLES20.glDeleteShader(a);GLES20.glDeleteShader(b);
            if(ok[0]==0)throw new RuntimeException("GL link: "+GLES20.glGetProgramInfoLog(prog));
            return prog;
        }
    }
}
