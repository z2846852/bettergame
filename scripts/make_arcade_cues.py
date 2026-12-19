from pathlib import Path
import math, random, struct, wave

def make_at(root):
    rate=22050
    recipes={
        'tell':(.24,[320,440,540],.20,0),
        'dodge':(.27,[660,880,1100],.20,0),
        'hit':(.23,[182,129],.24,.15),
        'break':(.37,[250,495,743],.20,.08),
    }
    root.mkdir(parents=True,exist_ok=True)
    for name,(duration,notes,vol,noise) in recipes.items():
        phase=0.0
        count=round(duration*rate)
        result=[]
        rng=random.Random(75)
        for i in range(count):
            t=i/rate
            ratio=i/count
            f=notes[min(len(notes)-1,int(ratio*len(notes)))]
            phase+=2*math.pi*f/rate
            ramp=min(1,t/.009)*min(1,(duration-t)/.029)
            a=math.sin(phase)*.77+math.sin(2*phase)*.16+math.sin(3*phase)*.07
            a=a*(1-noise)+rng.uniform(-noise,noise)
            a*=ramp*(1-ratio*.62)*vol
            result.append(round(a*32767))
        with wave.open(str(root/f'arcade_signal_{name}.wav'),'wb') as audio:
            audio.setparams((1,2,rate,0,'NONE','not compressed'))
            audio.writeframes(struct.pack('<'+'h'*len(result),*result))

if __name__=='__main__':
    make_at(Path(__file__).resolve().parents[1]/'app'/'src'/'main'/'res'/'raw')
