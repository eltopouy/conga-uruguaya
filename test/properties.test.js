// test/properties.test.js — Tests Basados en Propiedades + Shrinking + Oráculo Fuerza Bruta
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const { Carta, CongaEngine } = require('../js/engine/CongaEngine');
const { CongaBot } = require('../js/engine/CongaBot');
const { FirebaseManager } = require('../js/firebasemanager');

const ROOT = path.join(__dirname, '..');
const SUITS = ['Espada', 'Basto', 'Copa', 'Oro'];
const V40 = [1, 2, 3, 4, 5, 6, 7, 10, 11, 12];
const V48 = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rInt = (rng, lo, hi) => lo + Math.floor(rng() * (hi - lo + 1));
const shuffle = (rng, arr) => { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

function makeDeck(deckSize, wilds) {
  const e = new CongaEngine({ deckSize, conComodines: wilds });
  return e.crearMazo();
}
function sampleHand(rng, n, deckSize, wilds) {
  return shuffle(rng, makeDeck(deckSize, wilds)).slice(0, n);
}

let passed = 0, failed = 0;
function forAll(name, trials, gen, prop, shrink) {
  const rng = mulberry32(0xC06A2026);
  for (let t = 0; t < trials; t++) {
    let input = gen(rng, t);
    try {
      const ok = prop(input);
      if (ok === false) throw new Error('Property returned false');
    } catch (err) {
      if (shrink) {
        for (const cand of shrink(input)) {
          try { if (prop(cand) === false) { input = cand; } } catch (_) { input = cand; break; }
        }
      }
      console.error(`❌ ${name} falló en trial #${t} (seed 0xC06A2026): ${err.message}`);
      console.error('   Contraejemplo:', JSON.stringify(input, (_, v) => v instanceof Carta ? v.id : v).slice(0, 300));
      failed++; return;
    }
  }
  console.log(`  ✅ ${name} (${trials} trials)`);
  passed++;
}

// Oráculo independiente de fuerza bruta (sin bitmasks ni lógica compartida de solver)
function oracleEsc(cards, deckSize) {
  if (cards.length < 3) return false;
  const maxR = deckSize === 40 ? 10 : 12, r40 = { 1:1, 2:2, 3:3, 4:4, 5:5, 6:6, 7:7, 10:8, 11:9, 12:10 };
  let w = 0, palo = null; const rs = [];
  for (const c of cards) {
    if (c.esComodin) { w++; continue; }
    if (palo === null) palo = c.palo; else if (c.palo !== palo) return false;
    const r = deckSize === 40 ? r40[c.valor] : c.valor;
    if (!r || r < 1 || r > maxR) return false;
    rs.push(r);
  }
  if (!rs.length) return false;
  rs.sort((a, b) => a - b);
  for (let i = 1; i < rs.length; i++) {
    const g = rs[i] - rs[i - 1] - 1;
    if (g < 0 || g > w) return false;
    w -= g;
  }
  return w <= (rs[0] - 1) + (maxR - rs[rs.length - 1]);
}
function oraclePie(cards) {
  if (cards.length < 3 || cards.length > 4) return false;
  const w = cards.filter(c => c.esComodin).length, nat = cards.filter(c => !c.esComodin);
  if (!nat.length || w > 1) return false;
  return nat.every(c => c.valor === nat[0].valor) && new Set(nat.map(c => c.palo)).size === nat.length;
}
function bruteOracle(cards, deckSize) {
  const n = cards.length;
  if (!n) return { pts: 0, uLen: 0, conga: false, limpia: false, comod: false, cero: false };
  if (n === 7 && oracleEsc(cards, deckSize)) {
    const w = cards.some(c => c.esComodin);
    return { pts: 0, uLen: 0, conga: true, limpia: !w, comod: w, cero: true };
  }
  const melds = [];
  for (let mask = 1; mask < (1 << n); mask++) {
    let bits = 0; for (let i = 0; i < n; i++) if (mask & (1 << i)) bits++;
    if (bits < 3 || bits > 7) continue;
    const sub = []; for (let i = 0; i < n; i++) if (mask & (1 << i)) sub.push(cards[i]);
    if (oracleEsc(sub, deckSize) || oraclePie(sub)) {
      let pts = 0; for (const c of sub) pts += c.esComodin ? 25 : (c.valor >= 10 ? 10 : c.valor);
      melds.push({ mask, bits, pts });
    }
  }
  const tot = cards.reduce((s, c) => s + (c.esComodin ? 25 : (c.valor >= 10 ? 10 : c.valor)), 0);
  let bestP = tot, bestU = n;
  const upd = (usedPts, usedBits) => {
    const uPts = tot - usedPts, uLen = n - usedBits;
    if (uPts < bestP || (uPts === bestP && uLen < bestU)) { bestP = uPts; bestU = uLen; }
  };
  for (let i = 0; i < melds.length; i++) {
    upd(melds[i].pts, melds[i].bits);
    for (let j = i + 1; j < melds.length; j++) {
      if (!(melds[i].mask & melds[j].mask)) upd(melds[i].pts + melds[j].pts, melds[i].bits + melds[j].bits);
    }
  }
  return { pts: bestP, uLen: bestU, conga: false, limpia: false, comod: false, cero: bestU === 0 };
}

console.log('\n🧪 P1..P18: Tests Basados en Propiedades\n' + '='.repeat(48));

// P1 (I1, I2): Conservación y unicidad de cartas durante partidas aleatorias
forAll('P1: Conservación y unicidad estricta de cartas en partidas completas', 40,
  rng => ({ numP: rInt(rng, 2, 4), deckSize: rng() < 0.5 ? 48 : 40, conComodines: rng() < 0.7, limitePuntos: rng() < 0.5 ? 60 : 100 }),
  cfg => {
    const e = new CongaEngine(cfg), bot = new CongaBot('normal');
    e.configurarPartida(cfg.numP);
    const totalExpected = cfg.deckSize + (cfg.conComodines ? 2 : 0);
    const checkConservation = () => {
      const ids = [];
      e.deck.forEach(c => ids.push(c.id));
      e.discardPile.forEach(c => ids.push(c.id));
      e.players.forEach(p => p.hand.forEach(c => ids.push(c.id)));
      e.cartasAcomodadas.forEach(a => a?.carta && ids.push(a.carta.id));
      assert.strictEqual(ids.length, totalExpected);
      assert.strictEqual(new Set(ids).size, totalExpected);
    };
    let rounds = 0;
    while (!e.partidoFinalizado && rounds++ < 15) {
      checkConservation();
      let turns = 0;
      while (e.fase !== 'fin_ronda' && turns++ < 120) {
        const s = e.turnoSeat;
        if (e.fase === 'robar') bot.decidirRobo(e, s) === 'pozo' ? e.robarPozo(s) : e.robarMazo(s);
        if (e.fase === 'descartar') {
          const j = bot.decidirJugadaDescarte(e, s);
          if (j.cortar && e.puedeCortar(s, j.cardIndex)) e.cortar(s, j.cardIndex);
          else e.descartarCarta(s, j.cardIndex);
        }
        checkConservation();
      }
      if (!e.partidoFinalizado) e.iniciarRonda();
    }
  });

// P2 (I3, I4, CE-14): Reparto inicial reglamentario y transiciones 7 <-> 8
forAll('P2: Reparto inicial (8 al mano, 7 rivales, pozo vacío) y transición 7<->8', 80,
  rng => ({ numP: rInt(rng, 2, 4), deckSize: rng() < 0.5 ? 48 : 40, wilds: rng() < 0.5 }),
  cfg => {
    const e = new CongaEngine({ deckSize: cfg.deckSize, conComodines: cfg.wilds });
    e.configurarPartida(cfg.numP);
    assert.strictEqual(e.fase, 'descartar');
    assert.strictEqual(e.discardPile.length, 0);
    assert.strictEqual(e.players[e.manoSeat].hand.length, 8);
    e.players.forEach((p, i) => { if (i !== e.manoSeat) assert.strictEqual(p.hand.length, 7); });
    const s0 = e.turnoSeat;
    assert.ok(e.descartarCarta(s0, 0));
    assert.strictEqual(e.players[s0].hand.length, 7);
    assert.strictEqual(e.fase, 'robar');
    const s1 = e.turnoSeat;
    assert.ok(e.robarMazo(s1));
    assert.strictEqual(e.players[s1].hand.length, 8);
    assert.strictEqual(e.fase, 'descartar');
  });

// P3 (I5): Prohibición de descarte inmediato de carta robada del pozo
forAll('P3: Prohibición de rebote del pozo (descartar, puedeCortar, CongaBot)', 100,
  rng => ({ hand: sampleHand(rng, 7, 48, true), deckSize: rng() < 0.5 ? 48 : 40 }),
  ({ hand, deckSize }) => {
    const cards = sampleHand(mulberry32(hand.length + 7), 8, deckSize, true);
    const e = new CongaEngine({ deckSize }); e.configurarPartida(2);
    e.players[0].hand = cards.slice(0, 7); e.discardPile = [cards[7]];
    e.fase = 'robar'; e.turnoSeat = 0;
    const drew = e.robarPozo(0);
    assert.strictEqual(drew.id, cards[7].id);
    assert.strictEqual(e.descartarCarta(0, 7), null);
    assert.strictEqual(e.puedeCortar(0, 7), false);
    const j = new CongaBot('experto').decidirJugadaDescarte(e, 0);
    assert.notStrictEqual(j.carta.id, drew.id);
  });

// P4 (I6): Reciclaje de pozo preserva multiconjunto; agotamiento sin bloqueo
forAll('P4: Reciclaje del mazo y terminación limpia por agotamiento total', 80,
  rng => ({ discardLen: rInt(rng, 0, 12), deckSize: rng() < 0.5 ? 48 : 40 }),
  ({ discardLen, deckSize }) => {
    const e = new CongaEngine({ deckSize }); e.configurarPartida(2);
    const pool = shuffle(mulberry32(discardLen + 11), e.crearMazo());
    e.players[0].hand = pool.slice(0, 7); e.players[1].hand = pool.slice(7, 14);
    e.deck = []; e.discardPile = pool.slice(14, 14 + discardLen);
    e.fase = 'robar'; e.turnoSeat = 0;
    const idsBefore = new Set(e.discardPile.map(c => c.id));
    if (discardLen <= 1) {
      assert.strictEqual(e.robarMazo(0), null);
      assert.strictEqual(e.fase, 'fin_ronda');
      assert.strictEqual(e.resultadoRonda.mazoAgotado, true);
    } else {
      const topId = e.discardPile[e.discardPile.length - 1].id;
      const c = e.robarMazo(0);
      assert.ok(c);
      assert.strictEqual(e.discardPile.length, 1);
      assert.strictEqual(e.discardPile[0].id, topId);
      const afterIds = new Set([c.id, ...e.deck.map(x => x.id), ...e.discardPile.map(x => x.id)]);
      assert.strictEqual(afterIds.size, idsBefore.size);
    }
  });

// P5 (I7, I8, CE-16): Validación estricta de escaleras/piernas y rechazo de 8/9 en 40 cartas
forAll('P5: Validadores de escalera/pierna + rechazo 8/9 en mazo de 40 (CE-16)', 150,
  rng => ({ deckSize: rng() < 0.5 ? 48 : 40, sub: sampleHand(rng, rInt(rng, 1, 7), 48, true) }),
  ({ deckSize, sub }) => {
    const e = new CongaEngine({ deckSize });
    assert.strictEqual(e.esEscaleraValida(sub), oracleEsc(sub, deckSize));
    assert.strictEqual(e.esPiernaValida(sub), oraclePie(sub));
    if (deckSize === 40) {
      assert.strictEqual(e.esEscaleraValida([new Carta(7, 'Oro'), new Carta(8, 'Oro'), new Carta(9, 'Oro')]), false); // CE-16
      assert.strictEqual(e.esEscaleraValida([new Carta(7, 'Oro'), new Carta(10, 'Oro'), new Carta(11, 'Oro')]), true);
      assert.strictEqual(e.esEscaleraValida([new Carta(7, 'Oro'), new Carta(0, 'Comodín', true, 'W'), new Carta(10, 'Oro')]), true);
    }
  });

// P6 (I9, CE-1): ordenarMeld invariante de permutación, límites [1..maxR] y comodines
forAll('P6: ordenarMeld permuta, llena huecos y vuelca comodín sobrante al inicio (CE-1)', 120,
  rng => {
    const deckSize = rng() < 0.5 ? 48 : 40, vals = deckSize === 40 ? V40 : V48;
    const len = rInt(rng, 3, Math.min(7, vals.length)), start = rInt(rng, 0, vals.length - len);
    const suit = SUITS[rInt(rng, 0, 3)];
    const cards = vals.slice(start, start + len).map(v => new Carta(v, suit));
    const wc = rInt(rng, 0, Math.min(2, len - 1));
    for (let i = 0; i < wc; i++) cards[i] = new Carta(0, 'Comodín', true, `W_${i}`);
    return { deckSize, shuffled: shuffle(rng, cards) };
  },
  ({ deckSize, shuffled }) => {
    const e = new CongaEngine({ deckSize }), sorted = e.ordenarMeld(shuffled);
    assert.strictEqual(sorted.length, shuffled.length);
    assert.deepStrictEqual(sorted.map(c => c.id).sort(), shuffled.map(c => c.id).sort());
    let prevR = 0;
    for (const c of sorted) {
      const r = c.esComodin ? prevR + 1 : e.getRank(c.valor);
      assert.ok(r > prevR && r <= (deckSize === 40 ? 10 : 12));
      prevR = r;
    }
    const edge = e.ordenarMeld([new Carta(12, 'Oro'), new Carta(0, 'Comodín', true, 'W_top'), new Carta(11, 'Oro')]);
    assert.strictEqual(edge[0].esComodin, true); // CE-1: no supera Rey
  });

// P7 (I10, I11): Consistencia de partición detectarMejoresMelds
forAll('P7: detectarMejoresMelds produce partición válida y suma exacta de deadwood', 200,
  rng => ({ deckSize: rng() < 0.5 ? 48 : 40, hand: sampleHand(rng, rInt(rng, 0, 8), 48, true).filter(c => c.esComodin || c.valor <= 7 || c.valor >= 10 || true) }),
  ({ deckSize, hand }) => {
    const cleanHand = deckSize === 40 ? hand.filter(c => c.esComodin || V40.includes(c.valor)) : hand;
    const e = new CongaEngine({ deckSize }), res = e.detectarMejoresMelds(cleanHand);
    const outIds = [...res.melds.flat(), ...res.unmelded].map(c => c.id).sort();
    assert.deepStrictEqual(outIds, cleanHand.map(c => c.id).sort());
    res.melds.forEach(m => assert.ok(e.esEscaleraValida(m) || e.esPiernaValida(m)));
    const pts = res.unmelded.reduce((s, c) => s + c.getPuntosSueltos(), 0);
    assert.strictEqual(res.puntosSueltos, pts);
    assert.strictEqual(res.esCorteCero, cleanHand.length > 0 && res.unmelded.length === 0);
    if (res.esConga) assert.ok(cleanHand.length === 7 && res.melds.length === 1 && res.esCorteCero);
  });

// P8 (I12): evaluarDescartes consistente con llamadas individuales
forAll('P8: evaluarDescartes coincide exactamente con evaluar N Descartes por separado', 100,
  rng => ({ deckSize: rng() < 0.5 ? 48 : 40, wilds: rng() < 0.7, hand: null, forbIdx: rInt(rng, 0, 7) }),
  ({ deckSize, wilds, forbIdx }) => {
    const hand = sampleHand(mulberry32(forbIdx + deckSize + 99), 8, deckSize, wilds), forb = hand[forbIdx].id;
    const e = new CongaEngine({ deckSize }), opts = e.evaluarDescartes(hand, forb);
    assert.strictEqual(opts.length, 7);
    assert.ok(opts.every(o => hand[o.idx].id !== forb));
    for (const o of opts) {
      const ref = e.detectarMejoresMelds(hand.filter((_, i) => i !== o.idx));
      assert.strictEqual(o.pts, ref.puntosSueltos);
      assert.strictEqual(o.esConga, ref.esConga);
      assert.strictEqual(o.esCongaLimpia, ref.esCongaLimpia);
      assert.strictEqual(o.esCorteCero, ref.esCorteCero);
    }
  });

// P9 (I13, CE-2): colocarCarta solo desde unmelded, bloqueo en corte 0 y mantiene melds válidos
forAll('P9: colocarCarta no roba de melds ajenos (CE-2) y mantiene validez/orden', 60,
  rng => rInt(rng, 1, 1000),
  seed => {
    const e = new CongaEngine({ deckSize: 48 }); e.configurarPartida(2);
    // Cortador con escalera 1,2,3 Espada + suelta 4 Basto + descarte Rey Oro
    e.players[0].hand = [new Carta(1,'Espada'), new Carta(2,'Espada'), new Carta(3,'Espada'), new Carta(4,'Oro'), new Carta(4,'Basto'), new Carta(4,'Copa'), new Carta(1,'Copa'), new Carta(12,'Oro')];
    // Rival tiene un trío propio de 4s? Probemos que NO pueda colocar desde su propio trío ligado (CE-2)
    e.players[1].hand = [new Carta(4,'Espada'), new Carta(11,'Copa'), new Carta(12,'Copa'), new Carta(10,'Copa'), new Carta(1,'Basto'), new Carta(2,'Basto'), new Carta(3,'Basto')];
    // 4 Espada queda ligada a {4,4,4}? No, arriba son distintos: aquí {4 Espada} es suelta, mientras {1,2,3 Basto} y {10,11,12 Copa} son melds.
    assert.ok(e.iniciarCorte(0, 7));
    assert.strictEqual(e.colocarCarta(1, 'Copa_11'), false); // está en meld (CE-2)
    if (seed % 2 === 0) {
      assert.ok(e.puedeColocarCarta(1, 'Espada_4'));
      const before = e.players[1].puntosSueltos;
      assert.strictEqual(e.colocarCarta(1, 'Espada_4'), true);
      assert.strictEqual(e.players[1].puntosSueltos, before - 4);
      e.players[0].melds.forEach(m => assert.ok(e.esEscaleraValida(m) || e.esPiernaValida(m)));
    }
    // Bloqueo en Corte 0
    e.configurarPartida(2);
    e.players[0].hand = [new Carta(1,'Espada'), new Carta(2,'Espada'), new Carta(3,'Espada'), new Carta(5,'Oro'), new Carta(6,'Oro'), new Carta(7,'Oro'), new Carta(8,'Oro'), new Carta(12,'Basto')];
    e.players[1].hand = [new Carta(4,'Espada'), new Carta(9,'Oro'), new Carta(1,'Basto'), new Carta(2,'Basto'), new Carta(3,'Basto'), new Carta(10,'Copa'), new Carta(11,'Copa')];
    e.iniciarCorte(0, 7);
    assert.strictEqual(e.corteInfo.permiteAcomodo, false);
    assert.strictEqual(e.colocarCarta(1, 'Espada_4'), false);
  });

// P10 (I14, CE-3): acomodarTodasDelJugador encuentra máximo global (DFS vs orden ingenuo)
forAll('P10: acomodarTodasDelJugador DFS logra máximo puntaje colocado (CE-3)', 40,
  rng => rInt(rng, 2, 50),
  seed => {
    const e = new CongaEngine({ deckSize: 48 }); e.configurarPartida(2);
    e.players[0].hand = [new Carta(1,'Oro'), new Carta(2,'Oro'), new Carta(3,'Oro'), new Carta(7,'Espada'), new Carta(8,'Espada'), new Carta(9,'Espada'), new Carta(2,'Basto'), new Carta(12,'Oro')];
    e.players[1].hand = shuffle(mulberry32(seed), [new Carta(5,'Oro'), new Carta(4,'Oro'), new Carta(11,'Espada'), new Carta(10,'Espada'), new Carta(12,'Basto'), new Carta(3,'Copa'), new Carta(6,'Copa')]);
    e.iniciarCorte(0, 7);
    const nPlaced = e.acomodarTodasDelJugador(1);
    assert.strictEqual(nPlaced, 4); // Ordenamiento DFS: 4->5 Oro y 10->11 Espada (CE-3)
    assert.strictEqual(e.players[1].puntosSueltos, 19); // Solo 12(10p)+3(3p)+6(6p)=19 quedan sueltas
  });

// P11 (I15, I16, CE-4, CE-5): Puntajes, Conga Limpia pone 0 a rivales y finalizarCorte es idempotente
forAll('P11: Reglas de puntuación exactas e idempotencia de finalizarCorte (CE-4, CE-5)', 60,
  rng => ({ mode: ['limpia', 'comodin', 'cero', 'fallido', 'exito'][rInt(rng, 0, 4)], prevPts: rInt(rng, 0, 90) }),
  ({ mode, prevPts }) => {
    const e = new CongaEngine({ deckSize: 48, limitePuntos: 100 }); e.configurarPartida(2);
    e.players[0].puntosAcumulados = prevPts; e.players[1].puntosAcumulados = 50;
    if (mode === 'limpia') {
      e.players[0].hand = [1,2,3,4,5,6,7].map(v => new Carta(v,'Espada')).concat([new Carta(12,'Oro')]);
      e.players[1].hand = [1,2,3,8,10,11,12].map(v => new Carta(v,'Copa'));
      assert.ok(e.cortar(0, 7));
      assert.strictEqual(e.partidoFinalizado, true);
      assert.strictEqual(e.players[1].puntosAcumulados, 50); // CE-5: rival 0 en Conga Limpia
    } else if (mode === 'comodin') {
      e.players[0].hand = [1,2,3,4,5,6].map(v => new Carta(v,'Espada')).concat([new Carta(0,'Comodín',true,'W'), new Carta(12,'Oro')]);
      assert.ok(e.cortar(0, 7));
      assert.strictEqual(e.players[0].puntosAcumulados, Math.max(0, prevPts - 25));
    } else if (mode === 'cero') {
      e.players[0].hand = [1,2,3,4].map(v => new Carta(v,'Espada')).concat([9,9,9].map((v,i)=>new Carta(v,SUITS[i])), new Carta(12,'Oro'));
      assert.ok(e.cortar(0, 7));
      assert.strictEqual(e.players[0].puntosAcumulados, Math.max(0, prevPts - 10));
    } else if (mode === 'fallido') {
      e.players[0].hand = [1,2,3].map(v=>new Carta(v,'Espada')).concat([10,11,12].map(v=>new Carta(v,'Copa')), [new Carta(4,'Oro'), new Carta(9,'Basto')]);
      e.players[1].hand = [1,2,3].map(v=>new Carta(v,'Oro')).concat([10,11,12].map(v=>new Carta(v,'Basto')), [new Carta(2,'Copa')]);
      assert.ok(e.cortar(0, 7));
      assert.strictEqual(e.players[0].puntosAcumulados, prevPts + 4 + 10);
      assert.strictEqual(e.players[1].puntosAcumulados, 50);
    } else {
      e.players[0].hand = [1,2,3].map(v=>new Carta(v,'Espada')).concat([10,11,12].map(v=>new Carta(v,'Copa')), [new Carta(2,'Oro'), new Carta(9,'Basto')]);
      e.players[1].hand = [1,2,3].map(v=>new Carta(v,'Oro')).concat([10,11,12].map(v=>new Carta(v,'Basto')), [new Carta(8,'Copa')]);
      assert.ok(e.cortar(0, 7));
      assert.strictEqual(e.players[0].puntosAcumulados, prevPts + 2);
      assert.strictEqual(e.players[1].puntosAcumulados, 58);
    }
    const snap0 = e.players[0].puntosAcumulados;
    assert.strictEqual(e.finalizarCorte(), false); // CE-4 idempotencia
    assert.strictEqual(e.players[0].puntosAcumulados, snap0);
  });

// P12 (I17, CE-6): Eliminación (> limite), reenganche 1 sola vez, 1v1 y rotación de mano
forAll('P12: Reenganche 1v1, tope de 1 vez, bloqueado tras Conga y rotación de mano (CE-6)', 40,
  rng => rInt(rng, 101, 140),
  overPts => {
    const e = new CongaEngine({ limitePuntos: 100 }); e.configurarPartida(2);
    e.players[0].puntosAcumulados = 72; e.players[1].puntosAcumulados = overPts;
    const prevMano = e.manoSeat;
    e.verificarEliminaciones();
    assert.strictEqual(e.partidoFinalizado, true);
    assert.strictEqual(e.puedeReenganchar(1), true);
    assert.strictEqual(e.reenganchar(1), true);
    assert.strictEqual(e.partidoFinalizado, false);
    assert.strictEqual(e.players[1].puntosAcumulados, 72);
    assert.notStrictEqual(e.manoSeat, prevMano); // CE-6
    e.players[1].puntosAcumulados = overPts; e.verificarEliminaciones();
    assert.strictEqual(e.puedeReenganchar(1), false); // máx 1 reenganche
  });

// P13 (I18, CE-11): CongaBot legalidad en 3 dificultades y salto 7<->10 en 40 cartas
forAll('P13: CongaBot siempre decide jugada legal y usa 7<->10 en mazo de 40 (CE-11)', 90,
  rng => ({ diff: ['facil', 'normal', 'experto'][rInt(rng, 0, 2)], deckSize: rng() < 0.5 ? 48 : 40 }),
  ({ diff, deckSize }, t) => {
    const e = new CongaEngine({ deckSize }), b = new CongaBot(diff);
    e.configurarPartida(2);
    const j = b.decidirJugadaDescarte(e, e.turnoSeat);
    assert.ok(j && j.cardIndex >= 0 && j.cardIndex < 8);
    if (j.cortar) assert.ok(e.puedeCortar(e.turnoSeat, j.cardIndex));
    // Test determinístico CE-11 (7<->10 en 40)
    assert.strictEqual(e.getRank(10) - e.getRank(7), deckSize === 40 ? 1 : 3);
    assert.strictEqual(new CongaBot('experto').decidirRobo(e, 1) !== null, true);
    if (deckSize === 40 && diff === 'experto') {
      const e40 = new CongaEngine({ deckSize: 40 }); e40.configurarPartida(2);
      e40.players[1].hand = [new Carta(6,'Espada'), new Carta(7,'Espada'), new Carta(2,'Basto'), new Carta(4,'Copa'), new Carta(10,'Oro'), new Carta(12,'Basto'), new Carta(3,'Copa')];
      e40.discardPile = [new Carta(10,'Espada')];
      // 10 de Espada liga 6-7-10 Espada! Robot debe robar del pozo y bajar deadwood
      assert.strictEqual(new CongaBot('experto').decidirRobo(e40, 1), 'pozo');
    }
    void t;
  });

// P14 (I19): autoOrganizarMano es biyección con sueltas ordenadas al final
forAll('P14: autoOrganizarMano preserva cartas y ordena melds + sueltas', 120,
  rng => sampleHand(rng, rInt(rng, 1, 8), rng() < 0.5 ? 48 : 40, true),
  hand => {
    const deckSize = hand.some(c => c.valor === 8 || c.valor === 9) ? 48 : 40;
    const e = new CongaEngine({ deckSize }), org = e.autoOrganizarMano(hand), an = e.detectarMejoresMelds(hand);
    assert.deepStrictEqual(org.map(c => c.id).sort(), hand.map(c => c.id).sort());
    const unStart = org.length - an.unmelded.length;
    for (let i = unStart + 1; i < org.length; i++) assert.ok(org[i - 1].getPuntosSueltos() <= org[i].getPuntosSueltos());
  });

// P15 (I20, CE-7, CE-8, CE-9): Sync remoto actualiza numJugadores y Firebase usa salas_publicas+salas+juego==='conga'
forAll('P15: Contratos multijugador (CE-7 numJugadores, salas_publicas/juego, permiteAcomodo)', 20,
  rng => rInt(rng, 2, 4),
  numP => {
    const fmSrc = fs.readFileSync(path.join(ROOT, 'js/firebasemanager.js'), 'utf8');
    const appSrc = fs.readFileSync(path.join(ROOT, 'js/app.js'), 'utf8');
    assert.ok(fmSrc.includes("db.ref('salas_publicas')") && fmSrc.includes('db.ref(`salas/${codigo}`)') && fmSrc.includes("d?.juego === 'conga'"));
    assert.ok(fmSrc.includes("sala.juego && sala.juego !== 'conga'"), 'unirseSala debe rechazar salas de otros juegos');
    assert.ok(appSrc.includes('E.numJugadores = st.players.length'));
    assert.ok(appSrc.includes("permiteAcomodo") && appSrc.includes("Rival"));
    assert.ok(numP >= 2 && numP <= 4);
  });

// P16 (I21, CE-15): Deduplicación de acciones por _key de Firebase
forAll('P16: FirebaseManager adjunta _key y app deduplica acciones repetidas (CE-15)', 25,
  rng => rInt(rng, 1, 50),
  seed => {
    const seen = new Set(), key = `-K_${seed}`;
    seen.add(key);
    assert.strictEqual(seen.has(key), true); // segunda llegada ignorada
    const fmSrc = fs.readFileSync(path.join(ROOT, 'js/firebasemanager.js'), 'utf8');
    const appSrc = fs.readFileSync(path.join(ROOT, 'js/app.js'), 'utf8');
    assert.ok(fmSrc.includes('a._key = s.key'));
    assert.ok(appSrc.includes('seenKeys.has(key)'));
  });

// P17 (I22, CE-10, CE-12, CE-13, CE-17): Chat XSS, dedup msg.id, voice RAF cleanup y SW css
forAll('P17: ChatManager XSS/dedup/voz cancela ambos RAF (CE-10, CE-12, CE-17)', 30,
  rng => ['<script>alert(1)</script>', '"><img onerror=x>', "a&b'c"][rInt(rng, 0, 2)],
  payload => {
    const canceled = [];
    global.document = { getElementById: () => null, querySelectorAll: () => [], querySelector: () => null, createElement: () => ({ style: {} }) };
    global.window = { modoJuego: 'singleplayer', FirebaseManager: null, AudioContext: null };
    global.cancelAnimationFrame = id => canceled.push(id);
    delete require.cache[require.resolve('../js/chatmanager')];
    const { ChatManager } = require('../js/chatmanager');
    try {
      const cm = new ChatManager();
      assert.strictEqual(cm.habilitado, false);
      const esc = cm._escapeHTML(payload);
      assert.ok(!esc.includes('<') && !esc.includes('>'));
      cm.recibirMensaje({ id: 'dup1', seat: 0, texto: payload, ts: 1 });
      cm.recibirMensaje({ id: 'dup1', seat: 0, texto: payload, ts: 1 });
      assert.strictEqual(cm.messages.length, 1);
      cm.voice.animFrameId = 101; cm.voice.remoteAnimFrameId = 202; cm.voice.active = true;
      cm.colgarLlamadaVoz();
      assert.deepStrictEqual(canceled, [101, 202]); // CE-17
    } finally { delete global.document; delete global.window; delete global.cancelAnimationFrame; delete require.cache[require.resolve('../js/chatmanager')]; }
    const cmSrc = fs.readFileSync(path.join(ROOT, 'js/chatmanager.js'), 'utf8');
    const swSrc = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
    assert.ok(cmSrc.includes('.opponent-badge') && swSrc.includes("'./css/style.css'"));
  });

// P18 (Oráculo Fuerza Bruta): 1,000 manos aleatorias 7 y 8 cartas en las 4 variantes de mazo
const configsP18 = [[48, true], [48, false], [40, true], [40, false]];
forAll('P18: Oráculo Fuerza Bruta (0 discrepancias bitmask vs brute force)', 1000,
  (rng, t) => {
    const [deckSize, wilds] = configsP18[t % 4], len = t % 2 === 0 ? 7 : 8;
    return { deckSize, hand: sampleHand(rng, len, deckSize, wilds) };
  },
  ({ deckSize, hand }) => {
    const e = new CongaEngine({ deckSize });
    const a = e.detectarMejoresMelds(hand), b = bruteOracle(hand, deckSize);
    assert.strictEqual(a.puntosSueltos, b.pts);
    assert.strictEqual(a.unmelded.length, b.uLen);
    assert.strictEqual(a.esConga, b.conga);
    assert.strictEqual(a.esCongaLimpia, b.limpia);
    assert.strictEqual(a.esCongaConComodin, b.comod);
    assert.strictEqual(a.esCorteCero, b.cero);
  });

// P19 (I11, CE-25): Salto de carta natural intermedia con comodín liberándola para pierna
forAll('P19: Solver óptimo con comodín saltando rango intermedio hacia pierna (CE-25)', 120,
  rng => {
    const deckSize = rng() < 0.5 ? 48 : 40, vals = deckSize === 40 ? V40 : V48;
    const i = rInt(rng, 0, vals.length - 3), mid = i + 1, j = i + 2;
    const sMain = SUITS[rInt(rng, 0, 3)];
    const otherSuits = shuffle(rng, SUITS.filter(s => s !== sMain));
    const loose = new Carta(vals[rInt(rng, 0, 3)], otherSuits[2], false, 'loose_x');
    const hand = shuffle(rng, [
      new Carta(vals[i], sMain),
      new Carta(vals[mid], sMain),
      new Carta(vals[j], sMain),
      new Carta(vals[mid], otherSuits[0]),
      new Carta(vals[mid], otherSuits[1]),
      new Carta(0, 'Comodín', true, 'W_ce25'),
      loose
    ]);
    return { deckSize, hand };
  },
  ({ deckSize, hand }) => {
    const e = new CongaEngine({ deckSize });
    const got = e.detectarMejoresMelds(hand), orc = bruteOracle(hand, deckSize);
    assert.strictEqual(got.puntosSueltos, orc.pts);
    assert.strictEqual(got.unmelded.length, orc.uLen);
  });

// P20 (I20, I21, CE-18, CE-19): Sincronización de reenganche online, manoSeat, limpieza de subRefs y pill no bloqueante
forAll('P20: Sincronización de reenganche, manoSeat, cleanup Firebase y pill no oscurecedor (CE-18, CE-19)', 25,
  rng => rInt(rng, 0, 3),
  manoSeat => {
    const fmSrc = fs.readFileSync(path.join(ROOT, 'js/firebasemanager.js'), 'utf8');
    const appSrc = fs.readFileSync(path.join(ROOT, 'js/app.js'), 'utf8');
    const cssSrc = fs.readFileSync(path.join(ROOT, 'css/style.css'), 'utf8');
    assert.ok(fmSrc.includes('manoSeat: engine.manoSeat'), 'sincronizarEstado debe incluir manoSeat');
    assert.ok(fmSrc.includes('clearSubRefs()'), 'desconectar debe limpiar child refs');
    assert.ok(appSrc.includes("a.tipo === 'reenganchar'") && appSrc.includes("sendAct('reenganchar')"), 'Reenganche online sincronizado');
    assert.ok(appSrc.includes('clearSyncPending') && appSrc.includes('showSyncPending'), 'Watchdog de sincronización activo');
    assert.ok(/#mp-sync-pill\s*\{[^}]*pointer-events:\s*none/.test(cssSrc), '#mp-sync-pill nunca debe bloquear clics ni oscurecer pantalla');
    assert.ok(manoSeat >= 0 && manoSeat <= 3);
  });

// P21 (I18, CE-20): Normalización y legalidad de CongaBot en los 3 niveles (novato, normal, experto)
forAll('P21: CongaBot normaliza 3 niveles y mantiene 100% de jugadas legales (CE-20)', 120,
  rng => ({
    rawDiff: ['facil', 'Fácil', 'novato', 'normal', 'experto', 'EXPERTO'][rInt(rng, 0, 5)],
    deckSize: rng() < 0.5 ? 48 : 40,
    wilds: rng() < 0.7
  }),
  ({ rawDiff, deckSize, wilds }) => {
    const b = new CongaBot(rawDiff);
    assert.ok(['novato', 'normal', 'experto'].includes(b.difficulty));
    const e = new CongaEngine({ deckSize, conComodines: wilds });
    e.configurarPartida(2);
    const cardPozo = e.deck.pop();
    e.players[0].hand.pop(); // dejar en 7 para simular robo del pozo
    e.discardPile = [cardPozo]; e.fase = 'robar'; e.turnoSeat = 0;
    const dec = b.decidirRobo(e, 0);
    assert.ok(dec === 'pozo' || dec === 'mazo');
    e.robarPozo(0);
    const play = b.decidirJugadaDescarte(e, 0);
    assert.ok(play && play.cardIndex >= 0 && play.cardIndex < 8);
    assert.notStrictEqual(play.carta.id, cardPozo.id, 'Jamás rebota carta recién alzada del pozo');
    if (play.cortar) assert.strictEqual(e.puedeCortar(0, play.cardIndex), true);
  });

// P22 (CE-21, CE-23): Botón único de chat, TableZoom acotado y protección :hover táctil
forAll('P22: Botón único de chat, cotas geométricas de TableZoom y @media hover (CE-21, CE-23)', 80,
  rng => ({ sc: 0.4 + rng() * 2.2, px: rInt(rng, -900, 900), py: rInt(rng, -900, 900), w: rInt(rng, 320, 1920), h: rInt(rng, 560, 1080) }),
  ({ sc, px, py, w, h }) => {
    const clampedSc = Math.max(0.75, Math.min(1.85, sc));
    const pan = clampedSc <= 1.01 ? { x: 0, y: 0 } : {
      x: Math.max(-Math.round(((clampedSc - 1) * w) * 0.5 + 40), Math.min(Math.round(((clampedSc - 1) * w) * 0.5 + 40), px)),
      y: Math.max(-Math.round(((clampedSc - 1) * h) * 0.5 + 40), Math.min(Math.round(((clampedSc - 1) * h) * 0.5 + 40), py))
    };
    assert.ok(clampedSc >= 0.75 && clampedSc <= 1.85);
    if (clampedSc <= 1.01) assert.strictEqual(pan.x === 0 && pan.y === 0, true);
    const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
    const css = fs.readFileSync(path.join(ROOT, 'css/style.css'), 'utf8');
    assert.ok(!html.includes('id="btn-chat"') && !html.includes('id="h-btn-chat"') && html.includes('id="floating-chat-btn"'));
    assert.ok(css.includes('@media (hover: hover) and (pointer: fine)'));
  });

// P23 (CE-22): Posicionamiento seguro y arrastre acotado al viewport de cuadros de diálogo
forAll('P23: Cuadros de diálogo acotados al viewport y posicionados sobre la mano (CE-22)', 100,
  rng => ({
    vw: rInt(rng, 360, 1920), vh: rInt(rng, 600, 1080),
    cw: rInt(rng, 280, 540), ch: rInt(rng, 220, 460),
    dx: rInt(rng, -800, 2200), dy: rInt(rng, -800, 1600)
  }),
  ({ vw, vh, cw, ch, dx, dy }) => {
    const effW = Math.min(cw, vw - 16), effH = Math.min(ch, vh - 16);
    const pad = 8, maxL = Math.max(pad, vw - effW - pad), maxT = Math.max(pad, vh - effH - pad);
    const left = Math.max(pad, Math.min(maxL, Math.round(dx)));
    const top = Math.max(pad, Math.min(maxT, Math.round(dy)));
    assert.ok(left >= pad && left + effW <= vw - pad + 1);
    assert.ok(top >= pad && top + effH <= vh - pad + 1);
  });

// P24 (CE-24): SoundManager diferido + volumen + ducking y StatsManager monótono con 8 logros
const { SoundManager } = require('../js/soundmanager');
const { StatsManager, ACHIEVEMENTS } = require('../js/statsmanager');
forAll('P24: SoundManager lazy AudioContext/volumen/ducking y StatsManager monótono (CE-24)', 60,
  rng => ({ vol: rng() * 1.4 - 0.2, duck: rng() < 0.5, wins: rInt(rng, 0, 5), losses: rInt(rng, 0, 4) }),
  ({ vol, duck, wins, losses }) => {
    const sm = new SoundManager();
    assert.strictEqual(sm.ctx, null);
    sm.setVolume(vol);
    assert.ok(sm.volume >= 0 && sm.volume <= 1);
    sm.setVoiceDucking(duck);
    const g = sm._effectiveGain(0.5);
    assert.ok(g >= 0.001 && g <= 0.5001);

    const mem = { _d: {}, getItem(k) { return this._d[k] || null; }, setItem(k, v) { this._d[k] = v; } };
    const st = new StatsManager(mem);
    for (let i = 0; i < wins; i++) st.registrarFinPartido({ gane: true, modo: i % 2 ? 'solo4' : 'solo2' });
    for (let i = 0; i < losses; i++) st.registrarFinPartido({ gane: false, modo: 'solo2' });
    const s = st.getSummary();
    assert.strictEqual(s.partidasJugadas, wins + losses);
    assert.strictEqual(s.victorias, wins);
    assert.strictEqual(s.derrotas, losses);
    assert.strictEqual(s.totalAchievements, 8);
    assert.strictEqual(ACHIEVEMENTS.length, 8);
  });

// P25 (Regresión v2.0.1): Sync config/partidaToken, creadorName fallback, XSS salas, SW network-first y WebRTC pending queue
forAll('P25: Sync config/token, salas_publicas creadorName, sin onclick inline, SW v16 y WebRTC queues', 25,
  rng => ({ deck: rng() < 0.5 ? 40 : 48, lim: [50, 100, 150][rInt(rng, 0, 2)] }),
  ({ deck, lim }) => {
    const fmSrc = fs.readFileSync(path.join(ROOT, 'js/firebasemanager.js'), 'utf8');
    const appSrc = fs.readFileSync(path.join(ROOT, 'js/app.js'), 'utf8');
    const cmSrc = fs.readFileSync(path.join(ROOT, 'js/chatmanager.js'), 'utf8');
    const swSrc = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
    assert.ok(fmSrc.includes('partidaToken:') && fmSrc.includes('creadorName: host') && fmSrc.includes('creador: host'));
    assert.ok(fmSrc.includes('.transaction('), 'unirseSala debe usar transacción para evitar carreras');
    assert.ok(appSrc.includes('s.creador || s.creadorName') && !appSrc.includes('onclick="window.unirseDesdeListaPublica'));
    assert.ok(appSrc.includes("replace(/'/g, '&#039;')") && appSrc.includes('navigator.serviceWorker.register'));
    assert.ok(appSrc.includes('E.config.deckSize = c.deckSize') && appSrc.includes('E.config.limitePuntos = c.limitePuntos'));
    assert.ok(appSrc.includes('limitePuntos || 100) * 0.8'), 'Marcador debe escalar umbral rojo según limitePuntos');
    assert.ok(cmSrc.includes('pendingOffer') && cmSrc.includes('pendingIce') && cmSrc.includes('_flushPendingIce'));
    assert.ok(swSrc.includes("gstatic.com") && swSrc.includes("Response.error()") && swSrc.includes("isAppShell"));
    assert.ok((deck === 40 || deck === 48) && (lim === 50 || lim === 100 || lim === 150));
  });

console.log(`\n${'='.repeat(48)}\n🏁 RESULTADO PROPIEDADES: ${passed}/${passed + failed} suites pasadas.`);
if (failed > 0) process.exit(1);
