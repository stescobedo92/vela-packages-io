/*
 * The complete test: builds both images, starts an empty registry, and runs flow.spec.ts and server.spec.ts against it with
 * the real `vela` CLI. It uses its own containers, volumes and port, and removes them at the end.
 *
 *   npx playwright install chromium       once
 *   VELA_CLI=/path/to/vela VELA_COMPILER_PATH=/path/to/VelaMiniCompiler npm run test:stack
 *
 * --keep leaves everything running for a look around. Other arguments go to Playwright.
 */
import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Stack } from '../stack.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const keep = process.argv.includes('--keep');
const rest = process.argv.slice(2).filter((argument) => argument !== '--keep');
const cli = process.env.VELA_CLI || 'vela';

if (spawnSync(cli, ['--version'], { stdio: 'ignore' }).error) {
  console.error(`The vela CLI was not found (${cli}). Set VELA_CLI to its path.`);
  process.exit(2);
}

const project = 'vela-e2e';
const port = Number(process.env.VELA_E2E_PORT || 8090);
const stack = new Stack({ project, port, files: ['e2e/compose.e2e.yaml'], settings: { VELA_INTERNAL_SUBNET: '172.30.6.0/24' } });
const password = randomBytes(12).toString('base64url');

try {
  stack.compose(['down', '--volumes'], { quiet: true });
  stack.up();
  if (!stack.createAdmin('admin', password)) throw new Error('The registry was not empty.');

  const playwright = join(dirname(createRequire(import.meta.url).resolve('@playwright/test/package.json')), 'cli.js');
  const { status } = spawnSync(
    process.execPath,
    [playwright, 'test', '--config', join(here, 'playwright.config.ts'), '--project', 'stack', ...rest],
    {
      stdio: 'inherit',
      env: { ...process.env, BASE_URL: stack.url, ADMIN_HANDLE: 'admin', ADMIN_PASSWORD: password, VELA_CLI: cli, STACK_PROJECT: project },
    },
  );
  process.exitCode = status ?? 1;
  if (keep) console.log(`Still running at ${stack.url} (admin / ${password}). Remove it: docker compose -p ${project} down --volumes`);
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  if (!keep) stack.compose(['down', '--volumes'], { quiet: true, mayFail: true });
}
