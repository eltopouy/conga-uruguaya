// js/statsmanager.js - Estadísticas Persistentes y 8 Logros de Conga Uruguaya
(function () {
  const STORAGE_KEY = 'conga_stats_v1';

  const ACHIEVEMENTS = [
    { id: 'primera_victoria', icon: '🏆', title: 'Debut Ganador', desc: 'Ganá tu primera partida de Conga Uruguaya.' },
    { id: 'corte_cero', icon: '⭐', title: 'Corte Limpio (-10)', desc: 'Cortá una ronda dejando 0 puntos sueltos.' },
    { id: 'conga_comodin', icon: '🔥', title: '¡Conga Criolla! (-25)', desc: 'Cerrá una escalera de 7 cartas usando comodín.' },
    { id: 'conga_limpia', icon: '👑', title: '¡Conga Limpia Suprema!', desc: 'Ganá el partido al instante con 7 cartas corridas sin comodín.' },
    { id: 'castigador', icon: '🛡️', title: 'Contragolpe (+10)', desc: 'Igualá o bajá los puntos del cortador tras acomodar.' },
    { id: 'ave_fenix', icon: '🔄', title: 'Ave Fénix', desc: 'Reenganchate tras superar el límite y ganá el partido.' },
    { id: 'mesa_llena', icon: '👥', title: 'Rey de la Rueda', desc: 'Ganá una partida de 4 jugadores (Todos contra Todos).' },
    { id: 'racha_charrua', icon: '🧉', title: 'Racha Charrúa', desc: 'Alcanzá una racha de 3 victorias seguidas o ganá online.' }
  ];

  function defaultData() {
    return {
      partidasJugadas: 0,
      victorias: 0,
      derrotas: 0,
      rachaActual: 0,
      mejorRacha: 0,
      rondasJugadas: 0,
      cortesTotales: 0,
      cortesEnCero: 0,
      congasConComodin: 0,
      congasLimpias: 0,
      castigosProvocados: 0,
      castigosRecibidos: 0,
      reenganchesUsados: 0,
      cartasColocadas: 0,
      porModo: {
        solo2: { jugadas: 0, ganadas: 0 },
        solo4: { jugadas: 0, ganadas: 0 },
        online: { jugadas: 0, ganadas: 0 }
      },
      unlocked: {}
    };
  }

  class StatsManager {
    constructor(storage = typeof localStorage !== 'undefined' ? localStorage : null) {
      this._storage = storage;
      this.data = defaultData();
      this.load();
    }

    load() {
      try {
        if (!this._storage) return;
        const raw = this._storage.getItem(STORAGE_KEY);
        if (!raw) return;
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          const base = defaultData();
          this.data = {
            ...base,
            ...parsed,
            porModo: {
              solo2: { ...base.porModo.solo2, ...(parsed.porModo?.solo2 || {}) },
              solo4: { ...base.porModo.solo4, ...(parsed.porModo?.solo4 || {}) },
              online: { ...base.porModo.online, ...(parsed.porModo?.online || {}) }
            },
            unlocked: { ...(parsed.unlocked || {}) }
          };
        }
      } catch (_) {
        this.data = defaultData();
      }
    }

    save() {
      try {
        this._storage?.setItem(STORAGE_KEY, JSON.stringify(this.data));
      } catch (_) {}
    }

    reset() {
      this.data = defaultData();
      this.save();
    }

    _unlock(id, list) {
      if (!this.data.unlocked[id]) {
        this.data.unlocked[id] = Date.now();
        const found = ACHIEVEMENTS.find(a => a.id === id);
        if (found) list.push(found);
      }
    }

    registrarRonda(ev = {}) {
      const newly = [];
      const d = this.data;
      d.rondasJugadas++;
      if (typeof ev.cartasColocadasMias === 'number' && ev.cartasColocadasMias > 0) {
        d.cartasColocadas += ev.cartasColocadasMias;
      }
      const yoCorte = typeof ev.miSeat === 'number' && ev.cortadorSeat === ev.miSeat;
      if (yoCorte) {
        d.cortesTotales++;
        if (ev.esCongaLimpia) {
          d.congasLimpias++;
          this._unlock('conga_limpia', newly);
          this._unlock('corte_cero', newly);
        } else if (ev.esCongaConComodin) {
          d.congasConComodin++;
          this._unlock('conga_comodin', newly);
          this._unlock('corte_cero', newly);
        } else if (ev.esCorteCero) {
          d.cortesEnCero++;
          this._unlock('corte_cero', newly);
        } else if (ev.pasaronAlCortador) {
          d.castigosRecibidos++;
        }
      } else if (ev.cortadorSeat !== null && ev.cortadorSeat !== undefined && ev.ganeAlCortador) {
        d.castigosProvocados++;
        this._unlock('castigador', newly);
      }
      this.save();
      return newly;
    }

    registrarReenganche() {
      this.data.reenganchesUsados++;
      this.save();
    }

    registrarFinPartido({ gane = false, modo = 'solo2', habiaReenganchado = false, fueCongaLimpia = false } = {}) {
      const newly = [];
      const d = this.data;
      const key = d.porModo[modo] ? modo : 'solo2';
      d.partidasJugadas++;
      d.porModo[key].jugadas++;
      if (gane) {
        d.victorias++;
        d.porModo[key].ganadas++;
        d.rachaActual++;
        if (d.rachaActual > d.mejorRacha) d.mejorRacha = d.rachaActual;
        this._unlock('primera_victoria', newly);
        if (fueCongaLimpia) this._unlock('conga_limpia', newly);
        if (habiaReenganchado) this._unlock('ave_fenix', newly);
        if (key === 'solo4') this._unlock('mesa_llena', newly);
        if (d.rachaActual >= 3 || key === 'online') this._unlock('racha_charrua', newly);
      } else {
        d.derrotas++;
        d.rachaActual = 0;
      }
      this.save();
      return newly;
    }

    getSummary() {
      const d = this.data;
      const winRate = d.partidasJugadas > 0 ? Math.round((d.victorias / d.partidasJugadas) * 100) : 0;
      const achievements = ACHIEVEMENTS.map(a => ({
        ...a,
        unlocked: Boolean(d.unlocked[a.id]),
        unlockedAt: d.unlocked[a.id] || null
      }));
      return {
        ...d,
        winRate,
        unlockedCount: achievements.filter(a => a.unlocked).length,
        totalAchievements: ACHIEVEMENTS.length,
        achievements
      };
    }
  }

  if (typeof window !== 'undefined') {
    window.StatsManagerClass = StatsManager;
    window.StatsManager = new StatsManager();
  }
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { StatsManager, ACHIEVEMENTS };
  }
})();
