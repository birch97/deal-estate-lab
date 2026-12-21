// Prints the codes.js entry for a new promo code:  npm run code:new -- <the code>
// The code itself is never written to a file, because this repository is public.
global.window = global;
require('../codes.js');
const code = process.argv.slice(2).join('');
if (CODES.norm(code).length < 6) { console.error('Usage: npm run code:new -- <the code>   (at least 6 letters or numbers; capitals and spaces are ignored)'); process.exit(1); }
CODES.hash(code).then(h => {
  if (CODES.LIST.some(c => c.hash === h)) { console.error('That code is already in codes.js.'); process.exit(1); }
  console.log(`{ id: 'pick-a-short-id', hash: '${h}', label: 'What it unlocks', opens: '*' },`);
});
