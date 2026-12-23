/*
 * Runs operations.sh in a Linux container that uses this computer's Docker, also from Windows and macOS. Its files are in a
 * Docker volume, mounted at the volume's own path so that Compose inside the container and Docker outside agree on it.
 */
import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '../..');
const volume = 'vela-ops-files';
const docker = (args, options = {}) => spawnSync('docker', args, { encoding: 'utf8', ...options });

docker(['volume', 'rm', '--force', volume]);
docker(['volume', 'create', volume]);
const folder = docker(['volume', 'inspect', '--format', '{{.Mountpoint}}', volume]).stdout.trim();
try {
  const { status } = docker(
    [
      'run', '--rm', '--name', 'vela-ops-runner',
      '--volume', '/var/run/docker.sock:/var/run/docker.sock',
      '--volume', `${root}:/repo:ro`,
      '--volume', `${volume}:${folder}`,
      'docker:29-cli', 'sh', '/repo/deploy/e2e/operations.sh', folder,
    ],
    { stdio: 'inherit' },
  );
  process.exitCode = status ?? 1;
} finally {
  docker(['volume', 'rm', '--force', volume]);
}
