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
    path=dst/f.relative_to(src)
    path.parent.mkdir(parents=True,exist_ok=True)
    path.write_text(html,encoding="utf-8")
i18n=(src/"i18n.js").read_text(encoding="utf-8")
i18n,n=re.subn(r"^  var GC_SITE = '[^']+';", "  var GC_SITE = '';", i18n, flags=re.MULTILINE)
assert n==1,"Analytics configuration changed"
(dst/"i18n.js").write_text(i18n,encoding="utf-8")
shutil.copyfile(src/"LICENSE",dst/"LICENSE")
print(f"Imported {len(games)} games with MIT notice and analytics disabled")
