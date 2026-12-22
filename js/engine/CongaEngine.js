// js/engine/CongaEngine.js - Motor Conga Uruguaya (Solver Bitmask + Zero-Alloc)
const SUITS = ['Espada', 'Basto', 'Copa', 'Oro'];
const SUIT_MAP = { Espada: 0, Basto: 1, Copa: 2, Oro: 3 };
const VALS_40 = [1, 2, 3, 4, 5, 6, 7, 10, 11, 12];
const VALS_48 = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
const RANK40 = new Int8Array(13);
VALS_40.forEach((v, i) => { RANK40[v] = i + 1; });

const CNAMES = { 1: 'As', 2: 'Dos', 3: 'Tres', 4: 'Cuatro', 5: 'Cinco', 6: 'Seis', 7: 'Siete', 8: 'Ocho', 9: 'Nueve', 10: 'Sota', 11: 'Caballo', 12: 'Rey' };
const SPLURAL = { Espada: 'Espadas', Basto: 'Bastos', Copa: 'Copas', Oro: 'Oros' };

let CAP = 16, MCAP = 512;
let cRank = new Int8Array(CAP), cPts = new Int8Array(CAP), cSuit = new Int8Array(CAP);
let suitIdx = [new Int8Array(CAP), new Int8Array(CAP), new Int8Array(CAP), new Int8Array(CAP)];
let suitLen = new Int8Array(4), valIdx = new Int8Array(13 * CAP), valLen = new Int8Array(13), wildIdx = new Int8Array(CAP);
let mMask = new Int32Array(MCAP), mPts = new Int32Array(MCAP), mCnt = new Int8Array(MCAP), mType = new Int8Array(MCAP);
const uBits = new Int32Array(4), ordN = new Array(16), ordR = new Int8Array(16), ordW = new Array(8);
const extRes = { mCount: 0, totalPts: 0, wCount: 0 }, solRes = { pts: 0, m1: 0, m2: 0, conga: false, limpia: false };
const mkRes = (melds, unmelded, pts, cg = false, cl = false, cc = false, c0 = false) => ({ melds, unmelded, puntosSueltos: pts, esConga: cg, esCongaLimpia: cl, esCongaConComodin: cc, esCorteCero: c0 });

function ensureCap(n) {
  if (n <= CAP) return;
  while (CAP < n) CAP *= 2;
  cRank = new Int8Array(CAP); cPts = new Int8Array(CAP); cSuit = new Int8Array(CAP); wildIdx = new Int8Array(CAP);
  suitIdx = [new Int8Array(CAP), new Int8Array(CAP), new Int8Array(CAP), new Int8Array(CAP)];
  valIdx = new Int8Array(13 * CAP);
}

function pushM(n, mask, pts, cnt, type) {
  if (n >= MCAP) {
    MCAP *= 2;
    const grow = (A, p) => { const a = new A(MCAP); a.set(p); return a; };
    mMask = grow(Int32Array, mMask); mPts = grow(Int32Array, mPts);
    mCnt = grow(Int8Array, mCnt); mType = grow(Int8Array, mType);
  }
  mMask[n] = mask; mPts[n] = pts; mCnt[n] = cnt; mType[n] = type;
  return n + 1;
}

class Carta {
  constructor(valor, palo, esComodin = false, id = null) {
    this.valor = valor; this.palo = palo; this.esComodin = esComodin;
    this.id = id || (esComodin ? `Comodin_${valor || 1}_${Math.random().toString(36).slice(2, 6)}` : `${palo}_${valor}`);
    this._s = esComodin ? -1 : (SUIT_MAP[palo] ?? -1);
    this._p = esComodin ? 25 : (valor >= 10 ? 10 : valor);
    this._r40 = esComodin ? 0 : (valor >= 0 && valor <= 12 ? RANK40[valor] : 0);
  }
  getPuntosSueltos() { return this.esComodin ? 25 : (this.valor >= 10 ? 10 : this.valor); }
  getNombreCriollo() { return this.esComodin ? 'Comodín' : `${CNAMES[this.valor] || this.valor} de ${this.palo}`; }
  getAssetUrl() {
    if (this.esComodin) return 'assets/cards_tatu/Comodin.png';
    const v = CNAMES[this.valor], p = SPLURAL[this.palo];
    return (v && p) ? `assets/cards_tatu/${v}_de_${p}.png` : 'assets/cards_tatu/carta_reverso.png';
  }
}

class Jugador {
  constructor(seat, name, isBot = false) {
    Object.assign(this, { seat, name, isBot, hand: [], puntosAcumulados: 0, eliminado: false, reenganches: 0, melds: [], unmelded: [], puntosSueltos: 0 });
  }
}

class CongaEngine {
  constructor(config = {}) {
    this.config = {
      limitePuntos: config.limitePuntos || 100, deckSize: config.deckSize || 48,
      conComodines: config.conComodines !== false, limiteCorte: config.limiteCorte || 5,
      permitirReenganche: config.permitirReenganche !== false, nombreJugador: config.nombreJugador || 'TÚ',
      mostrarPuntosCartas: config.mostrarPuntosCartas === true, ...config
    };
    Object.assign(this, {
      numJugadores: 2, players: [], deck: [], discardPile: [], turnoSeat: 0, manoSeat: 0, fase: 'robar',
      cartaRobada: null, origenRobo: null, rondaActual: 0, partidoIniciado: false, partidoFinalizado: false,
      ganadorPartido: null, ultimoCortador: null, resultadoRonda: null, corteInfo: null,
      cartasAcomodadas: [], historialRondas: [], partidaToken: 1
    });
  }

  getRank(v) { return this.config.deckSize !== 40 ? v : (v >= 0 && v <= 12 ? RANK40[v] : 0); }

  _siguienteActivo(d) {
    let s = (d + 1) % this.numJugadores;
    for (let i = 0; i < this.numJugadores && this.players[s]?.eliminado; i++) s = (s + 1) % this.numJugadores;
    return s;
  }

  _rotarMano() { this.manoSeat = this._siguienteActivo(this.manoSeat); }

  configurarPartida(numJugadores = 2, overrides = {}) {
    this.numJugadores = Math.max(2, Math.min(4, numJugadores));
    this.config = { ...this.config, ...overrides };
    this.players = []; this.partidaToken++;
    for (let i = 0; i < this.numJugadores; i++) {
      this.players.push(new Jugador(i, i ? `Bot ${i === 1 ? 'Tatú' : (i === 2 ? 'Gaucho' : 'Pampero')}` : this.config.nombreJugador, i !== 0));
    }
    Object.assign(this, { partidoIniciado: true, partidoFinalizado: false, ganadorPartido: null, rondaActual: 0, manoSeat: 0, historialRondas: [] });
    this.iniciarRonda();
  }

  crearMazo() {
    const m = [], vals = this.config.deckSize === 40 ? VALS_40 : VALS_48;
    for (const p of SUITS) for (const v of vals) m.push(new Carta(v, p, false));
    if (this.config.conComodines) m.push(new Carta(0, 'Comodín', true, 'Comodin_1'), new Carta(0, 'Comodín', true, 'Comodin_2'));
    return m;
  }

  mezclarMazo(m) {
    for (let i = m.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [m[i], m[j]] = [m[j], m[i]]; }
    return m;
  }

  iniciarRonda() {
    this.rondaActual++; this.deck = this.mezclarMazo(this.crearMazo());
    Object.assign(this, { discardPile: [], cartaRobada: null, origenRobo: null, ultimoCortador: null, resultadoRonda: null, corteInfo: null, cartasAcomodadas: [] });
    for (const p of this.players) Object.assign(p, { hand: [], melds: [], unmelded: [], puntosSueltos: 0 });
    const mano = this.players[this.manoSeat]?.eliminado ? this._siguienteActivo(this.manoSeat) : this.manoSeat;
    this.manoSeat = mano;
    this.turnoSeat = mano;
    for (let r = 0; r < 7; r++) for (let s = 0; s < this.numJugadores; s++) {
      if (!this.players[s].eliminado && this.deck.length) this.players[s].hand.push(this.deck.pop());
    }
    if (this.players[mano] && !this.players[mano].eliminado && this.deck.length) this.players[mano].hand.push(this.deck.pop());
    this.fase = 'descartar';
    this.actualizarMeldsTodos();
  }

  actualizarMeldsJugador(seat) {
    const p = this.players[seat]; if (!p || p.eliminado) return;
    const a = this.detectarMejoresMelds(p.hand);
    p.melds = a.melds; p.unmelded = a.unmelded; p.puntosSueltos = a.puntosSueltos;
  }
  actualizarMeldsTodos() { for (let s = 0; s < this.players.length; s++) this.actualizarMeldsJugador(s); }

  reciclarMazoSiEsNecesario() {
    if (this.deck.length) return true;
    if (this.discardPile.length <= 1) return false;
    const top = this.discardPile.pop();
    this.deck = this.mezclarMazo(this.discardPile); this.discardPile = [top];
    return true;
  }

  robarMazo(seat) {
    if (this.fase !== 'robar' || this.turnoSeat !== seat) return null;
    this.reciclarMazoSiEsNecesario();
    if (!this.deck.length) { this.terminarRondaPorMazoAgotado(); return null; }
    const c = this.deck.pop();
    this.players[seat].hand.push(c);
    this.cartaRobada = c; this.origenRobo = 'mazo'; this.fase = 'descartar';
    this.actualizarMeldsJugador(seat);
    return c;
  }

  robarPozo(seat) {
    if (this.fase !== 'robar' || this.turnoSeat !== seat || !this.discardPile.length) return null;
    const c = this.discardPile.pop();
    if (c?.id) this.discardPile = this.discardPile.filter(x => x && x.id !== c.id);
    this.players[seat].hand.push(c);
    this.cartaRobada = c; this.origenRobo = 'pozo'; this.fase = 'descartar';
    this.actualizarMeldsJugador(seat);
    return c;
  }

  descartarCarta(seat, idx) {
    if (this.fase !== 'descartar' || this.turnoSeat !== seat) return null;
    const p = this.players[seat];
    if (!p || idx < 0 || idx >= p.hand.length) return null;
    if (this.origenRobo === 'pozo' && this.cartaRobada && p.hand[idx].id === this.cartaRobada.id) return null;
    const [c] = p.hand.splice(idx, 1);
    this.discardPile.push(c); this.cartaRobada = this.origenRobo = null;
    this.actualizarMeldsJugador(seat); this.avanzarTurno();
    return c;
  }

  avanzarTurno() { this.fase = 'robar'; this.turnoSeat = this._siguienteActivo(this.turnoSeat); }

  ordenarMeld(meld) {
    const len = meld?.length || 0; if (!len) return meld;
    let wL = 0, nL = 0, same = true, fv = -1;
    const es40 = this.config.deckSize === 40;
    for (let i = 0; i < len; i++) {
      const c = meld[i];
      if (c.esComodin) ordW[wL++] = c;
      else {
        if (fv === -1) fv = c.valor; else if (c.valor !== fv) same = false;
        ordN[nL] = c; ordR[nL++] = es40 ? (c._r40 ?? (RANK40[c.valor] || c.valor)) : c.valor;
      }
    }
    if (nL > 1 && same) { const out = new Array(nL + wL); for (let i = 0; i < nL; i++) out[i] = ordN[i]; for (let i = 0; i < wL; i++) out[nL + i] = ordW[i]; return out; }
    for (let i = 1; i < nL; i++) {
      const kc = ordN[i], kr = ordR[i]; let j = i - 1;
      while (j >= 0 && ordR[j] > kr) { ordN[j + 1] = ordN[j]; ordR[j + 1] = ordR[j]; j--; }
      ordN[j + 1] = kc; ordR[j + 1] = kr;
    }
    if (!wL) { const out = new Array(nL); for (let i = 0; i < nL; i++) out[i] = ordN[i]; return out; }

    // Huecos internos -> excedentes arriba <= maxR -> resto al inicio (Fix CE-1)
    const maxR = es40 ? 10 : 12;
    let gSum = 0; for (let i = 1; i < nL; i++) gSum += Math.max(0, ordR[i] - ordR[i - 1] - 1);
    const rem = Math.max(0, wL - Math.min(wL, gSum)), upW = Math.min(rem, nL > 0 ? Math.max(0, maxR - ordR[nL - 1]) : 0), loW = rem - upW;
    const out = new Array(len); let k = 0, wi = 0;
    for (let i = 0; i < loW; i++) out[k++] = ordW[wL - 1 - i];
    out[k++] = ordN[0];
    for (let i = 1; i < nL; i++) {
      const g = ordR[i] - ordR[i - 1] - 1;
      for (let h = 0; h < g && wi < wL; h++) out[k++] = ordW[wi++];
      out[k++] = ordN[i];
    }
    for (let i = 0; i < upW; i++) out[k++] = ordW[wi++];
    return out;
  }

  esEscaleraValida(cartas) {
    if (!cartas || cartas.length < 3) return false;
    const es40 = this.config.deckSize === 40, maxR = es40 ? 10 : 12, ranks = [];
    let w = 0, suit = null;
    for (const c of cartas) {
      if (c.esComodin) { w++; continue; }
      if (suit === null) suit = c.palo; else if (c.palo !== suit) return false;
      if (es40 && c.valor !== 0 && !RANK40[c.valor]) return false; // CE-16
      const r = es40 ? (c._r40 || RANK40[c.valor]) : c.valor;
      if (r < 1 || r > maxR) return false;
      ranks.push(r);
    }
    if (!ranks.length) return false;
    ranks.sort((a, b) => a - b);
    for (let i = 0; i < ranks.length - 1; i++) {
      const d = ranks[i + 1] - ranks[i];
      if (d < 1 || d - 1 > w) return false;
      w -= d - 1;
    }
    return w <= (ranks[0] - 1) + (maxR - ranks[ranks.length - 1]);
  }

  esPiernaValida(cartas) {
    if (!cartas || cartas.length < 3 || cartas.length > 4) return false;
    let w = 0, n = 0, v = -1, seen = 0;
    for (const c of cartas) {
      if (c.esComodin) { if (++w > 1) return false; continue; }
      if (v === -1) v = c.valor; else if (c.valor !== v) return false;
      const sb = 1 << (c._s ?? SUIT_MAP[c.palo] ?? -1);
      if (sb <= 0 || (seen & sb)) return false;
      seen |= sb; n++;
    }
    return n > 0;
  }

  _extractMelds(cards) {
    const n = cards.length, es40 = this.config.deckSize === 40;
    ensureCap(n); suitLen[0] = suitLen[1] = suitLen[2] = suitLen[3] = 0;
    let wCnt = 0, totPts = 0, usedV = 0;
    for (let i = 0; i < n; i++) {
      const c = cards[i];
      if (c.esComodin) { cPts[i] = 25; totPts += 25; wildIdx[wCnt++] = i; continue; }
      const p = c._p ?? (c.valor >= 10 ? 10 : c.valor);
      const s = c._s ?? SUIT_MAP[c.palo] ?? -1;
      const r = es40 ? (c._r40 ?? RANK40[c.valor]) : c.valor;
      cPts[i] = p; totPts += p; cRank[i] = r; cSuit[i] = s;
      if (s >= 0 && r > 0) suitIdx[s][suitLen[s]++] = i;
      const v = c.valor;
      if (v >= 1 && v <= 12) { if (!(usedV & (1 << v))) { usedV |= 1 << v; valLen[v] = 0; } valIdx[v * CAP + valLen[v]++] = i; }
    }

    const maxR = es40 ? 10 : 12, minNat = wCnt > 0 ? 2 : 3;
    let mc = 0, vm = usedV;

    // 1. Piernas (3..4 cartas, máx 1 comodín)
    while (vm) {
      const lsb = vm & -vm, v = 31 - Math.clz32(lsb); vm ^= lsb;
      const cnt = valLen[v]; if (cnt < minNat) continue;
      const base = v * CAP; let seen = 0, u = 0, all = 0;
      for (let k = 0; k < cnt; k++) {
        const idx = valIdx[base + k], sb = 1 << cSuit[idx];
        if (seen & sb) continue;
        seen |= sb; uBits[u] = 1 << idx; all |= uBits[u++];
      }
      if (u < minNat) continue;
      const pv = v >= 10 ? 10 : v;
      if (u >= 3) {
        if (u === 4) mc = pushM(mc, all, 4 * pv, 4, 2);
        const trios = u === 3 ? 1 : 4;
        for (let k = 0; k < trios; k++) {
          const m3 = u === 3 ? all : (all ^ uBits[k]);
          mc = pushM(mc, m3, 3 * pv, 3, 2);
          for (let w = 0; w < wCnt; w++) mc = pushM(mc, m3 | (1 << wildIdx[w]), 3 * pv + 25, 4, 2);
        }
      }
      if (wCnt > 0 && u >= 2) {
        for (let a = 0; a < u; a++) for (let b = a + 1; b < u; b++) {
          const m2 = uBits[a] | uBits[b];
          for (let w = 0; w < wCnt; w++) mc = pushM(mc, m2 | (1 << wildIdx[w]), 2 * pv + 25, 3, 2);
        }
      }
    }

    // 2. Escaleras (runs 3..7, incluyendo salto de carta intermedia cubierta por comodín: Fix CE-25)
    const w0 = wCnt > 0 ? (1 << wildIdx[0]) : 0, w1 = wCnt > 1 ? (1 << wildIdx[1]) : 0;
    const emitRun = (minR, r, mask, pts, nat, gaps) => {
      const outSp = (minR - 1) + (maxR - r), maxW = Math.min(wCnt, 2, 7 - nat);
      for (let w = gaps; w <= maxW; w++) {
        if (nat + w < 3 || (w - gaps) > outSp) continue;
        if (!w) mc = pushM(mc, mask, pts, nat, 1);
        else if (w === 1) { mc = pushM(mc, mask | w0, pts + 25, nat + 1, 1); for (let wi = 1; wi < wCnt; wi++) mc = pushM(mc, mask | (1 << wildIdx[wi]), pts + 25, nat + 1, 1); }
        else if (wCnt === 2) mc = pushM(mc, mask | w0 | w1, pts + 50, nat + 2, 1);
        else for (let a = 0; a < wCnt; a++) for (let b = a + 1; b < wCnt; b++) mc = pushM(mc, mask | (1 << wildIdx[a]) | (1 << wildIdx[b]), pts + 50, nat + 2, 1);
      }
    };
    const dfsRun = (arr, len, lastPos, minR, prevR, mask, pts, nat, gaps) => {
      for (let en = lastPos + 1; en < len; en++) {
        const idx = arr[en], r = cRank[idx]; if (r === prevR) continue;
        const ng = gaps + (r - prevR - 1); if (ng > wCnt) break;
        const nm = mask | (1 << idx), np = pts + cPts[idx], nn = nat + 1;
        emitRun(minR, r, nm, np, nn, ng);
        if (nn < 7) dfsRun(arr, len, en, minR, r, nm, np, nn, ng);
      }
    };
    for (let s = 0; s < 4; s++) {
      const len = suitLen[s]; if (!len || len + wCnt < 3) continue;
      const arr = suitIdx[s];
      for (let i = 1; i < len; i++) { const k = arr[i], kr = cRank[k]; let j = i - 1; while (j >= 0 && cRank[arr[j]] > kr) { arr[j + 1] = arr[j]; j--; } arr[j + 1] = k; }
      for (let st = 0; st < len; st++) {
        const i0 = arr[st], minR = cRank[i0];
        if (wCnt >= 2 && maxR >= 3) for (let a = 0; a < wCnt; a++) for (let b = a + 1; b < wCnt; b++) mc = pushM(mc, (1 << i0) | (1 << wildIdx[a]) | (1 << wildIdx[b]), cPts[i0] + 50, 3, 1);
        if (!wCnt || len < 3) {
          let mask = 1 << i0, pts = cPts[i0], prevR = minR, gaps = 0, nat = 1;
          for (let en = st + 1; en < len; en++) {
            const idx = arr[en], r = cRank[idx]; if (r === prevR) continue;
            gaps += r - prevR - 1; if (gaps > wCnt) break;
            prevR = r; mask |= 1 << idx; pts += cPts[idx]; nat++;
            emitRun(minR, r, mask, pts, nat, gaps);
          }
        } else dfsRun(arr, len, st, minR, minR, 1 << i0, cPts[i0], 1, 0);
      }
    }
    extRes.mCount = mc; extRes.totalPts = totPts; extRes.wCount = wCnt;
    return extRes;
  }

  _solveBest(n, mc, totPts, wCnt, exBit = 0) {
    const effN = exBit ? n - 1 : n, effPts = exBit ? totPts - cPts[31 - Math.clz32(exBit)] : totPts, full = ((1 << n) - 1) ^ exBit;
    if (effN === 7) for (let i = 0; i < mc; i++) if (mType[i] === 1 && mMask[i] === full) {
      let wu = 0; for (let w = 0; w < wCnt; w++) if (full & (1 << wildIdx[w])) wu++;
      solRes.pts = 0; solRes.m1 = full; solRes.m2 = 0; solRes.conga = true; solRes.limpia = wu === 0;
      return solRes;
    }
    let bS = 0, bC = 0, bm1 = 0, bm2 = 0;
    for (let i = 0; i < mc; i++) {
      const k1 = mMask[i]; if (k1 & exBit) continue;
      const p1 = mPts[i], c1 = mCnt[i];
      if (p1 > bS || (p1 === bS && c1 > bC)) { bS = p1; bC = c1; bm1 = k1; bm2 = 0; }
      if (c1 <= effN - 3) for (let j = i + 1; j < mc; j++) {
        const k2 = mMask[j]; if ((k2 & exBit) || (k1 & k2)) continue;
        const p12 = p1 + mPts[j], c12 = c1 + mCnt[j];
        if (p12 > bS || (p12 === bS && c12 > bC)) { bS = p12; bC = c12; bm1 = k1; bm2 = k2; }
      }
    }
    solRes.pts = effPts - bS; solRes.m1 = bm1; solRes.m2 = bm2; solRes.conga = solRes.limpia = false;
    return solRes;
  }

  _matMask(cards, mask) {
    const arr = [];
    for (let m = mask; m;) { const l = m & -m; arr.push(cards[31 - Math.clz32(l)]); m ^= l; }
    return this.ordenarMeld(arr);
  }

  detectarMejoresMelds(cards) {
    if (!cards?.length) return mkRes([], [], 0);
    const n = cards.length, { mCount, totalPts, wCount } = this._extractMelds(cards), r = this._solveBest(n, mCount, totalPts, wCount);
    if (r.conga) return mkRes([this._matMask(cards, r.m1)], [], 0, true, r.limpia, !r.limpia, true);
    const used = r.m1 | r.m2;
    if (!used) { const u = new Array(n); for (let i = 0; i < n; i++) u[i] = cards[i]; return mkRes([], u, r.pts); }
    const melds = [];
    if (r.m1 && r.m2 && ((r.m1 & -r.m1) >>> 0) > ((r.m2 & -r.m2) >>> 0)) melds.push(this._matMask(cards, r.m2), this._matMask(cards, r.m1));
    else { if (r.m1) melds.push(this._matMask(cards, r.m1)); if (r.m2) melds.push(this._matMask(cards, r.m2)); }
    const unmelded = [];
    for (let i = 0; i < n; i++) if (!(used & (1 << i))) unmelded.push(cards[i]);
    return mkRes(melds, unmelded, r.pts, false, false, false, !unmelded.length);
  }

  evaluarDescartes(cards, forbidId = null) {
    const n = cards.length, { mCount, totalPts, wCount } = this._extractMelds(cards), out = [];
    for (let i = 0; i < n; i++) {
      if (forbidId && cards[i].id === forbidId) continue;
      const r = this._solveBest(n, mCount, totalPts, wCount, 1 << i);
      out.push({ idx: i, pts: r.pts, cardPts: cPts[i], esConga: r.conga, esCongaLimpia: r.limpia, esCongaConComodin: r.conga && !r.limpia, esCorteCero: !r.pts, meldsCount: (r.m1 ? 1 : 0) + (r.m2 ? 1 : 0) });
    }
    return out;
  }

  puedeCortar(seat, descIdx = null) {
    if (this.fase !== 'descartar' || this.turnoSeat !== seat) return false;
    const hand = this.players[seat]?.hand; if (!hand?.length) return false;
    const lim = this.config.limiteCorte, forb = (this.origenRobo === 'pozo' && this.cartaRobada) ? this.cartaRobada.id : null;
    if (descIdx !== null) {
      if (descIdx < 0 || descIdx >= hand.length || (forb && hand[descIdx].id === forb)) return false;
      const { mCount, totalPts, wCount } = this._extractMelds(hand), r = this._solveBest(hand.length, mCount, totalPts, wCount, 1 << descIdx);
      return r.pts <= lim || r.conga;
    }
    return this.evaluarDescartes(hand, forb).some(o => o.pts <= lim || o.esConga);
  }

  iniciarCorte(seat, cardIdx) {
    if (!this.puedeCortar(seat, cardIdx)) return null;
    const p = this.players[seat], [cartaDescarte] = p.hand.splice(cardIdx, 1);
    this.discardPile.push(cartaDescarte);
    Object.assign(this, { ultimoCortador: seat, fase: 'acomodo', cartaRobada: null, origenRobo: null, cartasAcomodadas: [] });
    this.actualizarMeldsTodos();
    const ca = this.detectarMejoresMelds(p.hand), permiteAcomodo = !ca.esCorteCero && !ca.esConga;
    return (this.corteInfo = {
      cortadorSeat: seat, cortadorNombre: p.name, cartaDescarte, cortadorAnalysis: ca, puntosSueltos: ca.puntosSueltos,
      esConga: ca.esConga, esCongaLimpia: ca.esCongaLimpia, esCongaConComodin: ca.esCongaConComodin,
      esCorteCero: ca.esCorteCero, permiteAcomodo, melds: ca.melds.map(m => [...m]), unmelded: [...ca.unmelded]
    });
  }

  _cabe(meld, c) { const cand = [...meld, c]; return this.esEscaleraValida(cand) || this.esPiernaValida(cand); }

  puedeColocarCarta(seat, cid, tSeat = null, pref = null) {
    const cS = tSeat !== null ? tSeat : this.ultimoCortador;
    if (cS === null || seat === cS || (this.corteInfo && !this.corteInfo.permiteAcomodo)) return null;
    const p = this.players[seat], cort = this.players[cS], c = p?.unmelded?.find(x => x.id === cid); // Fix CE-2
    if (!c || !cort?.melds) return null;
    if (pref !== null) { const m = cort.melds[pref]; return (m && this._cabe(m, c)) ? { meldIndex: pref, meld: m, cortadorSeat: cS } : null; }
    for (let i = 0; i < cort.melds.length; i++) if (this._cabe(cort.melds[i], c)) return { meldIndex: i, meld: cort.melds[i], cortadorSeat: cS };
    return null;
  }

  colocarCarta(seat, cid, tSeat = null, pref = null) {
    const fit = this.puedeColocarCarta(seat, cid, tSeat, pref); if (!fit) return false;
    const cort = this.players[fit.cortadorSeat], p = this.players[seat], ui = p.unmelded.findIndex(x => x.id === cid);
    if (ui === -1) return false;
    const [c] = p.unmelded.splice(ui, 1), hi = p.hand?.findIndex(x => x.id === cid) ?? -1;
    if (hi !== -1) p.hand.splice(hi, 1);
    cort.melds[fit.meldIndex] = this.ordenarMeld([...cort.melds[fit.meldIndex], c]);
    if (this.corteInfo?.melds?.[fit.meldIndex]) {
      const t = this.corteInfo.melds[fit.meldIndex]; if (!t.some(x => x.id === c.id)) t.push(c);
      this.corteInfo.melds[fit.meldIndex] = this.ordenarMeld(t);
    }
    (this.cartasAcomodadas ||= []).push({ carta: c, fromSeat: seat, meldIndex: fit.meldIndex });
    p.puntosSueltos = p.unmelded.reduce((s, x) => s + x.getPuntosSueltos(), 0);
    return true;
  }

  // Fix CE-3: DFS exacto con poda
  acomodarTodasDelJugador(seat, tSeat = null) {
    const cS = tSeat !== null ? tSeat : this.ultimoCortador;
    if (cS === null || (this.corteInfo && !this.corteInfo.permiteAcomodo)) return 0;
    const p = this.players[seat], cort = this.players[cS];
    if (!p?.unmelded?.length || !cort?.melds?.length) return 0;
    const rem = [...p.unmelded], ms = cort.melds.map(m => [...m]), used = new Array(rem.length).fill(false), seq = [];
    let bestP = 0, bestL = 0, bestS = [];
    const dfs = (sv, av) => {
      if (sv + av < bestP) return;
      if (sv > bestP || (sv === bestP && seq.length > bestL)) { bestP = sv; bestL = seq.length; bestS = seq.slice(); }
      for (let i = 0; i < rem.length; i++) {
        if (used[i]) continue;
        const c = rem[i], cp = c.getPuntosSueltos();
        for (let m = 0; m < ms.length; m++) {
          if (!this._cabe(ms[m], c)) continue;
          used[i] = true; ms[m].push(c); seq.push({ id: c.id, m });
          dfs(sv + cp, av - cp); seq.pop(); ms[m].pop(); used[i] = false;
        }
      }
    };
    dfs(0, rem.reduce((s, c) => s + c.getPuntosSueltos(), 0));
    let n = 0; for (const s of bestS) if (this.colocarCarta(seat, s.id, cS, s.m)) n++;
    return n;
  }

  aplicarAcomodoCartas(cSeat) {
    if (this.ultimoCortador === null && typeof cSeat === 'number') this.ultimoCortador = cSeat;
    for (const p of this.players) if (p.seat !== cSeat && !p.eliminado) this.acomodarTodasDelJugador(p.seat, cSeat);
  }

  finalizarCorte() {
    if (this.fase !== 'acomodo') return false; // Fix CE-4
    const ca = this.corteInfo ? this.corteInfo.cortadorAnalysis : this.detectarMejoresMelds(this.players[this.ultimoCortador].hand);
    this.fase = 'fin_ronda'; this.calcularPuntajesRonda(ca); return true;
  }

  cortar(seat, idx) {
    const info = this.iniciarCorte(seat, idx); if (!info) return false;
    if (info.permiteAcomodo) this.aplicarAcomodoCartas(seat);
    this.finalizarCorte(); return true;
  }

  _cerrarRonda(res) {
    this.verificarEliminaciones(); this.resultadoRonda = res; this.historialRondas.push(res);
    if (!this.partidoFinalizado) this._rotarMano();
  }

  calcularPuntajesRonda(ca) {
    const c = this.players[this.ultimoCortador], ptsC = c.puntosSueltos, det = [];
    const add = (p, pr, m) => det.push({ seat: p.seat, name: p.name, puntosRonda: pr, motivo: m });
    let vd = false, pas = false, minR = Infinity;
    if (ca.esCongaLimpia) {
      vd = this.partidoFinalizado = true; this.ganadorPartido = c.seat;
      add(c, 0, '¡CONGA LIMPIA! 🏆');
    } else if (ca.esCongaConComodin) {
      c.puntosAcumulados = Math.max(0, c.puntosAcumulados - 25);
      add(c, -25, '¡Conga Comodín! (-25)');
    } else if (ca.esCorteCero) {
      c.puntosAcumulados = Math.max(0, c.puntosAcumulados - 10);
      add(c, -10, '¡Corte en 0! (-10)');
    } else {
      for (const r of this.players) if (r.seat !== this.ultimoCortador && !r.eliminado && r.puntosSueltos <= ptsC) { pas = true; if (r.puntosSueltos < minR) minR = r.puntosSueltos; }
      const sum = pas ? ptsC + 10 : ptsC; c.puntosAcumulados += sum;
      add(c, sum, pas ? `Fallido (+${ptsC}+10)` : `Corte (+${ptsC})`);
    }
    for (const p of this.players) {
      if (p.seat === this.ultimoCortador || p.eliminado) continue;
      if (vd) { add(p, 0, 'Conga Limpia'); continue; } // CE-5
      const g = pas && p.puntosSueltos === minR, sum = g ? 0 : p.puntosSueltos;
      p.puntosAcumulados += sum;
      add(p, sum, g ? '¡Ganó al cortador! (0)' : `+${sum} sueltos`);
    }
    this._cerrarRonda({ ronda: this.rondaActual, cortadorSeat: this.ultimoCortador, esCongaLimpia: ca.esCongaLimpia, esCongaConComodin: ca.esCongaConComodin, esCorteCero: ca.esCorteCero, pasaronAlCortador: pas, detalles: det, victoriaDirecta: vd });
  }

  terminarRondaPorMazoAgotado() {
    this.fase = 'fin_ronda'; this.actualizarMeldsTodos();
    const detalles = this.players.filter(p => !p.eliminado).map(p => { p.puntosAcumulados += p.puntosSueltos; return { seat: p.seat, name: p.name, puntosRonda: p.puntosSueltos, motivo: `Mazo agotado (+${p.puntosSueltos} Pts)` }; });
    this._cerrarRonda({ ronda: this.rondaActual, cortadorSeat: null, esCongaLimpia: false, esCongaConComodin: false, esCorteCero: false, pasaronAlCortador: false, detalles, victoriaDirecta: false, mazoAgotado: true });
  }

  verificarEliminaciones() {
    if (this.partidoFinalizado) return;
    for (const p of this.players) if (!p.eliminado && p.puntosAcumulados > this.config.limitePuntos) p.eliminado = true;
    const vivos = this.players.filter(p => !p.eliminado);
    if (vivos.length === 1) { this.partidoFinalizado = true; this.ganadorPartido = vivos[0].seat; }
    else if (!vivos.length && this.players.length) {
      let b = this.players[0]; for (const p of this.players) if (p.puntosAcumulados < b.puntosAcumulados) b = p;
      this.partidoFinalizado = true; this.ganadorPartido = b.seat;
    }
  }

  puedeReenganchar(seat) {
    if (!this.config.permitirReenganche || this.resultadoRonda?.victoriaDirecta) return false;
    const p = this.players[seat];
    return Boolean(p?.eliminado && p.reenganches < 1 && this.players.some(x => !x.eliminado));
  }

  reenganchar(seat) {
    if (!this.puedeReenganchar(seat)) return false;
    const wasFin = this.partidoFinalizado, p = this.players[seat];
    p.puntosAcumulados = Math.max(...this.players.filter(x => !x.eliminado).map(x => x.puntosAcumulados));
    p.eliminado = false; p.reenganches += 1; this.partidoFinalizado = false; this.ganadorPartido = null;
    if (wasFin) this._rotarMano(); // Fix CE-6
    return true;
  }

  autoOrganizarMano(cards) {
    const a = this.detectarMejoresMelds(cards), out = [];
    for (const m of a.melds) out.push(...this.ordenarMeld(m));
    return out.concat([...a.unmelded].sort((x, y) => x.getPuntosSueltos() - y.getPuntosSueltos()));
  }
}

if (typeof module !== 'undefined' && module.exports) module.exports = { Carta, Jugador, CongaEngine };
else { window.Carta = Carta; window.Jugador = Jugador; window.CongaEngine = CongaEngine; }