
# Release

**Job:** turn a working desktop app into one that installs, updates, fails and reports the way a person can trust, without spending the owner's money or opening a new network path on their behalf.

**Status.** Written 2026-11-19 from desktop research, with every fact that matters re-stated, sourced and dated in [release-evidence.md](release-evidence.md). **No rule here has been built into an app yet** (every row's Builds is 0). The three-system starter (`starters/web-three-systems`) already has the parts proven on 2026-11-19: Electron fuses read back from the packaged app, a deny-all permission boundary, renderer crash recovery. Treat everything else as a hypothesis until a build checks it, and say so in the report.

## Before anything: the owner's decisions

These cost money, create accounts or add an outbound request. Never provision them. Read the app's `docs/DECISIONS.md`; if a decision is missing, record it there as open with the options below, ask the user, and carry on with the default.

| Decision | Default until the owner decides | Options and what each changes |
| --- | --- | --- |
| Windows signing | Unsigned | Azure Artifact Signing Basic, US$9.99 a month, individuals in the US or Canada only, paid Azure subscription and ID check; Microsoft Store (MSIX): free signing and individual registration, Store-managed updates; an OV/EV certificate: no SmartScreen advantage over Artifact Signing since 2024 |
| macOS signing | Ad hoc, no Developer ID ([packaging.md](packaging.md)) | Apple Developer Program, US$99 a year: Gatekeeper passes, Squirrel.Mac updates work, permission and keychain identity stays stable across updates |
| Windows installer and updater | Folder copy, no updater | Velopack (packs the existing packager folder, delta updates, needs the .NET SDK and a native module); electron-builder NSIS plus electron-updater |
| Update feed host | None | A static HTTPS host (Cloudflare R2 or Pages, GitHub Releases); a new outbound request, so also a privacy decision |

What an unsigned build costs, verified on Microsoft Learn and Apple's pages (2026-11-19): SmartScreen warns on every new version; **Smart App Control in enforcement mode blocks unsigned apps with no override**; macOS needs Open Anyway in Privacy and Security after one failed open; Squirrel.Mac requires a signed app, so ad-hoc macOS builds get no automatic updates; `setLoginItemSettings` may silently fail unsigned.

## Procedure

1. **Name the audience.** Owner only, people the owner knows, or the public. Each step below says which audiences need it. A new audience is an owner decision.
2. **Check the support window.** The Electron major must be supported and not leave support within 60 days (Electron supports the latest three majors on an 8-week cadence; Electron 45's end is listed as 2027-04-27, tentative). Upgrade first if not.
3. **Package.** Use the packaging script in the three-system starter, `scripts/package.ts` (fuses, signing, notices). Do not add a second packager.
4. **Install form.** Per user, no elevation, on every system. An installer form gets an Apps and features entry and an uninstall that removes everything outside the data folder and keeps the data unless the person ticks a box. The folder copy's missing uninstall is a listed known gap.
5. **Updates** (people the owner knows and up). Only with a decided feed host. The check runs in the main process, sends nothing but version and platform, has an off switch, and is off until a first-run disclosure was shown. An update is accepted only when an Ed25519-signed manifest (public key in the app) and the file's sha256 and size match: for an unsigned app this is the only tamper check. It downloads in the background and applies on the next quit or a chosen restart, never during a job and never during a system shutdown. On ad-hoc macOS do not use Squirrel.Mac; offer a download link with the Open Anyway steps.
6. **Release notes and channels.** What's new shows once per version from a bundled file, with no network request. Beta and stable use different app ids and data folders. A bad release is withdrawn by publishing a higher version, never by deleting files people have.
7. **Failure and diagnostics.** `crashReporter` with `uploadToServer: false`, started before the first window; dumps stay local. Help has Copy diagnostics: versions, system, GPU feature status, memory, the last log lines, with home paths, e-mails and tokens removed. Logs rotate (at most 5 files, 6 MiB). Advanced capture (net log, trace) is off by default and says what it records.
8. **Offline and files.** No control is disabled because the system says it is offline: try, then say which host failed and what to do next. Network actions queue to disk with an idempotency key and a visible state. Every owned file is written temp, fsync, rename; a failed save says why within a second and keeps the work open; a damaged settings file is renamed aside, never deleted, and defaults load.
9. **Privacy proof.** A fresh-profile launch, five idle minutes and one job produce no network request but the decided ones (net log). On Windows and Linux, `spellcheck: true` downloads Hunspell dictionaries from Google's servers; ship them or turn spellcheck off until the person turns it on.
10. **Tell people what to expect.** The download page and first-run help say what each system shows for this build and what to click, including that Smart App Control cannot run an unsigned build.

## Checks

Each row is a check that fails when the rule fails. Report each as verified, unmet or unverified, per system.

| # | Rule | Check | Builds |
| --- | --- | --- | --- |
| R1 | Electron major supported for at least 60 more days | script: compare `package.json` with the release schedule | 0 |
| R2 | Install is per user with no elevation; uninstall leaves nothing outside the data folder | installed: snapshot files and `HKCU` before, after install, after uninstall | 0 |
| R3 | The update check is the only main-process network code, names one host, and is off until disclosed | shell-check: search the main process for network use outside the updater module | 0 |
| R4 | A tampered manifest and a tampered file are both rejected before install | test: loopback feed with good, edited-manifest and edited-payload releases | 0 |
| R5 | No restart or dialog when an update is ready during a job; nothing installs at shutdown | test and evidence: job running, update ready, session-end signal | 0 |
| R6 | What's new appears once per version with no network request | audit: two launches across a version change | 0 |
| R7 | A forced native crash leaves a local dump and uploads nothing | evidence: `process.crash()` in a development build, then list `crashDumps` | 0 |
| R8 | Copy diagnostics carries no home path, e-mail or token | test: run it under a profile path containing a name and an e-mail | 0 |
| R9 | No network request except decided hosts in a fresh-profile session | evidence: `--log-net-log`, then list hosts | 0 |
| R10 | Disk full, read-only folder and file-in-use each give a named message and keep the work | test: fixture per class; the old file byte-identical | 0 |
| R11 | A damaged settings file never blocks launch and is kept | test: corrupt it, launch, read the folder | 0 |
| R12 | Every unsigned release page names SmartScreen, Smart App Control and Open Anyway | manual | 0 |

## Done when

- Every owner decision above is recorded in `docs/DECISIONS.md`, decided or open with the question put to the user, with the default in force.
- Each applicable row has a check that ran, with its output kept, or is reported unverified with the reason.
- The release notes, the download page and the app's About agree on version, host and what was not verified.
