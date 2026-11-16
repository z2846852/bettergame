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
