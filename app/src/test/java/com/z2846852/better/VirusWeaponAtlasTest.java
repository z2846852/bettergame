package com.z2846852.better;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertTrue;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.DataInputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.IOException;
import java.util.HashSet;
import java.util.Set;
import java.util.zip.InflaterInputStream;
import org.junit.Test;

public class VirusWeaponAtlasTest {
    @Test public void allNineStampsHaveDistinctNonemptyInkAndIsolatedEdges() throws Exception {
        File path=new File("src/main/assets",VirusWeaponArt.ATLAS);
        if(!path.isFile())path=new File("app/src/main/assets",VirusWeaponArt.ATLAS);
        final int cell=VirusWeaponArt.CELL,width=cell*9;
        int[] atlas=readRgba(path,width,cell);
        Set<Integer> signatures=new HashSet<>();
        for(int i=0;i<9;i++){
            int colored=0,sig=1;
            for(int y=0;y<cell;y++)for(int x=0;x<cell;x++){
                int px=atlas[y*width+cell*i+x];
                int a=px>>>24;
                if(x<2||x>=cell-2||y<2||y>=cell-2)assertEquals("atlas gutter",0,a);
                if(a>=32)colored++;
                sig=sig*31+px;
            }
            assertTrue("contrast coverage for stamp "+i,colored>=350&&colored<=4800);
            assertTrue("duplicate stamp "+i,signatures.add(sig));
        }
    }

    /** Test the static RGBA8 fixture without desktop ImageIO, absent from the Android boot class path. */
    private static int[] readRgba(File file,int w,int h) throws IOException {
        ByteArrayOutputStream data=new ByteArrayOutputStream();
        boolean header=false;
        try(DataInputStream in=new DataInputStream(new FileInputStream(file))){
            assertEquals(0x89504e470d0a1a0aL,in.readLong());
            while(true){
                int length=in.readInt(),tag=in.readInt();
                if(length<0||length>2_000_000)throw new IOException("Unexpected chunk size");
                byte[] chunk=new byte[length];
                in.readFully(chunk);
                in.readInt(); // Read the CRC field; focus this check on dimensions and decoded ink.
                if(tag==0x49484452){ // IHDR
                    assertEquals(13,length);
                    DataInputStream d=new DataInputStream(new ByteArrayInputStream(chunk));
                    assertEquals(w,d.readInt());assertEquals(h,d.readInt());
                    assertEquals(8,d.readUnsignedByte());assertEquals(6,d.readUnsignedByte());
                    assertEquals(0,d.readUnsignedByte());assertEquals(0,d.readUnsignedByte());
                    assertEquals(0,d.readUnsignedByte()); // atlas is not interlaced
                    header=true;
                }else if(tag==0x49444154){ // IDAT
                    data.write(chunk,0,length);
                }else if(tag==0x49454e44)break; // IEND
            }
        }
        assertTrue("PNG header",header);
        int[] pixels=new int[w*h],prev=new int[w*4],row=new int[w*4];
        try(DataInputStream in=new DataInputStream(new InflaterInputStream(new ByteArrayInputStream(data.toByteArray())))){
            for(int y=0;y<h;y++){
                int filter=in.readUnsignedByte();
                for(int x=0;x<row.length;x++){
                    int a=x<4?0:row[x-4],b=prev[x],c=x<4?0:prev[x-4],add;
                    switch(filter){
                        case 0: add=0;break;
                        case 1: add=a;break;
                        case 2: add=b;break;
                        case 3: add=(a+b)>>>1;break;
                        case 4: add=paeth(a,b,c);break;
                        default: throw new IOException("Unknown PNG filter");
                    }
                    row[x]=(in.readUnsignedByte()+add)&255;
                }
                for(int x=0;x<w;x++){
                    int p=x*4;
                    pixels[y*w+x]=(row[p+3]<<24)|(row[p]<<16)|(row[p+1]<<8)|row[p+2];
                }
                int[] swap=prev;prev=row;row=swap;
            }
            assertEquals("excess PNG scanlines",-1,in.read());
        }
        return pixels;
    }
    private static int paeth(int a,int b,int c){
        int p=a+b-c,pa=Math.abs(p-a),pb=Math.abs(p-b),pc=Math.abs(p-c);
        return pa<=pb&&pa<=pc?a:pb<=pc?b:c;
    }
}