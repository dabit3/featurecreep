"""Dependency-free static build with a content-versioned asset namespace."""

from hashlib import sha256
from pathlib import Path
import re
import shutil

ROOT = Path(__file__).resolve().parent.parent


def build(source=ROOT / "public", output=ROOT / "dist"):
    files = sorted(path for path in source.rglob("*") if path.is_file())
    digest = sha256()
    for path in files:
        name = path.relative_to(source).as_posix().encode()
        data = path.read_bytes()
        digest.update(len(name).to_bytes(8, "big") + name)
        digest.update(len(data).to_bytes(8, "big") + data)
    prefix = f"/assets/{digest.hexdigest()[:20]}"

    if output.exists():
        shutil.rmtree(output)
    # Keep original paths available for clients already using an old entry point.
    shutil.copytree(source, output)
    assets = output / prefix.lstrip("/")
    shutil.copytree(source, assets)

    # A shared directory versions the *whole* graph, including static imports,
    # dynamic imports and their dependencies, without rewriting JavaScript.
    def version_asset(match):
        attribute, quote, url = match.groups()
        pathname = re.split(r"[?#]", url, maxsplit=1)[0]
        if (pathname.startswith("/") and not pathname.endswith(".html")
                and (source / pathname.lstrip("/")).is_file()):
            return f"{attribute}={quote}{prefix}{url}{quote}"
        return match.group(0)

    for page in source.rglob("*.html"):
        html = re.sub(
            r'''\b(src|href)\s*=\s*(["'])([^"']+)\2''',
            version_asset,
            page.read_text(),
        )
        (output / page.relative_to(source)).write_text(html)
    return prefix


if __name__ == "__main__":
    print(f"Built dist with assets at {build()}")
