package com.z2846852.better;

/** Device-independent mesh for 3D tests: 6 faces × 2 triangles × 3 vertices. */
public final class Geometry3D {
    private Geometry3D(){}
    public static float[] cubeVertices(){
        float[] data=new float[36*6];int[] at={0};float h=.5f;
        quad(data,at,-h,-h,h, h,-h,h, h,h,h,-h,h,h,0,0,1);
        quad(data,at,h,-h,-h,-h,-h,-h,-h,h,-h,h,h,-h,0,0,-1);
        quad(data,at,-h,-h,-h,-h,-h,h,-h,h,h,-h,h,-h,-1,0,0);
        quad(data,at,h,-h,h,h,-h,-h,h,h,-h,h,h,h,1,0,0);
        quad(data,at,-h,h,h,h,h,h,h,h,-h,-h,h,-h,0,1,0);
        quad(data,at,-h,-h,-h,h,-h,-h,h,-h,h,-h,-h,h,0,-1,0);
        return data;
    }
    /** UV sphere with per-vertex normals; real triangles for GLES rendering. */
    public static float[] sphereVertices(){
        final int slices=12,stacks=8;
        float[] out=new float[slices*stacks*6*6];
        int[] offset={0};
        for(int j=0;j<stacks;j++){
            double t0=Math.PI*j/stacks,t1=Math.PI*(j+1)/stacks;
            for(int i=0;i<slices;i++){
                double p0=2*Math.PI*i/slices,p1=2*Math.PI*(i+1)/slices;
                sphereVertex(out,offset,t0,p0);
                sphereVertex(out,offset,t1,p0);
                sphereVertex(out,offset,t1,p1);
                sphereVertex(out,offset,t0,p0);
                sphereVertex(out,offset,t1,p1);
                sphereVertex(out,offset,t0,p1);
            }
        }
        return out;
    }
    private static void sphereVertex(float[] out,int[] off,double theta,double phi){
        float nx=(float)(Math.sin(theta)*Math.cos(phi));
        float ny=(float)Math.cos(theta);
        float nz=(float)(Math.sin(theta)*Math.sin(phi));
        vertex(out,off,nx*.5f,ny*.5f,nz*.5f,nx,ny,nz);
    }
    private static void quad(float[] d,int[] at,
                             float ax,float ay,float az,float bx,float by,float bz,
                             float cx,float cy,float cz,float dx,float dy,float dz,
                             float nx,float ny,float nz){
        vertex(d,at,ax,ay,az,nx,ny,nz);vertex(d,at,bx,by,bz,nx,ny,nz);
        vertex(d,at,cx,cy,cz,nx,ny,nz);
        vertex(d,at,ax,ay,az,nx,ny,nz);vertex(d,at,cx,cy,cz,nx,ny,nz);
        vertex(d,at,dx,dy,dz,nx,ny,nz);
    }
    private static void vertex(float[] d,int[] at,float x,float y,float z,
                               float nx,float ny,float nz){
        d[at[0]++]=x;d[at[0]++]=y;d[at[0]++]=z;
        d[at[0]++]=nx;d[at[0]++]=ny;d[at[0]++]=nz;
    }
}
