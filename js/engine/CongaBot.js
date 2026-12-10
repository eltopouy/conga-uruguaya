// js/engine/CongaBot.js - IA Táctica Conga Uruguaya (3 Niveles: novato, normal, experto)
class CongaBot {
  constructor(difficulty = 'normal') { this.setDifficulty(difficulty); }

  setDifficulty(difficulty = 'normal') {
    const d = String(difficulty || 'normal').trim().toLowerCase();
    this.difficulty = (d === 'facil' || d === 'fácil' || d === 'novato') ? 'novato' : (d === 'experto' ? 'experto' : 'normal');
  }

  decidirRobo(engine, botSeat) {
    const hand = engine.players[botSeat]?.hand, topD = engine.discardPile[engine.discardPile.length - 1];
    if (!topD || !hand) return 'mazo';
    const { mCount, totalPts, wCount } = engine._extractMelds(hand);
    const { pts: curPts, m1, m2 } = engine._solveBest(hand.length, mCount, totalPts, wCount, 0);
    const curM = (m1 ? 1 : 0) + (m2 ? 1 : 0);
    const withD = [...hand, topD], last = withD.length - 1;
    const isNovato = this.difficulty === 'novato';
    for (const op of engine.evaluarDescartes(withD, topD.id)) {
      if (op.idx === last) continue;
      if (op.esConga || op.esCorteCero || op.meldsCount > curM) return 'pozo';
      if (!isNovato && op.pts < curPts) return 'pozo';
      if (isNovato && curPts - op.pts >= 6) return 'pozo';
    }
    if (this.difficulty === 'experto') {
      if (topD.esComodin) return 'pozo';
      const topR = engine.getRank(topD.valor);
      const match = hand.some(c => (!c.esComodin && !topD.esComodin && c.palo === topD.palo && Math.abs(engine.getRank(c.valor) - topR) === 1) || (c.valor === topD.valor && c.palo !== topD.palo));
      if (match && topD.getPuntosSueltos() <= 5 && Math.random() < 0.4) return 'pozo';
    }
    return 'mazo';
  }

  decidirJugadaDescarte(engine, botSeat) {
    const bot = engine.players[botSeat];
    if (!bot || bot.hand.length !== 8) return null;
    const forb = (engine.origenRobo === 'pozo' && engine.cartaRobada) ? engine.cartaRobada.id : null;
    const opts = engine.evaluarDescartes(bot.hand, forb);
    let bestI = -1, bestS = Infinity;
    const isNovato = this.difficulty === 'novato', isExp = this.difficulty === 'experto';

    if (isNovato && opts.length > 1) {
      // Novato: detecta Conga/Corte 0, pero el 35% de las veces descarta una carta alta suelta subóptima
      const winOpt = opts.find(o => o.esConga || o.esCorteCero);
      if (winOpt) bestI = winOpt.idx;
      else {
        const sorted = opts.slice().sort((a, b) => (a.pts * 100 - a.cardPts) - (b.pts * 100 - b.cardPts));
        bestI = (Math.random() < 0.35 && sorted.length > 1) ? sorted[1].idx : sorted[0].idx;
      }
    } else {
      for (const o of opts) {
        let s = o.esCongaLimpia ? -100000 : (o.esCongaConComodin ? -50000 : (o.esCorteCero ? -10000 : o.pts * 100 - o.cardPts));
        if (isExp && !o.esConga && !o.esCorteCero) {
          // Experto conserva cartas conectadas a pares/proyectos y evita regalar cartas bajas fáciles si hay empate
          const cand = bot.hand[o.idx], r = engine.getRank(cand.valor);
          const near = !cand.esComodin && bot.hand.some((c, k) => k !== o.idx && !c.esComodin && ((c.palo === cand.palo && Math.abs(engine.getRank(c.valor) - r) <= 2) || c.valor === cand.valor));
          if (near) s += 35;
        }
        if (s < bestS) { bestS = s; bestI = o.idx; }
      }
    }
    if (bestI === -1) bestI = opts.length ? opts[0].idx : 0;
    const an = engine.detectarMejoresMelds(bot.hand.filter((_, i) => i !== bestI));
    const pts = an.puntosSueltos, lim = engine.config.limiteCorte || 5;
    const cortar = (pts <= lim || an.esConga) && (an.esConga || an.esCorteCero || pts <= 3 || !isExp || Math.random() < 0.75);
    return { cardIndex: bestI, carta: bot.hand[bestI], analysis: an, cortar };
  }
}

if (typeof module !== 'undefined' && module.exports) module.exports = { CongaBot };
else window.CongaBot = CongaBot;
