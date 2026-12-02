# SPEC.md — Conga Uruguaya (`conga.servicioti.com.uy`)

## 1. Descripción General
Simulador web progresivo (PWA) de **Conga Uruguaya** con baraja española (`48` cartas + `2` comodines o `40` cartas), Inteligencia Artificial táctica (`facil`, `normal`, `experto`), multijugador en tiempo real vía Firebase Realtime Database (`/salas`), chat con reacciones rápidas y llamada de voz P2P WebRTC.

## 2. Arquitectura y Archivos de Producción
- [index.html](file:///C:/Users/Andrés/.gemini/antigravity/scratch/conga_uruguaya/index.html) — Estructura de tablero, controles contextuales, cajón de chat/voz, lobby y modales (`SEO Schema.org` + `Open Graph`).
- [css/style.css](file:///C:/Users/Andrés/.gemini/antigravity/scratch/conga_uruguaya/css/style.css) — Diseño responsivo mediante CSS Custom Properties dinámicas y aislamiento de renderizado (`content-visibility: auto` sobre `#opponents-area`, `#table-melds-area`, `#chat-messages-container`, con fallback `@supports not` a `contain: layout style paint`; **Modern Web Guidance**).
- [js/engine/CongaEngine.js](file:///C:/Users/Andrés/.gemini/antigravity/scratch/conga_uruguaya/js/engine/CongaEngine.js) — Motor de reglas y solver óptimo zero-allocation por máscaras de bits (`Int32Array` / `Int8Array`) para `detectarMejoresMelds`, `evaluarDescartes`, `puedeCortar` y DFS con poda en `acomodarTodasDelJugador`.
- [js/engine/CongaBot.js](file:///C:/Users/Andrés/.gemini/antigravity/scratch/conga_uruguaya/js/engine/CongaBot.js) — IA que evalúa el árbol de robos y descartes en una sola pasada con `evaluarDescartes` + adyacencia Criolla ($7 \leftrightarrow 10$ en $40$ cartas).
- [js/app.js](file:///C:/Users/Andrés/.gemini/antigravity/scratch/conga_uruguaya/js/app.js) — Controlador UI con memoización de escalado de viewport, caché de bounding-rect durante drag & drop de cartas y sincronización deduplicada (`seenKeys` por `_key`).
- [js/firebasemanager.js](file:///C:/Users/Andrés/.gemini/antigravity/scratch/conga_uruguaya/js/firebasemanager.js) — Salas públicas/privadas bajo `/salas` (`juego: 'conga'`), heartbeat y señalización WebRTC.
- [js/chatmanager.js](file:///C:/Users/Andrés/.gemini/antigravity/scratch/conga_uruguaya/js/chatmanager.js) — Chat flotante condicional en modo online, indicador tricolor, VAD de micrófono/remoto y limpieza de loops `requestAnimationFrame`.
- [js/soundmanager.js](file:///C:/Users/Andrés/.gemini/antigravity/scratch/conga_uruguaya/js/soundmanager.js) — Síntesis procedural Web Audio API sin dependencias externas de audio.
- [sw.js](file:///C:/Users/Andrés/.gemini/antigravity/scratch/conga_uruguaya/sw.js) — Service Worker PWA (`conga-uruguaya-v14`) con precaché de activos esenciales.

## 3. Reglas Clave Implementadas
- **Reparto:** `7` cartas a cada jugador activo y `8va` carta al `mano`; pozo inicia vacío en `fase = 'descartar'`.
- **Prohibición de rebote:** No se puede descartar ni cortar con la carta recién alzada del pozo en el mismo turno.
- **Corte y Acomodo:** Se puede cortar con $\le 5$ puntos sueltos o Conga ($7$ cartas en escalera). Corte en $0$ (`-10 pts`), Conga con comodín (`-25 pts`) y Conga Limpia (victoria directa del partido, rivales $0$ pts) bloquean el acomodo; cortes de $1..5$ permiten acomodo óptimo por DFS con castigo `+10 pts` si un rival iguala o baja los puntos del cortador.
- **Reenganche:** Máximo $1$ reenganche por jugador al puntaje más alto vivo (nunca tras victoria directa), disponible incluso en $1$ vs $1$ rotando el `mano`.

## 4. Documentación Relacionada y Verificación
- Invariantes formales y contraejemplos: [INVARIANTS.md](file:///C:/Users/Andrés/.gemini/antigravity/scratch/conga_uruguaya/INVARIANTS.md).
- Scripts de prueba (`package.json`):
  - `npm test` — Ejecuta `conga.test.js` (`38` unit tests), `e2e.test.js` (`9` E2E tests) y `properties.test.js` (`18` property suites + oráculo fuerza bruta de $1,000$ manos).
  - `npm run test:bench` — Benchmark comparativo contra el solver de fuerza bruta previo (`>= 100x` speedup con checksums bit-exactos).
  - `npm run test:browser` — Suite Playwright Chromium (`24` pruebas de UI, responsive y drag & drop).
  - `npm run test:all` — Ejecución integral completa.
