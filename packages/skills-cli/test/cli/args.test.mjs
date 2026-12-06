import assert from 'node:assert/strict';
import test from 'node:test';
import { CliUsageError, LATEST_REMOVED_MESSAGE, RemovedOptionError, parseArgs } from '../../dist/cli/args.js';
import { HELP_TEXT } from '../../dist/cli/help.js';

test('parses -nd as a whole-token alias and rejects it outside add', () => {
  const parsed = parseArgs(['add', 'quick-build', '-nd', '--host', 'codex']);
  assert.equal(parsed.options.noDependencies, true);
  assert.throws(() => parseArgs(['-nd', 'list']), CliUsageError);
  assert.throws(() => parseArgs(['add', 'quick-build', '-ndx']), CliUsageError);
});

test('rejects conflicting scope flags before an operation', () => {
  assert.throws(() => parseArgs(['add', 'quick-build', '--project', 'work', '--global']), CliUsageError);
});

test('--latest and --channel github are removed and name the replacement', () => {
  assert.equal(LATEST_REMOVED_MESSAGE, '--latest was removed in 2.0.0. Each installer version carries its own pinned catalog; run npx @uppercut-labs/skills@latest update to get the newest skills.');
  for (const argv of [['add', 'quick-build', '--latest'], ['list', '--latest'], ['update', '--latest', '--host', 'codex'], ['add', 'quick-build', '--channel', 'github'], ['--latest']]) {
    assert.throws(() => parseArgs(argv), (error) => error instanceof RemovedOptionError && !(error instanceof CliUsageError) && error.message === LATEST_REMOVED_MESSAGE, argv.join(' '));
  }
  assert.equal(parseArgs(['add', 'quick-build', '--channel', 'bundled']).options.channel, 'bundled');
  assert.throws(() => parseArgs(['add', 'quick-build', '--channel', 'nightly']), /Unsupported channel "nightly"; use bundled/);
  assert.doesNotMatch(HELP_TEXT, /--latest|github/i);
});

test('--version asks for the installer version, wherever it stands in the command', () => {
  assert.equal(parseArgs(['--version']).command, 'version');
  assert.equal(parseArgs(['list', '--version']).command, 'version');
  assert.equal(parseArgs(['--version', '--json']).options.json, true);
  assert.match(HELP_TEXT, /--version\s+Print the installer version/);
});

test('accepts the opt-in loopback MCP command and validates its port', () => {
  assert.equal(parseArgs(['serve-mcp', '--port', '0']).options.port, 0);
  assert.throws(() => parseArgs(['serve-mcp', '--port', '65536']), CliUsageError);
});
