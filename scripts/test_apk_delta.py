from pathlib import Path
import tempfile
import unittest
import zipfile
from unittest.mock import patch

import apk_delta
from apk_delta import BLOCK, apply_patch, bulk_asset_size, patch_bytes, use_full_for_bulk_migration


class BulkMigrationTest(unittest.TestCase):
    def test_only_large_legacy_to_asset_majority(self):
        mb=1024**2
        cases=[
            (8,100,80,True),
            (8,63,50,False),
            (0,100,80,False),
            (13,100,80,False),
            (100,101,80,False),
            (8,100,74,False),
            (8,100,0,False),
            (10,80,60,True),
        ]
        for old,target,bulk,expected in cases:
            with self.subTest(old=old,target=target,bulk=bulk):
                self.assertEqual(expected,use_full_for_bulk_migration(old*mb,target*mb,bulk*mb))

    def test_archive_uses_only_compressed_virus_entries(self):
        with tempfile.TemporaryDirectory() as working:
            apk=Path(working)/"example.apk"
            with zipfile.ZipFile(apk,"w",compression=zipfile.ZIP_DEFLATED) as z:
                z.writestr("assets/virus/archive/illustration.png",b"aa"*30000)
                z.writestr("assets/virus/campaign/score.ogg",b"bb"*10000)
                z.writestr("assets/another_game/archive/preview.png",b"zz"*30000)
                z.writestr("assets/virus/reuse/fx/particle.webp",b"cc"*9000)
                z.writestr("classes.dex",b"another place")
            with zipfile.ZipFile(apk) as z:
                expected=sum(z.getinfo(key).compress_size for key in
                             ("assets/virus/archive/illustration.png","assets/virus/campaign/score.ogg",
                              "assets/virus/reuse/fx/particle.webp"))
            self.assertEqual(expected,bulk_asset_size(apk))
            self.assertLess(expected,80000)

    def test_bulk_migration_manifest_preserves_signed_target_identity(self):
        with tempfile.TemporaryDirectory() as working:
            apk=Path(working)/"example.apk"
            out=Path(working)/"updates"
            with zipfile.ZipFile(apk,"w",compression=zipfile.ZIP_STORED) as z:
                z.writestr("assets/virus/archive/art.png",b"a"*16384)
                z.writestr("classes.dex",b"old package")

            def simulate_release_download(*args,**kwargs):
                downloaded=Path(args[args.index("--dir")+1])/"better-game-lab.apk"
                downloaded.write_bytes(b"legacy")
                return type("Response",(),{"returncode":0})()

            with patch.object(apk_delta,"BULK_MIN_BYTES",128),\
                 patch.object(apk_delta,"previous_releases",return_value=[(59,"v0.6.59")]),\
                 patch.object(apk_delta,"gh",side_effect=simulate_release_download),\
                 patch.object(apk_delta,"patch_bytes",side_effect=AssertionError("legacy delta attempted")):
                manifest=apk_delta.build_all(apk,60,out)
            self.assertEqual([],manifest["patches"])
            self.assertEqual(apk.stat().st_size,manifest["target_size"])
            import hashlib
            self.assertEqual(hashlib.sha256(apk.read_bytes()).hexdigest(),manifest["target_sha256"])
            self.assertEqual({"Game-updates.json"},{p.name for p in out.iterdir()})

    def test_existing_delta_round_trip_unchanged(self):
        source=bytes(range(256))*(BLOCK//256)
        old=b"A"*BLOCK+source+b"B"*BLOCK
        new=b"header change"+old+b"new asset"
        self.assertEqual(new,apply_patch(old, patch_bytes(old,new)))


if __name__=="__main__":
    unittest.main()
