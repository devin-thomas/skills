# Uppercut Skills CLI

`@uppercut-labs/skills` installs selected public Devin/Uppercut agent skills with their required skill dependencies.

The examples below pin the version this guide was released with; `npm run release` writes it.
The [npm version list](https://www.npmjs.com/package/@uppercut-labs/skills?activeTab=versions)
and [GitHub releases](https://github.com/devin-thomas/skills/releases) are authoritative. Pin an
exact version, or verify the release archive against its adjacent checksum.

## Run from this checkout

Requires Node.js 22 or newer.

```sh
cd packages/skills-cli
npm ci
npm run build
node bin/uppercut-skills.js list
node bin/uppercut-skills.js add execute-task-cycles --host codex --project /path/to/project
node bin/uppercut-skills.js doctor --host codex --project /path/to/project
```

Run the public npm package:

```sh
npx @uppercut-labs/skills@2.3.3 list
npx @uppercut-labs/skills@2.3.3 add execute-task-cycles --host codex --project /path/to/project
npx @uppercut-labs/skills@2.3.3 doctor --host codex --project /path/to/project
```

If registry publication is unavailable, use the pinned GitHub release tarball and its adjacent checksum instead:

```sh
curl -fL -o uppercut-labs-skills-2.3.3.tgz https://github.com/devin-thomas/skills/releases/download/v2.3.3/uppercut-labs-skills-2.3.3.tgz
curl -fL -o uppercut-labs-skills-2.3.3.tgz.sha256 https://github.com/devin-thomas/skills/releases/download/v2.3.3/uppercut-labs-skills-2.3.3.tgz.sha256
shasum -a 256 -c uppercut-labs-skills-2.3.3.tgz.sha256
npm exec --yes --package=./uppercut-labs-skills-2.3.3.tgz -- uppercut-skills add quick-build --host codex --project /path/to/project
```

On Linux, replace `shasum -a 256 -c` with `sha256sum -c`. The checksum must verify before running the archive.

`add execute-task-cycles` also installs its required `execute-task` skill. `--no-dependencies` (or `-nd`) is an expert option that reports a degraded install if required skills are missing.

## Versions and content channels

Two different things carry versions:

- **Installer version**: the npm package version, such as `@uppercut-labs/skills@2.3.3`. It fixes the CLI code and the skill snapshot compiled into it. `npx @uppercut-labs/skills@latest` means the newest installer on npm.
- **Skill content**: every skill installs from the snapshot bundled in the installer you run. It needs no network after the package is installed and never refreshes itself from GitHub. A newer snapshot arrives only with a newer installer, so `npx @uppercut-labs/skills@latest update` is how an install gets the newest skills.

The 2.x installers have no GitHub content channel. `--latest` and `--channel github` exit with status 2 and print one line saying the option was removed, that each installer version carries its own pinned catalog, and that `npx @uppercut-labs/skills@latest update` gets the newest skills. `--channel bundled` is still accepted and changes nothing. `update` reads an install receipt that names the GitHub channel as bundled and rewrites it on the roots it refreshes.

### Retired skills and pointer entries

A skill that moved into its product's own repository is retired: its id leaves the catalog, and a pointer entry (one file per product in `pointers/`) says where it went and how to install it. The 2.x catalog retires `perfect-playlist` (now shipped with Perfect Playlist) and `vidchopper-cli` (now shipped with VidChopper). The installer reads the retired ids and pointer entries from the bundle:

| Command | What it does for a retired id |
| --- | --- |
| `add <id...>` | Writes nothing for any id in the command, prints `<id> left the Uppercut Labs skills catalog in <version>. It ships with <product>: <install>. Details: <url>` on stderr for each retired id and `Nothing was installed.`, and exits 2 with error code `retired-skill`. |
| `update` | Removes an installed retired root whose files match its install receipt, prints `Removed <id>: ...` with the product's install step, then updates every other root. A retired root with a locally changed file keeps its files, is no longer managed or updated, and prints `Kept <id> because its files were changed locally; ...`. Exit status 0 when the rest succeeds. |
| `list` | Lists catalog skills, then `Ships with its product:` and one `<pointer id>  <title>  <install>` line per pointer entry. `--json` keeps `data` as the catalog skills and adds a `pointers` array. |
| `show <id>` | Prints the retired id's line and exits 0. |
| `doctor` | Reports an installed retired root as a warning, not a problem: `Retired skill installed: <id> (ships with <product>; run update to remove the unchanged copy)`. |
| `remove <id>` | Unchanged: it works from the managed state alone. |

`add` of another skill leaves an installed retired root as it is, and no command prints `Unknown or missing prerequisite skill` for a retired id. Details for each retired id are at `https://starter.uppercut-labs.com/skills/<id>`.

Use `--host codex|claude|grok-build|antigravity|grokbot` to select one host. Without `--host`, a noninteractive `add` refuses and writes nothing. `--global` selects user scope. Antigravity global installs also require `--surface ide|cli`. Grok Bot's project route writes `.agents/skills`. Grok Build (formerly Cursor) writes `.agents/skills` in the project or `~/.agents/skills` for the user, the roots both its desktop app and its `grok` CLI read. The older `cursor` (`.cursor/skills`) and `grokcli` (`.grok/skills`) hosts still work so existing installs can update or be removed.

## Install-time script (Grok Bot only)

The package declares one npm `postinstall` script. It exists only to fill a fresh Grok Bot account library and writes nothing anywhere else:

- **Ordinary installs do nothing.** A local (non-`-g`) install, `npx`, or any install not run as npm's `postinstall` lifecycle prints "Grok Bot account library untouched" and exits without writing.
- **Global installs check the machine first.** Even with `npm install -g`, it continues only on Linux, as a non-root user whose home is `/home/box`, where `/home/box/agent-data/workflows` already exists, resolves inside that home, is a real directory, and belongs to the running user. The Bot reports that `agent-data` is a symlink, so the installer resolves the physical directory before writing. On any other computer it writes nothing.
- **Existing managed installs are preserved.** If the Bot library already has managed skills, postinstall changes nothing and prints the explicit `update --host grokbot --global` command.
- **Conflicts are skipped, not overwritten.** On a fresh library, a pre-existing folder is adopted only if its complete file set matches the bundle byte for byte. Differing, extra, or unsafe folders and the skills depending on them are skipped and named; the rest install in one transaction.
- **Scripts must be allowed.** npm 11 blocks package scripts unless allowed, for example `npm install -g @uppercut-labs/skills@2.3.3 --allow-scripts=@uppercut-labs/skills` on the Bot computer. Where scripts stay blocked, run `uppercut-skills add <id> --host grokbot --global` there instead; explicit `add` refuses conflicts rather than skipping them.

A successful npm install alone does not prove the skills were copied. Check with `uppercut-skills doctor --host grokbot --global --json`. The user's Bot invoked `starter-pack` from an installed account library once; that report is the only Bot account-library acceptance on record.

`update`, `remove`, `show`, `list`, and `doctor` use the same CLI. Add `--json` for one machine-readable result or `--dry-run` to inspect an intended write. The installer refuses changed or unowned files by default.

## Read-only MCP catalog

Start the opt-in loopback Streamable HTTP mount:

```sh
node bin/uppercut-skills.js serve-mcp
```

The command prints the local `http://127.0.0.1:<port>/mcp` URL. It accepts `POST /mcp` and advertises only `catalog.list` and `catalog.show`. It exposes no install, update, remove, doctor, or local installation state. The MCP peer is the `@modelcontextprotocol/server` release pinned in `package.json`; the ordinary CLI does not start the listener.
Use `--port <number>` to choose a loopback port; the default selects an available port.

For package consumers, the `./agent-native` export supplies a scoped capability registry factory and `./mcp` supplies the loopback server helper. Importing either starts no listener or install operation.

## Source and release boundary

The catalog is authored in the repository's `manifest/catalog.json`, and the bundle is compiled from the skill folders of the release commit in `devin-thomas/skills`. The package and approved bundled skill snapshots use [MIT](LICENSE); the [notice](NOTICE.md) records the sources and the limits of the Starter Pack permission. Only public skills are bundled; the package contains no private skills and depends on none.

Each release is accepted by the repository's local [release gate](../../distribution/README.md#release-gate), which tests the exact tarball later uploaded to npm and GitHub. The gate verifies source and package behavior only. It does not prove a skill is registered or discovered in a particular host; native host results are recorded separately in the [release record](../../docs/skills-package/RELEASE.md), and hosts without recorded results are unverified.
