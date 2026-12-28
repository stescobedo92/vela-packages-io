import { execFile } from 'node:child_process';
import { existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

export interface Result {
  readonly code: number;
  readonly output: string;
}

/** The settings of the person who runs the test must not decide its result. */
const inherited = Object.fromEntries(Object.entries(process.env).filter(([name]) => !name.toUpperCase().startsWith('VELA_')));

/**
 * Runs the real `vela` CLI with its settings, trust store, credentials and cache in a folder of its own.
 * On Windows the CLI ignores HOME and USERPROFILE, so only VELA_HOME keeps it away from the real `~/.vela`.
 */
export class Vela {
  private isolated: Promise<void> | undefined;

  constructor(
    readonly home: string,
    private readonly settings: Record<string, string> = {},
  ) {}

  async run(cwd: string, ...args: string[]): Promise<Result> {
    await (this.isolated ??= this.proveIsolation());
    return this.execute(cwd, args);
  }

  /** Runs a command that reads something from standard input, such as an API key. */
  async answer(cwd: string, input: string, ...args: string[]): Promise<Result> {
    await (this.isolated ??= this.proveIsolation());
    return this.execute(cwd, args, `${input}\n`);
  }

  /** Runs a command line as the site shows it, for example `vela package add "acme.math@^1.0.0" --source …`. */
  line(cwd: string, command: string): Promise<Result> {
    const [program, ...args] = (command.match(/"[^"]*"|\S+/g) ?? []).map((part) => part.replace(/^"(.*)"$/, '$1'));
    if (program !== 'vela') throw new Error(`Not a vela command: ${command}`);
    return this.run(cwd, ...args);
  }

  /**
   * Runs before anything that could store a key. A CLI without VELA_HOME has no `source` command either: it fails here
   * and writes nothing.
   */
  private async proveIsolation(): Promise<void> {
    mkdirSync(this.home, { recursive: true });
    const { code, output } = await this.execute(this.home, ['package', 'source', 'http://localhost/v3/index.json']);
    if (code !== 0 || !existsSync(join(this.home, 'config.json'))) {
      throw new Error(`This vela CLI does not keep its files in VELA_HOME; the test would touch ~/.vela.\n${output}`);
    }
    await this.execute(this.home, ['package', 'source', 'none']);
  }

  private execute(cwd: string, args: string[], input = ''): Promise<Result> {
    const env = { ...inherited, ...this.settings, VELA_HOME: this.home, NO_COLOR: '1' };
    return new Promise((done, failed) => {
      const child = execFile(process.env['VELA_CLI'] ?? 'vela', args, { cwd, env, timeout: 170_000 }, (error, stdout, stderr) => {
        if (error && typeof error.code !== 'number') failed(error);
        else done({ code: child.exitCode ?? -1, output: `${stdout}${stderr}` });
      });
      child.stdin?.end(input);
    });
  }
}
