// js/app.js - Controlador Principal Conga Uruguaya (Zoom, Modales Móviles, Sync No-Bloqueante, Logros y UX)

let engine = new CongaEngine();
const bot = new CongaBot('normal'), sound = new SoundManager();
Object.assign(window, { engine, bot, sound });

let modoJuego = 'singleplayer', miSeat = 0, miRol = 'creador', selIdx = null;
let nextTimer = null, botTimer = null, botBusy = false, tapTrack = { id: null, ts: 0 };
let cCardW = 128, cCardOv = -18, lastW = -1, lastH = -1;
let syncWatchdog = null, toastTimer = null, achTimer = null;
let statsRoundRecorded = -1, statsMatchRecorded = -1, statsRoomKey = '', reengancheUsadoEnPartido = false;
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
const SM = () => win.StatsManager;
const isGuest = () => modoJuego === 'multiplayer' && miRol !== 'creador';
const isMob = () => (win.innerWidth || 1024) <= 768;
const canDisc = () => engine.turnoSeat === miSeat && engine.fase === 'descartar';
const canDraw = () => engine.turnoSeat === miSeat && engine.fase === 'robar';
const me = () => engine.players[miSeat];
const syncMP = () => { if (modoJuego === 'multiplayer') FM()?.sincronizarEstado(engine); };
const syncUI = () => { syncMP(); renderJuego(); };
const cUrl = c => typeof c?.getAssetUrl === 'function' ? c.getAssetUrl() : new Carta(c?.valor, c?.palo, c?.esComodin, c?.id).getAssetUrl();
const esc = s => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#039;');
const fanTf = (i, n, a, y, tx = 0) => `${tx ? `translateX(${tx}px) ` : ''}rotate(${(i - (n - 1) / 2) * a}deg) translateY(${Math.abs(i - (n - 1) / 2) * y}px)`;
const mapCard = c => new Carta(c.valor, c.palo, c.esComodin, c.id), mapM = a => (a || []).map(mapCard), mapMM = a => (a || []).map(mapM);
const clamp = (n, a, b) => Math.max(a, Math.min(b, Math.round(n)));
const mk = (tag, cls, txt) => { const e = doc.createElement(tag); if (cls) e.className = cls; if (txt !== undefined) e.innerText = txt; return e; };
const oppName = p => { const n = p?.name?.trim(); return (!n || n.toUpperCase() === 'TÚ') ? (modoJuego === 'multiplayer' ? 'Rival' : `Bot ${p?.seat === 1 ? 'Tatú' : (p?.seat === 2 ? 'Gaucho' : 'Pampero')}`) : n; };
const cutLbl = c => { const n = c?.cortadorNombre?.trim(); return (!n || n.toUpperCase() === 'TÚ') ? (c?.cortadorSeat === miSeat ? 'Tú' : 'el Rival') : n; };

Object.defineProperty(win, 'miSeat', { get: () => miSeat, set: v => { miSeat = v; }, configurable: true });
Object.defineProperty(win, 'modoJuego', { get: () => modoJuego, set: v => { modoJuego = v; }, configurable: true });
Object.defineProperty(win, 'miRol', { get: () => miRol, set: v => { miRol = v; }, configurable: true });

// Indicador de sincronización online NO oscurecedor y con watchdog anti-bloqueo
function showSyncPending(label = '⟳ Sincronizando...') {
  const pill = $('mp-sync-pill');
  if (pill) { pill.innerText = label; pill.style.display = 'inline-flex'; }
  clearTimeout(syncWatchdog);
  syncWatchdog = setTimeout(clearSyncPending, 3500);
}
function clearSyncPending() {
  clearTimeout(syncWatchdog); syncWatchdog = null;
  showEl($('mp-sync-pill'), 'none');
}
const sendAct = (t, p) => { showSyncPending(); return FM()?.enviarAccion(t, p); };

function showToast(msg, ms = 2400) {
  let el = $('conga-toast-banner');
  if (!el) { el = mk('div', '', ''); el.id = 'conga-toast-banner'; doc.body.appendChild(el); }
  el.innerText = msg; el.style.display = 'block';
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.style.display = 'none'; }, ms);
}
win.showToast = showToast;

function showAchievementQueue(list) {
  if (!Array.isArray(list) || !list.length) return;
  const ach = list[0], rest = list.slice(1), box = $('achievement-toast');
  playSnd('achievement');
  if (!box) return;
  setTxt('ach-toast-icon', ach.icon || '🏆');
  setTxt('ach-toast-title', `${ach.title} — ${ach.desc}`);
  box.style.display = 'flex';
  clearTimeout(achTimer);
  achTimer = setTimeout(() => {
    box.style.display = 'none';
    if (rest.length) setTimeout(() => showAchievementQueue(rest), 250);
  }, 3400);
}

// Zoom y Paneo de Mesa (rueda del mouse + pellizco táctil de 2 dedos + atajos +/-/0)
const TableZoom = {
  scale: 1, panX: 0, panY: 0, min: 0.75, max: 1.85,
  _pinchDist: 0, _pinchScale: 1, _pinchMidX: 0, _pinchMidY: 0, _startPanX: 0, _startPanY: 0,
  clampPan(px, py, sc) {
    if (sc <= 1.01) return { x: 0, y: 0 };
    const st = $('table-zoom-stage');
    const w = st?.clientWidth || win.innerWidth || 1024, h = st?.clientHeight || win.innerHeight || 768;
    const maxX = Math.round(((sc - 1) * w) * 0.5 + 40), maxY = Math.round(((sc - 1) * h) * 0.5 + 40);
    return { x: Math.max(-maxX, Math.min(maxX, Math.round(px))), y: Math.max(-maxY, Math.min(maxY, Math.round(py))) };
  },
  apply() {
    const st = $('table-zoom-stage'), btn = $('btn-reset-zoom');
    const c = this.clampPan(this.panX, this.panY, this.scale);
    this.panX = c.x; this.panY = c.y;
    if (st) st.style.transform = this.scale === 1 && !this.panX && !this.panY ? '' : `translate3d(${this.panX}px, ${this.panY}px, 0) scale(${this.scale.toFixed(3)})`;
    if (btn) {
      const zoomed = Math.abs(this.scale - 1) > 0.01;
      btn.style.display = zoomed ? 'inline-flex' : 'none';
      btn.innerText = `🔍 ${Math.round(this.scale * 100)}%`;
    }
  },
  setScale(next, cx = null, cy = null) {
    const prev = this.scale, sc = Math.max(this.min, Math.min(this.max, Number(next) || 1));
    if (Math.abs(sc - 1) < 0.02) { this.scale = 1; this.panX = 0; this.panY = 0; return this.apply(); }
    const st = $('table-zoom-stage');
    if (st && cx !== null && cy !== null && prev > 0) {
      const r = st.getBoundingClientRect(), ox = cx - (r.left + r.width / 2), oy = cy - (r.top + r.height / 2);
      const ratio = sc / prev;
      this.panX = Math.round(this.panX * ratio - ox * (ratio - 1));
      this.panY = Math.round(this.panY * ratio - oy * (ratio - 1));
    }
    this.scale = sc;
    this.apply();
  },
  step(delta) { this.setScale(this.scale + delta); },
  reset() { this.scale = 1; this.panX = 0; this.panY = 0; this.apply(); },
  init() {
    const st = $('table-zoom-stage'); if (!st) return;
    st.addEventListener('wheel', e => {
      if ($('start-screen')?.style.display !== 'none') return;
      if (e.target.closest('#table-melds-container')) return;
      e.preventDefault();
      const factor = e.deltaY < 0 ? 0.1 : -0.1;
      this.setScale(this.scale + factor, e.clientX, e.clientY);
    }, { passive: false });

    st.addEventListener('touchstart', e => {
      if (e.touches.length === 2) {
        const [t1, t2] = e.touches;
        this._pinchDist = Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY) || 1;
        this._pinchScale = this.scale;
        this._pinchMidX = (t1.clientX + t2.clientX) / 2;
        this._pinchMidY = (t1.clientY + t2.clientY) / 2;
        this._startPanX = this.panX; this._startPanY = this.panY;
      }
    }, { passive: true });

    st.addEventListener('touchmove', e => {
      if (e.touches.length === 2 && this._pinchDist > 0) {
        e.preventDefault();
        const [t1, t2] = e.touches;
        const dist = Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY) || 1;
        const midX = (t1.clientX + t2.clientX) / 2, midY = (t1.clientY + t2.clientY) / 2;
        this.scale = Math.max(this.min, Math.min(this.max, this._pinchScale * (dist / this._pinchDist)));
        this.panX = this._startPanX + (midX - this._pinchMidX);
        this.panY = this._startPanY + (midY - this._pinchMidY);
        this.apply();
      }
    }, { passive: false });

    st.addEventListener('touchend', e => { if (e.touches.length < 2) this._pinchDist = 0; }, { passive: true });
    $('btn-reset-zoom')?.addEventListener('click', () => this.reset());
  }
};
win.TableZoom = TableZoom;

// Posicionamiento seguro y arrastre libre de diálogos para no tapar las cartas del jugador
const ModalPositioner = {
  clampDragPosition(left, top, cardW, cardH, vw, vh) {
    const pad = 8;
    const maxL = Math.max(pad, vw - cardW - pad), maxT = Math.max(pad, vh - cardH - pad);
    return {
      left: Math.max(pad, Math.min(maxL, Math.round(left))),
      top: Math.max(pad, Math.min(maxT, Math.round(top)))
    };
  },
  computeSafeModalPosition(cardW, cardH, vw, vh, handTop = null) {
    const left = Math.max(8, Math.round((vw - cardW) / 2));
    const safeBottom = handTop !== null ? handTop - 8 : vh - 16;
    const preferredTop = Math.max(46, Math.min(Math.round((vh - cardH) * 0.25), safeBottom - cardH));
    return this.clampDragPosition(left, Math.max(46, preferredTop), cardW, cardH, vw, vh);
  },
  resetCard(modalEl) {
    const card = modalEl?.querySelector('.modal-card');
    if (!card) return;
    card.classList.remove('is-dragged', 'modal-peek-collapsed');
    card.style.left = card.style.top = card.style.width = '';
  },
  placeAboveHand(modalEl) {
    if (!modalEl || !engine?.partidoIniciado) return;
    const card = modalEl.querySelector('.modal-card');
    if (!card || card.classList.contains('is-dragged')) return;
    const vw = win.innerWidth || 1024, vh = win.innerHeight || 768;
    const rect = card.getBoundingClientRect();
    const fanEl = $('player-hand-fan');
    const handRect = fanEl ? fanEl.getBoundingClientRect() : null;
    if (rect.width > 0 && rect.height > 0 && handRect && handRect.height > 20) {
      const pos = this.computeSafeModalPosition(rect.width, rect.height, vw, vh, handRect.top);
      // Si cabe arriba sin tapar las cartas o desplaza hacia zona superior segura
      if (rect.bottom > handRect.top + 12 && pos.top < rect.top) {
        card.style.width = `${Math.round(rect.width)}px`;
        card.classList.add('is-dragged');
        card.style.left = `${pos.left}px`;
        card.style.top = `${pos.top}px`;
      }
    }
  },
  initDraggableModals() {
    doc.querySelectorAll('.modal-overlay').forEach(ov => {
      const card = ov.querySelector('.modal-card'), hdr = ov.querySelector('.modal-header');
      if (!card || !hdr) return;
      let pid = null, sx = 0, sy = 0, startL = 0, startT = 0, w = 0, h = 0;
      hdr.addEventListener('pointerdown', e => {
        if (e.target.closest('button')) return;
        const r = card.getBoundingClientRect();
        pid = e.pointerId; sx = e.clientX; sy = e.clientY;
        startL = r.left; startT = r.top; w = r.width; h = r.height;
        card.style.width = `${Math.round(w)}px`;
        card.classList.add('is-dragged');
        card.style.left = `${Math.round(startL)}px`;
        card.style.top = `${Math.round(startT)}px`;
        stopNext();
        try { hdr.setPointerCapture(pid); } catch (_) {}
      });
      hdr.addEventListener('pointermove', e => {
        if (pid === null || e.pointerId !== pid) return;
        const vw = win.innerWidth || 1024, vh = win.innerHeight || 768;
        const p = this.clampDragPosition(startL + (e.clientX - sx), startT + (e.clientY - sy), w, h, vw, vh);
        card.style.left = `${p.left}px`; card.style.top = `${p.top}px`;
      });
      const end = e => {
        if (pid === null || e.pointerId !== pid) return;
        try { hdr.releasePointerCapture(pid); } catch (_) {}
        pid = null;
      };
      hdr.addEventListener('pointerup', end);
      hdr.addEventListener('pointercancel', end);
    });
  }
};
win.ModalPositioner = ModalPositioner;

const NICKS = ['input-lobby-nombre', 'input-crear-nombre', 'input-unirse-nombre', 'cfg-nombre'];

function applyFeltTheme(theme = 'verde') {
  const valid = ['verde', 'azul', 'borgona', 'madera'].includes(theme) ? theme : 'verde';
  doc.documentElement.dataset.felt = valid;
  return valid;
}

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
    cfg.dificultad = cfg.dificultad || 'normal';
    cfg.tapete = applyFeltTheme(cfg.tapete || 'verde');
    bot.setDifficulty(cfg.dificultad);
    NICKS.forEach(id => setVal(id, cfg.nombreJugador));
    setVal('cfg-limite-puntos', cfg.limitePuntos || 100);
    setVal('cfg-deck-size', cfg.deckSize || 48);
    setVal('cfg-dificultad', cfg.dificultad);
    setVal('cfg-tapete', cfg.tapete);
    chk('cfg-comodines', cfg.conComodines !== false);
    chk('cfg-sonido', !sound.muted);
    const volPct = Math.round((sound.volume ?? 0.85) * 100);
    setVal('cfg-volumen', volPct);
    setTxt('cfg-volumen-val', `${volPct}%`);
    chk('cfg-mostrar-puntos', cfg.mostrarPuntosCartas === true);
  } catch (_) {}
}

function saveCfg() {
  try {
    const n = $('cfg-nombre')?.value.trim() || 'TÚ';
    const dif = $('cfg-dificultad')?.value || 'normal';
    const tap = applyFeltTheme($('cfg-tapete')?.value || 'verde');
    const vol = parseInt($('cfg-volumen')?.value);
    const cfg = {
      nombreJugador: n, limitePuntos: parseInt($('cfg-limite-puntos')?.value) || 100,
      deckSize: parseInt($('cfg-deck-size')?.value) || 48, conComodines: $('cfg-comodines')?.checked !== false,
      mostrarPuntosCartas: Boolean($('cfg-mostrar-puntos')?.checked),
      dificultad: dif, tapete: tap
    };
    setNick(n); Object.assign(engine.config, cfg);
    bot.setDifficulty(dif);
    sound.setMuted($('cfg-sonido')?.checked === false);
    if (Number.isFinite(vol)) sound.setVolume(vol / 100);
    ls.setItem('conga_config', JSON.stringify(cfg));
    cerrarModal('modal-config');
    if (engine.players[miSeat]) engine.players[miSeat].name = n;
    renderJuego();
  } catch (_) {}
}

const setSalir = m => { setVis($('btn-salir'), m, 'block'); setVis($('h-btn-salir'), m, 'flex'); };

window.iniciarSolo = function (n = 2) {
  modoJuego = 'singleplayer'; miSeat = 0; miRol = 'creador'; selIdx = null;
  statsRoundRecorded = -1; statsMatchRecorded = -1; statsRoomKey = ''; reengancheUsadoEnPartido = false;
  clearTimeout(botTimer); botTimer = null; botBusy = false;
  clearSyncPending(); TableZoom.reset();
  stopNext(); showEl($('start-screen'), 'none'); setSalir(true);
  bot.setDifficulty(engine.config.dificultad || 'normal');
  engine.configurarPartida(n); playSnd('shuffle'); CM()?.habilitarChat(false);
  renderJuego(); botTurn();
};

function salirAlLobby() {
  if (CM()) { CM().habilitarChat(false); CM().limpiarMensajes(); }
  if (modoJuego === 'multiplayer') FM()?.desconectar();
  clearTimeout(botTimer); botTimer = null;
  clearSyncPending(); TableZoom.reset();
  stopNext(); botBusy = engine.partidoIniciado = false; selIdx = null;
  statsRoundRecorded = -1; statsMatchRecorded = -1; statsRoomKey = ''; reengancheUsadoEnPartido = false;
  seenKeys.clear();
  modoJuego = 'singleplayer'; miSeat = 0; miRol = 'creador';
  showEl($('start-screen'), 'flex'); setSalir(false); showEl($('room-code-tag'), 'none');
  showEl($('info-sala-espera'), 'none');
  if ($('sala-lista-jugadores')) $('sala-lista-jugadores').innerHTML = '';
  setVal('input-codigo-sala', '');
  doc.querySelectorAll('.modal-overlay').forEach(m => { ModalPositioner.resetCard(m); m.style.display = 'none'; });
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
  clearTimeout(botTimer);
  botTimer = setTimeout(() => { botTimer = null; if (engine?.partidaToken === tok) botTurn(); }, 400);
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

function showCardInspect(carta, statusTxt, x, y) {
  if (!carta) return;
  let tip = $('card-inspect-tooltip');
  if (!tip) { tip = mk('div', '', ''); tip.id = 'card-inspect-tooltip'; doc.body.appendChild(tip); }
  const nombre = typeof carta.getNombreCriollo === 'function' ? carta.getNombreCriollo() : `${carta.valor} de ${carta.palo}`;
  const pts = typeof carta.getPuntosSueltos === 'function' ? carta.getPuntosSueltos() : 0;
  tip.innerHTML = `<strong style="color:var(--gold)">${esc(nombre)}</strong><br><span>Valor suelto: <b>${pts} pts</b></span><br><span style="color:#aaa">${esc(statusTxt)}</span>`;
  tip.style.display = 'block';
  const vw = win.innerWidth || 1024, vh = win.innerHeight || 768;
  tip.style.left = `${Math.max(8, Math.min(vw - 230, x + 10))}px`;
  tip.style.top = `${Math.max(8, Math.min(vh - 90, y - 70))}px`;
  playSnd('inspect');
  clearTimeout(tip._t);
  tip._t = setTimeout(() => { tip.style.display = 'none'; }, 2400);
}

function meldBox(title, cards, chkAcom = false) {
  const b = mk('div', 'meld-group-box'), r = mk('div', 'meld-cards-row');
  cards.forEach(c => {
    const ac = chkAcom && engine.cartasAcomodadas?.some(a => a.carta?.id === c.id), m = mk('div', `meld-card-mini${ac ? ' card-acomodada' : ''}`);
    m.style.backgroundImage = `url("${cUrl(c)}")`;
    m.title = `${c.getNombreCriollo?.() || `${c.valor} de ${c.palo}`}${ac ? ' (Colocada)' : ''}`;
    m.addEventListener('contextmenu', e => { e.preventDefault(); showCardInspect(c, ac ? 'Carta acomodada en mesa' : title, e.clientX, e.clientY); });
    r.appendChild(m);
  });
  b.append(mk('div', 'meld-group-title', title), r);
  return b;
}

function renderPozoPopover() {
  const pill = $('pozo-count-pill'), pop = $('pozo-history-popover'), cardsBox = $('pozo-history-cards');
  const len = engine?.discardPile?.length || 0;
  if (pill) {
    pill.style.display = len > 0 ? 'inline-block' : 'none';
    pill.innerText = `♻️ ${len}`;
  }
  if (pop && cardsBox) {
    if (!len) { pop.style.display = 'none'; return; }
    const recent = engine.discardPile.slice(-3);
    cardsBox.innerHTML = recent.map((c, idx) =>
      `<div class="pozo-hist-mini" title="${esc(c.getNombreCriollo?.() || '')}${idx === recent.length - 1 ? ' (Tope)' : ''}" style="background-image:url('${cUrl(c)}')"></div>`
    ).join('');
  }
}

function renderJuego() {
  scaleUI();
  const E = engine; if (!E?.partidoIniciado) return;
  const f = E.fase;
  if (f === 'fin_ronda' && $('modal-fin-ronda')?.style.display !== 'flex') showEndModal();
  if (f !== 'fin_ronda' || E.partidoFinalizado) stopNext();

  const myP = E.players[miSeat], myTurn = E.turnoSeat === miSeat && myP && !myP.eliminado;
  const isAc = (f === 'acomodo' || f === 'fin_ronda') && E.corteInfo, rev = f === 'acomodo' || f === 'fin_ronda';
  const manoActual = E.players[E.manoSeat]?.eliminado ? E._siguienteActivo(E.manoSeat) : E.manoSeat;

  const myManoEl = $('my-mano-badge');
  if (myManoEl) myManoEl.style.display = manoActual === miSeat ? 'inline-flex' : 'none';

  const opp = $('opponents-area');
  if (opp) {
    opp.innerHTML = E.players.filter(p => p.seat !== miSeat).map(p => {
      let mini = '';
      for (let i = 0; i < p.hand.length; i++) {
        const tf = fanTf(i, p.hand.length, 5, 1.5), c = p.hand[i];
        mini += (rev && c) ? `<div class="mini-card-front" style="background-image:url('${cUrl(c)}');transform:${tf};"></div>` : `<div class="mini-card-back" style="transform:${tf};"></div>`;
      }
      const manoPill = manoActual === p.seat ? '<span class="mano-pill" title="Es mano en esta ronda">✋ MANO</span>' : '';
      return `<div class="opponent-badge${E.turnoSeat === p.seat ? ' active-turn' : ''}"><div class="opponent-name">${esc(oppName(p))}${p.eliminado ? ' 💀' : ''}${manoPill}</div><div class="opponent-score">${p.puntosAcumulados} pts</div><div class="opponent-cards-mini">${mini}</div></div>`;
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
  renderPozoPopover();

  const tArea = $('table-melds-area');
  if (tArea) {
    setVis(tArea, isAc, 'flex');
    if (isAc) {
      const c = E.corteInfo, suf = c.cortadorSeat === miSeat ? 'Tuyo' : `de ${cutLbl(c)}`, cont = $('table-melds-container');
      setTxt('table-melds-title', c.esCongaLimpia ? `🏆 ¡CONGA LIMPIA ${suf}!` : (c.esCongaConComodin ? `🔥 ¡CONGA ${suf}!` : (c.esCorteCero ? `⭐ ¡Corte 0 ${suf}!` : `✂️ Corte ${suf} (${c.puntosSueltos}p)`)));
      setTxt('table-melds-pts', c.esCongaLimpia ? 'GANADO' : (c.esCongaConComodin ? '-25 Pts' : (c.esCorteCero ? '-10 Pts' : (c.permiteAcomodo ? (f === 'acomodo' ? (c.cortadorSeat === miSeat ? 'Esperando...' : '👉 ¡Coloca!') : 'Fin') : ''))));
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
      const lig = melded.has(carta.id);
      const cName = typeof carta.getNombreCriollo === 'function' ? carta.getNombreCriollo() : `${carta.valor} de ${carta.palo}`;
      el.setAttribute('role', 'button');
      el.setAttribute('tabindex', '0');
      el.setAttribute('aria-pressed', selIdx === idx ? 'true' : 'false');
      el.setAttribute('aria-label', `${cName}${E.config.mostrarPuntosCartas && f !== 'acomodo' ? (lig ? ', ligada' : `, ${carta.getPuntosSueltos?.() ?? 0} puntos sueltos`) : ''}`);
      if (E.config.mostrarPuntosCartas && f !== 'acomodo') {
        el.appendChild(mk('div', `card-meld-badge ${lig ? 'badge-ligada' : 'badge-suelta'}`, lig ? 'LIGADA' : `${carta.getPuntosSueltos?.() ?? 0}p`));
      }
      el.addEventListener('contextmenu', e => {
        e.preventDefault();
        showCardInspect(carta, lig ? 'Ligada en juego propio' : 'Carta suelta en mano', e.clientX, e.clientY);
      });
      if (f === 'acomodo' && E.corteInfo?.permiteAcomodo && miSeat !== E.corteInfo.cortadorSeat && E.puedeColocarCarta(miSeat, carta.id)) {
        el.classList.add('card-placeable'); el.appendChild(mk('div', 'badge-colocar', '➕ COLOCAR'));
        const placeFn = e => { e.stopPropagation(); sendOrLocal('colocar_carta', { cartaId: carta.id }, () => { if (E.colocarCarta(miSeat, carta.id)) playSnd('card-deal'); }); };
        el.addEventListener('click', placeFn);
        el.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); placeFn(e); } });
      } else if (f !== 'acomodo') {
        habilitarArrastreReorden(el, idx, myP.hand, fan);
        el.addEventListener('keydown', e => {
          if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); selCard(idx); }
        });
      }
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
win.renderJuego = renderJuego;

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
win.actualizarVolumenMazo = actualizarVolumenMazo;

const selCard = idx => { if (canDisc()) { selIdx = selIdx === idx ? null : idx; renderJuego(); } };
const trigDiscard = idx => { tapTrack = { id: null, ts: 0 }; selIdx = idx; execDiscard(); };

const on = (el, ev, fn) => el?.addEventListener(ev, fn);
function habilitarArrastreReorden(dom, idx, hand, cont) {
  let sx = 0, sy = 0, drag = false, moved = false, movedTimer = null, slot = idx, pid = null, sibs = [], ctrs = [], shift = 60, dRect = null;
  const tot = hand.length, dCont = () => $('discard-pile-container'), inDrop = (x, y) => dRect && x >= dRect.left - 40 && x <= dRect.right + 40 && y >= dRect.top - 40 && y <= dRect.bottom + 40;
  const reset = () => { dom.classList.remove('is-dragging'); dom.style.transform = ''; sibs.forEach(s => { s.style.transform = s.style.transition = ''; }); };

  on(dom, 'pointerdown', e => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (movedTimer) { clearTimeout(movedTimer); movedTimer = null; }
    sx = e.clientX; sy = e.clientY; drag = moved = false; slot = idx; pid = e.pointerId;
    const z = TableZoom.scale || 1;
    sibs = Array.from(cont.children).filter(el => el.classList.contains('hand-card'));
    ctrs = sibs.map(el => { const r = el.getBoundingClientRect(); return r.left + r.width / 2; });
    if (ctrs.length > 1) shift = (Math.abs(ctrs[1] - ctrs[0]) / z) || 60;
    dRect = dCont()?.getBoundingClientRect() || null;
    try { dom.setPointerCapture(e.pointerId); } catch (_) {}
  });

  on(dom, 'pointermove', e => {
    if (pid === null || e.pointerId !== pid) return;
    const z = TableZoom.scale || 1;
    const rawDx = e.clientX - sx, rawDy = e.clientY - sy;
    const dx = rawDx / z, dy = rawDy / z;
    if (!drag && Math.hypot(rawDx, rawDy) >= 7) { drag = moved = true; dom.classList.add('is-dragging'); navigator.vibrate?.(10); }
    if (!drag) return;
    dom.style.transform = `translate3d(${dx}px, ${dy - 14}px, 0) scale(1.12) rotate(${dx * 0.04}deg)`;
    const drop = (inDrop(e.clientX, e.clientY) || dy < -65) && canDisc();
    dCont()?.classList.toggle('highlight-drop-target', drop);
    const mob = isMob(), aS = mob ? 2.2 : 4, yS = mob ? 1.5 : 3;
    if (drop) sibs.forEach((s, i) => { if (i !== idx) s.style.transform = fanTf(i, tot, aS, yS); });
    else {
      let near = idx, minD = Infinity;
      ctrs.forEach((cx, i) => { const d = Math.abs((ctrs[idx] || 0) + rawDx - cx); if (d < minD) { minD = d; near = i; } });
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
    const z = TableZoom.scale || 1, dy = (e.clientY - sy) / z; reset();
    if (canDisc() && (inDrop(e.clientX, e.clientY) || dy < -60)) { selIdx = idx; execDiscard(); }
    else if (slot !== idx && slot >= 0 && slot < hand.length) {
      const [mv] = hand.splice(idx, 1); hand.splice(slot, 0, mv);
      if (selIdx === idx) selIdx = slot;
      else if (selIdx !== null) { if (idx < selIdx && slot >= selIdx) selIdx--; else if (idx > selIdx && slot <= selIdx) selIdx++; }
      playSnd('card-deal'); renderJuego();
    } else renderJuego();
    moved = true; drag = false; movedTimer = setTimeout(() => { moved = false; movedTimer = null; }, 300);
  };

  on(dom, 'pointerup', endDrag); on(dom, 'pointercancel', endDrag);
  on(dom, 'click', e => {
    if (moved) { moved = false; e.preventDefault(); return e.stopPropagation(); }
    e.stopPropagation();
    const card = hand[idx], now = Date.now();
    if (e.altKey && card) return showCardInspect(card, 'Carta en tu mano', e.clientX, e.clientY);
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
  if (selIdx === null || selIdx < 0 || !hand || selIdx >= hand.length) return showToast("Seleccioná una carta primero.");
  if (engine.origenRobo === 'pozo' && engine.cartaRobada && hand[selIdx]?.id === engine.cartaRobada.id) return showToast("No podés tirar la misma carta recién alzada del pozo.");
  const idx = selIdx; selIdx = null; tapTrack = { id: null, ts: 0 };
  if (isGuest()) return sendAct('descartar', { cardIndex: idx });
  engine.descartarCarta(miSeat, idx); playSnd('card-discard'); syncUI(); botTurn();
}
const confirmCutUI = () => {
  if (engine?.fase === 'acomodo') (isGuest() ? sendAct('confirmar_corte') : endCutUI());
  else if (engine?.fase === 'fin_ronda') showEndModal();
};

function openStatsModal() {
  const sum = SM()?.getSummary?.();
  const kpi = $('stats-kpi-container'), grid = $('stats-achievements-grid');
  if (sum && kpi) {
    const pm = sum.porModo || {};
    const mStr = `1v1 ${pm.solo2?.ganadas || 0}/${pm.solo2?.jugadas || 0} · 4P ${pm.solo4?.ganadas || 0}/${pm.solo4?.jugadas || 0} · Online ${pm.online?.ganadas || 0}/${pm.online?.jugadas || 0}`;
    kpi.innerHTML = [
      ['Partidas', sum.partidasJugadas], ['Victorias', `${sum.victorias} (${sum.winRate}%)`], ['Mejor Racha', `🔥 ${sum.mejorRacha}`],
      ['Cortes 0 (-10)', sum.cortesEnCero], ['Congas (-25/👑)', sum.congasConComodin + sum.congasLimpias], ['Contragolpes', sum.castigosProvocados],
      ['Cartas colocadas', sum.cartasColocadas || 0], ['Reenganches', sum.reenganchesUsados || 0], ['Por modo', mStr]
    ].map(([l, v]) => `<div class="stats-kpi"><strong>${esc(v)}</strong><span>${esc(l)}</span></div>`).join('');
  }
  if (sum && grid) {
    grid.innerHTML = sum.achievements.map(a =>
      `<div class="ach-item${a.unlocked ? ' unlocked' : ''}"><div class="ach-item-icon">${a.icon}</div><div><div class="ach-item-title">${esc(a.title)}</div><div class="ach-item-desc">${esc(a.desc)}</div></div></div>`
    ).join('');
  }
  abrirModal('modal-stats');
}

async function compartirSalaOnline() {
  const code = FM()?.getCodigoSala?.() || $('sala-codigo-display')?.innerText?.trim();
  if (!code) return;
  const url = `https://conga.servicioti.com.uy/?sala=${encodeURIComponent(code)}`;
  const text = `¡Jugate una Conga Uruguaya conmigo! Código: ${code}`;
  try {
    if (navigator.share) { await navigator.share({ title: 'Conga Uruguaya Online', text, url }); return; }
  } catch (_) {}
  try {
    await navigator.clipboard.writeText(`${text} — ${url}`);
    showToast(`📋 Enlace y código ${code} copiados`);
  } catch (_) {
    showToast(`Código de sala: ${code}`);
  }
}

[['btn-robar-mazo', drawDeckUI], ['stock-pile-container', drawDeckUI], ['btn-robar-pozo', drawDiscardUI], ['btn-descartar', execDiscard],
 ['btn-confirmar-corte', confirmCutUI], ['turn-status-banner', confirmCutUI], ['btn-ver-resultados-mesa', confirmCutUI],
['btn-header-siguiente-mano', () => (isGuest() && !(engine.partidoFinalizado && !engine.puedeReenganchar(miSeat))) ? $('btn-peek-fin-ronda')?.click() : nextRound()],
 ['btn-siguiente-mano', nextRound], ['btn-cerrar-fin-ronda', nextRound], ['btn-salir', salirAlLobby], ['btn-guardar-config', saveCfg],
 ['btn-reglamento', () => abrirModal('modal-reglamento')], ['btn-ver-reglamento-lobby', () => abrirModal('modal-reglamento')],
 ['btn-guia', () => abrirModal('modal-guia')], ['btn-config', () => abrirModal('modal-config')],
 ['btn-stats', openStatsModal], ['btn-stats-lobby', openStatsModal], ['btn-compartir-sala', compartirSalaOnline],
 ['btn-reset-stats', () => { SM()?.reset?.(); openStatsModal(); showToast('Estadísticas reiniciadas'); }],
 ['btn-peek-fin-ronda', e => {
   e.stopPropagation();
   const card = $('modal-fin-ronda')?.querySelector('.modal-card');
   if (!card) return;
   const col = card.classList.toggle('modal-peek-collapsed');
   e.currentTarget.innerText = col ? '📊 Ver Puntajes' : '👁️ Ver Mesa';
 }],
 ['pozo-count-pill', e => {
   e.stopPropagation();
   const pop = $('pozo-history-popover');
   if (pop) pop.style.display = pop.style.display === 'flex' ? 'none' : 'flex';
 }],
 ['btn-start-1v1', () => win.iniciarSolo(2)], ['btn-start-4p', () => win.iniciarSolo(4)],
 ['discard-pile-container', () => { if (canDraw()) drawDiscardUI(); else if (canDisc() && selIdx !== null) execDiscard(); }],
 ['btn-acomodar-todas', () => { if (engine?.fase === 'acomodo') sendOrLocal('acomodar_todas', {}, () => { if (engine.acomodarTodasDelJugador(miSeat) > 0) playSnd('card-deal'); }); }],
 ['btn-auto-ordenar', () => { const p = me(); if (!p) return; p.hand = engine.autoOrganizarMano(p.hand); selIdx = null; playSnd('card-deal'); renderJuego(); }],
 ['btn-cortar', () => {
   if (!canDisc()) return;
   const h = me()?.hand;
   if (selIdx === null || selIdx < 0 || !h || selIdx >= h.length) return showToast("Seleccioná la carta para cortar.");
   if (!engine.puedeCortar(miSeat, selIdx)) return showToast("Necesitás <= 5 pts sueltos o Conga para cortar.");
   const idx = selIdx; selIdx = null; tapTrack = { id: null, ts: 0 };
   if (isGuest()) sendAct('cortar', { cardIndex: idx }); else iniciarFaseAcomodoUI(miSeat, idx);
 }]
].forEach(([id, fn]) => on($(id), 'click', fn));

on(doc, 'pointerdown', e => {
  const pop = $('pozo-history-popover');
  if (pop?.style.display === 'flex' && !pop.contains(e.target) && e.target.id !== 'pozo-count-pill') pop.style.display = 'none';
});

function iniciarFaseAcomodoUI(cSeat, cardIdx) {
  const info = engine?.partidoIniciado ? engine.iniciarCorte(cSeat, cardIdx) : null;
  if (!info) return;
  playSnd('cut'); selIdx = null;
  if (info.permiteAcomodo) engine.players.forEach(p => { if (p.isBot && p.seat !== cSeat && !p.eliminado) engine.acomodarTodasDelJugador(p.seat); });
  syncUI();
}
win.iniciarFaseAcomodoUI = iniciarFaseAcomodoUI;

function endCutUI() {
  if (!engine || (!engine.finalizarCorte() && engine.fase !== 'fin_ronda')) return;
  syncUI(); showEndModal();
}
const strip = cards => cards.map(c => `<div class="meld-card-mini rd-mini" style="background-image:url('${cUrl(c)}')"></div>`).join('');

function recordStatsIfNeeded() {
  const E = engine, res = E?.resultadoRonda, sm = SM();
  if (!sm || !res) return;
  const matchKey = statsRoomKey ? `${statsRoomKey}_${E.partidaToken}` : String(E.partidaToken);
  const roundKey = `${matchKey}_${res.ronda}`;
  const newly = [];
  if (statsRoundRecorded !== roundKey) {
    statsRoundRecorded = roundKey;
    const myDet = res.detalles?.find(d => d.seat === miSeat);
    const ganeAlCortador = Boolean(res.pasaronAlCortador && res.cortadorSeat !== miSeat && myDet && myDet.puntosRonda === 0);
    const colocadas = (E.cartasAcomodadas || []).filter(a => a.fromSeat === miSeat).length;
    newly.push(...sm.registrarRonda({
      miSeat, cortadorSeat: res.cortadorSeat, esCongaLimpia: res.esCongaLimpia,
      esCongaConComodin: res.esCongaConComodin, esCorteCero: res.esCorteCero,
      pasaronAlCortador: res.pasaronAlCortador, ganeAlCortador, cartasColocadasMias: colocadas
    }));
  }
  if (E.partidoFinalizado && !E.puedeReenganchar(miSeat) && statsMatchRecorded !== matchKey) {
    statsMatchRecorded = matchKey;
    const modoKey = modoJuego === 'multiplayer' ? 'online' : (E.numJugadores >= 4 ? 'solo4' : 'solo2');
    newly.push(...sm.registrarFinPartido({
      gane: E.ganadorPartido === miSeat, modo: modoKey,
      habiaReenganchado: reengancheUsadoEnPartido, fueCongaLimpia: Boolean(res.esCongaLimpia && res.cortadorSeat === miSeat)
    }));
  }
  if (newly.length) showAchievementQueue(newly);
}

function showEndModal() {
  const E = engine, res = E.resultadoRonda; if (!res) return;
  const modal = $('modal-fin-ronda'), body = $('fin-ronda-body'), canR = E.puedeReenganchar(miSeat);
  const wasOpen = modal?.style.display === 'flex';
  if (!wasOpen) {
    const peekBtn = $('btn-peek-fin-ronda');
    if (peekBtn) peekBtn.innerText = '👁️ Ver Mesa';
    modal?.querySelector('.modal-card')?.classList.remove('modal-peek-collapsed');
  }

  if (res.victoriaDirecta) { setTxt('fin-ronda-title', "🏆 ¡CONGA LIMPIA! PARTIDO GANADO 🏆"); playSnd('win'); }
  else if (res.mazoAgotado) setTxt('fin-ronda-title', "📦 Mazo agotado");
  else {
    const p = E.players[res.cortadorSeat], nom = p?.name?.trim() && p.name.trim().toUpperCase() !== 'TÚ' ? p.name : (res.cortadorSeat === miSeat ? 'Tú' : 'El rival');
    setTxt('fin-ronda-title', res.cortadorSeat === miSeat ? "✂️ Cortaste la ronda" : `✂️ ${nom} cortó`);
  }
  const detalles = Array.isArray(res.detalles) ? res.detalles : [];
  let html = detalles.map(d => {
    const p = E.players[d.seat] || { puntosAcumulados: 0, eliminado: false, melds: [], unmelded: [], puntosSueltos: 0 };
    const disp = d.seat === miSeat ? `${d.name || 'Tú'} (Tú)` : oppName({ seat: d.seat, name: d.name });
    const mH = p.melds?.length ? `<div class="rd-grp"><span class="rd-lbl lig">Ligas:</span>${p.melds.map(m => `<div class="rd-meld">${strip(m)}</div>`).join('')}</div>` : '';
    const uH = p.unmelded?.length ? `<div class="rd-grp"><span class="rd-lbl sue">Sueltas (${p.puntosSueltos}p):</span><div class="rd-meld">${strip(p.unmelded)}</div></div>` : '';
    return `<div class="rd-card"><div class="rd-row"><strong class="name">${esc(disp)}</strong><span class="rd-pts ${d.puntosRonda <= 0 ? 'ok' : 'bad'}">${d.puntosRonda > 0 ? '+' : ''}${d.puntosRonda} Pts</span></div><div class="rd-motivo">${esc(d.motivo)}</div><div class="rd-row"><span>Total:</span><strong>${p.puntosAcumulados}/${E.config.limitePuntos}${p.eliminado ? ' 💀' : ''}</strong></div>${mH}${uH}</div>`;
  }).join('');
  if (modoJuego === 'singleplayer') {
    if (!Array.isArray(res.reenganchadosRonda)) res.reenganchadosRonda = [];
    E.players.forEach(p => {
      if (p.isBot && E.puedeReenganchar(p.seat) && E.reenganchar(p.seat)) {
        res.reenganchadosRonda.push({ name: p.name, pts: p.puntosAcumulados });
      }
    });
    res.reenganchadosRonda.forEach(r => { html += `<div class="rd-reeng">🔄 ${esc(r.name)} reenganchó con ${r.pts} pts.</div>`; });
  }
  const btnR = $('btn-reenganchar'), btnNext = $('btn-cerrar-fin-ronda'), btnRev = $('btn-revancha');
  if (btnR) {
    if (canR) {
      const maxP = Math.max(...E.players.filter(x => !x.eliminado).map(x => x.puntosAcumulados));
      btnR.innerText = `🔄 Reengancharse (${maxP} pts)`; btnR.style.display = 'flex';
      // Fix CE-18: Sincronizar reenganche tanto en local como en multijugador
      btnR.onclick = () => {
        reengancheUsadoEnPartido = true;
        SM()?.registrarReenganche?.();
        if (isGuest()) { E.reenganchar(miSeat); sendAct('reenganchar'); }
        else { E.reenganchar(miSeat); syncMP(); }
        playSnd('card-deal'); btnR.style.display = 'none'; showEndModal(); renderJuego();
      };
    } else btnR.style.display = 'none';
  }
  if (E.partidoFinalizado && !canR) {
    html += `<div class="rd-win">🎉 ¡${esc(E.players[E.ganadorPartido]?.name || 'GANADOR')} CAMPEÓN! 🎉</div>`;
    if (btnRev) { btnRev.style.display = modoJuego === 'singleplayer' ? 'flex' : 'none'; }
    if (btnNext) { btnNext.disabled = false; btnNext.innerText = '🏠 Volver al Lobby'; }
  } else if (isGuest()) {
    if (btnRev) btnRev.style.display = 'none';
    if (btnNext) { btnNext.disabled = true; btnNext.innerText = '⏳ Esperando al anfitrión...'; }
  } else {
    if (btnRev) btnRev.style.display = 'none';
    if (btnNext) { btnNext.disabled = false; btnNext.innerText = '🃏 Siguiente Mano'; }
  }
  body.innerHTML = html;
  modal.classList.toggle('modal-non-blocking', Boolean(E.partidoIniciado));
  modal.style.display = 'flex';
  if (!wasOpen) ModalPositioner.placeAboveHand(modal);
  modal.onpointerdown = modal.onwheel = stopNext;
  recordStatsIfNeeded();
  if (!E.partidoFinalizado && !canR) startNext();
}

function startNext() {
  stopNext(); const btn = $('btn-siguiente-mano'); if (!btn || isGuest()) return;
  let n = 8; btn.style.display = 'block'; btn.innerText = `🃏 Siguiente Mano (${n}s)`;
  nextTimer = setInterval(() => { if (--n <= 0) { stopNext(); nextRound(); } else btn.innerText = `🃏 Siguiente Mano (${n}s)`; }, 1000);
}
function stopNext() { if (nextTimer) { clearInterval(nextTimer); nextTimer = null; } showEl($('btn-siguiente-mano'), 'none'); }
function nextRound() {
  stopNext();
  if (engine.partidoFinalizado && !engine.puedeReenganchar(miSeat)) return salirAlLobby();
  if (isGuest()) return;
  cerrarModal('modal-fin-ronda'); selIdx = null;
  showEl($('table-melds-area'), 'none'); engine.iniciarRonda(); playSnd('shuffle'); syncMP(); renderJuego(); botTurn();
}

const abrirModal = id => {
  const m = $(id); if (!m) return;
  ModalPositioner.resetCard(m);
  m.classList.toggle('modal-non-blocking', Boolean(engine?.partidoIniciado && id !== 'modal-sala'));
  showEl(m, 'flex');
  if (engine?.partidoIniciado && (id === 'modal-marcador' || id === 'modal-guia')) ModalPositioner.placeAboveHand(m);
};
const cerrarModal = id => {
  const m = $(id);
  if (id === 'modal-sala' && modoJuego === 'multiplayer' && !engine?.partidoIniciado && $('info-sala-espera')?.style.display !== 'none') {
    return salirAlLobby();
  }
  if (m) { ModalPositioner.resetCard(m); showEl(m, 'none'); }
};
on($('deck-pile-element'), 'keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); drawDeckUI(); } });
on($('discard-pile-element'), 'keydown', e => {
  if (e.key !== 'Enter' && e.key !== ' ') return;
  e.preventDefault();
  if (canDraw()) drawDiscardUI(); else if (canDisc() && selIdx !== null) execDiscard();
});

doc.querySelectorAll('.modal-close-btn,[data-close]').forEach(b => on(b, 'click', () => cerrarModal(b.dataset.close || b.closest('.modal-overlay').id)));
doc.querySelectorAll('.modal-overlay').forEach(ov => on(ov, 'click', e => { if (e.target === ov && ov.id !== 'modal-fin-ronda' && ov.id !== 'modal-sala') cerrarModal(ov.id); }));

function cerrarMenuHamburguesa() {
  showEl($('dropdown-menu-hamburguesa'), 'none');
  $('btn-menu-hamburguesa')?.setAttribute('aria-expanded', 'false');
}
win.cerrarMenuHamburguesa = cerrarMenuHamburguesa;
on($('btn-menu-hamburguesa'), 'click', e => {
  e.stopPropagation(); const dd = $('dropdown-menu-hamburguesa'); if (!dd) return;
  const open = dd.style.display === 'flex'; dd.style.display = open ? 'none' : 'flex';
  $('btn-menu-hamburguesa')?.setAttribute('aria-expanded', open ? 'false' : 'true');
  if (!open) showEl($('h-btn-salir'), $('btn-salir')?.style.display === 'none' ? 'none' : 'flex');
});
on(doc, 'click', e => { if (!$('mobile-menu-container')?.contains(e.target)) cerrarMenuHamburguesa(); });
['marcador', 'stats', 'guia', 'reglamento', 'config', 'salir'].forEach(k => on($(`h-btn-${k}`), 'click', () => { cerrarMenuHamburguesa(); $(`btn-${k}`)?.click(); }));

on($('btn-marcador'), 'click', () => {
  const tb = $('marcador-tbody'), E = engine;
  if (tb && E) {
    const warnAt = (E.config.limitePuntos || 100) * 0.8;
    tb.innerHTML = E.players.map(p => {
      const n = p.seat === miSeat ? `${p.name || 'Tú'} (Tú)` : oppName(p);
      return `<tr><td><strong>${esc(n)}</strong></td><td class="rd-pts ${p.puntosAcumulados >= warnAt ? 'bad' : ''}">${p.puntosAcumulados}/${E.config.limitePuntos}</td><td>${p.eliminado ? '💀' : '🟢'}</td></tr>`;
    }).join('');
  }
  abrirModal('modal-marcador');
});

function onRemoteAct(a) {
  const E = engine, f = E?.fase, s = a?.seat, p = a?.payload;
  if (miRol !== 'creador' || !a?.tipo || s === miSeat) return;
  const key = a._key || `${s}_${a.tipo}_${a.ts}`;
  if (seenKeys.has(key)) return;
  seenKeys.add(key); if (seenKeys.size > 200) seenKeys.delete(seenKeys.values().next().value);
  if (a.tipo === 'reenganchar' && f === 'fin_ronda') {
    if (E.reenganchar(s)) { playSnd('card-deal'); syncMP(); renderJuego(); showEndModal(); }
    return;
  }
  if (f !== 'acomodo' && s !== E.turnoSeat) return;
  if (a.tipo === 'robar_mazo' && f === 'robar') {
    E.robarMazo(s); playSnd('card-draw');
    if (E.fase === 'fin_ronda') { syncMP(); renderJuego(); return showEndModal(); }
  }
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
  clearSyncPending();
  const E = engine || (engine = new CongaEngine()), ci = st.corteInfo;
  if (st.config && typeof st.config === 'object') {
    const c = st.config;
    if (typeof c.limitePuntos === 'number') E.config.limitePuntos = c.limitePuntos;
    if (typeof c.deckSize === 'number') E.config.deckSize = c.deckSize;
    if (typeof c.conComodines === 'boolean') E.config.conComodines = c.conComodines;
    if (typeof c.limiteCorte === 'number') E.config.limiteCorte = c.limiteCorte;
    if (typeof c.permitirReenganche === 'boolean') E.config.permitirReenganche = c.permitirReenganche;
  }
  const prevTok = E.partidaToken;
  Object.assign(E, {
    partidoIniciado: true,
    partidaToken: typeof st.partidaToken === 'number' ? st.partidaToken : (E.partidaToken || 1),
    rondaActual: st.rondaActual,
    manoSeat: typeof st.manoSeat === 'number' ? st.manoSeat : (E.manoSeat || 0),
    turnoSeat: st.turnoSeat, fase: st.fase,
    ultimoCortador: st.ultimoCortador, partidoFinalizado: !!st.partidoFinalizado, ganadorPartido: st.ganadorPartido,
    corteInfo: ci ? { ...ci, melds: mapMM(ci.melds), unmelded: mapM(ci.unmelded), cartaDescarte: ci.cartaDescarte ? mapCard(ci.cartaDescarte) : null } : null,
    cartasAcomodadas: Array.isArray(st.cartasAcomodadas) ? st.cartasAcomodadas.map(a => ({ ...a, carta: a.carta ? mapCard(a.carta) : null })) : [],
    discardPile: Array.isArray(st.discardPile) ? mapM(st.discardPile) : []
  });
  if (typeof st.partidaToken === 'number' && prevTok !== st.partidaToken) {
    reengancheUsadoEnPartido = false;
  }
  if (typeof st.deckCount === 'number') E.deck = Array.from({ length: st.deckCount }, (_, i) => new Carta(1, 'Espada', false, `deck_${i}`));
  if (Array.isArray(st.players)) {
    E.numJugadores = st.players.length;
    E.players = st.players.map(pd => Object.assign(new Jugador(pd.seat, pd.name, pd.isBot), {
      puntosAcumulados: pd.puntosAcumulados || 0, eliminado: !!pd.eliminado, reenganches: pd.reenganches || 0,
      puntosSueltos: pd.puntosSueltos || 0,
      hand: Array.isArray(pd.hand) ? mapM(pd.hand) : Array.from({ length: pd.cardCount || 0 }, (_, i) => new Carta(0, '', false, `hid_${pd.seat}_${i}`)),
      melds: mapMM(pd.melds), unmelded: mapM(pd.unmelded)
    }));
  }
  const inH = new Set(); E.players.forEach(p => p?.hand?.forEach(c => c?.id && inH.add(c.id)));
  if (E.discardPile.length) E.discardPile = E.discardPile.filter(c => c && !inH.has(c.id));
  const modalKey = x => x ? JSON.stringify({
    r: x.ronda, d: x.detalles || [], f: E.partidoFinalizado, g: E.ganadorPartido,
    p: E.players.map(pl => [pl.puntosAcumulados, pl.eliminado, pl.reenganches])
  }) : null;
  if (st.resultadoRonda) {
    const prevKey = E._lastEndModalKey || null;
    E.resultadoRonda = st.resultadoRonda;
    const newKey = modalKey(st.resultadoRonda);
    E._lastEndModalKey = newKey;
    if ($('modal-fin-ronda')?.style.display !== 'flex' || prevKey !== newKey) showEndModal();
  } else {
    E._lastEndModalKey = null;
    cerrarModal('modal-fin-ronda');
  }
  renderJuego();
}
win.aplicarEstadoJuegoRemoto = aplicarEstadoJuegoRemoto;

function openRoomModal(mode, code = '') {
  const c = mode === 'crear'; setTxt('modal-sala-title', c ? '🌐 Crear Sala Online' : '🔑 Unirse a Sala Online');
  setVis($('form-crear-sala'), c, 'flex'); setVis($('form-unirse-sala'), !c, 'flex'); showEl($('info-sala-espera'), 'none');
  const nick = (engine.config.nombreJugador && engine.config.nombreJugador !== 'TÚ') ? engine.config.nombreJugador : '';
  const inp = $(c ? 'input-crear-nombre' : 'input-unirse-nombre'); if (inp) { inp.value = nick; if (c) inp.focus(); }
  if (c) chk('chk-sala-publica', true);
  else setVal('input-codigo-sala', code);
  abrirModal('modal-sala');
}

function enterRoomWait(code, seat, isHost) {
  miSeat = seat; miRol = isHost ? 'creador' : 'invitado'; modoJuego = 'multiplayer';
  statsRoundRecorded = -1; statsMatchRecorded = -1; statsRoomKey = code; reengancheUsadoEnPartido = false;
  seenKeys.clear();
  setTxt('modal-sala-title', '🌐 Sala de Espera');
  ['form-crear-sala', 'form-unirse-sala'].forEach(id => showEl($(id), 'none'));
  showEl($('info-sala-espera'), 'block');
  setTxt('sala-codigo-display', code); setTxt('room-code-tag', code);
  setVis($('btn-host-iniciar'), isHost, 'block'); showEl($('room-code-tag'), 'inline-block');
  FM().escucharSala(s => {
    if ($('sala-lista-jugadores') && s.jugadores) $('sala-lista-jugadores').innerHTML = s.jugadores.map(j => `<div class="sala-ply">👤 ${esc(j.name)}</div>`).join('');
    const en = Boolean(s.jugadores?.length >= 2); CM()?.habilitarChat(en, code);
    if (!isHost && s.estado === 'jugando' && s.estadoJuego) { showEl($('info-sala-espera'), 'none'); cerrarModal('modal-sala'); showEl($('start-screen'), 'none'); setSalir(true); CM()?.habilitarChat(en, code); aplicarEstadoJuegoRemoto(s.estadoJuego); }
    else if (!isHost && s.estado === 'finalizado') { showToast("La sala fue cerrada por el anfitrión."); salirAlLobby(); }
  }, isHost ? onRemoteAct : undefined);
}

const getNick = (id, fb) => { const v = $(id)?.value.trim() || ''; return (v && v.toUpperCase() !== 'TÚ') ? v : (engine.config.nombreJugador?.toUpperCase() !== 'TÚ' ? engine.config.nombreJugador : fb); };
const errMsg = e => showToast("Error: " + e.message, 3200);
on($('btn-crear-online'), 'click', () => FM()?.isAvailable() ? openRoomModal('crear') : showToast("Modo online no disponible sin conexión."));
on($('btn-unirse-online'), 'click', () => openRoomModal('unirse', ''));
on($('btn-revancha'), 'click', () => window.iniciarSolo(engine.numJugadores || 2));
on($('cfg-volumen'), 'input', e => setTxt('cfg-volumen-val', `${e.target.value}%`));
on($('sala-codigo-display'), 'click', async () => {
  const code = $('sala-codigo-display')?.innerText?.trim(); if (!code) return;
  try { await navigator.clipboard.writeText(code); showToast(`📋 Código ${code} copiado`); } catch (_) { showToast(`Código: ${code}`); }
});
win.unirseDesdeListaPublica = c => openRoomModal('unirse', c);

on($('btn-confirmar-crear'), 'click', async e => {
  const btn = e.currentTarget, fm = FM(); if (!fm?.isAvailable()) return showToast("Firebase no disponible.");
  if (btn.disabled) return;
  btn.disabled = true;
  try {
    const n = getNick('input-crear-nombre', 'Anfitrión'); setNick(n);
    const pub = $('chk-sala-publica')?.checked !== false;
    const r = await fm.crearSala(n, 2, pub, engine.config);
    enterRoomWait(r.codigo, 0, true);
  } catch (err) { errMsg(err); }
  finally { btn.disabled = false; }
});

on($('btn-host-iniciar'), 'click', async e => {
  const btn = e.currentTarget, fm = FM(); if (btn.disabled) return;
  btn.disabled = true;
  try {
    modoJuego = 'multiplayer'; miSeat = 0; miRol = 'creador';
    statsRoundRecorded = -1; statsMatchRecorded = -1; reengancheUsadoEnPartido = false;
    await fm.iniciarPartidaOnline(engine);
    showEl($('info-sala-espera'), 'none');
    cerrarModal('modal-sala'); showEl($('start-screen'), 'none'); setSalir(true);
    const hasHuman = engine.players.some(p => p.seat !== miSeat && !p.isBot);
    CM()?.habilitarChat(hasHuman, fm?.getCodigoSala());
    renderJuego(); botTurn();
  } catch (err) { errMsg(err); }
  finally { btn.disabled = false; }
});

on($('btn-confirmar-unirse'), 'click', async e => {
  const btn = e.currentTarget; if (btn.disabled) return;
  const code = $('input-codigo-sala').value.trim().toUpperCase(); if (!code) return showToast("Ingresá un código de sala válido.");
  btn.disabled = true;
  try {
    const n = getNick('input-unirse-nombre', 'Invitado'); setNick(n);
    const r = await FM().unirseSala(code, n);
    enterRoomWait(code, r.seat, false);
  } catch (err) { errMsg(err); }
  finally { btn.disabled = false; }
});

const bindEnter = (id, btnId) => on($(id), 'keydown', e => {
  if (e.key !== 'Enter') return;
  e.preventDefault();
  if (e.isComposing || e.keyCode === 229) return;
  $(btnId)?.click();
});
bindEnter('input-crear-nombre', 'btn-confirmar-crear');
bindEnter('input-unirse-nombre', 'btn-confirmar-unirse');
bindEnter('input-codigo-sala', 'btn-confirmar-unirse');

on($('lista-salas-container'), 'click', e => {
  const btn = e.target.closest('button[data-codigo]');
  if (btn?.dataset?.codigo) openRoomModal('unirse', btn.dataset.codigo);
});

FM()?.isAvailable() && FM().escucharSalasPublicas((salas, err) => {
  const c = $('lista-salas-container'); if (!c) return;
  if (err) { c.innerHTML = '<div class="empty-rooms">Salas públicas no disponibles sin conexión.</div>'; return; }
  c.innerHTML = salas.length ? salas.map(s => `<div class="room-row"><div><strong>${esc(s.codigo)}</strong> (${esc(s.creador || s.creadorName || 'Anfitrión')})</div><button type="button" class="btn-icon" data-codigo="${esc(s.codigo)}">Entrar</button></div>`).join('')
    : '<div class="empty-rooms">Sin salas públicas.</div>';
});

NICKS.forEach(id => on($(id), 'input', e => setNick(e.target.value)));

on(win, 'keydown', e => {
  if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT' || e.target.tagName === 'TEXTAREA') return;
  if (e.key === 'Escape') return doc.querySelectorAll('.modal-overlay').forEach(ov => { if (ov.id !== 'modal-fin-ronda' && ov.id !== 'modal-sala' && ov.style.display === 'flex') cerrarModal(ov.id); });
  const anyModalOpen = Array.from(doc.querySelectorAll('.modal-overlay')).some(ov => ov.style.display === 'flex');
  if (anyModalOpen) return;
  if (e.key === '+' || e.key === '=') { e.preventDefault(); return TableZoom.step(0.12); }
  if (e.key === '-' || e.key === '_') { e.preventDefault(); return TableZoom.step(-0.12); }
  if (e.key === '0') { e.preventDefault(); return TableZoom.reset(); }
  const k = e.key.toLowerCase();
  if (k === 'o' && engine?.partidoIniciado) { e.preventDefault(); return $('btn-auto-ordenar')?.click(); }
  if (!engine?.partidoIniciado || engine.turnoSeat !== miSeat) return;
  if ((e.key === ' ' || k === 'r') && engine.fase === 'robar') { e.preventDefault(); $('btn-robar-mazo')?.click(); }
  else if (k === 'p' && engine.fase === 'robar') { e.preventDefault(); $('btn-robar-pozo')?.click(); }
  else if (k === 'd' && engine.fase === 'descartar' && selIdx !== null) { e.preventDefault(); execDiscard(); }
  else if (k === 'c' && engine.fase === 'descartar' && selIdx !== null && engine.puedeCortar(miSeat, selIdx)) { e.preventDefault(); $('btn-cortar')?.click(); }
  else if (e.key >= '1' && e.key <= '8') { const i = parseInt(e.key) - 1; if (i < (engine.players[miSeat]?.hand.length || 0)) { e.preventDefault(); selCard(i); } }
});

loadCfg();
TableZoom.init();
ModalPositioner.initDraggableModals();
on(win, 'resize', scaleUI); on(win, 'orientationchange', scaleUI);
scaleUI(); CM()?.init(); CM()?.habilitarChat(false);

// Registrar Service Worker para soporte PWA offline (solo en HTTP/HTTPS)
if ('serviceWorker' in navigator && (win.location.protocol === 'https:' || win.location.hostname === 'localhost' || win.location.hostname === '127.0.0.1')) {
  win.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}));
}

// Deep-link ?sala=CG-XXXX para abrir modal de invitación con 1 toque
try {
  const urlSala = new URLSearchParams(win.location.search).get('sala');
  if (urlSala && /^CG-[A-Z0-9]{3,8}$/i.test(urlSala.trim())) openRoomModal('unirse', urlSala.trim().toUpperCase());
} catch (_) {}
