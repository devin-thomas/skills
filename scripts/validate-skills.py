"""Validate skill entry points and local Markdown references.

Frontmatter is parsed with a strict YAML loader (PyYAML, see requirements-dev.txt), so an entry
point that a strict parser rejects, such as an unquoted description holding a colon and a space,
fails here.
"""
from pathlib import Path
import re
import sys
from urllib.parse import unquote, urlsplit

try:
    import yaml
except ImportError:
    sys.exit('validate-skills.py needs PyYAML: python3 -m pip install -r requirements-dev.txt')

sys.path.insert(0, str(Path(__file__).resolve().parent))
from invocability import RULE as INVOCABLE_RULE, skill_violations  # noqa: E402

root = Path(__file__).resolve().parents[1]
errors = []
skills = sorted(root.glob('*/SKILL.md'))
skill_name_pattern = re.compile(r'^[a-z][a-z0-9-]*$')
xml_tag_pattern = re.compile(r'</?[A-Za-z][^>]*>')

for entry in skills:
    text = entry.read_text(encoding='utf-8')
    match = re.match(r'\A---\n(.*?)\n---\n', text, re.S)
    if not match:
        errors.append(f'{entry.relative_to(root).as_posix()}: missing frontmatter')
        continue

    rel = entry.relative_to(root).as_posix()
    try:
        fields = yaml.safe_load(match.group(1))
    except yaml.YAMLError as error:
        errors.append(f'{rel}: frontmatter is not valid YAML: ' + ' '.join(str(error).split()))
        continue
    if not isinstance(fields, dict):
        errors.append(f'{rel}: frontmatter is not a mapping')
        continue

    name = fields.get('name')
    description = fields.get('description')

    if not isinstance(name, str) or not name.strip():
        errors.append(f'{rel}: missing name (a string)')
    else:
        name = name.strip()
        if name != entry.parent.name:
            errors.append(f'{rel}: folder/name mismatch')
        if len(name) > 64:
            errors.append(f'{rel}: name exceeds 64 characters')
        if not skill_name_pattern.fullmatch(name):
            errors.append(f'{rel}: name must use lowercase letters, digits, and hyphens')
        if xml_tag_pattern.search(name):
            errors.append(f'{rel}: name must not contain XML tags')

    if not isinstance(description, str) or not description.strip():
        errors.append(f'{rel}: missing description (a string)')
    else:
        description = description.strip()
        if len(description) > 1024:
            errors.append(f'{rel}: description exceeds 1024 characters')
        if xml_tag_pattern.search(description):
            errors.append(f'{rel}: description must not contain XML tags')

    if len(text.splitlines()) >= 500:
        errors.append(f'{entry.relative_to(root).as_posix()}: entry point needs progressive disclosure')

    for violation in skill_violations(entry):
        errors.append(f'{entry.relative_to(root).as_posix()}: not model-invocable: {violation}. {INVOCABLE_RULE}')

for document in sorted(root.rglob('*.md')):
    if {'.git', 'node_modules', 'dist', 'build', 'coverage'} & set(document.parts):
        continue
    text = document.read_text(encoding='utf-8')
    # Grok Bot reports these logical and physical roots as part of its host contract.
    portable_text = text.replace('/home/box/agent-data', '<grokbot-logical-root>')
    portable_text = portable_text.replace('/home/box/sand-data', '<grokbot-physical-root>')
    if re.search(r'/Users/[^/\s]+/|/home/[^/\s]+/', portable_text):
        errors.append(f'{document.relative_to(root).as_posix()}: machine-specific home path')
    for target in re.findall(r'\[[^\]]*\]\(([^)]+)\)', text):
        parsed = urlsplit(target.strip('<>'))
        if parsed.scheme or not parsed.path:
            continue
        if not (document.parent / unquote(parsed.path)).exists():
            errors.append(f'{document.relative_to(root).as_posix()}: missing link {target}')

for error in errors:
    print(error, file=sys.stderr)
if errors:
    sys.exit(1)
print(f'PASS: {len(skills)} entry points, portable frontmatter, model invocability, local Markdown links, and home-path checks')

# Run manifest validation as part of the standard validation flow
import subprocess
manifest_script = Path(__file__).resolve().parent / 'validate-manifest.py'
if manifest_script.exists():
    result = subprocess.run([sys.executable, str(manifest_script)],
                            capture_output=True, text=True)
    sys.stdout.write(result.stdout)
    sys.stderr.write(result.stderr)
    if result.returncode != 0:
        sys.exit(result.returncode)
