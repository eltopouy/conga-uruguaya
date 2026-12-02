// js/app.js - Controlador Principal Conga Uruguaya

let engine = new CongaEngine();
const bot = new CongaBot('normal'), sound = new SoundManager();
Object.assign(window, { engine, sound });

let modoJuego = 'singleplayer', miSeat = 0, miRol = 'creador', selIdx = null;
let nextTimer = null, botBusy = false, tapTrack = { id: null, ts: 0 };
let cCardW = 128, cCardOv = -18, lastW = -1, lastH = -1;
const seenKeys = new Set();

const doc = document, win = window, ls = localStorage, $ = id => doc.getElementById(id);
const playSnd = n => sound?.play(n);
const showEl = (el, v) => { if (el) el.style.display = v; };
const setVis = (el, c, d = 'inline-flex') => showEl(el, c ? d : 'none');
const setTxt = (id, t) => { const e = $(id); if (e) e.innerText = t; };
const setVal = (id, v) => { const e = $(id); if (e) e.value = v; };
const chk = (id, v) => { const e = $(id); if (e) e.checked = v; };
const FM = () => win.FirebaseManager;
const CM = () => win.ChatManager;
const isGuest = () => modoJuego === 'multiplayer' && miRol !== 'creador';
const isMob = () => (win.innerWidth || 1024) <= 768;
const canDisc = () => engine.turnoSeat === miSeat && engine.fase === 'descartar';
const canDraw = () => engine.turnoSeat === miSeat && engine.fase === 'robar';
const me = () => engine.players[miSeat];
const syncMP = () => { if (modoJuego === 'multiplayer') FM().sincronizarEstado(engine); };
const syncUI = () => { syncMP(); renderJuego(); };
const sendAct = (t, p) => FM().enviarAccion(t, p);
const cUrl = c => typeof c?.getAssetUrl === 'function' ? c.getAssetUrl() : new Carta(c?.valor, c?.palo, c?.esComodin, c?.id).getAssetUrl();
const esc = s => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const fanTf = (i, n, a, y, tx = 0) => `${tx ? `translateX(${tx}px) ` : ''}rotate(${(i - (n - 1) / 2) * a}deg) translateY(${Math.abs(i - (n - 1) / 2) * y}px)`;
const mapCard = c => new Carta(c.valor, c.palo, c.esComodin, c.id), mapM = a => (a || []).map(mapCard), mapMM = a => (a || []).map(mapM);
const clamp = (n, a, b) => Math.max(a, Math.min(b, Math.round(n)));
const mk = (tag, cls, txt) => { const e = doc.createElement(tag); if (cls) e.className = cls; if (txt !== undefined) e.innerText = txt; return e; };
const oppName = p => { const n = p?.name?.trim(); return (!n || n.toUpperCase() === 'TÚ') ? (modoJuego === 'multiplayer' ? 'Rival' : `Bot ${p?.seat === 1 ? 'Tatú' : (p?.seat === 2 ? 'Gaucho' : 'Pampero')}`) : n; };
const cutLbl = c => { const n = c?.cortadorNombre?.trim(); return (!n || n.toUpperCase() === 'TÚ') ? (c?.cortadorSeat === miSeat ? 'Tú' : 'el Rival') : n; };

Object.defineProperty(win, 'miSeat', { get: () => miSeat, set: v => { miSeat = v; }, configurable: true });
Object.defineProperty(win, 'modoJuego', { get: () => modoJuego, set: v => { modoJuego = v; }, configurable: true });
Object.defineProperty(win, 'miRol', { get: () => miRol, set: v => { miRol = v; }, configurable: true });

const NICKS = ['input-lobby-nombre', 'input-crear-nombre', 'input-unirse-nombre', 'cfg-nombre'];

function setNick(name) {
  const clean = name?.trim(); if (!clean) return;
  engine.config.nombreJugador = clean;
  try {
    ls.setItem('conga_nickname', clean);
    const cfg = JSON.parse(ls.getItem('conga_config') || '{}');
    cfg.nombreJugador = clean; ls.setItem('conga_config', JSON.stringify(cfg));
  } catch (_) {}
  NICKS.forEach(id => { const el = $(id); if (el && el.value !== clean) el.value = clean; });
  if (engine.players[miSeat]) engine.players[miSeat].name = clean;
}

function loadCfg() {
  try {
    let nick = ls.getItem('conga_nickname');
    const s = ls.getItem('conga_config'), cfg = engine.config;
    if (s) { const p = JSON.parse(s); Object.assign(cfg, p); if (!nick && p.nombreJugador) nick = p.nombreJugador; }
    cfg.nombreJugador = nick?.trim() || cfg.nombreJugador || 'TÚ';
    NICKS.forEach(id => setVal(id, cfg.nombreJugador));
    setVal('cfg-limite-puntos', cfg.limitePuntos || 100);
    setVal('cfg-deck-size', cfg.deckSize || 48);
    chk('cfg-comodines', cfg.conComodines !== false);
    chk('cfg-sonido', !sound.muted);
    chk('cfg-mostrar-puntos', cfg.mostrarPuntosCartas === true);
  } catch (_) {}
}

function saveCfg() {
  try {
    const n = $('cfg-nombre')?.value.trim() || 'TÚ', cfg = {
      nombreJugador: n, limitePuntos: parseInt($('cfg-limite-puntos')?.value) || 100,
      deckSize: parseInt($('cfg-deck-size')?.value) || 48, conComodines: $('cfg-comodines')?.checked !== false,
      mostrarPuntosCartas: Boolean($('cfg-mostrar-puntos')?.checked)
    };
    setNick(n); Object.assign(engine.config, cfg);
    sound.setMuted($('cfg-sonido')?.checked === false);
    ls.setItem('conga_config', JSON.stringify(cfg));
    cerrarModal('modal-config');
    if (engine.players[miSeat]) engine.players[miSeat].name = n;
    renderJuego();
  } catch (_) {}
}

const setSalir = m => { setVis($('btn-salir'), m, 'block'); setVis($('h-btn-salir'), m, 'flex'); };

window.iniciarSolo = function (n = 2) {
  modoJuego = 'singleplayer'; miSeat = 0; miRol = 'creador'; selIdx = null;
  stopNext(); showEl($('start-screen'), 'none'); setSalir(true);
  engine.configurarPartida(n); playSnd('shuffle'); CM()?.habilitarChat(false);
  renderJuego(); botTurn();
};

function salirAlLobby() {
  if (modoJuego === 'multiplayer') FM()?.desconectar();
  if (CM()) { CM().habilitarChat(false); CM().limpiarMensajes(); }
  stopNext(); botBusy = engine.partidoIniciado = false; selIdx = null;
  modoJuego = 'singleplayer'; miSeat = 0; miRol = 'creador';
  showEl($('start-screen'), 'flex'); setSalir(false); showEl($('room-code-tag'), 'none');
  doc.querySelectorAll('.modal-overlay').forEach(m => { m.style.display = 'none'; });
}

async function botTurn() {
  if (isGuest() || !engine?.partidoIniciado || engine.fase === 'fin_ronda' || engine.partidoFinalizado) return;
  const E = engine, seat = E.turnoSeat, p = E.players[seat], tok = E.partidaToken;
  if (!p?.isBot || p.eliminado || botBusy) return;
  const ok = () => engine?.partidoIniciado && engine.partidaToken === tok && !isGuest();
  botBusy = true; renderJuego();

  await new Promise(r => setTimeout(r, 1000 + Math.random() * 400));
  if (!ok()) { botBusy = false; return; }
  if (E.fase === 'robar' && E.turnoSeat === seat) {
    if (bot.decidirRobo(E, seat) === 'pozo' ? E.robarPozo(seat) : E.robarMazo(seat)) playSnd('card-draw');
    if (E.fase === 'fin_ronda') { botBusy = false; syncMP(); renderJuego(); return showEndModal(); }
    syncMP(); renderJuego();
  }

  await new Promise(r => setTimeout(r, 900 + Math.random() * 350));
  if (!ok()) { botBusy = false; return; }
  if (E.fase === 'descartar' && E.turnoSeat === seat) {
    const j = bot.decidirJugadaDescarte(E, seat);
    if (j) {
      if (j.cortar && E.puedeCortar(seat, j.cardIndex)) { botBusy = false; return iniciarFaseAcomodoUI(seat, j.cardIndex); }
      let d = E.descartarCarta(seat, j.cardIndex);
      for (let k = 0; !d && k < (p.hand?.length || 0); k++) d = E.descartarCarta(seat, k);
      if (d) { playSnd('card-discard'); syncMP(); }
    }
  }
  botBusy = false; renderJuego();
  setTimeout(() => { if (engine?.partidaToken === tok) botTurn(); }, 400);
}

const TIERS = [
  [1400, 780, 142, 210, -22, 225, 120, 178, 40, 58, -18, '1rem', '11px 20px', '1rem'],
  [1050, 680, 128, 190, -18, 205, 110, 162, 35, 51, -15, '0.95rem', '10px 18px', '0.95rem'],
  [800, 600, 114, 168, -16, 180, 98, 145, 30, 44, -13, '0.92rem', '9px 15px', '0.9rem']
];
const VARS = ['--card-w', '--card-h', '--card-overlap', '--hand-container-h', '--pile-w', '--pile-h', '--opp-card-w', '--opp-card-h', '--opp-card-overlap', '--banner-font-size', '--toolbar-btn-pad', '--btn-font-size'];

function scaleUI() {
  if (typeof win === 'undefined') return;
  const w = win.innerWidth || doc.documentElement.clientWidth || 1024, h = win.innerHeight || doc.documentElement.clientHeight || 768;
  if (w === lastW && h === lastH) return;
  lastW = w; lastH = h;
  let v = TIERS.find(x => w >= x[0] && h >= x[1])?.slice(2);
  if (!v) {
    if (h < 600 && w >= 600) {
      const cH = clamp(h * 0.22, 96, 145), pH = clamp(h * 0.19, 82, 125), oH = clamp(h * 0.058, 28, 38);
      v = [Math.round(cH / 1.48), cH, -12, cH + 12, Math.round(pH / 1.48), pH, Math.round(oH / 1.48), oH, -10, '0.82rem', '6px 12px', '0.82rem'];
    } else if (w <= 600) {
      const cW = clamp(w * 0.19, 74, 88), pW = clamp(w * 0.175, 68, 84);
      v = [cW, Math.round(cW * 1.48), -14, Math.round(cW * 1.48) + 14, pW, Math.round(pW * 1.48), 26, 38, -11, '0.85rem', '8px 12px', '0.84rem'];
    } else if (w <= 768) {
      const cW = clamp(w * 0.16, 88, 104);
      v = [cW, Math.round(cW * 1.48), -16, Math.round(cW * 1.48) + 16, 86, 128, 28, 40, -12, '0.88rem', '8px 14px', '0.86rem'];
    } else v = [104, 154, -14, 165, 90, 133, 28, 41, -12, '0.9rem', '8px 14px', '0.88rem'];
  }
  const maxW = w <= 768 ? Math.max(310, w - 8) : (w - 24);
  if (w <= 768 || v[0] + 7 * (v[0] + v[2]) > maxW) v[2] = Math.min(-6, Math.floor((maxW - 8 * v[0]) / 7));
  cCardW = v[0]; cCardOv = v[2];
  const st = doc.documentElement.style;
  VARS.forEach((k, i) => st.setProperty(k, i < 9 ? `${v[i]}px` : v[i]));
}

function meldBox(title, cards, chk = false) {
  const b = mk('div', 'meld-group-box'), r = mk('div', 'meld-cards-row');
  cards.forEach(c => {
    const ac = chk && engine.cartasAcomodadas?.some(a => a.carta?.id === c.id), m = mk('div', `meld-card-mini${ac ? ' card-acomodada' : ''}`);
    m.style.backgroundImage = `url("${cUrl(c)}")`;
    m.title = `${c.valor} de ${c.palo}${ac ? ' (Colocada)' : ''}`;
    r.appendChild(m);
  });
  b.append(mk('div', 'meld-group-title', title), r);
  return b;
}

function renderJuego() {
  scaleUI();
  const E = engine; if (!E?.partidoIniciado) return;
  const f = E.fase;
  if (f === 'fin_ronda' && $('modal-fin-ronda')?.style.display !== 'flex') showEndModal();
  if (f !== 'fin_ronda' || E.partidoFinalizado) stopNext();

  const myP = E.players[miSeat], myTurn = E.turnoSeat === miSeat && myP && !myP.eliminado;
  const isAc = (f === 'acomodo' || f === 'fin_ronda') && E.corteInfo, rev = f === 'acomodo' || f === 'fin_ronda';

  const opp = $('opponents-area');
  if (opp) {
    opp.innerHTML = E.players.filter(p => p.seat !== miSeat).map(p => {
      let mini = '';
      for (let i = 0; i < p.hand.length; i++) {
        const tf = fanTf(i, p.hand.length, 5, 1.5), c = p.hand[i];
        mini += (rev && c) ? `<div class="mini-card-front" style="background-image:url('${cUrl(c)}');transform:${tf};"></div>` : `<div class="mini-card-back" style="transform:${tf};"></div>`;
      }
      return `<div class="opponent-badge${E.turnoSeat === p.seat ? ' active-turn' : ''}"><div class="opponent-name">${esc(oppName(p))}${p.eliminado ? ' 💀' : ''}</div><div class="opponent-score">${p.puntosAcumulados} pts</div><div class="opponent-cards-mini">${mini}</div></div>`;
    }).join('');
  }

  setVis($('center-table'), !isAc, 'flex');
  const dCnt = E.deck?.length || 0, drawMe = myTurn && f === 'robar';
  actualizarVolumenMazo(dCnt, drawMe);
  $('deck-pile-element')?.classList.toggle('highlight-draw', drawMe && dCnt > 0);
  const disc = $('discard-pile-element');
  if (disc) {
    const top = E.discardPile.length ? E.discardPile[E.discardPile.length - 1] : null;
    Object.assign(disc.style, { backgroundImage: top ? `url("${cUrl(top)}")` : 'none', opacity: top ? '1' : '0.25', border: top ? '2px solid #fff6' : '2px dashed #fff5' });
    disc.classList.toggle('highlight-draw', Boolean(drawMe && top));
  }

  const tArea = $('table-melds-area');
  if (tArea) {
    setVis(tArea, isAc, 'flex');
    if (isAc) {
      const c = E.corteInfo, suf = c.cortadorSeat === miSeat ? 'Tuyo' : `de ${cutLbl(c)}`, cont = $('table-melds-container');
      setTxt('table-melds-title', c.esCongaLimpia ? `🏆 ¡CONGA LIMPIA ${suf}!` : (c.esCongaConComodin ? `🔥 ¡CONGA ${suf}!` : (c.esCorteCero ? `⭐ ¡Corte 0 ${suf}!` : `✂️ Corte ${suf} (${c.puntosSueltos}p)`)));
      setTxt('table-melds-pts', c.esCongaLimpia ? 'GANADO' : (c.esCongaConComodin ? '-25 Pts' : (c.esCorteCero ? '-10 Pts' : (c.permiteAcomodo ? (f === 'acomodo' ? (c.cortadorSeat === miSeat ? 'Esperando...' : '👉 ¡Coloca!') : 'Fin') : '')))); // Fix CE-9
      if (cont) {
        cont.innerHTML = '';
        (c.melds || []).forEach((m, i) => cont.appendChild(meldBox(`Juego #${i + 1}`, m, true)));
        if (c.unmelded?.length) cont.appendChild(meldBox(`Sueltas (${c.puntosSueltos}p)`, c.unmelded));
        if (c.cartaDescarte) cont.appendChild(meldBox('Corte', [c.cartaDescarte]));
      }
    }
  }

  const myAn = myP ? E.detectarMejoresMelds(myP.hand) : null, lim = E.config.limiteCorte || 5;
  const forb = (E.origenRobo === 'pozo' && E.cartaRobada) ? E.cartaRobada.id : null;
  const dOpts = (myP && myTurn && f === 'descartar' && myP.hand.length) ? E.evaluarDescartes(myP.hand, forb) : null;
  const canCutAny = dOpts ? dOpts.some(o => o.pts <= lim || o.esConga) : false;
  const hasSel = selIdx !== null && myP && selIdx >= 0 && selIdx < myP.hand.length;
  const selOpt = (dOpts && hasSel) ? dOpts.find(o => o.idx === selIdx) : null;

  const tText = $('turn-text'), tIcon = $('turn-icon'), banner = $('turn-status-banner');
  if (tText && banner) {
    const inter = f === 'acomodo' && E.corteInfo, bc = banner.classList;
    bc.toggle('banner-interactive', Boolean(inter));
    if (inter) {
      const c = E.corteInfo, pill = '<span class="banner-action-pill">📊 Resultados ➔</span>';
      if (c.cortadorSeat === miSeat) { bc.add('my-turn'); tIcon.innerText = '✂️'; tText.innerHTML = `Cortaste. ${pill}`; }
      else if (c.permiteAcomodo) {
        bc.add('my-turn'); tIcon.innerText = '🃏';
        const col = myP?.hand.some(x => E.puedeColocarCarta(miSeat, x.id));
        tText.innerHTML = (col ? '¡Coloca cartas! ' : `${esc(cutLbl(c))} cortó (${c.puntosSueltos}p). `) + pill;
      } else { bc.remove('my-turn'); tIcon.innerText = '⭐'; tText.innerHTML = `${esc(cutLbl(c))} cortó con 0 o Conga. ${pill}`; }
    } else if (myTurn) {
      bc.add('my-turn'); tIcon.innerText = '⭐';
      tText.innerText = f === 'robar' ? (E.discardPile.length ? 'Robá del mazo o pozo' : 'Robá del mazo')
        : (!E.discardPile.length ? 'Sos mano (8): descartar para salir' : (canCutAny ? 'Elegí carta para descartar o cortar' : 'Elegí carta para descartar'));
    } else { bc.remove('my-turn'); tIcon.innerText = '⏳'; tText.innerText = `Turno de ${oppName(E.players[E.turnoSeat])}...`; }
  }

  const fan = $('player-hand-fan');
  if (fan && myP && myAn) {
    fan.innerHTML = '';
    const melded = new Set(); myAn.melds.forEach(m => m.forEach(c => melded.add(c.id)));
    const tot = myP.hand.length, mob = isMob(), vw = win.innerWidth || 360;
    let ov = cCardOv;
    if (tot > 1) {
      if (mob) ov = Math.round(Math.min(cCardW - 10, (Math.max(310, vw - 8) - cCardW) / (tot - 1)) - cCardW);
      else if (cCardW + (tot - 1) * (cCardW + ov) > Math.min(vw - 30, 960)) ov = Math.min(-10, Math.round((Math.min(vw - 30, 960) - cCardW) / (tot - 1) - cCardW));
    }
    fan.style.setProperty('--card-overlap', `${ov}px`);

    const aS = mob ? 2.2 : 4, yS = mob ? 1.5 : 3, frag = doc.createDocumentFragment();
    myP.hand.forEach((carta, idx) => {
      const el = mk('div', 'hand-card' + (selIdx === idx ? ' selected-card' : ''));
      el.style.backgroundImage = `url("${cUrl(carta)}")`;
      el.dataset.index = idx; el.style.transform = fanTf(idx, tot, aS, yS); el.style.marginLeft = idx > 0 ? `${ov}px` : '0px';
      if (E.config.mostrarPuntosCartas && f !== 'acomodo') {
        const lig = melded.has(carta.id);
        el.appendChild(mk('div', `card-meld-badge ${lig ? 'badge-ligada' : 'badge-suelta'}`, lig ? 'LIGADA' : `${carta.getPuntosSueltos?.() ?? 0}p`));
      }
      if (f === 'acomodo' && E.corteInfo?.permiteAcomodo && miSeat !== E.corteInfo.cortadorSeat && E.puedeColocarCarta(miSeat, carta.id)) {
        el.classList.add('card-placeable'); el.appendChild(mk('div', 'badge-colocar', '➕ COLOCAR'));
        el.addEventListener('click', e => { e.stopPropagation(); sendOrLocal('colocar_carta', { cartaId: carta.id }, () => { if (E.colocarCarta(miSeat, carta.id)) playSnd('card-deal'); }); });
      } else if (f !== 'acomodo') habilitarArrastreReorden(el, idx, myP.hand, fan);
      frag.appendChild(el);
    });
    fan.appendChild(frag);

    const dwEl = $('deadwood-pts'), dwB = $('deadwood-badge');
    if (dwEl && dwB) {
      const showSel = tot === 8 && myTurn && f === 'descartar' && selOpt, pts = showSel ? selOpt.pts : myAn.puntosSueltos;
      dwEl.innerText = showSel ? `${pts} pts (al descartar)` : `${pts} pts`;
      dwB.classList.toggle('can-cut-text', showSel ? (selOpt.pts <= lim || selOpt.esConga) : (tot === 8 && myTurn && canCutAny));
    }
  }

  const bM = $('btn-robar-mazo'), bP = $('btn-robar-pozo'), bD = $('btn-descartar'), bC = $('btn-cortar'), bA = $('btn-auto-ordenar'), bAc = $('btn-acomodar-todas'), bCf = $('btn-confirmar-corte');
  const isRob = f === 'robar', isDesc = f === 'descartar', isAcF = f === 'acomodo';
  setVis(bM, isRob); setVis(bP, isRob); setVis(bA, !isAcF);
  setVis(bD, isDesc); setVis(bC, isDesc); setVis(bCf, isAcF);
  if (isAcF) {
    const c = E.corteInfo, riv = c && c.cortadorSeat !== miSeat, col = riv && c.permiteAcomodo && myP?.hand.some(x => E.puedeColocarCarta(miSeat, x.id));
    if (bAc) { setVis(bAc, riv && c.permiteAcomodo); bAc.disabled = !col; bAc.innerText = col ? '🃏 Colocar Cartas' : '✅ Colocadas'; }
    if (bCf) bCf.innerText = '📊 Ver Resultados';
  } else {
    showEl(bAc, 'none');
    if (bM) bM.disabled = !myTurn;
    if (bP) bP.disabled = !(myTurn && E.discardPile.length);
    if (bD) { const ok = myTurn && hasSel; bD.disabled = !ok; bD.classList.toggle('can-discard', Boolean(ok)); }
    if (bC) {
      const ok = Boolean(myTurn && selOpt && (selOpt.pts <= lim || selOpt.esConga));
      bC.disabled = !ok; bC.classList.toggle('can-cut', ok);
      bC.innerText = ok ? (selOpt.esConga ? (selOpt.esCongaLimpia ? '👑 ¡CONGA LIMPIA!' : '🎉 ¡CONGA!') : (selOpt.esCorteCero ? '✂️ Cortar (0 pts)' : `✂️ Cortar (${selOpt.pts} pts)`))
        : ((myTurn && !hasSel && canCutAny) ? '✂️ Cortar (Elige carta)' : '✂️ Cortar');
    }
  }
}

function actualizarVolumenMazo(cnt, hi = false) {
  const el = $('deck-pile-element'); if (!el) return;
  if (cnt <= 0) return Object.assign(el.style, { opacity: '0.22', backgroundImage: 'none', border: '2px dashed #fff5', boxShadow: 'none', cursor: 'default' });
  Object.assign(el.style, { opacity: '1', backgroundImage: "url('assets/cards_tatu/carta_reverso.png')", border: '2px solid #fff6', cursor: 'pointer' });
  if (cnt === 1) { el.style.boxShadow = hi ? '0 0 20px #f1c40fe6, 0 3px 8px #0009' : '0 3px 8px #0009'; return; }
  const edges = cnt <= 8 ? cnt - 1 : Math.min(14, 7 + Math.floor((cnt - 8) / 3)), step = cnt <= 5 ? 1.9 : (cnt <= 10 ? 1.5 : 1.2);
  const sh = hi ? ['0 0 22px #f1c40fe6'] : [];
  for (let i = 1; i <= edges; i++) {
    const x = (i * step).toFixed(1);
    sh.push(`${x}px ${x}px 0 ${i % 2 === 0 ? '#e8e4db' : '#fcfaf6'}`, `${x}px ${(parseFloat(x) + 0.6).toFixed(1)}px 0 ${i % 2 === 0 ? '#281a10' : '#180e08'}`);
  }
  sh.push(`${(edges * step + 4).toFixed(1)}px ${(edges * step + 6).toFixed(1)}px ${Math.min(18, 6 + edges).toFixed(1)}px #000a`);
  el.style.boxShadow = sh.join(', ');
}
window.actualizarVolumenMazo = actualizarVolumenMazo;

const selCard = idx => { if (canDisc()) { selIdx = selIdx === idx ? null : idx; renderJuego(); } };
const trigDiscard = idx => { tapTrack = { id: null, ts: 0 }; selIdx = idx; execDiscard(); };

const on = (el, ev, fn) => el?.addEventListener(ev, fn);
function habilitarArrastreReorden(dom, idx, hand, cont) {
  let sx = 0, sy = 0, drag = false, moved = false, slot = idx, pid = null, sibs = [], ctrs = [], shift = 60, dRect = null;
  const tot = hand.length, dCont = () => $('discard-pile-container'), inDrop = (x, y) => dRect && x >= dRect.left - 40 && x <= dRect.right + 40 && y >= dRect.top - 40 && y <= dRect.bottom + 40;
  const reset = () => { dom.classList.remove('is-dragging'); dom.style.transform = ''; sibs.forEach(s => { s.style.transform = s.style.transition = ''; }); };

  on(dom, 'pointerdown', e => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    sx = e.clientX; sy = e.clientY; drag = moved = false; slot = idx; pid = e.pointerId;
    sibs = Array.from(cont.children).filter(el => el.classList.contains('hand-card'));
    ctrs = sibs.map(el => { const r = el.getBoundingClientRect(); return r.left + r.width / 2; });
    if (ctrs.length > 1) shift = Math.abs(ctrs[1] - ctrs[0]) || 60;
    dRect = dCont()?.getBoundingClientRect() || null;
    try { dom.setPointerCapture(e.pointerId); } catch (_) {}
  });

  on(dom, 'pointermove', e => {
    if (pid === null || e.pointerId !== pid) return;
    const dx = e.clientX - sx, dy = e.clientY - sy;
    if (!drag && Math.hypot(dx, dy) >= 7) { drag = moved = true; dom.classList.add('is-dragging'); navigator.vibrate?.(10); }
    if (!drag) return;
    dom.style.transform = `translate3d(${dx}px, ${dy - 14}px, 0) scale(1.12) rotate(${dx * 0.04}deg)`;
    const drop = (inDrop(e.clientX, e.clientY) || dy < -65) && canDisc();
    dCont()?.classList.toggle('highlight-drop-target', drop);
    const mob = isMob(), aS = mob ? 2.2 : 4, yS = mob ? 1.5 : 3;
    if (drop) sibs.forEach((s, i) => { if (i !== idx) s.style.transform = fanTf(i, tot, aS, yS); });
    else {
      let near = idx, minD = Infinity;
      ctrs.forEach((cx, i) => { const d = Math.abs((ctrs[idx] || 0) + dx - cx); if (d < minD) { minD = d; near = i; } });
      if (near !== slot) {
        slot = near;
        sibs.forEach((s, i) => {
          if (i === idx) return;
          const tx = (idx < slot && i > idx && i <= slot) ? -shift : ((idx > slot && i >= slot && i < idx) ? shift : 0);
          s.style.transition = 'transform 0.18s cubic-bezier(0.2,0.9,0.3,1)'; s.style.transform = fanTf(i, tot, aS, yS, tx);
        });
      }
    }
  });

  const endDrag = e => {
    if (pid === null || e.pointerId !== pid) return;
    try { dom.releasePointerCapture(e.pointerId); } catch (_) {}
    pid = null; dCont()?.classList.remove('highlight-drop-target');
    if (!drag) return;
    const dy = e.clientY - sy; reset();
    if (canDisc() && (inDrop(e.clientX, e.clientY) || dy < -60)) { selIdx = idx; execDiscard(); }
    else if (slot !== idx && slot >= 0 && slot < hand.length) {
      const [mv] = hand.splice(idx, 1); hand.splice(slot, 0, mv);
      if (selIdx === idx) selIdx = slot;
      else if (selIdx !== null) { if (idx < selIdx && slot >= selIdx) selIdx--; else if (idx > selIdx && slot <= selIdx) selIdx++; }
      playSnd('card-deal'); renderJuego();
    } else renderJuego();
    moved = true; drag = false; setTimeout(() => { moved = false; }, 300);
  };

  on(dom, 'pointerup', endDrag); on(dom, 'pointercancel', endDrag);
  on(dom, 'click', e => {
    if (moved) { moved = false; e.preventDefault(); return e.stopPropagation(); }
    e.stopPropagation();
    const card = hand[idx], now = Date.now();
    if (card && tapTrack.id === card.id && (now - tapTrack.ts) < 380 && canDisc()) return trigDiscard(idx);
    tapTrack = { id: card ? card.id : null, ts: now }; selCard(idx);
  });
  on(dom, 'dblclick', e => { e.preventDefault(); e.stopPropagation(); if (canDisc()) trigDiscard(idx); });
}
win.habilitarArrastreReorden = habilitarArrastreReorden;

function sendOrLocal(t, p, fn) { if (isGuest()) sendAct(t, p); else { fn(); syncUI(); } }
function drawDeckUI() {
  if (!canDraw()) return;
  if (isGuest()) return sendAct('robar_mazo');
  const c = engine.robarMazo(miSeat);
  if (engine.fase === 'fin_ronda') { syncUI(); return showEndModal(); }
  if (c) playSnd('card-draw');
  syncUI();
}
function drawDiscardUI() { if (canDraw() && engine.discardPile.length) sendOrLocal('robar_pozo', {}, () => { engine.robarPozo(miSeat); playSnd('card-draw'); }); }
function execDiscard() {
  if (!canDisc()) return;
  const hand = me()?.hand;
  if (selIdx === null || selIdx < 0 || !hand || selIdx >= hand.length) return alert("Selecciona una carta primero.");
  if (engine.origenRobo === 'pozo' && engine.cartaRobada && hand[selIdx]?.id === engine.cartaRobada.id) return alert("No puedes tirar la misma carta robada del pozo.");
  const idx = selIdx; selIdx = null; tapTrack = { id: null, ts: 0 };
  if (isGuest()) return sendAct('descartar', { cardIndex: idx });
  engine.descartarCarta(miSeat, idx); playSnd('card-discard'); syncUI(); botTurn();
}
const confirmCutUI = () => { if (engine?.fase === 'acomodo') (isGuest() ? sendAct('confirmar_corte') : endCutUI()); };

[['btn-robar-mazo', drawDeckUI], ['stock-pile-container', drawDeckUI], ['btn-robar-pozo', drawDiscardUI], ['btn-descartar', execDiscard],
 ['btn-confirmar-corte', confirmCutUI], ['turn-status-banner', confirmCutUI], ['btn-ver-resultados-mesa', confirmCutUI], ['btn-header-siguiente-mano', nextRound],
 ['btn-siguiente-mano', nextRound], ['btn-cerrar-fin-ronda', nextRound], ['btn-salir', salirAlLobby], ['btn-guardar-config', saveCfg],
 ['btn-reglamento', () => abrirModal('modal-reglamento')], ['btn-ver-reglamento-lobby', () => abrirModal('modal-reglamento')],
 ['btn-guia', () => abrirModal('modal-guia')], ['btn-config', () => abrirModal('modal-config')],
 ['btn-start-1v1', () => win.iniciarSolo(2)], ['btn-start-4p', () => win.iniciarSolo(4)],
 ['discard-pile-container', () => { if (canDraw()) drawDiscardUI(); else if (canDisc() && selIdx !== null) execDiscard(); }],
 ['btn-acomodar-todas', () => { if (engine?.fase === 'acomodo') sendOrLocal('acomodar_todas', {}, () => { if (engine.acomodarTodasDelJugador(miSeat) > 0) playSnd('card-deal'); }); }],
 ['btn-auto-ordenar', () => { const p = me(); if (!p) return; p.hand = engine.autoOrganizarMano(p.hand); selIdx = null; playSnd('card-deal'); renderJuego(); }],
 ['btn-cortar', () => {
   if (!canDisc()) return;
   const h = me()?.hand;
   if (selIdx === null || selIdx < 0 || !h || selIdx >= h.length) return alert("Selecciona la carta para cortar.");
   if (!engine.puedeCortar(miSeat, selIdx)) return alert("Necesitas <= 5 pts sueltos o Conga.");
   const idx = selIdx; selIdx = null; tapTrack = { id: null, ts: 0 };
   if (isGuest()) sendAct('cortar', { cardIndex: idx }); else iniciarFaseAcomodoUI(miSeat, idx);
 }]
].forEach(([id, fn]) => on($(id), 'click', fn));

function iniciarFaseAcomodoUI(cSeat, cardIdx) {
  const info = engine?.partidoIniciado ? engine.iniciarCorte(cSeat, cardIdx) : null;
  if (!info) return;
  playSnd('cut'); selIdx = null;
  if (info.permiteAcomodo) engine.players.forEach(p => { if (p.isBot && p.seat !== cSeat && !p.eliminado) engine.acomodarTodasDelJugador(p.seat); });
  syncUI();
}
function endCutUI() {
  if (!engine || (!engine.finalizarCorte() && engine.fase !== 'fin_ronda')) return;
  syncUI(); showEndModal();
}
const strip = cards => cards.map(c => `<div class="meld-card-mini rd-mini" style="background-image:url('${cUrl(c)}')"></div>`).join('');

function showEndModal() {
  const E = engine, res = E.resultadoRonda; if (!res) return;
  const modal = $('modal-fin-ronda'), body = $('fin-ronda-body'), canR = E.puedeReenganchar(miSeat);
  if (res.victoriaDirecta) { setTxt('fin-ronda-title', "🏆 ¡CONGA LIMPIA! PARTIDO GANADO 🏆"); playSnd('win'); }
  else if (res.mazoAgotado) setTxt('fin-ronda-title', "📦 Mazo agotado");
  else {
    const p = E.players[res.cortadorSeat], nom = p?.name?.trim() && p.name.trim().toUpperCase() !== 'TÚ' ? p.name : (res.cortadorSeat === miSeat ? 'Tú' : 'El rival');
    setTxt('fin-ronda-title', res.cortadorSeat === miSeat ? "✂️ Cortaste la ronda" : `✂️ ${nom} cortó`);
  }
  let html = res.detalles.map(d => {
    const p = E.players[d.seat], disp = d.seat === miSeat ? `${d.name || 'Tú'} (Tú)` : oppName({ seat: d.seat, name: d.name });
    const mH = p.melds?.length ? `<div class="rd-grp"><span class="rd-lbl lig">Ligas:</span>${p.melds.map(m => `<div class="rd-meld">${strip(m)}</div>`).join('')}</div>` : '';
    const uH = p.unmelded?.length ? `<div class="rd-grp"><span class="rd-lbl sue">Sueltas (${p.puntosSueltos}p):</span><div class="rd-meld">${strip(p.unmelded)}</div></div>` : '';
    return `<div class="rd-card"><div class="rd-row"><strong class="name">${esc(disp)}</strong><span class="rd-pts ${d.puntosRonda <= 0 ? 'ok' : 'bad'}">${d.puntosRonda > 0 ? '+' : ''}${d.puntosRonda} Pts</span></div><div class="rd-motivo">${esc(d.motivo)}</div><div class="rd-row"><span>Total:</span><strong>${p.puntosAcumulados}/${E.config.limitePuntos}${p.eliminado ? ' 💀' : ''}</strong></div>${mH}${uH}</div>`;
  }).join('');
  if (modoJuego === 'singleplayer') E.players.forEach(p => {
    if (p.isBot && E.puedeReenganchar(p.seat)) { E.reenganchar(p.seat); html += `<div class="rd-reeng">🔄 ${esc(p.name)} reenganchó con ${p.puntosAcumulados} pts.</div>`; }
  });
  const btnR = $('btn-reenganchar');
  if (btnR) {
    if (canR) {
      const maxP = Math.max(...E.players.filter(x => !x.eliminado).map(x => x.puntosAcumulados));
      btnR.innerText = `🔄 Reengancharse (${maxP} pts)`; btnR.style.display = 'flex';
      btnR.onclick = () => { E.reenganchar(miSeat); playSnd('card-deal'); btnR.style.display = 'none'; showEndModal(); renderJuego(); };
    } else btnR.style.display = 'none';
  }
  if (E.partidoFinalizado && !canR) html += `<div class="rd-win">🎉 ¡${esc(E.players[E.ganadorPartido]?.name || 'GANADOR')} CAMPEÓN! 🎉</div>`;
  body.innerHTML = html; modal.style.display = 'flex'; modal.onpointerdown = modal.onwheel = stopNext;
  if (!E.partidoFinalizado && !canR) startNext();
}

function startNext() {
  stopNext(); const btn = $('btn-siguiente-mano'); if (!btn || isGuest()) return;
  let n = 8; btn.style.display = 'block'; btn.innerText = `🃏 Siguiente Mano (${n}s)`;
  nextTimer = setInterval(() => { if (--n <= 0) { stopNext(); nextRound(); } else btn.innerText = `🃏 Siguiente Mano (${n}s)`; }, 1000);
}
function stopNext() { if (nextTimer) { clearInterval(nextTimer); nextTimer = null; } showEl($('btn-siguiente-mano'), 'none'); }
function nextRound() {
  stopNext(); cerrarModal('modal-fin-ronda'); selIdx = null;
  if (engine.partidoFinalizado || isGuest()) return;
  showEl($('table-melds-area'), 'none'); engine.iniciarRonda(); playSnd('shuffle'); syncMP(); renderJuego(); botTurn();
}

const abrirModal = id => showEl($(id), 'flex'), cerrarModal = id => showEl($(id), 'none');
doc.querySelectorAll('.modal-close-btn,[data-close]').forEach(b => on(b, 'click', () => cerrarModal(b.dataset.close || b.closest('.modal-overlay').id)));
doc.querySelectorAll('.modal-overlay').forEach(ov => on(ov, 'click', e => { if (e.target === ov && ov.id !== 'modal-fin-ronda' && ov.id !== 'modal-sala') cerrarModal(ov.id); }));

function cerrarMenuHamburguesa() { showEl($('dropdown-menu-hamburguesa'), 'none'); }
win.cerrarMenuHamburguesa = cerrarMenuHamburguesa;
on($('btn-menu-hamburguesa'), 'click', e => {
  e.stopPropagation(); const dd = $('dropdown-menu-hamburguesa'); if (!dd) return;
  const open = dd.style.display === 'flex'; dd.style.display = open ? 'none' : 'flex';
  if (!open) showEl($('h-btn-salir'), $('btn-salir')?.style.display === 'none' ? 'none' : 'flex');
});
on(doc, 'click', e => { if (!$('mobile-menu-container')?.contains(e.target)) cerrarMenuHamburguesa(); });
['marcador', 'guia', 'reglamento', 'config', 'salir'].forEach(k => on($(`h-btn-${k}`), 'click', () => { cerrarMenuHamburguesa(); $(`btn-${k}`)?.click(); }));

on($('btn-marcador'), 'click', () => {
  const tb = $('marcador-tbody'), E = engine;
  if (tb && E) {
    tb.innerHTML = E.players.map(p => {
      const n = p.seat === miSeat ? `${p.name || 'Tú'} (Tú)` : oppName(p);
      return `<tr><td><strong>${esc(n)}</strong></td><td class="rd-pts ${p.puntosAcumulados > 80 ? 'bad' : ''}">${p.puntosAcumulados}/${E.config.limitePuntos}</td><td>${p.eliminado ? '💀' : '🟢'}</td></tr>`;
    }).join('');
  }
  abrirModal('modal-marcador');
});

function onRemoteAct(a) {
  const E = engine, f = E?.fase, s = a?.seat, p = a?.payload;
  if (miRol !== 'creador' || !a?.tipo || s === miSeat) return;
  const key = a._key || `${s}_${a.tipo}_${a.ts}`;
  if (seenKeys.has(key)) return; // Fix CE-15
  seenKeys.add(key); if (seenKeys.size > 200) seenKeys.delete(seenKeys.values().next().value);
  if (f !== 'acomodo' && s !== E.turnoSeat) return;
  if (a.tipo === 'robar_mazo' && f === 'robar') { E.robarMazo(s); playSnd('card-draw'); }
  else if (a.tipo === 'robar_pozo' && f === 'robar') { E.robarPozo(s); playSnd('card-draw'); }
  else if (a.tipo === 'descartar' && f === 'descartar' && typeof p?.cardIndex === 'number') { E.descartarCarta(s, p.cardIndex); playSnd('card-discard'); syncMP(); renderJuego(); return botTurn(); }
  else if (a.tipo === 'cortar' && f === 'descartar' && typeof p?.cardIndex === 'number') return iniciarFaseAcomodoUI(s, p.cardIndex);
  else if (a.tipo === 'colocar_carta' && f === 'acomodo' && p?.cartaId) E.colocarCarta(s, p.cartaId);
  else if (a.tipo === 'acomodar_todas' && f === 'acomodo') E.acomodarTodasDelJugador(s);
  else if (a.tipo === 'confirmar_corte' && f === 'acomodo') return endCutUI();
  else return;
  syncMP(); renderJuego();
}

function aplicarEstadoJuegoRemoto(st) {
  if (!st) return;
  const E = engine || (engine = new CongaEngine()), ci = st.corteInfo;
  Object.assign(E, {
    partidoIniciado: true, rondaActual: st.rondaActual, turnoSeat: st.turnoSeat, fase: st.fase,
    ultimoCortador: st.ultimoCortador, partidoFinalizado: !!st.partidoFinalizado, ganadorPartido: st.ganadorPartido,
    corteInfo: ci ? { ...ci, melds: mapMM(ci.melds), unmelded: mapM(ci.unmelded), cartaDescarte: ci.cartaDescarte ? mapCard(ci.cartaDescarte) : null } : null,
    cartasAcomodadas: Array.isArray(st.cartasAcomodadas) ? st.cartasAcomodadas.map(a => ({ ...a, carta: a.carta ? mapCard(a.carta) : null })) : [],
    discardPile: Array.isArray(st.discardPile) ? mapM(st.discardPile) : []
  });
  if (typeof st.deckCount === 'number') E.deck = Array.from({ length: st.deckCount }, (_, i) => new Carta(1, 'Espada', false, `deck_${i}`));
  if (Array.isArray(st.players)) {
    E.numJugadores = st.players.length; // Fix CE-7
    E.players = st.players.map(pd => Object.assign(new Jugador(pd.seat, pd.name, pd.isBot), {
      puntosAcumulados: pd.puntosAcumulados || 0, eliminado: !!pd.eliminado, reenganches: pd.reenganches || 0,
      puntosSueltos: pd.puntosSueltos || 0, hand: mapM(pd.hand), melds: mapMM(pd.melds), unmelded: mapM(pd.unmelded)
    }));
  }
  const inH = new Set(); E.players.forEach(p => p?.hand?.forEach(c => c?.id && inH.add(c.id)));
  if (E.discardPile.length) E.discardPile = E.discardPile.filter(c => c && !inH.has(c.id));
  if (st.resultadoRonda) { E.resultadoRonda = st.resultadoRonda; if ($('modal-fin-ronda')?.style.display !== 'flex') showEndModal(); }
  else cerrarModal('modal-fin-ronda');
  renderJuego();
}
window.aplicarEstadoJuegoRemoto = aplicarEstadoJuegoRemoto;

function openRoomModal(mode, code = '') {
  const c = mode === 'crear'; setTxt('modal-sala-title', c ? '🌐 Crear Sala Online' : '🔑 Unirse a Sala Online');
  setVis($('form-crear-sala'), c, 'flex'); setVis($('form-unirse-sala'), !c, 'flex'); showEl($('info-sala-espera'), 'none');
  const nick = (engine.config.nombreJugador && engine.config.nombreJugador !== 'TÚ') ? engine.config.nombreJugador : '';
  const inp = $(c ? 'input-crear-nombre' : 'input-unirse-nombre'); if (inp) { inp.value = nick; if (c) inp.focus(); }
  if (!c) setVal('input-codigo-sala', code);
  abrirModal('modal-sala');
}

function enterRoomWait(code, seat, isHost) {
  miSeat = seat; miRol = isHost ? 'creador' : 'invitado'; modoJuego = 'multiplayer';
  setTxt('modal-sala-title', '🌐 Sala de Espera');
  ['form-crear-sala', 'form-unirse-sala'].forEach(id => showEl($(id), 'none'));
  showEl($('info-sala-espera'), 'block');
  setTxt('sala-codigo-display', code); setTxt('room-code-tag', code);
  setVis($('btn-host-iniciar'), isHost, 'block'); showEl($('room-code-tag'), 'inline-block');
  FM().escucharSala(s => {
    if ($('sala-lista-jugadores') && s.jugadores) $('sala-lista-jugadores').innerHTML = s.jugadores.map(j => `<div class="sala-ply">👤 ${esc(j.name)}</div>`).join('');
    const en = Boolean(s.jugadores?.length >= 2); CM()?.habilitarChat(en, code);
    if (!isHost && s.estado === 'jugando' && s.estadoJuego) { cerrarModal('modal-sala'); showEl($('start-screen'), 'none'); setSalir(true); CM()?.habilitarChat(en, code); aplicarEstadoJuegoRemoto(s.estadoJuego); }
    else if (!isHost && s.estado === 'finalizado') { alert("Sala cerrada."); salirAlLobby(); }
  }, isHost ? onRemoteAct : undefined);
}

const getNick = (id, fb) => { const v = $(id)?.value.trim() || ''; return (v && v.toUpperCase() !== 'TÚ') ? v : (engine.config.nombreJugador?.toUpperCase() !== 'TÚ' ? engine.config.nombreJugador : fb); };
const errMsg = e => alert("Error: " + e.message);
on($('btn-crear-online'), 'click', () => FM()?.isAvailable() ? openRoomModal('crear') : alert("Firebase off."));
on($('btn-unirse-online'), 'click', () => openRoomModal('unirse', ''));
win.unirseDesdeListaPublica = c => openRoomModal('unirse', c);

on($('btn-confirmar-crear'), 'click', async () => {
  const fm = FM(); if (!fm?.isAvailable()) return alert("Firebase off.");
  const n = getNick('input-crear-nombre', 'Anfitrión'); setNick(n);
  fm.crearSala(n, 2, true, engine.config).then(r => enterRoomWait(r.codigo, 0, true), errMsg);
});

on($('btn-host-iniciar'), 'click', async () => {
  const fm = FM(); modoJuego = 'multiplayer'; miSeat = 0; miRol = 'creador';
  cerrarModal('modal-sala'); showEl($('start-screen'), 'none'); setSalir(true);
  CM()?.habilitarChat(Boolean(engine.players.length >= 2 && !engine.players[1]?.isBot), fm?.getCodigoSala());
  await fm.iniciarPartidaOnline(engine); renderJuego(); botTurn();
});

on($('btn-confirmar-unirse'), 'click', async () => {
  const code = $('input-codigo-sala').value.trim(); if (!code) return alert("Código inválido.");
  const n = getNick('input-unirse-nombre', 'Invitado'); setNick(n);
  FM().unirseSala(code, n).then(r => enterRoomWait(code, r.seat, false), errMsg);
});

FM()?.isAvailable() && FM().escucharSalasPublicas(salas => {
  const c = $('lista-salas-container');
  if (c) c.innerHTML = salas.length ? salas.map(s => `<div class="room-row"><div><strong>${esc(s.codigo)}</strong> (${esc(s.creador)})</div><button class="btn-icon" onclick="window.unirseDesdeListaPublica('${esc(s.codigo)}')">Entrar</button></div>`).join('')
    : '<div class="empty-rooms">Sin salas públicas.</div>';
});

NICKS.forEach(id => on($(id), 'input', e => setNick(e.target.value)));

on(win, 'keydown', e => {
  if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT') return;
  if (e.key === 'Escape') return doc.querySelectorAll('.modal-overlay').forEach(ov => { if (ov.id !== 'modal-fin-ronda' && ov.id !== 'modal-sala' && ov.style.display === 'flex') cerrarModal(ov.id); });
  if (!engine?.partidoIniciado || engine.turnoSeat !== miSeat) return;
  const k = e.key.toLowerCase();
  if ((e.key === ' ' || k === 'r') && engine.fase === 'robar') { e.preventDefault(); $('btn-robar-mazo').click(); }
  else if (k === 'p' && engine.fase === 'robar') { e.preventDefault(); $('btn-robar-pozo').click(); }
  else if (k === 'd' && engine.fase === 'descartar' && selIdx !== null) { e.preventDefault(); execDiscard(); }
  else if (k === 'c' && engine.fase === 'descartar' && selIdx !== null && engine.puedeCortar(miSeat, selIdx)) { e.preventDefault(); $('btn-cortar').click(); }
  else if (e.key >= '1' && e.key <= '8') { const i = parseInt(e.key) - 1; if (i < (engine.players[miSeat]?.hand.length || 0)) { e.preventDefault(); selCard(i); } }
});

loadCfg();
on(win, 'resize', scaleUI); on(win, 'orientationchange', scaleUI);
scaleUI(); CM()?.init(); CM()?.habilitarChat(false);