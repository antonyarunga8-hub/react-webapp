#!/usr/bin/env python3
"""Checks what can be checked about the app target without Xcode.

Parses every Swift file, reads the property lists, asset catalogue and project.yml, and makes sure the
two Info.plists only differ where they should. This does NOT compile the app: only Xcode can do that.

    python3 scripts/check_app_target.py          (SWIFTC=/path/to/swiftc if it is not on the PATH)
"""
import json, os, plistlib, subprocess, sys
from pathlib import Path

root = Path(__file__).resolve().parent.parent
app, resources = root / "ApseShopping", root / "ApseShopping/Resources"
problems = []


def expect(ok, message):
    if not ok:
        problems.append(message)


swift = sorted([*app.rglob("*.swift"), *(root / "ApseShoppingTests").rglob("*.swift")])
for file in swift:
    done = subprocess.run([os.environ.get("SWIFTC", "swiftc"), "-frontend", "-parse", "-swift-version", "6", str(file)], capture_output=True, text=True)
    expect(done.returncode == 0 and not done.stderr, f"{file.relative_to(root)}: {done.stderr.strip()}")

plists = {name: plistlib.loads((resources / name).read_bytes()) for name in ["Info.plist", "Info-Debug.plist", "ApseShopping.entitlements", "PrivacyInfo.xcprivacy"]}
debug = dict(plists["Info-Debug.plist"])
expect(debug.pop("NSAppTransportSecurity", None) == {"NSAllowsLocalNetworking": True}, "Info-Debug.plist: only local networking may be allowed")
expect(debug == plists["Info.plist"], "Info.plist and Info-Debug.plist differ in more than App Transport Security")
expect("NSAppTransportSecurity" not in plists["Info.plist"], "Info.plist: Release must not weaken App Transport Security")
expect(not plists["PrivacyInfo.xcprivacy"]["NSPrivacyTracking"], "PrivacyInfo.xcprivacy: the app does not track")

for contents in (resources / "Assets.xcassets").rglob("Contents.json"):
    for image in json.loads(contents.read_text()).get("images", []):
        if "filename" in image:
            expect((contents.parent / image["filename"]).exists(), f"{contents.parent.name}: {image['filename']} is missing")

try:
    import yaml
    project = yaml.safe_load((root / "project.yml").read_text())
    expect(set(project["targets"]) == {"ApseShopping", "ApseShoppingTests"}, "project.yml: unexpected targets")
except ImportError:
    print("PyYAML is not installed, so project.yml was not read.")

print("\n".join(problems) or f"{len(swift)} Swift files parsed; property lists, assets and project.yml are consistent. The app was not compiled.")
sys.exit(bool(problems))
