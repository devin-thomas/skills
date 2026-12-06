#!/usr/bin/env python3
"""Offline unit tests for the supporting checkers; no Claude runtime needed."""
import contextlib
import importlib.util
import io
import json
import tempfile
import unittest
from pathlib import Path

SCRIPTS = Path(__file__).resolve().parents[1] / "scripts"
TEMPLATES = Path(__file__).resolve().parents[1] / "templates"


def load_module(name):
    filename = SCRIPTS / (name + ".py")
    spec = importlib.util.spec_from_file_location(name, filename)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


lint = load_module("lint_workflow")
check = load_module("validate_artifacts")


class WorkflowLintTests(unittest.TestCase):
    def test_multi_stage_pipeline_is_valid(self):
        # The built-in skill documents pipeline(items, stage1, stage2, ...): extra stages are not a finding.
        source = "export const meta = {name:'x', description:'x'}\nconst v = await pipeline(items, x => agent(x), (r,x) => agent(r), (r,x,i) => agent(r))\n"
        ids = {finding["id"] for finding in lint.lint(source)}
        self.assertFalse({"LW010", "LW011"} & ids, ids)

    def test_single_stage_pipeline_allowed(self):
        source = "export const meta = {name:'x',description:'x'}\nconst v = await pipeline(items, x => agent({foo: [1, 2], text: 'a,b'}))\n"
        ids = {finding["id"] for finding in lint.lint(source)}
        self.assertFalse({"LW010", "LW011"} & ids, ids)

    def test_unbalanced_pipeline_is_an_error_and_strings_are_ignored(self):
        broken = "export const meta = {name:'x',description:'x'}\nconst v = await pipeline(items, x => agent(x\n"
        self.assertIn("LW010", {finding["id"] for finding in lint.lint(broken)})
        quoted = "export const meta = {name:'x',description:'x'}\nconst prompt = `pipeline(a,b`;"
        self.assertNotIn("LW010", {finding["id"] for finding in lint.lint(quoted)})

    def test_missing_phase_flagged(self):
        source = "export const meta = {name:'x', phases:[{title:'Research'}, {title:'Verify'}]}\nphase('Research')"
        ids = {finding["id"] for finding in lint.lint(source)}
        self.assertIn("LW030", ids)

    def test_flawed_workflow_detects_known_problems(self):
        source = "\n".join([
            "export const meta = {name: 'x', description: 'x', phases: [{title: 'Research'}]}",
            "const CLAIM_CAP = 6",
            "const results = await pipeline(tracks, t => agent(t), (r, t) => agent(r))",
            "const claims = results.filter(Boolean).slice(0, CLAIM_CAP)",
            "return {summary: claims}",
        ])
        ids = {finding["id"] for finding in lint.lint(source)}
        self.assertTrue({"LW020", "LW021", "LW030", "LW050", "LW051"}.issubset(ids), ids)

    def test_gated_workflow_is_quiet(self):
        source = "\n".join([
            "export const meta = {name: 'x', description: 'x', phases: [{title: 'Research'}, {title: 'Gate outputs'}]}",
            "phase('Research')",
            "const found = await pipeline(args.items, item => agent(item))",
            "phase('Gate outputs')",
            "return {outcome: 'not_executed', found}",
        ])
        self.assertEqual([], lint.lint(source))

    def test_utf8_bom_file_is_read(self):
        with tempfile.TemporaryDirectory() as temp:
            path = Path(temp) / "workflow.js"
            path.write_bytes(b"\xef\xbb\xbfexport const meta = {name: 'x', description: 'x'}\r\nreturn {outcome: 'failed'}\r\n")
            with contextlib.redirect_stdout(io.StringIO()):
                self.assertEqual(0, lint.main([str(path)]))


class ArtifactValidationTests(unittest.TestCase):
    def test_valid_markdown_json_csv(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            (root / 'note.md').write_text('# Title\nSome substantial text\n', encoding='utf8')
            (root / 'data.json').write_text(json.dumps({'claims': []}), encoding='utf8')
            (root / 'rows.csv').write_text('id,value\na,1\n', encoding='utf8')
            manifest = {'files': [
                {'path':'note.md','type':'markdown','min_bytes':4,'contains':['# Title']},
                {'path':'data.json','type':'json','required_keys':['claims']},
                {'path':'rows.csv','type':'csv','min_rows':2,'required_columns':['id']},
            ]}
            result = check.check_manifest(root, manifest)
            self.assertEqual(result['status'], 'pass', result)
            self.assertEqual(result['passed'], 3)

    def test_missing_file_blocks(self):
        with tempfile.TemporaryDirectory() as temp:
            result = check.check_manifest(Path(temp), {'files':[{'path':'missing.md','type':'markdown'}]})
            self.assertEqual(result['status'],'fail')
            self.assertIn('Missing file', str(result['failures']))

    def test_malformed_csv_blocks(self):
        with tempfile.TemporaryDirectory() as temp:
            root=Path(temp)
            (root/'bad.csv').write_text('a,b\n1\n', encoding='utf8')
            result=check.check_manifest(root,{'files':[{'path':'bad.csv','type':'csv'}]})
            self.assertEqual(result['status'],'fail')

    def test_path_traversal_blocks(self):
        with tempfile.TemporaryDirectory() as temp:
            result=check.check_manifest(Path(temp),{'files':[{'path':'../escape.md','type':'text'}]})
            self.assertEqual(result['status'],'fail')
            self.assertIn('Unsafe', str(result['failures']))

    def test_malformed_json_blocks(self):
        with tempfile.TemporaryDirectory() as temp:
            root=Path(temp)
            (root/'bad.json').write_text('{not-json}',encoding='utf8')
            result=check.check_manifest(root,{'files':[{'path':'bad.json','type':'json'}]})
            self.assertEqual(result['status'],'fail')

    def test_absolute_path_blocks(self):
        with tempfile.TemporaryDirectory() as temp:
            outside = Path(temp) / "outside"
            outside.mkdir()
            (outside / "escape.md").write_text("escape", encoding="utf8")
            root = Path(temp) / "root"
            root.mkdir()
            result = check.check_manifest(root, {"files": [{"path": (outside / "escape.md").as_posix(), "type": "text"}]})
            self.assertEqual(result["status"], "fail")

    def test_sample_manifest_passes_with_matching_files_and_fails_without(self):
        manifest = json.loads((TEMPLATES / "artifact-manifest.example.json").read_text(encoding="utf8"))
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            for spec in manifest["files"]:
                path = root / spec["path"]
                path.parent.mkdir(parents=True, exist_ok=True)
                body = "x" * max(spec.get("min_bytes", 1), 1)
                if spec["type"] == "json":
                    body = json.dumps({key: [] for key in spec.get("required_keys", [])} | {"padding": body})
                elif spec["type"] == "csv":
                    columns = spec.get("required_columns", ["id", "status"])
                    body = ",".join(columns) + "\n" + "\n".join(",".join("v" for _ in columns) for _ in range(spec.get("min_rows", 2)))
                elif spec["type"] == "markdown":
                    body = "\n".join(spec.get("contains", [])) + "\n" + body
                path.write_text(body, encoding="utf8")
            self.assertEqual(check.check_manifest(root, manifest)["status"], "pass", check.check_manifest(root, manifest))
            (root / manifest["files"][0]["path"]).unlink()
            self.assertEqual(check.check_manifest(root, manifest)["status"], "fail")

    def test_command_line_exit_codes(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            manifest = root / "manifest.json"
            manifest.write_text(json.dumps({"files": [{"path": "missing.md", "type": "text"}]}), encoding="utf8")
            with contextlib.redirect_stdout(io.StringIO()), contextlib.redirect_stderr(io.StringIO()):
                self.assertEqual(check.main(["--root", str(root), "--manifest", str(manifest)]), 1)
                (root / "missing.md").write_text("present", encoding="utf8")
                self.assertEqual(check.main(["--root", str(root), "--manifest", str(manifest)]), 0)
                self.assertEqual(check.main(["--root", str(root), "--manifest", str(root / "nope.json")]), 2)


if __name__ == '__main__':
    unittest.main()
