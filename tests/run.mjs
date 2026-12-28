import { build } from 'esbuild';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const outFile = path.join(os.tmpdir(), `portfolio-tests-${process.pid}.mjs`);

try {
  await build({
    entryPoints: ['tests/sanitize-and-cms.test.mjs'],
    bundle: true,
    platform: 'node',
    format: 'esm',
    outfile: outFile,
    external: ['node:test', 'node:assert/strict'],
  });

  const res = spawnSync(process.execPath, ['--test', outFile], { stdio: 'inherit' });
  process.exitCode = res.status ?? 1;
} finally {
  await fs.rm(outFile, { force: true }).catch(() => {});
}
