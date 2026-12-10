// test/invariants.test.js — Demostraciones Exhaustivas sobre Dominios Finitos (Conga Uruguaya)
// Verifica el 100% de espacios de estado finitos sin muestreo aleatorio para los teoremas nucleares.

const assert = require('assert');
const { Carta, CongaEngine } = require('../js/engine/CongaEngine');
const { CongaBot } = require('../js/engine/CongaBot');
const { SoundManager } = require('../js/soundmanager');
const { StatsManager, ACHIEVEMENTS } = require('../js/statsmanager');

const SUITS = ['Espada', 'Basto', 'Copa', 'Oro'];
const V40 = [1, 2, 3, 4, 5, 6, 7, 10, 11, 12];
const V48 = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];

let totalProofs = 0, passedProofs = 0, totalStates = 0;

function prove(id, title, fn) {
  totalProofs++;
  try {
    const states = fn() || 1;
    totalStates += states;
    passedProofs++;
    console.log(`  ✅ [${id}] ${title} (${states.toLocaleString('en-US')} estados verificados)`);
  } catch (err) {
    console.error(`  ❌ [${id}] ${title}`);
    console.error(err);
  }
}

function exactOracle(cards, deckSize) {
  const n = cards.length, maxR = deckSize === 40 ? 10 : 12;
  const rMap = deckSize === 40 ? { 1:1, 2:2, 3:3, 4:4, 5:5, 6:6, 7:7, 10:8, 11:9, 12:10 } : null;
  const isEsc = sub => {
    if (sub.length < 3) return false;
    let w = 0, suit = null; const rs = [];
    for (const c of sub) {
      if (c.esComodin) { w++; continue; }
      if (suit === null) suit = c.palo; else if (c.palo !== suit) return false;
      const r = rMap ? rMap[c.valor] : c.valor;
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
  };
  const isPie = sub => {
    if (sub.length < 3 || sub.length > 4) return false;
    const w = sub.filter(c => c.esComodin).length, nat = sub.filter(c => !c.esComodin);
    if (!nat.length || w > 1) return false;
    return nat.every(c => c.valor === nat[0].valor) && new Set(nat.map(c => c.palo)).size === nat.length;
  };
  if (!n) return { pts: 0, uLen: 0, conga: false, limpia: false };
  if (n === 7 && isEsc(cards)) {
    const w = cards.some(c => c.esComodin);
    return { pts: 0, uLen: 0, conga: true, limpia: !w };
  }
  const melds = [], tot = cards.reduce((s, c) => s + c.getPuntosSueltos(), 0);
  for (let mask = 1; mask < (1 << n); mask++) {
    let bits = 0; for (let i = 0; i < n; i++) if (mask & (1 << i)) bits++;
    if (bits < 3 || bits > 7) continue;
    const sub = []; for (let i = 0; i < n; i++) if (mask & (1 << i)) sub.push(cards[i]);
    if (isEsc(sub) || isPie(sub)) {
      melds.push({ mask, bits, pts: sub.reduce((s, c) => s + c.getPuntosSueltos(), 0) });
    }
  }
  let bestP = tot, bestU = n;
  const upd = (p, b) => { const uP = tot - p, uL = n - b; if (uP < bestP || (uP === bestP && uL < bestU)) { bestP = uP; bestU = uL; } };
  for (let i = 0; i < melds.length; i++) {
    upd(melds[i].pts, melds[i].bits);
    for (let j = i + 1; j < melds.length; j++) if (!(melds[i].mask & melds[j].mask)) upd(melds[i].pts + melds[j].pts, melds[i].bits + melds[j].bits);
  }
  return { pts: bestP, uLen: bestU, conga: false, limpia: false };
}

function permutations(arr) {
  if (arr.length <= 1) return [arr.slice()];
  const out = [];
  for (let i = 0; i < arr.length; i++) {
    const rest = arr.slice(0, i).concat(arr.slice(i + 1));
    for (const p of permutations(rest)) out.push([arr[i], ...p]);
  }
  return out;
}

console.log('\n======================================================================');
console.log('📐 DEMOSTRACIONES FORMALES SOBRE DOMINIOS FINITOS — CONGA URUGUAYA');
console.log('======================================================================\n');

// INV-FD-1: Prueba exhaustiva de 2^12 * 3 + 2^10 * 3 = 15,360 máscaras de palo + comodines
prove('INV-FD-1', 'esEscaleraValida + ordenarMeld sobre el 100% de subconjuntos de palo (40 y 48 cartas)', () => {
  let count = 0;
  for (const [deckSize, vals] of [[48, V48], [40, V40]]) {
    const eng = new CongaEngine({ deckSize });
    const maxR = vals.length;
    const totalMasks = 1 << maxR;
    for (let mask = 0; mask < totalMasks; mask++) {
      for (let w = 0; w <= 2; w++) {
        count++;
        const cards = [];
        let minR = 99, maxRank = -1, natCount = 0;
        for (let b = 0; b < maxR; b++) {
          if (mask & (1 << b)) {
            cards.push(new Carta(vals[b], 'Espada', false, `E_${vals[b]}`));
            if (b + 1 < minR) minR = b + 1;
            if (b + 1 > maxRank) maxRank = b + 1;
            natCount++;
          }
        }
        for (let k = 0; k < w; k++) cards.push(new Carta(0, 'Comodín', true, `W_${k}`));
        // Teorema cerrado de intervalo: válida ssi |C|>=3, nat>=1, y maxRank - minR + 1 <= natCount + w <= maxR
        const span = natCount > 0 ? (maxRank - minR + 1) : 0;
        const expected = (natCount + w >= 3) && (natCount >= 1) && (span <= natCount + w) && (natCount + w <= maxR);
        const actual = eng.esEscaleraValida(cards);
        assert.strictEqual(actual, expected, `Discrepancia escalera mask=${mask} w=${w} deck=${deckSize}`);

        if (actual && cards.length <= 7) {
          const ord = eng.ordenarMeld(cards.slice().reverse());
          assert.strictEqual(ord.length, cards.length);
          let prev = 0;
          for (const c of ord) {
            const r = c.esComodin ? prev + 1 : eng.getRank(c.valor);
            assert.ok(r > prev && r <= maxR, `ordenarMeld fuera de rango [1..${maxR}]: r=${r}, prev=${prev}`);
            prev = r;
          }
        }
      }
    }
  }
  return count;
});

// INV-FD-2: Prueba exhaustiva de esPiernaValida sobre todas las máscaras de palos, valores y duplicados
prove('INV-FD-2', 'esPiernaValida sobre el 100% de máscaras de 4 palos x 12 valores x 0..2 comodines + colisiones', () => {
  const eng = new CongaEngine({ deckSize: 48 });
  let count = 0;
  for (const v of V48) {
    for (let sMask = 0; sMask < 16; sMask++) {
      for (let w = 0; w <= 2; w++) {
        count++;
        const cards = [];
        let nat = 0;
        for (let s = 0; s < 4; s++) if (sMask & (1 << s)) { cards.push(new Carta(v, SUITS[s])); nat++; }
        for (let k = 0; k < w; k++) cards.push(new Carta(0, 'Comodín', true, `W_${k}`));
        const len = nat + w;
        const expected = len >= 3 && len <= 4 && nat >= 1 && w <= 1;
        assert.strictEqual(eng.esPiernaValida(cards), expected);
      }
    }
    // Colisión de palo duplicado o valor distinto siempre debe ser false
    count += 2;
    assert.strictEqual(eng.esPiernaValida([new Carta(v, 'Oro', false, 'a'), new Carta(v, 'Oro', false, 'b'), new Carta(v, 'Copa')]), false);
    const v2 = v === 12 ? 1 : v + 1;
    assert.strictEqual(eng.esPiernaValida([new Carta(v, 'Oro'), new Carta(v, 'Copa'), new Carta(v2, 'Espada')]), false);
  }
  return count;
});

// INV-FD-3: Prueba exhaustiva de CE-25 (intersección escalera con comodín + pierna intermedia)
prove('INV-FD-3', 'Optimalidad exacta CE-25: salto de rango con comodín liberando carta intermedia a pierna (40 y 48)', () => {
  let count = 0;
  for (const [deckSize, vals] of [[48, V48], [40, V40]]) {
    const eng = new CongaEngine({ deckSize });
    // Probar TODAS las ventanas posibles (i, mid, j) con gap <= 2 comodines donde mid forma pierna con otros 2 palos
    for (let i = 0; i < vals.length; i++) {
      for (let mid = i + 1; mid < vals.length; mid++) {
        for (let j = mid + 1; j < vals.length && (j - i - 1) <= 2; j++) {
          for (let w = 1; w <= 2; w++) {
            count++;
            const hand = [
              new Carta(vals[i], 'Oro'),
              new Carta(vals[mid], 'Oro'),
              new Carta(vals[j], 'Oro'),
              new Carta(vals[mid], 'Copa'),
              new Carta(vals[mid], 'Basto'),
              new Carta(0, 'Comodín', true, 'W_1'),
              w === 2 ? new Carta(0, 'Comodín', true, 'W_2') : new Carta(2, 'Espada')
            ];
            const got = eng.detectarMejoresMelds(hand);
            const orc = exactOracle(hand, deckSize);
            assert.strictEqual(got.puntosSueltos, orc.pts, `CE-25 falló en deck=${deckSize} [${vals[i]},${vals[mid]},${vals[j]}] w=${w}: ${got.puntosSueltos} !== ${orc.pts}`);
            assert.strictEqual(got.unmelded.length, orc.uLen);
          }
        }
      }
    }
  }
  return count;
});

// INV-FD-4: Prueba exhaustiva de todas las permutaciones k! en acomodarTodasDelJugador (CE-2, CE-3)
prove('INV-FD-4', 'acomodarTodasDelJugador es invariante ante las 5! = 120 permutaciones de mano y respeta CE-2', () => {
  const rivalCards = [
    new Carta(5, 'Oro', false, 'r_5o'),
    new Carta(4, 'Oro', false, 'r_4o'),
    new Carta(11, 'Espada', false, 'r_11e'),
    new Carta(10, 'Espada', false, 'r_10e'),
    new Carta(12, 'Basto', false, 'r_12b')
  ];
  const perms = permutations(rivalCards);
  assert.strictEqual(perms.length, 120);
  for (const perm of perms) {
    const e = new CongaEngine({ deckSize: 48 });
    e.configurarPartida(2);
    e.players[0].hand = [
      new Carta(1, 'Oro'), new Carta(2, 'Oro'), new Carta(3, 'Oro'),
      new Carta(7, 'Espada'), new Carta(8, 'Espada'), new Carta(9, 'Espada'),
      new Carta(2, 'Copa'), new Carta(12, 'Copa')
    ];
    // Además agregamos un trío propio del rival (CE-2: nunca debe desarmarse)
    e.players[1].hand = [...perm, new Carta(6, 'Oro', false, 'meld_6o'), new Carta(6, 'Copa', false, 'meld_6c'), new Carta(6, 'Basto', false, 'meld_6b')];
    e.iniciarCorte(0, 7);
    const placed = e.acomodarTodasDelJugador(1);
    assert.strictEqual(placed, 4, 'Debe acomodar exactamente 4->5 Oro y 10->11 Espada sin robar el 6 Oro ligado');
    assert.strictEqual(e.players[1].puntosSueltos, 10, 'Solo el 12 de Basto (10 pts) debe quedar suelto');
  }
  return perms.length;
});

// INV-FD-5: Máquina de estados completa de puntuación, eliminación, idempotencia y reenganche
prove('INV-FD-5', 'Aritmética de cierre, no-negatividad, castigo +10, idempotencia y reenganche en 2..4 jugadores', () => {
  let count = 0;
  const baseScores = [0, 10, 24, 25, 88, 95, 100];
  const modes = ['limpia', 'comodin', 'cero', 'exito', 'empate', 'superado', 'agotado'];
  for (const numP of [2, 3, 4]) {
    for (const prev of baseScores) {
      for (const m of modes) {
        count++;
        const e = new CongaEngine({ deckSize: 48, limitePuntos: 100, permitirReenganche: true });
        e.configurarPartida(numP);
        e.players.forEach((p, idx) => { p.puntosAcumulados = idx === 0 ? prev : 96; });
        if (m === 'agotado') {
          e.deck = []; e.discardPile = [new Carta(3, 'Copa')]; e.fase = 'robar'; e.turnoSeat = 0;
          assert.strictEqual(e.robarMazo(0), null);
          assert.strictEqual(e.fase, 'fin_ronda');
          assert.strictEqual(e.resultadoRonda.mazoAgotado, true);
        } else if (m === 'limpia') {
          e.players[0].hand = [1,2,3,4,5,6,7].map(v => new Carta(v, 'Oro')).concat([new Carta(12, 'Basto')]);
          assert.ok(e.cortar(0, 7));
          assert.strictEqual(e.partidoFinalizado, true);
          assert.strictEqual(e.ganadorPartido, 0);
          for (let s = 1; s < numP; s++) {
            assert.strictEqual(e.players[s].puntosAcumulados, 96);
            assert.strictEqual(e.puedeReenganchar(s), false);
          }
        } else if (m === 'comodin') {
          e.players[0].hand = [1,2,3,4,5,6].map(v => new Carta(v, 'Oro')).concat([new Carta(0, 'Comodín', true, 'W'), new Carta(12, 'Basto')]);
          assert.ok(e.cortar(0, 7));
          assert.strictEqual(e.players[0].puntosAcumulados, Math.max(0, prev - 25));
        } else if (m === 'cero') {
          e.players[0].hand = [1,2,3,4].map(v => new Carta(v, 'Oro')).concat([9,9,9].map((v, i) => new Carta(v, SUITS[i])), new Carta(12, 'Basto'));
          assert.ok(e.cortar(0, 7));
          assert.strictEqual(e.players[0].puntosAcumulados, Math.max(0, prev - 10));
        } else {
          const rLoose = m === 'exito' ? 8 : (m === 'empate' ? 4 : 2);
          e.players[0].hand = [1,2,3].map(v => new Carta(v, 'Espada')).concat([10,11,12].map(v => new Carta(v, 'Copa')), [new Carta(4, 'Oro'), new Carta(9, 'Basto')]);
          for (let s = 1; s < numP; s++) {
            e.players[s].hand = [1,2,3].map(v => new Carta(v, 'Oro')).concat([10,11,12].map(v => new Carta(v, 'Basto')), [new Carta(rLoose, 'Copa')]);
          }
          assert.ok(e.cortar(0, 7));
          if (m === 'exito') {
            assert.strictEqual(e.players[0].puntosAcumulados, prev + 4);
            assert.strictEqual(e.players[1].puntosAcumulados, 96 + 8);
            assert.strictEqual(e.players[1].eliminado, true);
            if (e.players.some(p => !p.eliminado)) {
              assert.strictEqual(e.puedeReenganchar(1), true);
              assert.strictEqual(e.reenganchar(1), true);
              assert.strictEqual(e.puedeReenganchar(1), false);
            }
          } else {
            assert.strictEqual(e.players[0].puntosAcumulados, prev + 4 + 10);
            assert.strictEqual(e.players[1].puntosAcumulados, 96);
          }
        }
        e.players.forEach(p => assert.ok(p.puntosAcumulados >= 0));
        const beforeSnap = e.players.map(p => p.puntosAcumulados);
        assert.strictEqual(e.finalizarCorte(), false);
        assert.deepStrictEqual(e.players.map(p => p.puntosAcumulados), beforeSnap);
      }
    }
  }
  return count;
});

// INV-FD-6: Invariantes de CongaBot (3 niveles), SoundManager (Lazy AudioContext) y StatsManager (8 logros)
prove('INV-FD-6', 'CongaBot normaliza 3 dificultades, SoundManager difiere AudioContext y StatsManager desbloquea 8 logros', () => {
  let count = 0;
  for (const [raw, norm] of [['Facil', 'novato'], ['novato', 'novato'], ['normal', 'normal'], ['EXPERTO', 'experto']]) {
    const b = new CongaBot(raw);
    assert.strictEqual(b.difficulty, norm);
    count++;
  }
  const sm = new SoundManager();
  assert.strictEqual(sm.ctx, null, 'SoundManager NO debe crear AudioContext antes de gesto de usuario (CE-24)');
  sm.setVolume(0.5);
  assert.strictEqual(sm.volume, 0.5);
  sm.setVoiceDucking(true);
  assert.ok(sm._effectiveGain(1) < 0.2, 'Voice ducking debe atenuar ganancia durante llamada WebRTC');
  count += 3;

  const mem = { _d: {}, getItem(k) { return this._d[k] || null; }, setItem(k, v) { this._d[k] = v; } };
  const st = new StatsManager(mem);
  assert.strictEqual(ACHIEVEMENTS.length, 8);
  st.registrarRonda({ miSeat: 0, cortadorSeat: 0, esCorteCero: true });
  st.registrarRonda({ miSeat: 0, cortadorSeat: 0, esCongaConComodin: true });
  st.registrarRonda({ miSeat: 0, cortadorSeat: 1, ganeAlCortador: true, cartasColocadasMias: 2 });
  st.registrarReenganche();
  st.registrarFinPartido({ gane: true, modo: 'solo4', habiaReenganchado: true, fueCongaLimpia: true });
  st.registrarFinPartido({ gane: true, modo: 'online' });
  const sum = st.getSummary();
  assert.strictEqual(sum.unlockedCount, 8, 'Los 8 logros deben poder desbloquearse y persistirse');
  const st2 = new StatsManager(mem);
  assert.strictEqual(st2.getSummary().unlockedCount, 8, 'StatsManager debe hidratar desde storage');
  count += 8;
  return count;
});

console.log('\n======================================================================');
console.log(`🏁 DEMOSTRACIONES COMPLETADAS: ${passedProofs}/${totalProofs} teoremas (${totalStates.toLocaleString('en-US')} estados exactos).`);
console.log('======================================================================\n');

if (passedProofs !== totalProofs) process.exit(1);
