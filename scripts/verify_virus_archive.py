"""Verify the shipped Archive art manifests; optional full AVC decode smoke test."""
from pathlib import Path
import argparse
import json
import struct
import subprocess
from PIL import Image, ImageStat

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "app/src/main/assets/virus/archive"

def load_manifest(folder):
    data = json.loads((folder/"manifest.json").read_text("utf-8"))
    by_name = {x["file"]:x for x in data["files"]}
    assert len(by_name)==len(data["files"]),f"{folder}: duplicate manifest path"
    assert sum(x["bytes"] for x in by_name.values())==data["assetBytes"]
    for name,item in by_name.items():
        p=folder/name
        assert p.is_file() and p.stat().st_size==item["bytes"],name
    return by_name,data["assetBytes"]

def rank_luma(image,q):
    counts=image.convert("L").histogram()
    threshold=image.width*image.height*q
    count=0
    for i,n in enumerate(counts):
        count+=n
        if count>=threshold:return i
    return 255

def artwork():
    expected={f"sky-{k}-{j}.webp" for k in range(5) for j in range(5)}
    expected|={f"cover-{j}.webp" for j in range(5)}
    expected|={f"enemy-{j}.webp" for j in range(9) if j!=7}
    expected|={f"boss-{j}-{p}.webp" for j in range(8) for p in (0,1)}
    pack,size=load_manifest(OUT)
    assert set(pack)==expected
    assert {x.name for x in OUT.glob("*.webp")}==expected
    centers={}
    for name,item in pack.items():
        with Image.open(OUT/name) as image:
            image.load()
            assert image.format=="WEBP"
            assert image.size==(item["width"],item["height"])
            if item["kind"]=="arena":
                assert image.mode=="RGB"
                assert image.size==(2720,4533)
                w,h=image.size
                sample=image.crop((w*35//100,h*26//100,w*65//100,h*86//100)).resize((136,216))
                centers[name]=rank_luma(sample,.99)
                assert centers[name]<=85,f"tactical lane too light: {name} {centers[name]}"
            elif item["kind"]=="cover":
                assert image.size==(448,252)
                q=image.crop((4,9,180,244)).convert("L")
                assert ImageStat.Stat(q).mean[0]<64,name
            else:
                assert image.mode=="RGBA"
                amin,amax=image.getchannel("A").getextrema()
                assert amin==0 and amax==255,name
    return {"images":len(pack),"bytes":size,"maxArenaP99Luma":max(centers.values())}

def box_order(path):
    names=[]
    length=path.stat().st_size
    with path.open("rb") as f:
        while f.tell()<length:
            offset=f.tell()
            hdr=f.read(8)
            assert len(hdr)==8,(path.name,offset)
            size,typ=struct.unpack(">I4s",hdr)
            if size==1:size=struct.unpack(">Q",f.read(8))[0]
            if size==0:size=length-offset
            assert size>=8 and offset+size<=length,(path.name,typ,size)
            names.append(typ)
            f.seek(offset+size)
    assert names.index(b"ftyp")<names.index(b"moov")<names.index(b"mdat"),(path.name,names)
    return names

def videos(decode):
    folder=OUT/"briefings"
    pack,size=load_manifest(folder)
    expected={f"boss-{j}.mp4" for j in range(8)}|{f"sector-{j}.mp4" for j in range(5)}
    assert set(pack)==expected
    assert {x.name for x in folder.glob("*.mp4")}==expected
    frames=0
    for name,item in pack.items():
        p=folder/name
        box_order(p)
        probe=json.loads(subprocess.check_output(["ffprobe","-v","error","-show_streams","-show_format","-of","json",str(p)]))
        assert len(probe["streams"])==1
        stream=probe["streams"][0]
        assert (stream["codec_name"],stream["profile"],stream["pix_fmt"])==("h264","Main","yuv420p"),name
        assert (stream["width"],stream["height"],stream["r_frame_rate"])==(1080,1800,"24/1"),name
        assert stream.get("level",0)<=41,name
        assert float(probe["format"]["duration"])==item["seconds"],name
        assert int(stream["nb_frames"])==item["seconds"]*24,name
        frames+=int(stream["nb_frames"])
        if decode:
            subprocess.run(["ffmpeg","-v","error","-xerror","-threads","3","-i",str(p),"-map","0:v:0","-f","null","-"],check=True)
    return {"videos":len(pack),"bytes":size,"frames":frames,"fullDecode":decode}

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--images-only",action="store_true")
    parser.add_argument("--decode-clips",action="store_true")
    opt=parser.parse_args()
    print(json.dumps(artwork()))
    if not opt.images_only:print(json.dumps(videos(opt.decode_clips)))

if __name__=="__main__":
    main()
