// Runs before "npm run dev" and "npm run build". Explains the two usual setup problems in plain words.
import { existsSync } from 'node:fs';

const [major, minor] = process.versions.node.split('.').map(Number);
const newEnough = (major === 20 && minor >= 19) || (major === 22 && minor >= 12) || major > 22;

if (!newEnough) {
  console.log(`\nYour Node.js is ${process.versions.node}. The game needs 22.12 or newer.`);
  console.log(process.platform === 'linux'
    ? 'Run:  sudo npm install -g n  then  sudo n lts  then close this terminal and open a new one.\n'
    : 'Install the LTS version from nodejs.org, then close this terminal and open a new one.\n');
  process.exit(1);
}
if (!existsSync('node_modules/vite/bin/vite.js')) {
  console.log('\nThe parts of the game are not installed yet. Run this once in this folder:\n\n  npm install --include=dev\n');
  process.exit(1);
}
