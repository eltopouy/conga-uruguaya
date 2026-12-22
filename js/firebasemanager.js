// js/firebasemanager.js
(function () {
const firebaseConfig = {
  apiKey: "AIzaSyDm0Je0uB5ejXh5e9ZCApWQBBQgbVyPigI",
  authDomain: "truco-25629.firebaseapp.com",
  databaseURL: "https://truco-25629-default-rtdb.firebaseio.com",
  projectId: "truco-25629",
  storageBucket: "truco-25629.firebasestorage.app",
  messagingSenderId: "828862963964",
  appId: "1:828862963964:web:c505946d1e30420af23779"
};

let db = null;
let auth = null;
let _authPromise = null;
if (typeof firebase !== 'undefined' && firebase.initializeApp) {
  try {
    firebase.initializeApp(firebaseConfig);
    db = typeof firebase.database === 'function' ? firebase.database() : null;
    auth = typeof firebase.auth === 'function' ? firebase.auth() : null;
  }
  catch (e) { console.warn("Firebase:", e); }
}

function ensureAuth() {
  if (!auth) return Promise.resolve(null);
  if (auth.currentUser) return Promise.resolve(auth.currentUser.uid);
  if (!_authPromise) {
    _authPromise = auth.signInAnonymously()
      .then(cred => cred?.user?.uid || auth.currentUser?.uid || null)
      .catch(err => { console.warn("Firebase Auth:", err?.message || err); _authPromise = null; return null; });
  }
  return _authPromise;
}

let miRol = null, miSeat = 0, codigoSalaActual = null, roomRef = null, hb = null;
const subRefs = [];
const trackRef = r => { if (r && !subRefs.includes(r)) subRefs.push(r); return r; };
const clearSubRefs = () => { while (subRefs.length) { try { subRefs.pop()?.off?.(); } catch (_) {} } };
const serC = c => c ? { valor: c.valor, palo: c.palo, esComodin: !!c.esComodin, id: c.id } : null;
const serL = arr => (arr || []).map(serC);
const genCode = () => { const ch = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; let c = "CG-"; for (let i = 0; i < 4; i++) c += ch[Math.floor(Math.random() * ch.length)]; return c; };
const vozRef = p => roomRef?.child(`voz/${p}`);
const onVal = (r, cb) => trackRef(r)?.on('value', s => s.exists() && cb(s.val()));
const onAdd = (r, cb) => trackRef(r)?.on('child_added', s => s.exists() && cb(s.val()));
const noop = () => {};

const FirebaseManager = {
  isAvailable: () => !!db,

  escucharSalasPublicas: cb => {
    if (!db) { cb?.([], new Error('Firebase no disponible')); return; }
    ensureAuth().then(uid => {
      if (auth && !uid) { cb?.([], new Error('No se pudo autenticar')); return; }
      db.ref('salas_publicas').orderByChild('estado').equalTo('esperando').on('value', s => {
        const res = [];
        s.exists() && s.forEach(ch => {
          const d = ch.val();
          if (d?.juego === 'conga') res.push({ id: ch.key, ...d, creador: d.creador || d.creadorName || 'Anfitrión' });
        });
        cb(res);
      }, err => cb?.([], err));
    });
  },

  crearSala: async (host, maxJ = 2, pub = true, cfg = {}) => {
    if (!db) throw new Error("Firebase no disponible");
    const uid = await ensureAuth();
    if (auth && !uid) throw new Error("No se pudo autenticar con Firebase");
    const codigo = genCode(); codigoSalaActual = codigo; miRol = 'creador'; miSeat = 0; roomRef = db.ref(`salas/${codigo}`);
    const payload = {
      juego: 'conga', codigo, creador: host, maxJugadores: maxJ, publica: pub, estado: 'esperando', creadaEn: Date.now(),
      config: { limitePuntos: cfg.limitePuntos || 100, deckSize: cfg.deckSize || 48, conComodines: cfg.conComodines !== false, limiteCorte: cfg.limiteCorte || 5, permitirReenganche: cfg.permitirReenganche !== false },
      jugadores: [{ seat: 0, name: host, id: uid || ('host_' + Date.now()), ready: true }]
    };
    if (uid) { payload.ownerUid = uid; payload.miembros = { [uid]: true }; }
    await roomRef.set(payload);
    if (pub) {
      const pubRef = db.ref(`salas_publicas/${codigo}`);
      pubRef.set({ codigo, juego: 'conga', estado: 'esperando', creador: host, creadorName: host, maxJugadores: maxJ, ownerUid: uid || '', creadaEn: payload.creadaEn }).catch(noop);
      try { pubRef.onDisconnect().remove(); } catch (_) {}
    }
    try { roomRef.onDisconnect().update({ estado: 'finalizado' }); } catch (_) {}
    FirebaseManager._iniciarHeartbeat();
    return { codigo, seat: 0 };
  },

  unirseSala: async (codigo, nom) => {
    if (!db) throw new Error("Firebase no disponible");
    const uid = await ensureAuth();
    if (auth && !uid) throw new Error("No se pudo autenticar con Firebase");
    codigo = (codigo || '').trim().toUpperCase();
    const ref = db.ref(`salas/${codigo}`), snap = await ref.once('value');
    if (!snap.exists()) throw new Error("Sala inexistente.");
    const sala = snap.val();
    if (sala.juego && sala.juego !== 'conga') throw new Error("Ese código pertenece a otro juego.");
    if (sala.estado !== 'esperando') throw new Error("Partida ya iniciada o finalizada.");
    if (uid && sala.ownerUid === uid) throw new Error("Ya sos el anfitrión de esta sala.");
    const maxJ = sala.maxJugadores || 2;
    let seat = -1, txErr = null;
    const txRes = await ref.child('jugadores').transaction(curr => {
      const list = Array.isArray(curr) ? curr.slice() : [];
      if (uid) {
        const existing = list.findIndex(j => j?.id === uid);
        if (existing !== -1) { seat = existing; return list; }
      }
      if (list.length >= maxJ) { txErr = new Error("Sala llena."); return; }
      seat = list.length;
      list.push({ seat, name: nom, id: uid || ('guest_' + Date.now()), ready: true });
      return list;
    });
    if (txErr) throw txErr;
    if (!txRes.committed || seat < 0) throw new Error("No se pudo unir a la sala.");
    if (uid) await ref.child(`miembros/${uid}`).set(true);
    codigoSalaActual = codigo; miRol = 'invitado'; miSeat = seat; roomRef = ref;
    FirebaseManager._iniciarHeartbeat();
    return { codigo, seat, sala };
  },

  iniciarPartidaOnline: async engine => {
    if (miRol !== 'creador' || !roomRef) return;
    const sala = (await roomRef.once('value')).val();
    const jugs = sala?.jugadores || [{ seat: 0, name: engine.config.nombreJugador || "TÚ" }];
    engine.configurarPartida(jugs.length, sala?.config || {});
    jugs.forEach((j, i) => { if (engine.players[i]) { engine.players[i].name = j.name; engine.players[i].isBot = false; } });
    if (codigoSalaActual) {
      const pubRef = db?.ref(`salas_publicas/${codigoSalaActual}`);
      try { pubRef?.onDisconnect?.().cancel?.(); } catch (_) {}
      pubRef?.remove?.().catch(noop);
    }
    await roomRef.update({ estado: 'jugando', iniciadaEn: Date.now() });
    await FirebaseManager.sincronizarEstado(engine);
  },

  sincronizarEstado: async engine => {
    if (miRol !== 'creador' || !roomRef) return;
    const topD = engine.discardPile.length ? engine.discardPile[engine.discardPile.length - 1] : null, c = engine.corteInfo;
    await roomRef.child('estadoJuego').set({
      partidaToken: engine.partidaToken || 1,
      config: {
        limitePuntos: engine.config.limitePuntos || 100,
        deckSize: engine.config.deckSize || 48,
        conComodines: engine.config.conComodines !== false,
        limiteCorte: engine.config.limiteCorte || 5,
        permitirReenganche: engine.config.permitirReenganche !== false
      },
      rondaActual: engine.rondaActual, manoSeat: engine.manoSeat, turnoSeat: engine.turnoSeat, fase: engine.fase, deckCount: engine.deck.length,
      topDiscard: serC(topD), discardPile: serL(engine.discardPile), ultimoCortador: engine.ultimoCortador,
      resultadoRonda: engine.resultadoRonda, partidoFinalizado: engine.partidoFinalizado, ganadorPartido: engine.ganadorPartido, ts: Date.now(),
      corteInfo: c ? { cortadorSeat: c.cortadorSeat, cortadorNombre: c.cortadorNombre, puntosSueltos: c.puntosSueltos, esConga: c.esConga, esCongaLimpia: c.esCongaLimpia, esCongaConComodin: c.esCongaConComodin, esCorteCero: c.esCorteCero, permiteAcomodo: c.permiteAcomodo, cartaDescarte: serC(c.cartaDescarte), melds: (c.melds || []).map(serL), unmelded: serL(c.unmelded) } : null,
      cartasAcomodadas: (engine.cartasAcomodadas || []).map(a => ({ carta: serC(a.carta), fromSeat: a.fromSeat, meldIndex: a.meldIndex })),
      players: engine.players.map(p => ({ seat: p.seat, name: p.name, isBot: p.isBot, puntosAcumulados: p.puntosAcumulados, eliminado: p.eliminado, reenganches: p.reenganches, cardCount: p.hand.length, puntosSueltos: p.puntosSueltos, hand: serL(p.hand), melds: (p.melds || []).map(serL), unmelded: serL(p.unmelded) }))
    });
  },

  enviarAccion: (tipo, payload = {}) => roomRef?.child('acciones').push({ tipo, seat: miSeat, payload, ts: Date.now() }),
  escucharSala: (onState, onAct) => {
    if (!roomRef) return;
    clearSubRefs();
    onVal(roomRef, s => onState?.(s));
    trackRef(roomRef.child('acciones').limitToLast(1))?.on('child_added', s => { if (!s.exists()) return; const a = s.val(); if (a && typeof a === 'object') a._key = s.key; onAct?.(a); });
  },
  _iniciarHeartbeat: () => { clearInterval(hb); hb = setInterval(() => roomRef && db && roomRef.child(`heartbeats/${miSeat}`).set(Date.now()).catch(noop), 8000); },
  getMiSeat: () => miSeat, getMiRol: () => miRol, getCodigoSala: () => codigoSalaActual, getRoomRef: () => roomRef,

  enviarMensajeChat: (texto, tipo = 'texto') => roomRef?.child('chat').push({
    id: `msg_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`, seat: miSeat,
    nombre: window.engine?.players?.[miSeat]?.name || (miSeat === 0 ? 'Anfitrión' : 'Invitado'),
    texto: (texto || '').trim().slice(0, 150), tipo, ts: Date.now()
  }),
  escucharChat: cb => onAdd(roomRef?.child('chat').limitToLast(50), cb),
  registrarParticipanteVoz: (seat, info = {}) => {
    const r = vozRef(`participantes/${seat}`); if (!r) return;
    r.set({ seat, name: info.name || `Jugador ${seat}`, speaking: !!info.speaking, ts: Date.now() });
    try { r.onDisconnect().remove(); } catch (_) {}
  },
  actualizarEstadoHablandoVoz: (seat, spk) => vozRef(`participantes/${seat}/speaking`)?.set(!!spk).catch(noop),
  removerParticipanteVoz: seat => vozRef(`participantes/${seat}`)?.remove().catch(noop),
  escucharParticipantesVoz: cb => trackRef(vozRef('participantes'))?.on('value', s => cb(s.exists() ? s.val() : {})),
  enviarOfertaVoz: sdp => vozRef('signals/offer')?.set({ fromSeat: miSeat, sdp, ts: Date.now() }),
  escucharOfertaVoz: cb => onVal(vozRef('signals/offer'), cb),
  enviarRespuestaVoz: sdp => vozRef('signals/answer')?.set({ fromSeat: miSeat, sdp, ts: Date.now() }),
  escucharRespuestaVoz: cb => onVal(vozRef('signals/answer'), cb),
  enviarCandidatoIceVoz: cand => vozRef(`signals/candidates_${miSeat}`)?.push(cand),
  escucharCandidatosIceVoz: (rSeat, cb) => onAdd(vozRef(`signals/candidates_${rSeat}`), cb),
  limpiarSenalesVoz: () => vozRef('signals')?.remove().catch(noop),
  desconectar: () => {
    clearInterval(hb); hb = null;
    clearSubRefs();
    if (miRol === 'creador' && codigoSalaActual) db?.ref(`salas_publicas/${codigoSalaActual}`)?.remove().catch(noop);
    if (roomRef) { if (miRol === 'creador') roomRef.update({ estado: 'finalizado' }).catch(noop); try { roomRef.off(); } catch (_) {} roomRef = null; }
    codigoSalaActual = miRol = null;
  }
};

if (typeof window !== 'undefined') window.FirebaseManager = FirebaseManager;
if (typeof module !== 'undefined' && module.exports) module.exports = { FirebaseManager };
})();