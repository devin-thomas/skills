---
name: kits
description: Check whether an Uppercut Labs kit package already does what you are about to write, and use it if one fits. Use before writing a helper, client, wrapper or utility that a shared package might cover; when the user runs /kits, alone or with a need such as "/kits retry with backoff"; or when asked whether there is a kit for something.
---

# Kits

Uppercut Labs kits (js-kit, py-kit, ps-kit, c-kit, game-kit) are released packages taken out of real projects, each at version 1.0.0 or later. One catalog lists every package with its description, install line and source:

```sh
curl -sL https://kits.uppercut-labs.com/llms-full.txt
```

Each kit's page alone is `https://kits.uppercut-labs.com/<kit>/index.md`, and `https://kits.uppercut-labs.com/catalog.json` holds the same packages as JSON.

## Steps

1. **Name the needs.** With an argument, the argument is the need. Without one, read the current task and the project, and list each capability it calls for that is general enough to be a package (an HTTP retry, a beat grid, a controller mapping), with the language and runtime it must run in. Done when every need is written down with its language and runtime.
2. **Read the whole catalog.** Fetch `llms-full.txt` and compare each need with every package entry. Package names rarely match how a need is phrased, so read descriptions rather than searching for a keyword. Done when each need has been compared with every entry.
3. **Confirm the candidates.** For each package that might fit, open its Source link and read its README: the API must cover the need and the runtime must match. Check the project's manifest and lockfile (`package.json`, `pyproject.toml`, `requirements*.txt`, `CMakeLists.txt`, `*.psd1`) to see whether it is already installed. Done when each candidate is marked fit, partial or no fit, with the README line that decides it.
4. **Report and use.** For each need, give one verdict:
   - **Fit**: the package, its version, its install line copied from the catalog, and a one-line example from its README. When the need belongs to work in progress, install the package and use it in place of new code.
   - **Partial**: what it covers and what is missing. Use it for what it covers and write only the gap.
   - **No kit**: say so in one line, then write the code.

   Done when every need has a verdict, and every fit is installed or the user has been shown its install line.

## Using a kit package

- Install the package from the catalog's install line, exactly as written. A Python package whose line pins a git commit is released; its PyPI upload is still queued, and the commit line is the supported install.
- Depend on the package. Keep its source in its own repository: when it needs a change, fix it there and release a new version rather than editing a copy.
- If the catalog cannot be reached, browse the `packages/` folder of each kit repository at `https://github.com/uppercut-labs/<kit>`, and say in the report that the catalog was unavailable.
