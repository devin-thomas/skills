"""Vendor Google's Material Symbols for web and Android from one symbol list.

  python3 fetch_material_symbols.py --list symbols.txt [--style rounded|outlined|sharp]
      [--web-out src/symbols/paths.ts] [--android-res app/src/main/res]

symbols.txt holds one symbol name per line; append "fill" to also vendor the filled variant.
Names come from https://fonts.google.com/icons. Glyphs are Apache-2.0; keep Google's license
(https://github.com/google/material-design-icons/blob/master/LICENSE) beside the output.
Uses curl so it relies on the system trust store rather than Python's.
"""
import argparse
import re
import subprocess
from pathlib import Path

CDN = "https://fonts.gstatic.com/s/i/short-term/release/materialsymbols{style}/{name}/{variant}/24px.{ext}"


def fetch(style, name, variant, ext):
    url = CDN.format(style=style, name=name, variant=variant, ext=ext)
    return subprocess.run(["curl", "-fsSL", url], check=True, capture_output=True, text=True).stdout


def read_list(path):
    entries = []
    for line in Path(path).read_text().splitlines():
        parts = line.split("#", 1)[0].split()
        if parts:
            entries.append((parts[0], "fill" in parts[1:]))
    return entries


def svg_path(svg):
    return re.search(r' d="([^"]+)"', svg).group(1)


def write_web(entries, style, out):
    lines = [
        f"// Generated from Google's Material Symbols ({style}, weight 400, 24px). Do not edit.",
        "export const SYMBOL_VIEW_BOX = '0 -960 960 960';",
        "",
        "export const SYMBOLS = {",
    ]
    for name, filled in entries:
        fields = [f"outline: '{svg_path(fetch(style, name, 'default', 'svg'))}'"]
        if filled:
            fields.append(f"fill: '{svg_path(fetch(style, name, 'fill1', 'svg'))}'")
        lines.append(f"  {name}: {{ {', '.join(fields)} }},")
    lines += ["} as const;", "", "export type SymbolName = keyof typeof SYMBOLS;", ""]
    Path(out).parent.mkdir(parents=True, exist_ok=True)
    Path(out).write_text("\n".join(lines))


def write_android(entries, style, res_dir):
    drawable = Path(res_dir) / "drawable"
    drawable.mkdir(parents=True, exist_ok=True)
    for name, filled in entries:
        variants = [("default", "")] + ([("fill1", "_fill")] if filled else [])
        for variant, suffix in variants:
            # Drop the theme tint so Compose and Views tint from the content color.
            xml = re.sub(r'\n\s*android:tint="[^"]*"', "", fetch(style, name, variant, "xml"))
            (drawable / f"ms_{name}{suffix}.xml").write_text(xml)


def main():
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--list", required=True)
    parser.add_argument("--style", default="rounded", choices=["rounded", "outlined", "sharp"])
    parser.add_argument("--web-out")
    parser.add_argument("--android-res")
    args = parser.parse_args()
    if not (args.web_out or args.android_res):
        parser.error("choose --web-out, --android-res, or both")
    entries = read_list(args.list)
    if args.web_out:
        write_web(entries, args.style, args.web_out)
    if args.android_res:
        write_android(entries, args.style, args.android_res)


if __name__ == "__main__":
    main()
