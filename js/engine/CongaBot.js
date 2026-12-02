// js/engine/CongaBot.js - IA Conga Uruguaya
class CongaBot {
  constructor(difficulty = 'normal') { this.difficulty = difficulty; }

  decidirRobo(engine, botSeat) {
    const hand = engine.players[botSeat]?.hand, topD = engine.discardPile[engine.discardPile.length - 1];
    if (!topD || !hand) return 'mazo';
    const { mCount, totalPts, wCount } = engine._extractMelds(hand);
    const { pts: curPts, m1, m2 } = engine._solveBest(hand.length, mCount, totalPts, wCount, 0);
    const curM = (m1 ? 1 : 0) + (m2 ? 1 : 0);
    const withD = [...hand, topD], last = withD.length - 1;
    for (const op of engine.evaluarDescartes(withD, topD.id)) {
      if (op.idx !== last && (op.pts < curPts || op.meldsCount > curM || op.esConga || op.esCorteCero)) return 'pozo';
    }
    if (this.difficulty === 'experto') {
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
    for (const o of opts) {
      const s = o.esCongaLimpia ? -100000 : (o.esCongaConComodin ? -50000 : (o.esCorteCero ? -10000 : o.pts * 100 - o.cardPts));
      if (s < bestS) { bestS = s; bestI = o.idx; }
    }
    if (bestI === -1) bestI = opts.length ? opts[0].idx : 0;
    const an = engine.detectarMejoresMelds(bot.hand.filter((_, i) => i !== bestI));
    const pts = an.puntosSueltos, lim = engine.config.limiteCorte || 5;
    const cortar = (pts <= lim || an.esConga) && (an.esConga || an.esCorteCero || pts <= 3 || this.difficulty !== 'experto' || Math.random() < 0.75);
    return { cardIndex: bestI, carta: bot.hand[bestI], analysis: an, cortar };
  }
}

if (typeof module !== 'undefined' && module.exports) module.exports = { CongaBot };
else window.CongaBot = CongaBot;