import { parseArgs, CliUsageError, RemovedOptionError } from './args.js';
import { HELP_TEXT } from './help.js';
import { formatResult } from './output.js';
import { runCli } from './node-runtime.js';
import type { CatalogBundle } from '../catalog/types.js';
import { packageVersion } from '../generated/version.js';

/** Replaceable for tests: the bundle the command reads and the two streams it writes. */
export type MainIo = {
  readonly catalogBundle?: CatalogBundle;
  readonly stdout?: { write(text: string): unknown };
  readonly stderr?: { write(text: string): unknown };
};

export async function main(argv: readonly string[] = process.argv.slice(2), io: MainIo = {}): Promise<void> {
  const stdout = io.stdout ?? process.stdout;
  const stderr = io.stderr ?? process.stderr;
  try {
    const invocation = parseArgs(argv);
    if (invocation.command === 'help') {
      stdout.write(HELP_TEXT);
      return;
    }
    if (invocation.command === 'version') {
      const envelope = { schema: 'uppercut.skills.result/v1', command: 'version', outcome: 'complete', requestedIds: [], resolvedIds: [], data: { version: packageVersion } };
      stdout.write(`${invocation.options.json ? JSON.stringify(envelope) : `uppercut-skills ${packageVersion}`}\n`);
      return;
    }
    const catalogBundle = io.catalogBundle ?? (await import('../generated/bundle.js')).catalogBundle;
    if (invocation.command === 'serve-mcp') {
      const { startLoopbackMcpServer } = await import('../mcp/index.js');
      const server = await startLoopbackMcpServer({ bundle: catalogBundle, ...(invocation.options.port === undefined ? {} : { port: invocation.options.port }) });
      const message = invocation.options.json
        ? JSON.stringify({ schema: 'uppercut.skills.result/v1', command: 'serve-mcp', outcome: 'complete', requestedIds: [], resolvedIds: [], data: { url: server.url, tools: ['catalog.list', 'catalog.show'] } })
        : `Read-only catalog MCP server listening at ${server.url}`;
      process.stdout.write(`${message}\n`);
      const close = () => { void server.close().then(() => { process.exitCode = 0; }); };
      process.once('SIGINT', close);
      process.once('SIGTERM', close);
      return;
    }
    const { result, exitCode } = await runCli(invocation, { catalogBundle });
    // A retired id is refused on stderr; every other result, failures included, stays on stdout as in 1.x.
    const stream = result.error?.code === 'retired-skill' && !invocation.options.json ? stderr : stdout;
    stream.write(`${formatResult(result, invocation.options.json)}\n`);
    process.exitCode = exitCode;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (error instanceof RemovedOptionError) {
      stderr.write(`${message}\n`);
      process.exitCode = 2;
      return;
    }
    if (error instanceof CliUsageError) {
      stderr.write(`${message}\nRun uppercut-skills --help for usage.\n`);
      process.exitCode = 2;
      return;
    }
    stderr.write(`${message}\n`);
    process.exitCode = 1;
  }
}
