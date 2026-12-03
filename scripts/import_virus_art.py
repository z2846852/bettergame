#!/usr/bin/env python3
"""Import the three CC0 art packs, verified against the supplied archives."""
import argparse, hashlib, io, json, zipfile
from pathlib import Path
from urllib.request import urlopen, Request
from urllib.parse import quote
from PIL import Image, ImageOps

PACKS = {
    '200Starships.zip': '2b0cfe265ca064d00caecf57e975e48d248c2dad688f39bc51147ead2298179d',
    'ARES sprites.zip': '30901455eb763c55189c445b1aa20e94d53a778f006010e2b222a8b85162c889',
    'Free - 2D Explosion Animations.zip': 'fc2ecde8b3c2714c549cb687a1741caa1f77e4ad62e43b0084f525a766662705',
}
SOURCES = {
    'Wisedawn': 'https://opengameart.org/content/200-cc0-spaceship-sprites',
    'Binngi': 'https://opengameart.org/content/handpainted-2d-space-shooter-spritesheet',
    'Sinestesia': 'https://opengameart.org/node/74220',
}

def archive(folder, name, download):
    p = folder / name
    if not p.exists() and download:
        req = Request('https://opengameart.org/sites/default/files/' + quote(name), headers={'User-Agent':'BetterGame-asset-import/1.0'})
        with urlopen(req, timeout=90) as r:
            data = r.read(64 * 1024 * 1024 + 1)
        if len(data) > 64 * 1024 * 1024 or hashlib.sha256(data).hexdigest() != PACKS[name]:
            raise ValueError('Downloaded archive does not match supplied SHA256: ' + name)
        folder.mkdir(parents=True, exist_ok=True)
        p.write_bytes(data)
    data = p.read_bytes()
    if hashlib.sha256(data).hexdigest() != PACKS[name]:
        raise ValueError('Archive SHA256 mismatch: ' + name)
    return zipfile.ZipFile(io.BytesIO(data))

def read_png(z, name):
    with Image.open(io.BytesIO(z.read(name))) as src:
        return src.convert('RGBA')

def save(im, p):
    p.parent.mkdir(parents=True, exist_ok=True)
    im.save(p, 'PNG', optimize=True)

def sprite(im, size=128):
    bbox = im.getchannel('A').getbbox()
    if not bbox: raise ValueError('Empty sprite')
    im = im.crop(bbox)
    return ImageOps.pad(im, (size,size), method=Image.Resampling.LANCZOS, color=(0,0,0,0))

def main():
    ap=argparse.ArgumentParser(); ap.add_argument('--archives',type=Path,required=True); ap.add_argument('--root',type=Path,default=Path('.')); ap.add_argument('--download',action='store_true'); a=ap.parse_args()
    with archive(a.archives,'200Starships.zip',a.download) as ships, archive(a.archives,'ARES sprites.zip',a.download) as ares, archive(a.archives,'Free - 2D Explosion Animations.zip',a.download) as fx:
        ref=a.root/'vendor/game-art/v5'; game=a.root/'app/src/main/assets/virus/v5'
        for i in range(211):
            im=read_png(ships,f'200Starships/BumpMapped/ship_{i}.png')
            save(sprite(im),ref/'ships'/f'ship_{i:03}.png')
        for j,i in enumerate((47,74,94)):
            save(sprite(read_png(ships,f'200Starships/BumpMapped/ship_{i}.png')),game/f'ship_{j}.png')
        for name in ('ARES Spritesheet.png','ARES Spritesheet2.png','Earth.png','UISpritesheet.png'):
            im=read_png(ares,name); save(im,ref/'ares'/name)
        im=read_png(ares,'ARES Spritesheet.png'); w,h=im.size
        crop=im.crop(tuple(round(v*d/1000) for v,d in zip((330,690,480,810),(w,h,w,h))))
        save(sprite(crop),game/'ares_ship.png')
        for i in range(1,5):
            im=read_png(fx,f'Free - 2D Explosion Animations/Half Sized/explosion {i}.png')
            if im.size!=(2048,2048): raise ValueError('Unexpected explosion atlas dimensions')
            atlas=Image.new('RGBA',(768,768))
            for k in range(64):
                x,y=k%8,k//8
                frame=im.crop((x*256,y*256,(x+1)*256,(y+1)*256)).resize((96,96),Image.Resampling.LANCZOS)
                atlas.paste(frame,(x*96,y*96))
            save(atlas,game/f'explosion_{i}.png')
        ref.mkdir(parents=True,exist_ok=True)
        (ref/'Wisedawn-LICENSE.txt').write_bytes(ships.read('200Starships/README.txt'))
        (ref/'SOURCES.json').write_text(json.dumps({'license':'CC0-1.0','license_url':'https://creativecommons.org/publicdomain/zero/1.0/','authors':SOURCES,'archive_sha256':PACKS,'ship_selection':[47,74,94],'atlas_grid':[8,8],'atlas_cell':96},indent=2)+'\n',encoding='utf-8')
    assert len(list((ref/'ships').glob('*.png')))==211
    assert len(list(game.glob('*.png')))==8
    print('Imported 211 library ships, 4 ARES reference sheets, 4 runtime ships and 4 explosion atlases.')

if __name__=='__main__': main()
