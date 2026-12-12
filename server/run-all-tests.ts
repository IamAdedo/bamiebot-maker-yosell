import { execFileSync } from 'node:child_process';
import path from 'node:path';

const tsxCli = path.join(process.cwd(), 'node_modules', 'tsx', 'dist', 'cli.mjs');
const suites = ['server/test-unit.ts', 'server/test-e2e.ts', 'server/test-stress.ts'];

for (const suite of suites) {
  console.log(`\n=== Running ${suite} ===`);
  execFileSync(process.execPath, [tsxCli, suite], {
    stdio: 'inherit',
    env: { ...process.env, YOSELL_DB_PATH: ':memory:' },
  });
}

console.log('\nALL TEST SUITES (UNIT + E2E + 20X STRESS) PASSED 100%!');
