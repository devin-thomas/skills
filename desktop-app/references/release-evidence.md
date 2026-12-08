# Evidence for release.md

Facts the skill relies on, each with its source and the date it was read. "Verified" means the primary source was read on that date; "unverified" means it came from a secondary source or inference and needs checking before money or a release depends on it. Drawn from two research reports on desktop integration and distribution, and on production maturity and trust, 2026-11-19.

## Signing and what unsigned costs

| Fact | Status | Source |
| --- | --- | --- |
| SmartScreen scores publisher and file reputation; a newly signed binary can still warn; EV no longer bypasses SmartScreen; only the Microsoft Store has no download warning | verified 2026-11-19 | Microsoft Learn, SmartScreen reputation page (updated 2026-05-04) |
| Smart App Control in enforcement mode runs only apps Microsoft recognizes or signed with a trusted certificate; no Run anyway; RSA, not ECC; enabled only by a clean install, in some regions | verified 2026-11-19 | Microsoft Learn, Smart App Control |
| Azure Artifact Signing: Basic US$9.99 a month (5,000 signatures), Premium US$99.99; individuals only in the US or Canada; paid Azure subscription; ID and Face Check | verified 2026-11-19 | Microsoft Learn, Artifact Signing quickstart and change-SKU pages |
| Microsoft Store signs MSIX free; individual registration free in most markets | verified (blog 2025-09-10); a company-account fee page conflicts | Microsoft Store developer blog |
| Apple Developer Program US$99 a year | verified 2026-11-19 | developer.apple.com/programs/enroll |
| Electron `autoUpdater` on macOS needs a signed app (Squirrel.Mac) | verified 2026-11-19 | electronjs.org autoUpdater docs |
| Ad-hoc code has no stable designated requirement, so permissions and keychain access can re-prompt after an update | verified 2026-11-19 | Apple DTS forum answer; Electron `safeStorage` docs |
| `setLoginItemSettings` may silently fail if not signed and notarized | verified 2026-11-19 | electronjs.org app docs |
| OV and EV reseller prices (about US$65 to 620 a year) | unverified | reseller pages via search |

## Installers and updates

| Fact | Status | Source |
| --- | --- | --- |
| Velopack 1.2.161 (2026-09-29), MIT; packs a packaged folder (`vpk pack --packDir`); delta updates; needs the .NET SDK and a native `.node` module kept external by the bundler | verified 2026-11-19 | velopack.io docs, GitHub releases |
| electron-builder stable 26.18.0; v27 alpha makes Ed25519-signed update manifests mandatory when publishing update metadata (`create-update-key`) | verified 2026-11-19 | electron-builder docs (master) and npm |
| electron-updater `autoInstallEvent` defaults to `onQuit`, which can be killed mid-install at shutdown (issue 7807); `onNextLaunch` is the v28 default | verified 2026-11-19 | electron-builder docs |
| A plain-HTTP non-loopback feed fails (`ERR_UPDATER_INSECURE_FEED`), so tests use a loopback feed | verified 2026-11-19 | electron-builder source |
| update.electronjs.org needs a public GitHub repository and a signed macOS build | verified 2026-11-19 | update.electronjs.org README |
| Velopack on macOS with an ad-hoc build | unverified | not stated in its docs |

## Support window

| Fact | Status | Source |
| --- | --- | --- |
| Electron supports the latest three majors, 8-week cadence; Electron 45 stable 2026-10-20, end of support 2027-04-27 (tentative) | verified 2026-11-19 | electronjs.org release schedule |
| `safeStorage` synchronous methods deprecated in 45, removed in 46 | verified 2026-11-19 | Electron 45 breaking changes |

## Privacy and failure

| Fact | Status | Source |
| --- | --- | --- |
| `spellcheck: true` makes Windows and Linux download Hunspell dictionaries from `redirector.gvt1.com` | verified by reading Electron's patch, 2026-11-19 | electron/electron, spellchecker patch |
| `crashReporter.start({ uploadToServer: false })` keeps dumps in `app.getPath('crashDumps')` | verified 2026-11-19 | electronjs.org crashReporter docs |
| `net.isOnline()` returning true is documented as inconclusive | verified 2026-11-19 | electronjs.org net docs |
| `render-process-gone` reasons include `crashed`, `oom`, `killed`, `launch-failed`, `integrity-failure` | verified 2026-11-19 | electronjs.org webContents docs |
