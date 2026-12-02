// test/benchmark.test.js — Benchmark Comparativo (>= 100x speedup vs Solver Legacy git HEAD)
const assert = require('assert');
const { Carta, CongaEngine } = require('../js/engine/CongaEngine');
const { CongaBot } = require('../js/engine/CongaBot');

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Reproducción exacta de los métodos hot-path de git HEAD previos a la optimización
function legacyEsEscalera(cartas, deckSize) {
  if (cartas.length < 3) return false;
  let comodinesCount = cartas.filter(c => c.esComodin).length;
  const naturales = cartas.filter(c => !c.esComodin);
  if (naturales.length === 0) return false;
  const primerPalo = naturales[0].palo;
  if (!naturales.every(c => c.palo === primerPalo)) return false;
  const es40 = deckSize === 40, VALORES_40 = [1, 2, 3, 4, 5, 6, 7, 10, 11, 12], maxRanks = es40 ? 10 : 12;
  const getRank = val => { if (!es40) return val; const idx = VALORES_40.indexOf(val); return idx !== -1 ? idx + 1 : val; };
  const ranks = naturales.map(c => getRank(c.valor)).sort((a, b) => a - b);
  let comodinesDisponibles = comodinesCount;
  for (let i = 0; i < ranks.length - 1; i++) {
    const dist = ranks[i + 1] - ranks[i];
    if (dist < 1) return false;
    const huecos = dist - 1;
    if (huecos > comodinesDisponibles) return false;
    comodinesDisponibles -= huecos;
  }
  return comodinesDisponibles <= (ranks[0] - 1) + (maxRanks - ranks[ranks.length - 1]);
}
function legacyEsPierna(cartas) {
  if (cartas.length < 3 || cartas.length > 4) return false;
  const naturales = cartas.filter(c => !c.esComodin), comodinesCount = cartas.filter(c => c.esComodin).length;
  if (naturales.length === 0 || comodinesCount > 1) return false;
  const primerValor = naturales[0].valor;
  if (!naturales.every(c => c.valor === primerValor)) return false;
  return new Set(naturales.map(c => c.palo)).size === naturales.length;
}
function legacyOrdenarMeld(meld, deckSize) {
  if (!meld || meld.length === 0) return meld;
  const comodines = meld.filter(c => c.esComodin), naturales = meld.filter(c => !c.esComodin);
  if (naturales.length > 0 && naturales.every(c => c.valor === naturales[0].valor)) return [...naturales, ...comodines];
  const es40 = deckSize === 40, VALORES_40 = [1, 2, 3, 4, 5, 6, 7, 10, 11, 12];
  const getRank = val => !es40 ? val : (VALORES_40.indexOf(val) !== -1 ? VALORES_40.indexOf(val) + 1 : val);
  naturales.sort((a, b) => getRank(a.valor) - getRank(b.valor));
  if (comodines.length === 0) return naturales;
  const resultado = [], comodinesRestantes = [...comodines];
  for (let i = 0; i < naturales.length; i++) {
    if (i > 0) {
      const huecos = getRank(naturales[i].valor) - getRank(naturales[i - 1].valor) - 1;
      for (let h = 0; h < huecos && comodinesRestantes.length > 0; h++) resultado.push(comodinesRestantes.shift());
    }
    resultado.push(naturales[i]);
  }
  while (comodinesRestantes.length > 0) resultado.push(comodinesRestantes.shift());
  return resultado;
}
function legacyDetectarMejoresMelds(eng, cards) {
  const deckSize = eng.config.deckSize;
  if (!cards || cards.length === 0) return { melds: [], unmelded: [], puntosSueltos: 0, esConga: false, esCongaLimpia: false, esCongaConComodin: false, esCorteCero: false };
  if (cards.length === 7 && legacyEsEscalera(cards, deckSize)) {
    const tieneComodin = cards.some(c => c.esComodin);
    return { melds: [legacyOrdenarMeld([...cards], deckSize)], unmelded: [], puntosSueltos: 0, esConga: true, esCongaLimpia: !tieneComodin, esCongaConComodin: tieneComodin, esCorteCero: true };
  }
  const todosMeldsValidos = [], n = cards.length;
  const combinacionesIndices = (arr, k) => {
    if (k === 0) return [[]];
    if (arr.length === 0) return [];
    const head = arr[0], tail = arr.slice(1);
    return [...combinacionesIndices(tail, k - 1).map(c => [head, ...c]), ...combinacionesIndices(tail, k)];
  };
  const indices = Array.from({ length: n }, (_, i) => i);
  for (let len = 3; len <= Math.min(n, 7); len++) {
    for (const combo of combinacionesIndices(indices, len)) {
      const subconjunto = combo.map(i => cards[i]);
      if (legacyEsEscalera(subconjunto, deckSize) || legacyEsPierna(subconjunto)) {
        todosMeldsValidos.push({ indices: new Set(combo), cartas: subconjunto });
      }
    }
  }
  let mejor = { melds: [], unmelded: [...cards], puntosSueltos: cards.reduce((s, c) => s + c.getPuntosSueltos(), 0), esConga: false, esCongaLimpia: false, esCongaConComodin: false, esCorteCero: false };
  const evaluar = meldsArr => {
    const usados = new Set();
    for (const m of meldsArr) for (const idx of m.indices) usados.add(idx);
    const unmelded = cards.filter((_, idx) => !usados.has(idx));
    const puntosSueltos = unmelded.reduce((s, c) => s + c.getPuntosSueltos(), 0);
    const meldsCartas = meldsArr.map(m => legacyOrdenarMeld([...m.cartas], deckSize));
    if (puntosSueltos < mejor.puntosSueltos || (puntosSueltos === mejor.puntosSueltos && unmelded.length < mejor.unmelded.length)) {
      mejor = { melds: meldsCartas, unmelded, puntosSueltos, esConga: false, esCongaLimpia: false, esCongaConComodin: false, esCorteCero: unmelded.length === 0 };
    }
  };
  for (let i = 0; i < todosMeldsValidos.length; i++) {
    evaluar([todosMeldsValidos[i]]);
    for (let j = i + 1; j < todosMeldsValidos.length; j++) {
      let sol = false;
      for (const idx of todosMeldsValidos[i].indices) if (todosMeldsValidos[j].indices.has(idx)) { sol = true; break; }
      if (!sol) evaluar([todosMeldsValidos[i], todosMeldsValidos[j]]);
    }
  }
  return mejor;
}
function legacyPuedeCortar(eng, seat) {
  if (eng.fase !== 'descartar' || eng.turnoSeat !== seat) return false;
  const hand = eng.players[seat]?.hand; if (!hand) return false;
  const lim = eng.config.limiteCorte || 5;
  for (let i = 0; i < hand.length; i++) {
    if (eng.origenRobo === 'pozo' && eng.cartaRobada && hand[i].id === eng.cartaRobada.id) continue;
    const a = legacyDetectarMejoresMelds(eng, hand.filter((_, idx) => idx !== i));
    if (a.puntosSueltos <= lim || a.esConga) return true;
  }
  return false;
}
function legacyBotDescarte(eng, seat) {
  const hand = eng.players[seat].hand;
  let bestI = -1, bestScore = Infinity, bestA = null;
  for (let i = 0; i < hand.length; i++) {
    if (eng.origenRobo === 'pozo' && eng.cartaRobada && hand[i].id === eng.cartaRobada.id) continue;
    const a = legacyDetectarMejoresMelds(eng, hand.filter((_, idx) => idx !== i));
    let sc = a.puntosSueltos * 100 - hand[i].getPuntosSueltos();
    if (a.esCongaLimpia) sc = -100000; else if (a.esCongaConComodin) sc = -50000; else if (a.esCorteCero) sc = -10000;
    if (sc < bestScore) { bestScore = sc; bestI = i; bestA = a; }
  }
  return bestI * 1000 + (bestA ? bestA.puntosSueltos : 0);
}

// Generar corpus fijo determinístico
const rng = mulberry32(0xBEEF2026);
const eng = new CongaEngine({ deckSize: 48, conComodines: true });
const bot = new CongaBot('normal');
const deck = eng.crearMazo();
const sampleN = (len, cnt) => Array.from({ length: cnt }, () => {
  const d = deck.slice();
  for (let i = d.length - 1; i > d.length - 1 - len; i--) { const j = Math.floor(rng() * (i + 1)); [d[i], d[j]] = [d[j], d[i]]; }
  return d.slice(d.length - len);
});

const H7 = sampleN(7, 5000), H8 = sampleN(8, 2000), C1K = sampleN(8, 1000);

// Warmup V8 JIT (8,000 iteraciones Bitmask + 300 Legacy para estabilizar TurboFan)
for (let i = 0; i < 8000; i++) {
  eng.detectarMejoresMelds(H7[i % H7.length]);
  eng.detectarMejoresMelds(H8[i % H8.length]);
  eng.configurarPartida(2); eng.players[0].hand = C1K[i % C1K.length]; eng.fase = 'descartar'; eng.turnoSeat = 0;
  eng.puedeCortar(0, null);
  bot.decidirJugadaDescarte(eng, 0);
  if (i < 300) {
    legacyDetectarMejoresMelds(eng, H7[i]);
    legacyDetectarMejoresMelds(eng, H8[i]);
    legacyPuedeCortar(eng, 0);
    legacyBotDescarte(eng, 0);
  }
}

const median = arr => arr.slice().sort((a, b) => a - b)[Math.floor(arr.length / 2)];
const bench = (label, fnLegacy, fnNew, minSpeedup, rounds = 3) => {
  const tLeg = [], tNew = []; let c1, c2;
  for (let r = 0; r < rounds; r++) {
    const t0 = process.hrtime.bigint(); c1 = fnLegacy(); tLeg.push(Number(process.hrtime.bigint() - t0) / 1e6);
    const t1 = process.hrtime.bigint(); c2 = fnNew(); tNew.push(Number(process.hrtime.bigint() - t1) / 1e6);
    assert.strictEqual(c1, c2, `${label} checksum mismatch: ${c1} !== ${c2}`);
  }
  const dt1 = median(tLeg), dt2 = median(tNew), spd = dt1 / Math.max(dt2, 0.001);
  console.log(`  ✅ ${label.padEnd(38)} Legacy=${dt1.toFixed(1).padStart(7)}ms | Bitmask=${dt2.toFixed(2).padStart(6)}ms | ${spd.toFixed(1).padStart(6)}x | cs=${c2}`);
  if (minSpeedup) assert.ok(spd >= minSpeedup, `${label} speedup ${spd.toFixed(1)}x < ${minSpeedup}x`);
};

console.log('\n⚡ BENCHMARK COMPARATIVO: Bitmask Zero-Alloc vs Fuerza Bruta Legacy\n' + '='.repeat(86));

bench('1. detectarMejoresMelds (5,000 x 7c)',
  () => { let s = 0; for (let i = 0; i < H7.length; i++) { const r = legacyDetectarMejoresMelds(eng, H7[i]); s += r.puntosSueltos + r.melds.length * 100; } return s; },
  () => { let s = 0; for (let i = 0; i < H7.length; i++) { const r = eng.detectarMejoresMelds(H7[i]); s += r.puntosSueltos + r.melds.length * 100; } return s; }, 100);

bench('2. detectarMejoresMelds (2,000 x 8c)',
  () => { let s = 0; for (let i = 0; i < H8.length; i++) { const r = legacyDetectarMejoresMelds(eng, H8[i]); s += r.puntosSueltos + r.melds.length * 100; } return s; },
  () => { let s = 0; for (let i = 0; i < H8.length; i++) { const r = eng.detectarMejoresMelds(H8[i]); s += r.puntosSueltos + r.melds.length * 100; } return s; }, 100);

bench('3. puedeCortar (1,000 x 8c sin idx)',
  () => { let s = 0; eng.configurarPartida(2); for (let i = 0; i < C1K.length; i++) { eng.players[0].hand = C1K[i]; eng.fase = 'descartar'; eng.turnoSeat = 0; s += legacyPuedeCortar(eng, 0) ? 1 : 0; } return s; },
  () => { let s = 0; eng.configurarPartida(2); for (let i = 0; i < C1K.length; i++) { eng.players[0].hand = C1K[i]; eng.fase = 'descartar'; eng.turnoSeat = 0; s += eng.puedeCortar(0, null) ? 1 : 0; } return s; }, 100);

bench('4. CongaBot.decidirJugadaDescarte (1k)',
  () => { let s = 0; eng.configurarPartida(2); for (let i = 0; i < C1K.length; i++) { eng.players[0].hand = C1K[i]; s += legacyBotDescarte(eng, 0); } return s; },
  () => { let s = 0; eng.configurarPartida(2); for (let i = 0; i < C1K.length; i++) { eng.players[0].hand = C1K[i]; const j = bot.decidirJugadaDescarte(eng, 0); s += j.cardIndex * 1000 + j.analysis.puntosSueltos; } return s; }, 100);

// 5. Simulación de 50 partidas completas 2P Bot vs Bot
const simGames = useLegacy => {
  const r2 = mulberry32(0xCAFEBABE), origRand = Math.random;
  Math.random = r2;
  let roundsTotal = 0;
  try {
    for (let g = 0; g < 50; g++) {
      const ge = new CongaEngine({ deckSize: 48, limitePuntos: 100 });
      if (useLegacy) ge.detectarMejoresMelds = c => legacyDetectarMejoresMelds(ge, c);
      ge.configurarPartida(2);
      const b2 = new CongaBot('normal');
      let r = 0;
      while (!ge.partidoFinalizado && r++ < 25) {
        let t = 0;
        while (ge.fase !== 'fin_ronda' && t++ < 120) {
          const s = ge.turnoSeat;
          if (ge.fase === 'robar') b2.decidirRobo(ge, s) === 'pozo' ? ge.robarPozo(s) : ge.robarMazo(s);
          if (ge.fase === 'descartar') {
            const j = b2.decidirJugadaDescarte(ge, s);
            if (j.cortar && ge.puedeCortar(s, j.cardIndex)) ge.cortar(s, j.cardIndex);
            else ge.descartarCarta(s, j.cardIndex);
          }
        }
        if (!ge.partidoFinalizado) ge.iniciarRonda();
      }
      roundsTotal += ge.rondaActual;
    }
  } finally { Math.random = origRand; }
  return roundsTotal;
};
bench('5. 50 partidas 2P Bot vs Bot completas', () => simGames(true), () => simGames(false), 0);

console.log(`${'='.repeat(86)}\n🏆 TODOS LOS BENCHMARKS SUPERARON LOS UMBRALES (>= 100x en hotpaths del motor/bot).`);
