"""Verify the offline Virus 2 assets in the final APK, not just in the checkout."""
import argparse
from collections import Counter
from pathlib import Path
import re
import zipfile

SOURCE = Path(__file__).resolve().parents[1] / "app/src/main/assets/virus2"
PREFIX = "assets/virus2/"
ART_REF = re.compile(r"(?<![\w/])art/[\w.-]+(?:/[\w.-]+)*\.(?:webp|png|jpe?g|svg)(?![\w.-])", re.I)


def check_payload(apk: Path, source: Path = SOURCE) -> int:
    files = {p.relative_to(source).as_posix(): p for p in source.rglob("*") if p.is_file()}
    if "index.html" not in files:
        raise ValueError("Virus 2 source has no index.html")
    # A missing illustration in the checkout must also fail. Otherwise there
    # would be no file to iterate over when comparing the final signed APK.
    for filename, path in files.items():
        if path.suffix in {".html", ".css", ".js"}:
            for ref in set(ART_REF.findall(path.read_text(encoding="utf-8"))):
                if ref not in files:
                    raise ValueError(f"{filename}: referenced artwork is absent: {ref}")
    with zipfile.ZipFile(apk) as archive:
        names = Counter(archive.namelist())
        for name, path in sorted(files.items()):
            entry = PREFIX + name
            if names[entry] != 1:
                raise ValueError(f"{entry}: expected one packaged entry, found {names[entry]}")
            if path.read_bytes() != archive.read(entry):
                raise ValueError(f"{entry}: signed APK content differs from tested source")
    return len(files)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("apk", type=Path)
    try:
        print(f"Verified {check_payload(parser.parse_args().apk)} Virus 2 files in the APK.")
    except (OSError, ValueError, zipfile.BadZipFile) as failure:
        parser.exit(1, f"{failure}\n")
