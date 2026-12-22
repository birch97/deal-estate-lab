/* The owner's page: /admin on the server's address. Unlocks every Locker item for chosen accounts.
   Off until the secret ADMIN_KEY (24 characters or more) is set. The page itself holds nothing private: every read
   and change goes to /admin/items with the key, and is refused without it. */
const enc = new TextEncoder();
const digest = async s => new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(s)));
export const adminOn = env => typeof env.ADMIN_KEY === 'string' && env.ADMIN_KEY.length >= 24;
// compares hashes, all bytes every time, so the answer's timing says nothing about the key
async function allowed(req, env) {
  const [a, b] = await Promise.all([digest((req.headers.get('authorization') || '').replace(/^Bearer /, '')), digest(env.ADMIN_KEY)]);
  let d = 0; for (let i = 0; i < a.length; i++) d |= a[i] ^ b[i];
  return d === 0;
}
const HEAD = { 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'x-robots-tag': 'noindex', 'referrer-policy': 'no-referrer' };
const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: Object.assign({ 'content-type': 'application/json' }, HEAD) });

/** social: the Social object. Returns null for paths that aren't the admin's. */
export async function admin(req, env, path, social) {
  if (!adminOn(env)) return null;
  if (path === '/admin' && req.method === 'GET') {
    const n = crypto.randomUUID().replace(/-/g, '');
    return new Response(PAGE.replace(/@N@/g, n), { headers: Object.assign({ 'content-type': 'text/html; charset=utf-8', 'x-frame-options': 'DENY',
      'content-security-policy': `default-src 'none'; style-src 'nonce-${n}'; script-src 'nonce-${n}'; connect-src 'self'; form-action 'none'; base-uri 'none'; frame-ancestors 'none'` }, HEAD) });
  }
  if (path !== '/admin/items') return null;
  if (!(await allowed(req, env))) return json({ error: 'Wrong admin key.' }, 401);
  if (req.method === 'GET') return json({ players: await social.allItemsList() });
  if (req.method !== 'POST') return json({ error: 'GET or POST only' }, 405);
  let b = null; try { b = await req.json(); } catch (e) { }
  if (!b || typeof b.code !== 'string' || typeof b.on !== 'boolean') return json({ error: 'Send { code, on }.' }, 400);
  const p = await social.setAllItems(b.code, b.on);
  return p ? json({ player: p, on: b.on }) : json({ error: 'No player has that friend code.' }, 404);
}

const PAGE = `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Deal Estate admin</title>
<style nonce="@N@">*{box-sizing:border-box}body{margin:0;background:#081a24;color:#fff;font:16px/1.45 system-ui,sans-serif}main{max-width:480px;margin:auto;padding:24px 16px}
h1{font-size:24px;margin:0 0 4px}h2{font-size:17px;margin:28px 0 8px}p{color:#c9d5e0;margin:0 0 16px}label{display:block;font-weight:700;margin:14px 0 6px}
input{width:100%;font:inherit;min-height:46px;padding:0 14px;border-radius:12px;border:1px solid #24506a;background:#0b2230;color:#fff}#code{text-transform:uppercase;letter-spacing:.12em}
button{font:inherit;font-weight:700;min-height:44px;padding:0 16px;border-radius:12px;border:1px solid #24506a;background:#14324a;color:#fff}button.go{width:100%;margin-top:14px;background:#f4c860;color:#111;border:0}button:disabled{opacity:.5}
#msg{min-height:24px;margin:14px 0 0;font-weight:700}#msg.bad{color:#f0a6a9}#msg.ok{color:#5fd99a}li{display:flex;align-items:center;gap:10px;padding:10px 0;border-top:1px solid #1d4058}ul{list-style:none;margin:0;padding:0}li span{flex:1;min-width:0;overflow-wrap:anywhere}small{color:#8ea3b5;letter-spacing:.06em}</style></head>
<body><main><h1>All items unlocked</h1><p>Give a player every Locker item, now and later. Their friend code is on their Friends tab after they sign in.</p>
<form id="f"><label for="key">Admin key</label><input id="key" type="password" autocomplete="current-password" required>
<label for="code">Friend code</label><input id="code" maxlength="8" autocomplete="off" autocapitalize="characters" spellcheck="false">
<button class="go" id="add">Unlock all items</button></form><p id="msg" role="status"></p>
<h2>Players with all items</h2><button id="load" type="button">Show the list</button><ul id="list"></ul></main>
<script nonce="@N@">
const $=i=>document.getElementById(i),say=(t,ok)=>{$('msg').textContent=t;$('msg').className=ok?'ok':'bad'};
async function call(body){const r=await fetch('/admin/items',{method:body?'POST':'GET',headers:Object.assign({authorization:'Bearer '+$('key').value.trim()},body?{'content-type':'application/json'}:{}),body:body?JSON.stringify(body):undefined});
const j=await r.json().catch(()=>({}));if(!r.ok)throw new Error(j.error||'Something went wrong.');return j}
async function list(){const j=await call();$('list').replaceChildren(...j.players.map(p=>{const li=document.createElement('li'),s=document.createElement('span'),c=document.createElement('small'),b=document.createElement('button');
s.textContent=p.name+' ';c.textContent=p.code;s.append(c);b.textContent='Remove';b.type='button';b.onclick=()=>run(b,()=>set(p.code,false));li.append(s,b);return li}));if(!j.players.length)$('list').textContent='Nobody yet.'}
async function set(code,on){const j=await call({code,on});say(on?j.player.name+' now has all items.':j.player.name+' no longer has all items.',true);await list()}
async function run(b,f){b.disabled=true;try{await f()}catch(e){say(e.message)}b.disabled=false}
$('f').onsubmit=e=>{e.preventDefault();const c=$('code').value.trim();if(!c)return say('Type a friend code.');run($('add'),async()=>{await set(c,true);$('code').value=''})};
$('load').onclick=e=>run(e.target,async()=>{say('');await list()});
</script></body></html>`;
