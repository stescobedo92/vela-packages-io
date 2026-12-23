/*
 * Runs the whole site on this computer, on Windows, macOS and Linux:
 *   node deploy/stack.mjs up       builds and starts it at http://localhost:8080
 *   node deploy/stack.mjs down     stops it and keeps the data
 *   node deploy/stack.mjs reset    stops it and deletes the data
 *
 * VELA_COMPILER_PATH: folder of the compiler repository (default: ../VelaMiniCompiler, next to this repository).
 * VELA_LOCAL_PORT: another port. This is for trying the site; a server follows GUIDE.md instead.
 */
import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync } from 'node:fs';
import { networkInterfaces } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const hasIpv6 = Object.values(networkInterfaces()).flat().some((entry) => entry?.address === '::1');
const composeFiles = ['compose.yaml', 'compose.build.yaml', 'compose.local.yaml', ...(hasIpv6 ? ['compose.local.ipv6.yaml'] : [])];

export class Stack {
  /** @param {{ project: string, port: number, files?: string[], settings?: Record<string, string> }} options */
  constructor({ project, port, files = [], settings = {} }) {
    this.url = `http://localhost:${port}`;
    this.compiler = resolve(process.env.VELA_COMPILER_PATH || join(here, '../../VelaMiniCompiler'));
    this.environment = { ...process.env, VELA_COMPILER_PATH: this.compiler, VELA_LOCAL_PORT: String(port), ...settings };
    this.arguments = [
      'compose', '--project-name', project, '--env-file', join(here, 'local.env'),
      ...[...composeFiles, ...files].flatMap((file) => ['--file', join(here, file)]),
    ];
  }

  /** Runs `docker compose …`. Output goes to the terminal unless `quiet`; a failure throws unless `mayFail`. */
  compose(args, { quiet = false, mayFail = false, input } = {}) {
    const result = spawnSync('docker', [...this.arguments, ...args], {
      env: this.environment,
      input,
      encoding: 'utf8',
      maxBuffer: 64 * 1024 * 1024,
      stdio: [input === undefined ? 'ignore' : 'pipe', quiet ? 'pipe' : 'inherit', quiet ? 'pipe' : 'inherit'],
    });
    if (result.error) throw new Error(`docker could not be started: ${result.error.message}`);
    const output = `${result.stdout ?? ''}${result.stderr ?? ''}`;
    if (result.status !== 0 && !mayFail) throw new Error(`docker compose ${args[0]} failed.\n${output}`);
    return { code: result.status, output };
  }

  /** Runs a command of the registry in a container of its own. */
  registry(args, options) {
    return this.compose(['run', '--rm', '--no-deps', '--no-TTY', 'registry', ...args], { quiet: true, ...options });
  }

  up() {
    const dockerfile = join(this.compiler, 'src/Vela.Registry.Server/Dockerfile');
    if (!existsSync(dockerfile)) {
      throw new Error(`${dockerfile} does not exist. Set VELA_COMPILER_PATH to a copy of the compiler repository that has it.`);
    }
    this.compose(['build']);
    const trust = this.registry(['init-trust', '--out', '/keys/local'], { mayFail: true });
    if (trust.code !== 0 && !trust.output.includes('already has trust files')) throw new Error(trust.output);
    this.compose(['up', '--detach', '--no-build', '--wait', '--wait-timeout', '120']);
  }

  /** Returns false when the account existed already. */
  createAdmin(handle, password) {
    const { code, output } = this.registry(['create-admin', handle, `${handle}@example.test`], { input: `${password}\n`, mayFail: true });
    if (code !== 0 && !/taken|in use|already/i.test(output)) throw new Error(output);
    return code === 0;
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const stack = new Stack({ project: 'vela-local', port: Number(process.env.VELA_LOCAL_PORT || 8080) });
  try {
    switch (process.argv[2]) {
      case 'up': {
        stack.up();
        const password = randomBytes(12).toString('base64url');
        const created = stack.createAdmin('admin', password);
        console.log(`\nThe gallery runs at ${stack.url}`);
        console.log(created ? `Administrator: admin, password: ${password} (shown only now)` : 'The administrator "admin" has the password of the first start.');
        break;
      }
      case 'down':
        stack.compose(['down']);
        break;
      case 'reset':
        stack.compose(['down', '--volumes']);
        break;
      default:
        console.error('Usage: node deploy/stack.mjs up | down | reset');
        process.exitCode = 2;
    }
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
