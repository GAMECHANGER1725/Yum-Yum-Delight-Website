// Every check that has to pass before a push. Runs them all, even after one fails.
import { spawnSync } from 'node:child_process';

const STEPS = [
  ['npm', ['run', 'build']],
  ['node', ['scripts/verify-content.mjs']],
  ['node', ['scripts/browser-check.mjs']],
  ['node', ['scripts/lighthouse.mjs']],
];
const failed = STEPS.filter(([command, args]) => spawnSync(command, args, { stdio: 'inherit' }).status !== 0).map(([, args]) => args.at(-1));
console.log(failed.length ? `\ncheck: FAILED ${failed.join(', ')}` : '\ncheck: all passed');
process.exit(failed.length ? 1 : 0);
