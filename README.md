# 🎴 Conga Uruguaya Online (`conga.servicioti.com.uy`)

Simulador web progresivo (PWA) gratuito y sin publicidad del juego tradicional de naipes **Conga Uruguaya**, desarrollado con baraja española tradicional (`48` o `40` cartas + `2` comodines), Inteligencia Artificial táctica en 3 niveles, estadísticas con logros y Multijugador en tiempo real con chat y voz P2P WebRTC.

👉 **Jugar gratis online:** **[https://conga.servicioti.com.uy/](https://conga.servicioti.com.uy/)**  
📚 **Guía y reglamento completo:** **[https://conga.servicioti.com.uy/guia-conga-uruguaya.html](https://conga.servicioti.com.uy/guia-conga-uruguaya.html)**

---

## 🧉 Características Principales

- **Baraja Española Completa (`48` o `40` cartas + `2` comodines):**
  - Detección óptima por máscaras de bits (`>145x` más rápida que fuerza bruta) de **Escaleras** y **Piernas**.
  - **¡Conga Limpia!** (7 cartas correlativas del mismo palo sin comodín: victoria directa), **Conga con Comodín** (`-25 pts`), **Corte en 0** (`-10 pts`) y **Corte de 1 a 5 pts** con acomodo óptimo por DFS y castigo `+10 pts`.
  - Eliminación configurable (`50`, `100` o `150` pts) y **Reenganche** sincronizado en local y online.
- **Inteligencia Artificial en 3 Niveles (`CongaBot`):** `Novato`, `Normal (Club)` y `Experto`.
- **Multijugador Online + Voz WebRTC:**
  - Salas públicas y privadas por código (`CG-XXXX`) con enlace directo de invitación (`?sala=CG-XXXX`).
  - Indicador de sincronización ligero que no oscurece la mesa ni bloquea partidas, chat con reacciones criollas y llamada de voz con atenuación automática de efectos.
- **Experiencia de Mesa Moderna:**
  - **Zoom y paneo de mesa (`TableZoom`):** rueda del mouse, pellizco táctil a 2 dedos y teclas `+`/`-`/`0`.
  - **Diálogos arrastrables y no bloqueantes:** mové cualquier ventana desde su encabezado (`⠿`) o usá `👁️ Ver Mesa` para inspeccionar todas las cartas bajadas.
  - **4 temas de paño** (`Verde`, `Azul Casino`, `Borgoña`, `Pulpería Caoba`), inspección de naipes, historial del pozo y **8 logros desbloqueables**.
- **GEO & PWA Offline:** `robots.txt` RFC 9309, `sitemap.xml`, `llms.txt`, `llms-full.txt`, guía estática con Schema.org `@graph` y Service Worker offline (`conga-uruguaya-v15`).

---

## 🧪 Verificación Automatizada

```bash
npm test             # Unitarios (38) + E2E (9) + Propiedades (24) + Invariantes finitos (6) + Auditorías DOM y GEO
npm run test:bench   # Benchmark comparativo Bitmask vs Fuerza Bruta (>140x speedup)
npm run test:browser # Suite Playwright Chromium en navegador real (29 tests)
npm run test:all     # Ejecución completa de todas las suites
```

---

## 📜 Autor y Licencia

MIT License — Desarrollado por **Andrés Franchi Ugartemendía** ([ServicioTI Uruguay](https://www.servicioti.com.uy/)).
