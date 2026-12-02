// js/chatmanager.js
(function () {
const doc = typeof document !== 'undefined' ? document : null, win = typeof window !== 'undefined' ? window : null;
const $ = id => doc?.getElementById(id), show = (id, v) => { const e = $(id); if (e) e.style.display = v; };
const esc = s => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#039;');
const FM = () => win.FirebaseManager, isMP = () => win.modoJuego === 'multiplayer' && FM()?.isAvailable?.();
const getSeat = () => (win.modoJuego === 'multiplayer' && FM()) ? FM().getMiSeat() : 0;

const BOT_RESPONSES = {
  '¡Buena jugada! 👏': ["¡Gracias botija!", "¡Vamo' arriba!"],
  '¡Qué suerte! 🍀': ["¡Pura maña criolla!", "¡Suerte de principiante! 😂"],
  '¡Vamos! 🔥': ["¡Meta y ponga!", "¡No aflojes!"],
  '¡Casi corto! 🤏': ["¡Por un naipe!", "¡Te salvaste!"],
  'Ufff 😅': ["¡Qué mano tensa!", "¡Ya viene la revancha!"],
  '¡Jajaja! 😂': ["¡Qué partida!", "¡Así da gusto!"],
  '¡Conga! 👑': ["¡Mostrá primero! 😂", "¡Si clavás pago asado!"],
  '¿Estás ahí? 👀': ["¡Firme acá!", "¡Esperando tu descarte!"]
};
const GENERIC_REPLIES = ["¡Vamo' arriba!", "Ojo al pozo...", "¡A ver qué tirás!"];

class ChatManager {
  constructor() {
    Object.assign(this, {
      isOpen: false, unreadCount: 0, messages: [], listenersAttached: false, chatSubscriptionActive: false,
      habilitado: false, botResponses: BOT_RESPONSES, genericBotReplies: GENERIC_REPLIES,
      voice: { active: false, connecting: false, muted: false, deafened: false, localStream: null, peerConnection: null, audioContext: null, animFrameId: null, remoteAnimFrameId: null, isSpeaking: false, participants: {} }
    });
  }

  init() {
    this._setupDOM();
    if (!$('webrtc-remote-audio')) {
      const a = Object.assign(doc.createElement('audio'), { id: 'webrtc-remote-audio', autoplay: true, playsInline: true });
      a.style.display = 'none'; doc.body.appendChild(a);
    }
    this.habilitarChat(false);
  }

  _setupDOM() {
    if (this.listenersAttached) return; this.listenersAttached = true;
    const onClk = (id, fn) => $(id)?.addEventListener('click', fn);
    [['floating-chat-btn', e => { e.stopPropagation(); this.toggleChat(); }], ['btn-chat', e => { e.stopPropagation(); this.toggleChat(); }],
     ['h-btn-chat', e => { e.stopPropagation(); win.cerrarMenuHamburguesa?.(); this.toggleChat(); }], ['btn-close-chat', e => { e.stopPropagation(); this.cerrarChat(); }],
     ['btn-voice-join', () => this.toggleLlamadaVoz()], ['btn-voice-mute', () => this.toggleSilenciarMic()],
     ['btn-voice-deafen', () => this.toggleSilenciarAltavoz()], ['btn-voice-hangup', () => this.colgarLlamadaVoz()]
    ].forEach(([id, fn]) => onClk(id, fn));

    doc.addEventListener('pointerdown', e => { if (this.isOpen && ['chat-drawer', 'floating-chat-btn', 'btn-chat', 'h-btn-chat'].every(i => !$(i)?.contains(e.target))) this.cerrarChat(); });
    doc.addEventListener('keydown', e => { if (e.key === 'Escape' && this.isOpen) this.cerrarChat(); });
    $('chat-input-form')?.addEventListener('submit', e => { e.preventDefault(); const i = $('chat-input-field'); if (i?.value.trim()) { this.enviarMensaje(i.value.trim(), 'texto'); i.value = ''; } });
    doc.querySelectorAll('.quick-reaction-btn').forEach(b => b.addEventListener('click', () => this.enviarMensaje(b.getAttribute('data-text') || b.innerText.trim(), 'reaccion')));
  }

  habilitarChat(hab, code = null) {
    const on = this.habilitado = Boolean(hab), fb = $('floating-chat-btn');
    fb?.classList.toggle('chat-enabled', on);
    if (fb) fb.style.display = on ? 'flex' : 'none';
    show('btn-chat', on ? 'block' : 'none'); show('h-btn-chat', on ? 'flex' : 'none');
    if (on) { if (code && !this.chatSubscriptionActive) this.conectarSalaOnline(code); else this._updUI(); return; }
    if (this.isOpen) this.cerrarChat();
    if (this.voice.active) this.colgarLlamadaVoz();
    this.chatSubscriptionActive = false;
  }

  conectarSalaOnline(code) {
    this.chatSubscriptionActive = false; this.limpiarMensajes();
    if ($('chat-room-badge')) $('chat-room-badge').innerText = code ? `Sala: ${code}` : 'Sala';
    this._updUI();
    const fm = FM(); if (!fm?.isAvailable() || !code) return;
    this.chatSubscriptionActive = true;
    fm.escucharChat(m => this.recibirMensaje(m));
    fm.escucharParticipantesVoz(p => {
      this.voice.participants = p || {};
      if (this.voice.active) { const n = Object.keys(this.voice.participants).length; this._vUI(`En llamada (${n}) 🟢`, 'connected'); }
    });
    fm.escucharOfertaVoz(d => this.voice.active && d.fromSeat !== fm.getMiSeat() && d.sdp && this._onOffer(d.sdp));
    fm.escucharRespuestaVoz(d => this.voice.active && d.fromSeat !== fm.getMiSeat() && d.sdp && this._onAnswer(d.sdp));
  }

  toggleChat() { this.isOpen ? this.cerrarChat() : this.abrirChat(); }
  abrirChat() { this._setOpen(true); }
  cerrarChat() { this._setOpen(false); }
  _setOpen(open) {
    this.isOpen = open;
    if (open) this.unreadCount = 0;
    const d = $('chat-drawer');
    if (d) { d.style.display = open ? 'flex' : 'none'; d.classList.toggle('chat-drawer-open', open); }
    this._updUI();
    if (open) { setTimeout(() => $('chat-input-field')?.focus(), 150); const c = $('chat-messages-container'); if (c) c.scrollTop = c.scrollHeight; }
  }
  limpiarMensajes() {
    this.messages = []; this.unreadCount = 0;
    if ($('chat-messages-container')) $('chat-messages-container').innerHTML = '';
    this._updUI();
  }

  enviarMensaje(texto, tipo = 'texto') {
    const clean = texto?.trim().slice(0, 150); if (!clean) return;
    if (isMP()) return FM().enviarMensajeChat(clean, tipo);
    const E = win.engine, nom = E?.players?.[0]?.name || E?.config?.nombreJugador || 'Tú';
    this.recibirMensaje({ id: 'msg_' + Date.now(), seat: 0, nombre: nom, texto: clean, tipo, ts: Date.now() });
    if (E?.players?.length > 1) {
      const pool = BOT_RESPONSES[clean] || GENERIC_REPLIES;
      setTimeout(() => this.recibirMensaje({ id: 'msg_bot_' + Date.now(), seat: 1, nombre: E?.players?.[1]?.name || 'Tatú', texto: pool[Math.floor(Math.random() * pool.length)], tipo: 'texto', ts: Date.now() }), 1000 + Math.random() * 800);
    }
  }

  recibirMensaje(msg) {
    if (!msg?.texto || (msg.id && this.messages.some(m => m.id === msg.id))) return;
    this.messages.push(msg); win.sound?.play?.('chat-message');
    const c = $('chat-messages-container'), mio = msg.seat === getSeat();
    if (c) {
      const row = doc.createElement('div'), r = msg.tipo === 'reaccion';
      row.className = `chat-msg-row ${mio ? 'msg-own' : 'msg-remote'}${r ? ' msg-reaction' : ''}`;
      const ts = msg.ts ? new Date(msg.ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '';
      const who = (msg.nombre || (mio ? 'Tú' : 'Rival')) + (mio ? ' (Tú)' : '');
      row.innerHTML = `<div class="msg-bubble${r ? ' reaction-bubble' : ''}"><div class="msg-sender">${esc(who)} <span class="msg-time">${ts}</span></div><div class="msg-text${r ? ' reaction-text' : ''}">${esc(msg.texto)}</div></div>`;
      c.appendChild(row); c.scrollTop = c.scrollHeight;
    }
    if (!this.isOpen) { this.unreadCount++; this._updUI(); this._pop(msg, mio); }
  }

  _actualizarBadges() { this._updUI(); }

  _updUI() {
    const fb = $('floating-chat-btn'), tb = $('top-chat-badge'), hb = $('h-chat-badge'), s = (id, v) => show(id, v);
    if (!this.habilitado) {
      if (fb) { fb.classList.remove('chat-enabled'); fb.style.display = 'none'; }
      return s('top-chat-badge', 'none'), s('h-chat-badge', 'none');
    }
    const act = this.voice.active, st = act ? 'rojo' : (this.unreadCount > 0 ? 'amarillo' : 'verde');
    const tip = act ? 'Voz activa 🔴' : (this.unreadCount > 0 ? `${this.unreadCount} sin leer 🟡` : 'Listo 🟢'), cnt = this.unreadCount > 9 ? '9+' : String(this.unreadCount);
    const ic = fb?.querySelector('.chat-icon'), dot = $('chat-status-dot'), ub = $('chat-unread-badge');
    if (ic) ic.innerText = act ? '📞' : '💬';
    if (fb) fb.title = tip;
    if (dot) Object.assign(dot, { className: `chat-status-dot dot-${st}`, title: tip }).style.display = 'block';
    if (ub) { ub.innerText = cnt; ub.style.display = this.unreadCount > 0 ? 'inline-flex' : 'none'; }
    s('voice-active-indicator', act ? 'block' : 'none');
    [tb, hb].forEach(b => { if (!b) return; b.className = `chat-nav-dot dot-${st}`; b.innerText = st === 'amarillo' ? cnt : (st === 'rojo' ? '🔴' : ''); b.style.display = st === 'verde' ? 'inline-block' : 'inline-flex'; });
  }

  _pop(msg, mio) {
    let c = $('floating-speech-bubbles-container');
    if (!c && $('game-container')) $('game-container').appendChild(c = Object.assign(doc.createElement('div'), { id: 'floating-speech-bubbles-container' }));
    if (!c) return;
    const b = Object.assign(doc.createElement('div'), { className: `speech-bubble-pop ${mio ? 'bubble-own' : 'bubble-remote'}`, innerHTML: `<div class="bubble-sender">${esc(msg.nombre || 'Jugador')}</div><div>${esc(msg.texto)}</div>` });
    c.appendChild(b); setTimeout(() => { b.classList.add('bubble-fade-out'); setTimeout(() => b.remove(), 400); }, 3400);
  }

  _escapeHTML(s) { return esc(s); }
  async toggleLlamadaVoz() { this.voice.active ? this.colgarLlamadaVoz() : await this.iniciarLlamadaVoz(); }

  async iniciarLlamadaVoz() {
    if (!navigator.mediaDevices?.getUserMedia) return alert("Sin soporte de voz.");
    const v = this.voice;
    try {
      v.connecting = true; this._vUI("Conectando...", "connecting");
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }, video: false });
      Object.assign(v, { localStream: stream, active: true, connecting: false, muted: false, deafened: false });
      this._vad(stream, false);
      if (isMP()) {
        const s = FM().getMiSeat();
        FM().registrarParticipanteVoz(s, { name: win.engine?.players?.[s]?.name || `Jugador ${s}`, speaking: false });
        await this._connectP2P(); this._vUI("En llamada 🟢", "connected");
      } else this._vUI("Audio OK 🟢", "connected");
    } catch (_) { v.active = v.connecting = false; this._vUI("Sin micrófono", "disconnected"); alert("No se pudo acceder al micrófono."); }
    this._vBtns(); this._updUI();
  }

  async _connectP2P() {
    const v = this.voice, fm = FM(), pc = new RTCPeerConnection({ iceServers: [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:stun1.l.google.com:19302' }] });
    v.peerConnection = pc;
    v.localStream?.getAudioTracks().forEach(t => pc.addTrack(t, v.localStream));
    pc.ontrack = ev => { const a = $('webrtc-remote-audio'); if (a && ev.streams[0]) { a.srcObject = ev.streams[0]; a.play().catch(() => {}); this._vad(ev.streams[0], true); } };
    pc.onicecandidate = e => e.candidate && fm?.enviarCandidatoIceVoz(e.candidate.toJSON());
    const s = fm.getMiSeat();
    fm.escucharCandidatosIceVoz(s === 0 ? 1 : 0, c => c && v.peerConnection?.addIceCandidate(new RTCIceCandidate(c)).catch(() => {}));
    if (s === 0) { const off = await pc.createOffer(); await pc.setLocalDescription(off); fm.enviarOfertaVoz(off); }
  }

  async _onOffer(sdp) {
    if (!this.voice.peerConnection) return;
    try { await this.voice.peerConnection.setRemoteDescription(new RTCSessionDescription(sdp)); const ans = await this.voice.peerConnection.createAnswer(); await this.voice.peerConnection.setLocalDescription(ans); FM()?.enviarRespuestaVoz(ans); } catch (_) {}
  }
  async _onAnswer(sdp) { try { await this.voice.peerConnection?.setRemoteDescription(new RTCSessionDescription(sdp)); } catch (_) {} }

  toggleSilenciarMic() {
    const v = this.voice; if (!v.localStream) return;
    v.muted = !v.muted; v.localStream.getAudioTracks().forEach(t => { t.enabled = !v.muted; });
    const b = $('btn-voice-mute'); if (b) { b.innerText = v.muted ? '🔇' : '🎙️'; b.classList.toggle('btn-muted', v.muted); }
  }
  toggleSilenciarAltavoz() {
    const v = this.voice; v.deafened = !v.deafened;
    if ($('webrtc-remote-audio')) $('webrtc-remote-audio').muted = v.deafened;
    const b = $('btn-voice-deafen'); if (b) { b.innerText = v.deafened ? '🔈' : '🔊'; b.classList.toggle('btn-deafened', v.deafened); }
  }

  colgarLlamadaVoz() {
    const v = this.voice;
    v.localStream?.getTracks().forEach(t => t.stop()); v.peerConnection?.close();
    try { v.audioContext?.close(); } catch (_) {}
    cancelAnimationFrame(v.animFrameId); cancelAnimationFrame(v.remoteAnimFrameId); // Fix CE-17
    Object.assign(v, { localStream: null, peerConnection: null, audioContext: null, animFrameId: null, remoteAnimFrameId: null, active: false, connecting: false, isSpeaking: false });
    if (isMP()) { FM().removerParticipanteVoz(FM().getMiSeat()); FM().limpiarSenalesVoz(); }
    this._vUI("Voz off", "disconnected"); this._vBtns(); this._updUI();
    doc.querySelectorAll('.speaking-ring').forEach(el => el.classList.remove('speaking-ring'));
  }

  _vad(stream, remote) {
    try {
      const AC = win.AudioContext || win.webkitAudioContext; if (!AC) return;
      const v = this.voice, ctx = v.audioContext || new AC(); v.audioContext = ctx;
      const an = ctx.createAnalyser(); an.fftSize = 512; an.smoothingTimeConstant = 0.4;
      ctx.createMediaStreamSource(stream).connect(an);
      const data = new Uint8Array(an.frequencyBinCount); let streak = 0;
      if (remote && v.remoteAnimFrameId) cancelAnimationFrame(v.remoteAnimFrameId);
      const tick = () => {
        if (!v.active) return;
        an.getByteFrequencyData(data); let sum = 0; for (let i = 0; i < data.length; i++) sum += data[i];
        const spk = (sum / data.length > 14) && (remote || !v.muted);
        if (remote) { doc.querySelector('.opponent-badge')?.classList.toggle('speaking-ring', spk); v.remoteAnimFrameId = requestAnimationFrame(tick); } // Fix CE-10
        else {
          streak = spk ? streak + 1 : Math.max(0, streak - 1); const cur = streak >= 2;
          if (v.isSpeaking !== cur) {
            v.isSpeaking = cur; $('btn-voice-mute')?.classList.toggle('is-speaking-pulse', cur); $('player-hand-container')?.classList.toggle('speaking-ring', cur);
            if (isMP()) FM().actualizarEstadoHablandoVoz(FM().getMiSeat(), cur);
          }
          v.animFrameId = requestAnimationFrame(tick);
        }
      };
      tick();
    } catch (_) {}
  }

  _vUI(txt, cls) {
    if ($('voice-status-text')) $('voice-status-text').innerText = txt;
    if ($('voice-status-dot')) $('voice-status-dot').className = 'voice-status-dot' + (cls ? ` voice-${cls}` : '');
  }
  _vBtns() {
    const a = this.voice.active, d = a ? 'inline-flex' : 'none';
    show('btn-voice-join', a ? 'none' : 'inline-flex');
    if (!a && $('btn-voice-join')) $('btn-voice-join').innerText = '📞 Unirse';
    show('btn-voice-mute', d); show('btn-voice-deafen', d); show('btn-voice-hangup', d);
    if ($('btn-voice-mute')) $('btn-voice-mute').innerText = this.voice.muted ? '🔇' : '🎙️';
    if ($('btn-voice-deafen')) $('btn-voice-deafen').innerText = this.voice.deafened ? '🔈' : '🔊';
  }
}

if (win) win.ChatManager = new ChatManager();
if (typeof module !== 'undefined' && module.exports) module.exports = { ChatManager };
})();