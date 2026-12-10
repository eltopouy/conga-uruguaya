// test/check_inconsistencies.js — Auditoría Estática de Integridad DOM, IDs, Scripts y Activos
const fs = require('fs');
const path = require('path');
const assert = require('assert');

const ROOT = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const sw = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
const appJs = fs.readFileSync(path.join(ROOT, 'js/app.js'), 'utf8');
const chatJs = fs.readFileSync(path.join(ROOT, 'js/chatmanager.js'), 'utf8');

let checks = 0, passed = 0;
function check(name, fn) {
  checks++;
  try { fn(); console.log(`  ✅ ${name}`); passed++; }
  catch (e) { console.error(`  ❌ ${name}: ${e.message}`); }
}

console.log('\n🔍 AUDITORÍA ESTÁTICA DE INTEGRIDAD (CONGA URUGUAYA)\n' + '='.repeat(56));

// 1. Cero IDs duplicados en index.html
const htmlIds = [];
const idRegex = /\bid=["']([^"']+)["']/g;
let m;
while ((m = idRegex.exec(html)) !== null) htmlIds.push(m[1]);
const idSet = new Set(htmlIds);

check('0 IDs duplicados en index.html', () => {
  const dups = htmlIds.filter((id, idx) => htmlIds.indexOf(id) !== idx);
  assert.strictEqual(dups.length, 0, `IDs duplicados: ${dups.join(', ')}`);
});

// 2. Un único botón disparador de chat en la interfaz (#floating-chat-btn)
check('Un único botón disparador de chat (#floating-chat-btn, sin #btn-chat ni #h-btn-chat duplicados)', () => {
  assert.ok(idSet.has('floating-chat-btn'), 'Debe existir #floating-chat-btn');
  assert.ok(!idSet.has('btn-chat'), 'No debe existir #btn-chat duplicado en barra superior');
  assert.ok(!idSet.has('h-btn-chat'), 'No debe existir #h-btn-chat duplicado en menú móvil');
});

// 3. Todas las referencias $('id') / getElementById('id') estáticas existen en index.html o se crean dinámicamente
const dynamicIds = new Set(['webrtc-remote-audio', 'floating-speech-bubbles-container', 'card-inspect-tooltip', 'conga-toast-banner']);
check('Todas las referencias estáticas $(id) de app.js y chatmanager.js existen en index.html', () => {
  const refRegex = /(?:\$|getElementById)\(\s*['"]([a-zA-Z0-9_-]+)['"]\s*\)/g;
  const missing = [];
  for (const src of [appJs, chatJs]) {
    let r;
    while ((r = refRegex.exec(src)) !== null) {
      const id = r[1];
      if (!idSet.has(id) && !dynamicIds.has(id)) missing.push(id);
    }
  }
  assert.strictEqual(missing.length, 0, `IDs referenciados pero inexistentes en HTML: ${[...new Set(missing)].join(', ')}`);
});

// 4. Todos los <script src="..."> y <link href="..."> locales existen en disco
check('Todos los scripts, hojas de estilo e íconos locales referenciados existen en disco', () => {
  const assetRegex = /(?:src|href)=["']([^"']+)["']/g;
  let a;
  while ((a = assetRegex.exec(html)) !== null) {
    const ref = a[1];
    if (/^(https?:|mailto:|tel:|#|javascript:)/.test(ref)) continue;
    const clean = ref.split('?')[0].replace(/^\.\//, '');
    if (!clean) continue;
    assert.ok(fs.existsSync(path.join(ROOT, clean)), `Archivo faltante referenciado en index.html: ${clean}`);
  }
});

// 5. Todos los activos de PRECACHE_ASSETS en sw.js existen en disco
check('Todos los archivos de PRECACHE_ASSETS en sw.js existen físicamente', () => {
  const arrMatch = sw.match(/PRECACHE_ASSETS\s*=\s*\[([\s\S]*?)\]/);
  assert.ok(arrMatch, 'No se encontró PRECACHE_ASSETS en sw.js');
  const strRegex = /['"]([^'"]+)['"]/g;
  let s;
  while ((s = strRegex.exec(arrMatch[1])) !== null) {
    const rel = s[1].replace(/^\.\//, '');
    if (!rel) continue;
    assert.ok(fs.existsSync(path.join(ROOT, rel)), `Activo de SW inexistente: ${rel}`);
  }
});

// 6. Las 50 imágenes de cartas en assets/cards_tatu existen
check('Las 50 imágenes de naipes criollos existen en assets/cards_tatu/', () => {
  const dir = path.join(ROOT, 'assets/cards_tatu');
  const files = fs.readdirSync(dir).filter(f => f.endsWith('.png'));
  assert.strictEqual(files.length, 50, `Se esperaban 50 PNGs en cards_tatu y hay ${files.length}`);
});

// 7. Protección de credenciales en .gitignore
check('.gitignore protege blogger/ y token.json contra commits accidentales', () => {
  const gi = fs.readFileSync(path.join(ROOT, '.gitignore'), 'utf8');
  assert.ok(gi.includes('blogger/') && gi.includes('token.json'));
});

console.log(`${'='.repeat(56)}\n🏁 AUDITORÍA ESTÁTICA: ${passed}/${checks} verificaciones superadas.\n`);
if (passed !== checks) process.exit(1);
