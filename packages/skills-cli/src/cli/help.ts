export const HELP_TEXT = `Uppercut Skills

Usage:
  uppercut-skills list [options]
  uppercut-skills show <skill-id...> [options]
  uppercut-skills add <skill-id...> [options]
  uppercut-skills update [skill-id...]
  uppercut-skills remove <skill-id...> [options]
  uppercut-skills doctor [options]
  uppercut-skills serve-mcp [--port <0-65535>] [--json]

Options:
  --host <id>            Select codex, claude, grok-build, antigravity, or grokbot
                         (cursor and grokcli remain for existing installs)
  --surface <ide|cli>    Select Antigravity's global IDE or CLI installation surface
  --project <directory>  Install in this project directory
  --global               Install for the current user
  --channel bundled      Install the skills bundled with this installer (the default)
  --no-dependencies, -nd Add roots without missing skill dependencies
  --dry-run              Report planned changes without applying them
  --json                 Emit one versioned JSON result
  --verbose              Include detailed operation output
  --help                 Show this help
  --version              Print the installer version

MCP catalog server:
  serve-mcp binds to 127.0.0.1 and exposes only catalog.list and catalog.show at /mcp.
`;
