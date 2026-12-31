"""Verify the offline Claim (virus3) assets in the final APK, not just in the checkout."""
import argparse
from collections import Counter
from pathlib import Path
import zipfile

SOURCE = Path(__file__).resolve().parents[1] / "app/src/main/assets/virus3"
PREFIX = "assets/virus3/"


def check_payload(apk: Path, source: Path = SOURCE) -> int:
    files = {p.relative_to(source).as_posix(): p for p in source.rglob("*") if p.is_file()}
    if "index.html" not in files:
        raise ValueError("Claim source has no index.html")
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
        print(f"Verified {check_payload(parser.parse_args().apk)} Claim files in the APK.")
    except (OSError, ValueError, zipfile.BadZipFile) as failure:
        parser.exit(1, f"{failure}\n")
