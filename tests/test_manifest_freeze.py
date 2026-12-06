"""manifest/skills.json is the frozen final 1.x catalog.

1.x installers keep reading it, so its bytes must never change. The recorded
SHA-256 lives in manifest/skills.json.sha256. These tests fail on any change to
the manifest, even one byte, and show that the comparison itself notices one.
"""
from pathlib import Path
import hashlib
import json
import re
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[1]
MANIFEST = ROOT / 'manifest' / 'skills.json'
RECORD = ROOT / 'manifest' / 'skills.json.sha256'


def recorded_digest(record_path=RECORD):
    """Return the SHA-256 recorded in a `<hex>  <name>` line."""
    match = re.match(r'^([0-9a-f]{64})  skills\.json\n?$', record_path.read_text(encoding='utf-8'))
    if not match:
        raise ValueError(f'{record_path} must hold one line: <64 hex digits>, two spaces, skills.json')
    return match.group(1)


def actual_digest(manifest_path=MANIFEST):
    return hashlib.sha256(manifest_path.read_bytes()).hexdigest()


def is_frozen(manifest_path=MANIFEST, record_path=RECORD):
    return actual_digest(manifest_path) == recorded_digest(record_path)


class FrozenManifestTest(unittest.TestCase):
    def test_record_is_one_well_formed_line(self):
        self.assertEqual(len(recorded_digest()), 64)

    def test_manifest_bytes_match_the_recorded_digest(self):
        self.assertEqual(
            actual_digest(), recorded_digest(),
            'manifest/skills.json changed. It is the frozen final 1.x catalog: restore it. '
            'If the manifest has a CRLF checkout, fix the checkout (the repository forces LF).',
        )

    def test_manifest_has_no_carriage_returns(self):
        self.assertNotIn(b'\r', MANIFEST.read_bytes())

    def _record_for(self, tmp, data):
        record = Path(tmp) / 'skills.json.sha256'
        record.write_text(f'{hashlib.sha256(data).hexdigest()}  skills.json\n', encoding='utf-8')
        return record

    def test_changing_one_byte_fails_the_check(self):
        original = MANIFEST.read_bytes()
        for index in (0, len(original) // 2, len(original) - 1):
            changed = bytearray(original)
            changed[index] ^= 0x01
            with tempfile.TemporaryDirectory() as tmp:
                record = self._record_for(tmp, original)
                copy = Path(tmp) / 'skills.json'
                copy.write_bytes(bytes(changed))
                self.assertFalse(is_frozen(copy, record), f'a flipped byte at offset {index} went unnoticed')

    def test_changing_one_digit_that_keeps_the_json_valid_fails_the_check(self):
        original = MANIFEST.read_bytes()
        changed = original.replace(b'"1.1.1"', b'"1.1.2"', 1)
        self.assertNotEqual(changed, original)
        json.loads(changed)
        with tempfile.TemporaryDirectory() as tmp:
            record = self._record_for(tmp, original)
            copy = Path(tmp) / 'skills.json'
            copy.write_bytes(changed)
            self.assertFalse(is_frozen(copy, record))

    def test_adding_or_removing_one_byte_fails_the_check(self):
        original = MANIFEST.read_bytes()
        for variant in (original + b'\n', original[:-1]):
            with tempfile.TemporaryDirectory() as tmp:
                record = self._record_for(tmp, original)
                copy = Path(tmp) / 'skills.json'
                copy.write_bytes(variant)
                self.assertFalse(is_frozen(copy, record))

    def test_an_identical_copy_passes_the_check(self):
        original = MANIFEST.read_bytes()
        with tempfile.TemporaryDirectory() as tmp:
            record = self._record_for(tmp, original)
            copy = Path(tmp) / 'skills.json'
            copy.write_bytes(original)
            self.assertTrue(is_frozen(copy, record))

    def test_a_malformed_record_is_rejected(self):
        with tempfile.TemporaryDirectory() as tmp:
            bad = Path(tmp) / 'record'
            bad.write_text('not-a-digest  skills.json\n', encoding='utf-8')
            with self.assertRaises(ValueError):
                recorded_digest(bad)


if __name__ == '__main__':
    unittest.main()
