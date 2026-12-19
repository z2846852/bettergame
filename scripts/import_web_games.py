#!/usr/bin/env python3
"""Import the pinned MIT web-games snapshot as offline Android assets."""
import pathlib
import re
import shutil
import sys

src=pathlib.Path(sys.argv[1])
dst=pathlib.Path("app/src/main/assets/webgames")
games=sorted(src.glob("*/index.html"))
assert len(games)==48, f"Expected 48 games, got {len(games)}"
dst.mkdir(parents=True,exist_ok=True)
csp='<meta http-equiv="Content-Security-Policy" content="default-src \'self\' data: blob:; script-src \'self\' \'unsafe-inline\'; style-src \'self\' \'unsafe-inline\'; connect-src \'none\'; object-src \'none\'; form-action \'none\'; frame-src \'none\';">'
for f in [src/"index.html",*games]:
    html=f.read_text(encoding="utf-8")
    assert "<head>" in html, f
    html=html.replace("<head>","<head>\n"+csp,1)
    if f == src/"index.html":
        # Local discovery belongs only in the catalog. Game scripts remain upstream.
        assert html.count("</head>")==1 and html.count("</body>")==1
        html=html.replace("</head>",'<link rel="stylesheet" href="better-hub.css">\n</head>',1)
        html=html.replace("</body>",'<script src="better-hub.js"></script>\n</body>',1)
    if f == src/"ant-jump"/"index.html":
        # Mobile Chromium suppressed Start/Retry on this one title: the parent
        # touchstart called preventDefault even when the target was a button.
        onmove="  function onMove(e) {\n"
        touchend="  wrap.addEventListener('touchend', function () { inputs.touchX = null; });\n"
        assert html.count(onmove)==1 and html.count(touchend)==1, "Upstream Ant Jump touch code changed"
        html=html.replace(onmove,onmove+"    // Do not cancel the touch which generates a button click (start, retry or share).\n    if (e.target.closest('button, a')) return;\n",1)
        html=html.replace(touchend,touchend+"  wrap.addEventListener('touchcancel', function () { inputs.touchX = null; });\n",1)
    if f == src/"block-drop"/"index.html":
        # Hard-drop already awards points, but the HUD used to wait for another
        # action unless this placement also cleared a row. No scoring changes.
        line="    score += dropped * 2;\n"
        assert html.count(line)==1, "Upstream Block Drop scoring code changed"
        html=html.replace(line,line+"    updateHud();\n",1)
    path=dst/f.relative_to(src)
    path.parent.mkdir(parents=True,exist_ok=True)
    path.write_text(html,encoding="utf-8")
i18n=(src/"i18n.js").read_text(encoding="utf-8")
i18n,n=re.subn(r"^  var GC_SITE = '[^']+';", "  var GC_SITE = '';", i18n, flags=re.MULTILINE)
assert n==1,"Analytics configuration changed"
(dst/"i18n.js").write_text(i18n,encoding="utf-8")
shutil.copyfile(src/"LICENSE",dst/"LICENSE")
hub=pathlib.Path(__file__).resolve().parents[1]/"vendor"/"webgames-local"
for name in ("better-hub.css","better-hub.js"):
    shutil.copyfile(hub/name,dst/name)
print(f"Imported {len(games)} games with MIT notice and analytics disabled")
