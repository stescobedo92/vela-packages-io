import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

/** The settings of the person who runs the test must not decide its result. */
const inherited = Object.fromEntries(Object.entries(process.env).filter(([name]) => !name.toUpperCase().startsWith('VELA_')));

/**
 * Runs the real `vela` CLI with its settings, trust store, credentials and cache in a folder of its own.
 * On Windows the CLI ignores HOME and USERPROFILE, so only VELA_HOME keeps it away from the real `~/.vela`.
 */
export class Vela {
  constructor(
    readonly home: string,
    private readonly executable = process.env['VELA_CLI'] ?? 'vela',
  ) {
    mkdirSync(home, { recursive: true });
    // Prove the isolation before any command stores a key. A CLI without VELA_HOME has no `source` command either: it
    // fails here and writes nothing.
    const guard = this.run(home, 'package', 'source', 'http://localhost/v3/index.json');
    if (guard.code !== 0 || !existsSync(join(home, 'config.json'))) {
      throw new Error(`This vela CLI does not keep its files in VELA_HOME; the test would touch ~/.vela.\n${guard.output}`);
    }
    this.run(home, 'package', 'source', 'none');
  }

  run(cwd: string, ...args: string[]): { code: number; output: string } {
    const result = spawnSync(this.executable, args, {
      cwd,
      encoding: 'utf8',
      timeout: 170_000,
      env: { ...inherited, VELA_HOME: this.home, NO_COLOR: '1' },
    });
    if (result.error) throw result.error;
    return { code: result.status ?? -1, output: `${result.stdout}${result.stderr}` };
  }

  /** Runs a command line as the site shows it, for example `vela package add acme.math@1.0.0 --source …`. */
  line(cwd: string, command: string): { code: number; output: string } {
    const [program, ...args] = command.trim().split(/\s+/);
    if (program !== 'vela') throw new Error(`Not a vela command: ${command}`);
    return this.run(cwd, ...args);
  }
}
