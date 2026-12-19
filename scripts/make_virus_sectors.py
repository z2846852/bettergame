"""Generate the original offline Containment Sectors frame pack (Pillow ≥ 10).

PNG pixels are generated offline from local geometry; no external artwork or fonts.
Frame sides support recognition at phone size while the center stays transparent.
"""
import math
import random
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter

HERE = Path(__file__).resolve().parents[1]
OUT = HERE / "app/src/main/assets/virus/spectacle/sectors"
W, H, AA = 360, 600, 3
PALETTES = [
    ((75, 213, 250), (31, 103, 158), (170, 240, 255)),  # orbital antenna
    ((252, 171, 104), (138, 61, 75), (255, 221, 152)),  # solar collector
    ((178, 149, 255), (80, 54, 154), (225, 208, 255)),  # crystal array
    ((99, 231, 174), (28, 130, 109), (185, 255, 215)),  # growth bridge
    ((255, 142, 212), (138, 57, 112), (255, 198, 231)), # reactor gate
]


def rgba(c, a):
    return tuple(c) + (a,)


def scale(seq):
    return [(round(x*AA), round(y*AA)) for x, y in seq]


def sector(index):
    light, dim, hot = PALETTES[index]
    rng = random.Random(0xB377E + index)
    img = Image.new("RGBA", (W*AA, H*AA))
    fx = Image.new("RGBA", img.size)
    gl = ImageDraw.Draw(fx)
    d = ImageDraw.Draw(img)
    for side in (-1, 1):
        # The diagonal dock frame projects into both ends but never takes space
        # in the high-traffic middle of the combat lane.
        mirror = side == 1
        def t(pts):
            return [(W-x if mirror else x, y) for x, y in pts]
        def line(pts, col, alpha, width=1):
            d.line(scale(t(pts)), fill=rgba(col, alpha), width=max(1, round(width*AA)),
                   joint="curve")
        def poly(pts, col, alpha):
            d.polygon(scale(t(pts)), fill=rgba(col, alpha))
        def glow(pts, alpha, width):
            gl.line(scale(t(pts)), fill=rgba(light, alpha), width=round(width*AA),
                    joint="curve")
        frame = [(-12, -4), (39, -4), (41, 59), (27, 77), (20, 125), (13, 139),
                 (13, 302), (17, 325), (16, 394), (24, 410), (26, 497), (44, 524),
                 (55, 604),(-12, 604)]
        poly(frame, (5, 15, 31), 203)
        poly([(0, 36), (37, 36), (36, 60), (22, 78), (14, 122), (6, 132), (0, 132)],
             dim, 53)
        poly([(0,558),(18,533),(29,547),(44,605),(0,605)], dim, 85)
        edge = [(38, 42), (40, 58), (26, 77), (19, 124), (12, 139), (12, 303),
                (16, 325), (15, 393), (23, 410), (25, 497), (43, 524), (54, 599)]
        glow(edge, 125, 8)
        line(edge, light, 143, 1)
        line([(31, 45), (32, 58), (21, 73), (13, 120)], hot, 156, 2)
        line([(21, 472), (22, 498), (39, 526), (44, 555)], hot, 135, 1.8)
        for y in list(range(151,296,12))+list(range(337,385,10)):
            l = 6 if y % 4 == 3 else 3
            line([(3,y),(3+l,y)], light, 62 if l==3 else 115, .9)
        for y in (112, 202, 315, 395, 493):
            line([(0,y),(4,y+5),(10,y+5)], hot, 101, 1.1)
        # Crisp containment hazard stripes are outside the lane and subdued.
        for i in range(6):
            y = 82 + 6*i
            poly([(1,y),(1,y+4),(7,y+1),(7,y-3)], light, 79 if i%2==0 else 32)
        # A real sector badge, edge-mounted on a dark backing. Each biome has
        # unique geometric iconography, not just a tint of the same image.
        bx, by = 24, 54
        if mirror:
            by += 1
        badge = [(bx-13,by),(bx-8,by-11),(bx+7,by-13),(bx+14,by-5),
                 (bx+14,by+7),(bx+5,by+13),(bx-8,by+10)]
        poly(badge,(7,18,35),241)
        line(badge+[badge[0]],light,206,1.25)
        glow(badge+[badge[0]],154,5)
        def mark(pts, alpha=221, width=1.15):
            line([(bx+x, by+y) for x,y in pts], hot, alpha, width)
        if index == 0:
            mark([(-8,4),(-2,4),(3,0),(8,-1)]); mark([(-6,0),(-2,5),(3,-6),(6,0)])
            mark([(4,4),(7,4)])
        elif index == 1:
            mark([(-8,-3),(4,-6),(7,1),(-5,6),(-8,-3)])
            mark([(-4,-4),(-1,4)]); mark([(0,-5),(3,3)])
            mark([(-7,1),(6,-3)])
        elif index == 2:
            mark([(-7,1),(-1,-8),(7,0),(1,7),(-7,1),(-1,-8),(1,7)])
            mark([(-7,1),(7,0)])
        elif index == 3:
            mark([(0,7),(0,-1),(-5,-6)]); mark([(0,0),(4,-4),(7,-4)])
            mark([(0,4),(-4,1),(-8,1)]); mark([(0,4),(5,1)])
        else:
            mark([(0,-8),(-7,-4),(-7,4),(0,8),(7,4),(7,-4),(0,-8)])
            mark([(3,-6),(-2,-1),(2,0),(-3,6)])
        # Panel lighting near bottom denotes the craft's home edge.
        for i in range(4):
            dx=4+6*i; y=568+i*4
            poly([(dx,y),(dx+3,y-5),(dx+5,y-4),(dx+3,y+2)], hot, 135-i*17)
        for i in range(5):
            y=213+i*41+(rng.randint(0,6))
            x=5+i%3
            line([(x,y),(x+1.5,y+2),(x,y+5)], light, 135, .75)
    img = Image.alpha_composite(fx.filter(ImageFilter.GaussianBlur(2.8*AA)),img)
    return img.resize((540,900), Image.Resampling.LANCZOS)


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    for i in range(len(PALETTES)):
        sector(i).save(OUT / f"sector-{i+1}.png", optimize=True)

if __name__ == "__main__":
    main()