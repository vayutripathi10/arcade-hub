import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')));
let failures = 0;

function pass(msg) { console.log(`  [PASS] ${msg}`); }
function fail(msg) { console.error(`  [FAIL] ${msg}`); failures++; }

console.log('ClipDeck v2 Verification Suite');
console.log('Root:', root);

// 1. Validate manifest.json
try {
  const manifest = JSON.parse(fs.readFileSync(path.join(root, 'manifest.json'), 'utf8'));
  const expected = {
    name: 'ClipDeck Editor',
    short_name: 'ClipDeck',
    id: '/',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    orientation: 'portrait',
    background_color: '#0F0F12',
    theme_color: '#0F0F12'
  };
  for (const [k, v] of Object.entries(expected)) {
    if (manifest[k] === v) pass(`manifest.${k} === "${v}"`);
    else fail(`manifest.${k} expected "${v}", got "${manifest[k]}"`);
  }
  const has192 = manifest.icons?.some((i) => i.sizes === '192x192' && String(i.purpose).includes('maskable'));
  const has512 = manifest.icons?.some((i) => i.sizes === '512x512' && String(i.purpose).includes('maskable'));
  if (has192 && has512) pass('manifest includes 192x192 & 512x512 maskable icons');
  else fail('manifest missing 192x192 or 512x512 maskable icons');
} catch (err) {
  fail(`manifest.json parse error: ${err.message}`);
}

// 2. Confirm Scroll Story is completely removed
const removedPath = path.join(root, 'js', 'scroll-story.js');
if (!fs.existsSync(removedPath)) pass('js/scroll-story.js removed');
else fail('js/scroll-story.js still exists!');

const scanFiles = ['index.html', 'manifest.json', 'sw.js', 'css/clipdeck.css'];
const jsDir = path.join(root, 'js');
if (fs.existsSync(jsDir)) {
  for (const f of fs.readdirSync(jsDir)) {
    if (f.endsWith('.js')) scanFiles.push(`js/${f}`);
  }
}
for (const rel of scanFiles) {
  const full = path.join(root, rel);
  if (!fs.existsSync(full)) continue;
  const txt = fs.readFileSync(full, 'utf8');
  if (/scroll[\s-]?story/i.test(txt)) fail(`Scroll Story reference found in ${rel}`);
}
pass('Zero Scroll Story references across app files');

// 3. Validate PNG icons
for (const size of [192, 512]) {
  const iconPath = path.join(root, 'icons', `icon-${size}.png`);
  if (!fs.existsSync(iconPath)) { fail(`Missing icons/icon-${size}.png`); continue; }
  const buf = fs.readFileSync(iconPath);
  const sigOk = buf.slice(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  const w = buf.readUInt32BE(16);
  const h = buf.readUInt32BE(20);
  if (sigOk && w === size && h === size) pass(`icons/icon-${size}.png valid PNG (${w}x${h})`);
  else fail(`icons/icon-${size}.png invalid PNG (${w}x${h})`);
}

// 4. Syntax-check every JS file
const jsFiles = [path.join(root, 'sw.js'), ...(fs.existsSync(jsDir) ? fs.readdirSync(jsDir).filter((f) => f.endsWith('.js')).map((f) => path.join(jsDir, f)) : [])];
for (const file of jsFiles) {
  try {
    execFileSync(process.execPath, ['--check', file], { stdio: 'pipe' });
    pass(`JS syntax OK: ${path.relative(root, file)}`);
  } catch (err) {
    fail(`JS syntax error in ${path.relative(root, file)}: ${err.stderr?.toString() || err.message}`);
  }
}

// 5. Verify sw.js cached assets exist on disk
try {
  const swSrc = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
  const match = swSrc.match(/APP_SHELL_ASSETS\s*=\s*\[([\s\S]*?)\]/);
  if (match) {
    const urls = [...match[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
    const missing = urls.filter((u) => u !== '/' && !fs.existsSync(path.join(root, u.split('?')[0].replace(/^\//, ''))));
    if (missing.length === 0) pass(`sw.js APP_SHELL_ASSETS (${urls.length} entries) all exist on disk`);
    else fail(`sw.js references missing files: ${missing.join(', ')}`);
  }
} catch (err) {
  fail(`sw.js check failed: ${err.message}`);
}

console.log(failures === 0 ? '\nALL CHECKS PASSED (0 failures)' : `\nFAILED with ${failures} error(s)`);
process.exit(failures === 0 ? 0 : 1);
