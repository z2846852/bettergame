#!/usr/bin/env python3
"""Smoke the real APK using native UI clicks. Needs a fresh, dedicated Android emulator.
Usage: python3 scripts/test_virus_sortie_ui.py emulator-5554 [path-to-adb]
The test spends 40 in-game coins on the first upgrade. It never installs, clears or resets a profile.
"""
import re
import subprocess
import sys
import time
import xml.etree.ElementTree as ET

PKG = "com.z2846852.better"

def test(serial, executable="adb"):
    def adb(*args):
        return subprocess.check_output([executable, "-s", serial, *args], timeout=25)
    if not serial.startswith("emulator-") or adb("shell", "getprop", "ro.kernel.qemu").strip() != b"1":
        raise RuntimeError("Use a dedicated emulator with a fresh install. Physical devices are not accepted.")

    def dump():
        raw = adb("exec-out", "uiautomator", "dump", "/dev/tty")
        start, end = raw.find(b"<hierarchy"), raw.find(b"</hierarchy>")
        if start < 0 or end < 0: return []
        return [n.attrib for n in ET.fromstring(raw[start:end + len("</hierarchy>")]).iter("node")
                if n.get("package") == PKG]

    def find(label, prefix=False, scroll=False):
        for _ in range(8 if scroll else 4):
            nodes = dump()
            for n in nodes:
                keys = (n.get("text",""), n.get("content-desc",""))
                if any(x.startswith(label) if prefix else x == label for x in keys):
                    if all(map(int, re.findall(r"\d+", n["bounds"])[2:])):
                        return n
            if scroll:
                area = next((n for n in nodes if n.get("scrollable") == "true"), None)
                if area:
                    l,t,r,b=map(int,re.findall(r"\d+",area["bounds"]))
                    adb("shell", "input","swipe",str((l+r)//2),str(t+(b-t)*3//4),
                        str((l+r)//2),str(t+(b-t)//3),"380")
            time.sleep(.25)
        raise AssertionError(f"Missing on screen: {label}")

    def tap(label, prefix=False, scroll=False):
        n = find(label,prefix,scroll)
        if n.get("enabled") != "true": raise AssertionError(f"Disabled: {label}")
        l,t,r,b = map(int,re.findall(r"\d+",n["bounds"]))
        adb("shell","input","tap",str((l+r)//2),str((t+b)//2))
        time.sleep(.2)

    adb("shell", "am", "start", "-W", "-n", PKG+"/.MainActivity")
    tap("进入航线", True)
    find("开始第 1 关")
    find("首波侦察", True, scroll=True)
    tap("整备工坊")
    # Don't touch an existing run/profile: both checks must pass before the only purchase.
    find("金币 100 ", True)
    before = find("火力 Lv.1 ",True)
    assert "40 金币" in before["text"], "Not the known first upgrade; won't purchase"
    tap("火力 Lv.1 ",True)
    find("火力 Lv.2 ",True)
    find("金币 60 ",True)
    tap("补给商城", scroll=True)
    find("补给站")
    assert find("5 晶体，1,000 金币，余额不足")["enabled"] == "false"
    tap("返回整备", scroll=True)
    tap("出战航线")
    # No mandatory first-launch dialog between this click and live battle.
    tap("开始第 1 关")
    tap("暂停")
    find("继续战斗", scroll=True)
    print("PASS library → mission intel → workshop upgrade 100→60 → supply affordability → one-tap first flight → pause")

if __name__ == "__main__":
    if len(sys.argv) not in (2,3): raise SystemExit(__doc__)
    test(*sys.argv[1:])
