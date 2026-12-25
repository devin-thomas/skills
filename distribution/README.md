# Releasing skills

`devin-thomas/skills` is the only place a public skill file is edited. Every other form (the npm installer's bundle, its tarball, the GitHub release files and the distribution artifact that the Starter Pack site and its `starterpack` plugin unpack) is generated from one commit by one command. Building, testing and the release gate run locally; GitHub Actions only uploads the finished tarball to npm.

## Release command

It needs Node.js 22 or newer with npm, git, `tar`, and Python 3.9 or newer with PyYAML (`python3 -m pip install --user -r requirements-dev.txt`); `--publish` also needs `gh`. The command checks for all of them before it reads or writes anything and prints the install line for any that is missing.

A skill change is its files plus a higher `version` for that skill in [`manifest/catalog.json`](../manifest/catalog.json). Then, on a clean checkout of a release branch (not `main`) with the release tags fetched:

```sh
npm run release -- <version> [--notes notes.md]
```

The command:

1. Refuses, writing nothing, when the tree is dirty, `<version>` is below 1.0.0 or not greater than the last release tag, a skill's folder changed since the last release without a higher `version`, or a skill's `version` went down. Each refusal names the skill and what to change.
2. Regenerates every skill's `dvn.json` hashes (`skillBlobSha` and the `gitBlobSha` of files in the skill's folder) from git objects. For a skill this release adds or changes, it also takes the current blob ids of the files its `dvn.json` names in other repositories; an unchanged skill keeps them, so another repository's changes never force a release to touch it.
3. Writes `manifest/catalog.lock.json`: the package version and, per catalog skill, its `version`, source, folder tree id and file blob ids.
4. Builds `packages/skills-cli/src/generated/bundle.ts` (every catalog skill's files, the retired ids and the pointer entries) and `generated/version.ts` from git objects, and writes `<version>` into `packages/skills-cli/package.json`, `package-lock.json` and the install examples in `README.md` and `packages/skills-cli/README.md`.
5. Adds the `<version>` section to [`docs/skills-package/RELEASE.md`](../docs/skills-package/RELEASE.md): skills added, changed (old and new version) and retired, from the lock diff, under a marked place for prose (filled from `--notes`, or written in the pull request).
6. Makes one commit, `Release <version>`, and runs the [release gate](#release-gate) on it. If the gate fails, the commit is undone and the branch is back where it started.

Push the branch, open a pull request and merge it. Then, on the merge commit of `main`, with `gh` signed in:

```sh
npm run release -- <version> --publish
```

It refuses any commit but the one that brought the `Release <version>` commit onto `main` (a later commit would publish changes the reviewed release did not contain). It reruns the gate on that commit, tags `v<version>`, creates the GitHub release with the npm tarball, the distribution artifact and a `.sha256` file for each, waits up to 10 minutes until npm serves the version, and compares the npm and GitHub copies with what the gate accepted. Running it again after an interruption, before npm has the version, resumes: an existing tag at HEAD is kept, files already on the GitHub release must equal the ones the gate just accepted (otherwise it stops), and a GitHub release left as a draft is published. Add `--dry-run` to do everything except the tag, the GitHub release and npm; the files stay in `--out` (default: a `uppercut-skills-publish-<version>` folder in the system temporary folder).

Publishing the GitHub release starts the [Publish to npm](../.github/workflows/publish.yml) workflow, which uploads the attached tarball to npm through [trusted publishing](https://docs.npmjs.com/trusted-publishers). It builds nothing, and no npm sign-in or token is needed. If npm does not serve the version in time, the command stops and names the workflow run to read. Fix the cause, rerun that workflow run, and then check npm's copy with the `--compare` command it prints. Prerelease versions are refused.

Then run `npm run sync-skills -- <version>` in `devin-thomas/starter-pack` and `devin-thomas/starter-pack-v2`.

External skills (listed in [`source-policy.json`](source-policy.json) `external`, which is empty while every skill lives in this repository) keep the commit the last release pinned. The release never moves them, so their upstream changes never block it. `--source-repo owner/repo=PATH` uses a local checkout of such a repository instead of a fresh clone.

## The distribution artifact

`skills-distribution-<version>.tgz` holds:

| Path | What it is |
| --- | --- |
| `plugin/skills/<id>/` | Every catalog skill, byte for byte as committed |
| `plugin/starterpack.lock.json` | The plugin lock: every file by its git blob id |
| `plugin/bundled-skill-ids.json` | Catalog skill ids in catalog order |
| `hosted/<id>/<version>/` | Every catalog skill version released since 2.0.0 |
| `catalog/site-catalog.json` | Catalog skills (`kind: "skill"`), pointer entries (`kind: "pointer"`) and retired ids (`kind: "retired"`) |
| `catalog/install.json` | Package name, version and install command |
| `files.json` | Every other file with its git blob id, mode and size |

The archive is reproducible: fixed order, owner and time, and a gzip header with no name, time or operating system. Its `files.json` blob ids equal `git ls-tree` ids, which the gate checks.

## Release gate

From a clean checkout of a Release commit:

```sh
node distribution/release-gate.mjs --out ../skills-release-candidate
```

The release command runs it for you. It fails closed on any of these:

- a dirty tree; a lock, bundle or `version.ts` that does not rebuild byte for byte from git objects; a package version that the lock, `package-lock.json` or a README install example disagrees with;
- a release rule broken against the last release tag (the same rules the command applies), or an external skill whose pin moved;
- a `dvn.json` whose hashes do not match its own folder; for skills this release adds or changes, a file it names in another repository that differs on that repository's default branch (for an unchanged skill the same difference is listed as drift in the gate's result and the release record, and never fails); a public skill depending on a `private/` skill; a NOTICE that does not name the external commits or still contains `PENDING-OWNER`;
- any repository check or test failing (`npm run check` included), or a package version already published to npm.

It then packs one tarball and checks only that file: allowed package files, exact runtime dependencies, bundled bytes against the lock and git objects, a secret and owner-identifier scan, a check that every bundled skill stays model-invocable, offline bundled installs, host-scope refusal without writes, and the packed CLI and read-only MCP consumer smoke. It builds the distribution artifact and checks that `files.json` matches every file, that skill files equal `git ls-tree` ids, and that the platform's `tar` extracts the same bytes. `release-record.json` and `RELEASE-RECORD.md` record the commit, the last release, the skills added, changed and retired, tool versions, every result and both SHA-256 values; a `.sha256` file is written beside each archive.

To compare a published file with the accepted candidate without rebuilding:

```sh
node distribution/release-gate.mjs --compare ../skills-release-candidate/release-record.json --npm <version>
node distribution/release-gate.mjs --compare ../skills-release-candidate/release-record.json --artifact <downloaded-file.tgz>
```

## Other files

`build-bundle.mjs [--check]` rebuilds the generated installer files of the current Release commit for review. `smoke-package.mjs` and `smoke-mcp-consumer.mjs` are the packed-consumer smoke tests the gate runs. Skill declarations are installed as `dvn.json`. The package and approved bundled skill snapshots are MIT licensed; the package NOTICE records their source and attribution.
