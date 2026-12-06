"""Every dvn.json declaration must match the git blob ids of the files it names.

Hashes come from `git hash-object`, which applies .gitattributes and core.autocrlf, so
they equal the committed blobs on any checkout. A second test checks that the declared
files really check out byte-for-byte as committed (LF), the property .gitattributes
guarantees.

Skill declarations pinned to other repositories (resources with a `repository`) are
checked by distribution/release-gate.mjs against their pinned revisions.

Run: python3 -m unittest discover -s tests -p 'test_dvn_declarations.py'
"""

import hashlib
import json
import subprocess
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def git(*args: str) -> bytes:
    return subprocess.check_output(["git", *args], cwd=ROOT, stderr=subprocess.DEVNULL)


def declarations() -> list[Path]:
    listed = git("ls-files", "-z").decode("utf-8").split("\0")
    return sorted(Path(p) for p in listed if p and Path(p).name in ("dvn.json", "DVN.json"))


def blob_id(path: Path) -> str:
    """The blob id `git add` would store for this working-tree file."""
    return git("hash-object", "--", path.as_posix()).decode().strip()


def raw_blob_id(path: Path) -> str:
    data = (ROOT / path).read_bytes()
    return hashlib.sha1(b"blob %d\0" % len(data) + data).hexdigest()


def declared_files(declaration_path: Path) -> list[tuple[Path, str]]:
    """Every (path, declared blob id) pair a declaration records for files in this repository."""
    declaration = json.loads((ROOT / declaration_path).read_text(encoding="utf-8"))
    skill_root = declaration_path.parent
    pairs = []
    if "skillBlobSha" in declaration:
        pairs.append((skill_root / "SKILL.md", declaration["skillBlobSha"]))
    for resource in declaration.get("resources", []):
        if resource.get("repository"):
            continue
        base = skill_root / resource["root"] if resource.get("root") else skill_root
        pairs.append((base / resource["path"], resource["gitBlobSha"]))
    return pairs


def is_git_checkout() -> bool:
    try:
        git("rev-parse", "--git-dir")
        return True
    except (OSError, subprocess.CalledProcessError):
        return False


@unittest.skipUnless(is_git_checkout(), "declarations are verified against git")
class DeclarationHashTests(unittest.TestCase):
    def test_declarations_exist(self):
        self.assertTrue(declarations(), "no dvn.json declarations found")

    def test_declared_hashes_equal_git_blob_ids(self):
        for declaration_path in declarations():
            for path, declared in declared_files(declaration_path):
                with self.subTest(declaration=declaration_path.as_posix(), file=path.as_posix()):
                    self.assertTrue((ROOT / path).is_file(), f"{path.as_posix()} is declared but missing")
                    self.assertEqual(declared, blob_id(path), f"{path.as_posix()} differs from its declared blob id")

    def test_declared_files_check_out_as_committed(self):
        for declaration_path in declarations():
            for path, _declared in declared_files(declaration_path):
                with self.subTest(file=path.as_posix()):
                    self.assertEqual(
                        raw_blob_id(path),
                        blob_id(path),
                        f"{path.as_posix()} was checked out with different bytes than its blob; check .gitattributes",
                    )


if __name__ == "__main__":
    unittest.main()
