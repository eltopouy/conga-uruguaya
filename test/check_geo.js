// test/check_geo.js — Auditor automático GEO (Generative Engine Optimization) + SEO técnico
const fs = require('fs');
const path = require('path');
const assert = require('assert');

const ROOT = path.join(__dirname, '..');
const DOMAIN = 'https://conga.servicioti.com.uy';
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');

let total = 0, ok = 0;
function check(name, fn) {
  total++;
  try { fn(); ok++; console.log(`  ✅ ${name}`); }
  catch (e) { console.error(`  ❌ ${name}: ${e.message}`); }
}

function jpegSize(buf) {
  let i = 2;
  while (i < buf.length) {
    if (buf[i] !== 0xFF) { i++; continue; }
    const marker = buf[i + 1];
    const len = buf.readUInt16BE(i + 2);
    if (marker >= 0xC0 && marker <= 0xC3) return { h: buf.readUInt16BE(i + 5), w: buf.readUInt16BE(i + 7) };
    i += 2 + len;
  }
  return null;
}

function parseJsonLd(html) {
  const blocks = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map(m => JSON.parse(m[1]));
  const nodes = [];
  blocks.forEach(b => (b['@graph'] || [b]).forEach(n => nodes.push(n)));
  return nodes;
}
const hasType = (nodes, t) => nodes.some(n => (Array.isArray(n['@type']) ? n['@type'] : [n['@type']]).includes(t));

console.log('\n🌐 AUDITORÍA GEO + SEO TÉCNICO (conga.servicioti.com.uy)\n' + '='.repeat(58));

const index = read('index.html');
const guia = read('guia-conga-uruguaya.html');

check('robots.txt RFC 9309: Allow general, bloquea /test/ y /blogger/, 18+ crawlers IA y Sitemap', () => {
  const r = read('robots.txt');
  assert.ok(/User-agent: \*\s+Allow: \//.test(r));
  assert.ok(r.includes('Disallow: /test/') && r.includes('Disallow: /blogger/'));
  const bots = ['OAI-SearchBot', 'ChatGPT-User', 'GPTBot', 'Google-Extended', 'PerplexityBot', 'ClaudeBot', 'Claude-SearchBot', 'Applebot-Extended', 'Bingbot', 'Meta-ExternalAgent', 'DuckAssistBot', 'Amazonbot', 'CCBot'];
  bots.forEach(b => assert.ok(new RegExp(`User-agent: ${b}\\s+Allow: /`).test(r), `Falta Allow para ${b}`));
  const count = (r.match(/User-agent:/g) || []).length - 1;
  assert.ok(count >= 18, `Solo ${count} crawlers explícitos`);
  assert.ok(r.includes(`Sitemap: ${DOMAIN}/sitemap.xml`));
});

check('sitemap.xml válido con home, guía y llms con lastmod e image:image', () => {
  const s = read('sitemap.xml');
  [`${DOMAIN}/`, `${DOMAIN}/guia-conga-uruguaya.html`, `${DOMAIN}/llms.txt`, `${DOMAIN}/llms-full.txt`].forEach(u => assert.ok(s.includes(`<loc>${u}</loc>`), `Falta ${u}`));
  assert.ok((s.match(/<lastmod>\d{4}-\d{2}-\d{2}<\/lastmod>/g) || []).length >= 4);
  assert.ok(s.includes('<image:loc>'));
});

check('llms.txt cumple llmstxt.org (H1, blockquote, secciones H2 y enlaces absolutos)', () => {
  const l = read('llms.txt');
  assert.ok(/^# Conga Uruguaya/.test(l));
  assert.ok(/\n> .+/.test(l));
  assert.ok((l.match(/\n## /g) || []).length >= 2);
  assert.ok(l.includes(`(${DOMAIN}/guia-conga-uruguaya.html)`) && l.includes(`(${DOMAIN}/llms-full.txt)`));
  ['7 cartas', '8 al jugador mano', '5 puntos', '-10', '-25', 'Conga Limpia', '+10', 'Reenganche'].forEach(k => assert.ok(l.includes(k), `llms.txt sin dato clave: ${k}`));
});

check('llms-full.txt incluye tablas de reglas, comparación y estadísticas exactas del motor', () => {
  const l = read('llms-full.txt');
  assert.ok((l.match(/\n\| /g) || []).length >= 20, 'Faltan tablas Markdown');
  ['99.884.400', '18.643.560', '1 en 4.161.850', 'Chinchón', 'Rummy', 'Monte Carlo'].forEach(k => assert.ok(l.includes(k), `Falta ${k}`));
});

check('index.html: title con "Gratis sin Publicidad", canonical, hreflang, OG/Twitter e imagen 1200×630', () => {
  assert.ok(/<title>[^<]*Gratis sin Publicidad[^<]*<\/title>/.test(index));
  assert.ok(index.includes(`<link rel="canonical" href="${DOMAIN}/">`));
  assert.ok(index.includes('hreflang="es-UY"') && index.includes('hreflang="x-default"'));
  assert.ok(index.includes('type="text/markdown"') && index.includes('/llms.txt') && index.includes('/llms-full.txt'));
  assert.ok(!/user-scalable=no|maximum-scale=1/.test(index), 'El viewport no debe bloquear el zoom (accesibilidad)');
  assert.ok(index.includes('og:image:width" content="1200"') && index.includes('og:image:height" content="630"'));
  assert.ok(index.includes('twitter:card" content="summary_large_image"'));
  assert.ok(index.includes('href="guia-conga-uruguaya.html"'), 'Debe enlazar a la guía estática');
});

check('Imagen OG física coincide byte a byte con og:image:width/height y JSON-LD (1200×630)', () => {
  const buf = fs.readFileSync(path.join(ROOT, 'assets/icons/og-conga-uruguaya.jpg'));
  const sz = jpegSize(buf);
  assert.ok(sz, 'No se pudo leer el encabezado JPEG');
  assert.deepStrictEqual(sz, { w: 1200, h: 630 });
  const nodes = parseJsonLd(index);
  const img = nodes.find(n => n['@id'] === `${DOMAIN}/#primaryimage`);
  assert.ok(img && img.width === 1200 && img.height === 630);
});

check('JSON-LD de index: @graph Organization, Person, ImageObject (GSC), WebSite, VideoGame+WebApplication y FAQPage (8)', () => {
  const nodes = parseJsonLd(index);
  ['Organization', 'Person', 'ImageObject', 'WebSite', 'VideoGame', 'WebApplication', 'FAQPage'].forEach(t => assert.ok(hasType(nodes, t), `Falta ${t}`));
  const img = nodes.find(n => n['@type'] === 'ImageObject');
  ['creditText', 'copyrightNotice', 'license', 'acquireLicensePage', 'creator'].forEach(k => assert.ok(img[k], `ImageObject sin ${k}`));
  const faq = nodes.find(n => n['@type'] === 'FAQPage');
  assert.strictEqual(faq.mainEntity.length, 8);
  const app = nodes.find(n => Array.isArray(n['@type']) && n['@type'].includes('VideoGame'));
  assert.strictEqual(app.offers.price, '0');
  assert.strictEqual(app.isAccessibleForFree, true);
});

check('guia-conga-uruguaya.html: answer-first, 5+ tablas accesibles, FAQs desplegables y CTA a la home', () => {
  assert.ok(guia.includes(`<link rel="canonical" href="${DOMAIN}/guia-conga-uruguaya.html">`));
  assert.ok((guia.match(/<h1>/g) || []).length === 1);
  assert.ok(/class="answer"/.test(guia));
  const tables = (guia.match(/<table>/g) || []).length;
  assert.ok(tables >= 5, `Solo ${tables} tablas`);
  assert.strictEqual((guia.match(/<caption/g) || []).length, tables, 'Toda tabla debe tener <caption>');
  assert.ok((guia.match(/role="region"[^>]*tabindex="0"/g) || []).length >= tables, 'Tablas desplazables deben ser región enfocable');
  assert.ok((guia.match(/<th scope="col">/g) || []).length >= 20);
  assert.ok((guia.match(/<details>/g) || []).length >= 8);
  assert.ok(guia.includes('href="./"'));
});

check('JSON-LD de la guía: Organization, Person, BreadcrumbList, Article, Dataset, HowTo y FAQPage', () => {
  const nodes = parseJsonLd(guia);
  ['Organization', 'Person', 'BreadcrumbList', 'Article', 'Dataset', 'HowTo', 'FAQPage'].forEach(t => assert.ok(hasType(nodes, t), `Falta ${t}`));
  const howto = nodes.find(n => n['@type'] === 'HowTo');
  assert.ok(howto.step.length >= 6);
});

check('Coherencia: las cifras publicadas coinciden con el motor (conteo exacto de Congas)', () => {
  const { CongaEngine, Carta } = require('../js/engine/CongaEngine');
  const count = (deckSize) => {
    const e = new CongaEngine({ deckSize });
    const vals = deckSize === 40 ? [1, 2, 3, 4, 5, 6, 7, 10, 11, 12] : [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
    let n = 0;
    for (let m = 1; m < (1 << vals.length); m++) {
      const cs = []; for (let b = 0; b < vals.length; b++) if (m & (1 << b)) cs.push(new Carta(vals[b], 'Oro'));
      if (cs.length === 7 && e.esEscaleraValida(cs)) n++;
    }
    return n * 4;
  };
  assert.strictEqual(count(48), 24);
  assert.strictEqual(count(40), 16);
  [index, guia, read('llms-full.txt')].forEach(src => assert.ok(!/Conga Limpia[^.]{0,40}1 en 3\.0|1 en 4\.0/.test(src)));
  assert.ok(guia.includes('1 en 4.161.850') && guia.includes('1 en 1.165.223'));
});

check('manifest.json y sw.js referencian la guía y el banner OG (PWA offline)', () => {
  const m = JSON.parse(read('manifest.json'));
  assert.ok(m.description && m.lang === 'es-UY' && m.icons.length >= 2);
  const sw = read('sw.js');
  assert.ok(sw.includes("'./guia-conga-uruguaya.html'") && sw.includes("'./assets/icons/og-conga-uruguaya.jpg'"));
});

console.log(`${'='.repeat(58)}\n🏁 AUDITORÍA GEO: ${ok}/${total} verificaciones superadas.\n`);
if (ok !== total) process.exit(1);
