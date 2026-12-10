# SPEC.md — Conga Uruguaya (`conga.servicioti.com.uy`)

## 1. Descripción General
Simulador web progresivo (PWA) de **Conga Uruguaya** gratuito y sin publicidad (`v2.0.0`), con baraja española (`48` cartas + `2` comodines o `40` cartas), Inteligencia Artificial táctica en 3 niveles (`novato`, `normal`, `experto`), multijugador en tiempo real vía Firebase Realtime Database (`/salas`), chat unificado con reacciones rápidas, llamada de voz P2P WebRTC con atenuación automática (voice ducking), estadísticas persistentes con 8 logros y optimización exhaustiva para motores generativos (**GEO / LLMO**) y buscadores.

## 2. Arquitectura y Archivos de Producción
- [index.html](file:///C:/Users/Andrés/.gemini/antigravity/scratch/conga_uruguaya/index.html) — Tablero principal con escenario de zoom (`#table-zoom-stage`), píldora de sincronización no bloqueante (`#mp-sync-pill`), único disparador de chat (`#floating-chat-btn`), diálogos arrastrables, deep-link `?sala=CG-XXXX` y metadatos completos Schema.org `@graph` + Open Graph `1200×630`.
- [guia-conga-uruguaya.html](file:///C:/Users/Andrés/.gemini/antigravity/scratch/conga_uruguaya/guia-conga-uruguaya.html) — Guía estática semántica answer-first con 6 tablas accesibles (`<caption>`, `<th scope="col">`, `role="region" tabindex="0"`), probabilidades exactas, 8 FAQs interactivas y JSON-LD `@graph` (`Article`, `Dataset`, `HowTo`, `BreadcrumbList`, `FAQPage`).
- [robots.txt](file:///C:/Users/Andrés/.gemini/antigravity/scratch/conga_uruguaya/robots.txt), [sitemap.xml](file:///C:/Users/Andrés/.gemini/antigravity/scratch/conga_uruguaya/sitemap.xml), [llms.txt](file:///C:/Users/Andrés/.gemini/antigravity/scratch/conga_uruguaya/llms.txt) y [llms-full.txt](file:///C:/Users/Andrés/.gemini/antigravity/scratch/conga_uruguaya/llms-full.txt) — Paquete GEO conforme a RFC 9309 y `llmstxt.org` con acceso explícito para 19 crawlers de búsqueda y respuesta con IA.
- [css/style.css](file:///C:/Users/Andrés/.gemini/antigravity/scratch/conga_uruguaya/css/style.css) — Diseño responsivo mediante CSS Custom Properties dinámicas, 4 temas de paño (`data-felt`: `verde`, `azul`, `borgona`, `madera`), protección táctil `@media (hover: hover) and (pointer: fine)`, `:focus-visible`, `@media (prefers-reduced-motion: reduce)` y aislamiento `content-visibility: auto`.
- [js/engine/CongaEngine.js](file:///C:/Users/Andrés/.gemini/antigravity/scratch/conga_uruguaya/js/engine/CongaEngine.js) — Motor de reglas y solver óptimo por máscaras de bits (`Int32Array` / `Int8Array`) con búsqueda exacta de salto intermedio cubierto por comodín (`CE-25`) y DFS con poda admisible en `acomodarTodasDelJugador`.
- [js/engine/CongaBot.js](file:///C:/Users/Andrés/.gemini/antigravity/scratch/conga_uruguaya/js/engine/CongaBot.js) — IA normalizada en 3 niveles (`novato`, `normal`, `experto`) con adyacencia criolla ($7 \leftrightarrow 10$ en $40$ cartas) y retención táctica de pares/conectores en modo experto.
- [js/app.js](file:///C:/Users/Andrés/.gemini/antigravity/scratch/conga_uruguaya/js/app.js) — Controlador UI con `TableZoom` (rueda, pellizco de 2 dedos, teclas `+`/`-`/`0`, compensación de escala en drag & drop), `ModalPositioner` (arrastre acotado al viewport, posicionamiento sobre las cartas y plegado `👁️ Ver Mesa`), inspección de naipes, historial del pozo, compartición de sala con 1 toque y sincronización de reenganche/mano online.
- [js/statsmanager.js](file:///C:/Users/Andrés/.gemini/antigravity/scratch/conga_uruguaya/js/statsmanager.js) — Estadísticas locales persistentes (`conga_stats_v1`) por modalidad (`1v1`, `4p`, `online`) y 8 medallas de logros desbloqueables.
- [js/firebasemanager.js](file:///C:/Users/Andrés/.gemini/antigravity/scratch/conga_uruguaya/js/firebasemanager.js) — Salas públicas/privadas bajo `/salas` (`juego: 'conga'`), sincronización de `manoSeat`, rastreo/limpieza de referencias hijas (`subRefs`) en `desconectar()` y señalización WebRTC.
- [js/chatmanager.js](file:///C:/Users/Andrés/.gemini/antigravity/scratch/conga_uruguaya/js/chatmanager.js) — Chat unificado en `#floating-chat-btn`, indicador tricolor, llamada WebRTC con VAD dual y activación de voice ducking en `SoundManager`.
- [js/soundmanager.js](file:///C:/Users/Andrés/.gemini/antigravity/scratch/conga_uruguaya/js/soundmanager.js) — Síntesis procedural Web Audio API con instanciación diferida (`_ensureCtx`), volumen persistente (`conga_sound_v1`) y atenuación durante llamadas de voz.
- [sw.js](file:///C:/Users/Andrés/.gemini/antigravity/scratch/conga_uruguaya/sw.js) y [manifest.json](file:///C:/Users/Andrés/.gemini/antigravity/scratch/conga_uruguaya/manifest.json) — PWA offline (`conga-uruguaya-v15`) con precaché completo incluyendo guía y banner Open Graph `1200×630`.

## 3. Reglas Clave Implementadas
- **Reparto:** `7` cartas a cada jugador activo y `8va` carta al `mano`; pozo inicia vacío en `fase = 'descartar'`.
- **Prohibición de rebote:** No se puede descartar ni cortar con la carta recién alzada del pozo en el mismo turno.
- **Corte y Acomodo:** Se puede cortar con $\le 5$ puntos sueltos o Conga ($7$ cartas en escalera). Corte en $0$ (`-10 pts`), Conga con comodín (`-25 pts`) y Conga Limpia (victoria directa del partido, rivales $0$ pts) bloquean el acomodo; cortes de $1..5$ permiten acomodo óptimo por DFS con castigo `+10 pts` si un rival iguala o baja los puntos del cortador.
- **Reenganche:** Máximo $1$ reenganche por jugador al puntaje más alto vivo (nunca tras victoria directa), disponible en local y sincronizado en salas online (`CE-18`).

## 4. Verificación Automatizada
- [INVARIANTS.md](file:///C:/Users/Andrés/.gemini/antigravity/scratch/conga_uruguaya/INVARIANTS.md) — Catálogo de `26` invariantes formales (`I1..I26`) y `25` contraejemplos corregidos (`CE-1..CE-25`).
- Scripts en `package.json`:
  - `npm test` — Ejecuta `conga.test.js` (`38` unit tests), `e2e.test.js` (`9` E2E), `properties.test.js` (`24` suites de propiedades generativas), `invariants.test.js` (`6` demostraciones exhaustivas sobre `16,342` estados finitos), `check_inconsistencies.js` (`7` auditorías DOM/SW) y `check_geo.js` (`11` auditorías GEO/SEO).
  - `npm run test:bench` — Benchmark comparativo del solver bitmask (`>140x` a `>390x` speedup).
  - `npm run test:browser` — Suite Playwright Chromium (`29` pruebas en navegador real).
  - `npm run test:all` — Ejecución integral de todas las suites.
