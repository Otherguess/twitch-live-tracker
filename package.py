"""Construire les archives Chromium et Firefox à partir des mêmes sources."""

import argparse
import json
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo


ROOT = Path(__file__).resolve().parent
FILES = (
    "background.js", "i18n.js", "popup.html", "popup.css", "popup.js",
    "options.html", "options.js",
)


def build(output):
    manifest = json.loads((ROOT / "manifest.json").read_text(encoding="utf-8"))
    firefox = dict(manifest)
    firefox["background"] = {"scripts": ["i18n.js", "background.js"]}
    firefox["options_ui"] = {"page": firefox.pop("options_page"), "open_in_tab": True}
    firefox["browser_specific_settings"] = {
        "gecko": {
            "id": "twitch-live-tracker@otherguess",
            "strict_min_version": "140.0",
            "data_collection_permissions": {"required": ["searchTerms"]},
        },
        "gecko_android": {"strict_min_version": "142.0"},
    }

    files = [ROOT / name for name in FILES]
    files.extend(ROOT / name for name in manifest["icons"].values())
    files.extend((ROOT / "_locales").glob("*/messages.json"))
    output.mkdir(parents=True, exist_ok=True)
    for suffix, settings in [("chromium.zip", manifest), ("firefox.xpi", firefox)]:
        archive = output / f"twitch-live-tracker-{manifest['version']}-{suffix}"
        contents = {path.relative_to(ROOT).as_posix(): path.read_bytes() for path in files}
        contents["manifest.json"] = (json.dumps(settings, ensure_ascii=False, indent=2) + "\n").encode()
        with ZipFile(archive, "w") as package:
            for name, data in sorted(contents.items()):
                entry = ZipInfo(name)
                entry.create_system = 3
                entry.external_attr = 0o100644 << 16
                package.writestr(entry, data, compress_type=ZIP_DEFLATED)
        print(archive)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path, help="Dossier où écrire les deux archives")
    build(parser.parse_args().output)
