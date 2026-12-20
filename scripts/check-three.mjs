// Lists any THREE.X the game uses that vendor/three.lab.min.js doesn't include (see scripts/build-three.mjs).
import { readFileSync, readdirSync } from 'node:fs';
import { USED } from './build-three.mjs';
const files = readdirSync('.').filter(f => f.endsWith('.js'));
const used = new Set();
for (const f of files) { if (f === 'engine.js') continue; for (const m of readFileSync(f, 'utf8').matchAll(/\b(?:T|THREE)\.([A-Z][A-Za-z0-9_]*)/g)) used.add(m[1]); }
const missing = [...used].filter(x => !USED.includes(x));
if (missing.length) { console.error('three.js parts used but not in vendor/three.lab.min.js: ' + missing.join(', ') + '\nAdd them to USED in scripts/build-three.mjs and rebuild.'); process.exit(1); }
console.log('three.js check passed: all ' + used.size + ' parts the game uses are in the small build.');
