# Changelog — Conga Uruguaya (`conga.servicioti.com.uy`)

## [2.0.0] - 2026-12-10

### Correcciones Críticas y Demostraciones Formales (`CE-18`..`CE-25`)
- **Solver Óptimo con Salto por Comodín (`CE-25`):** Corregido `_extractMelds` en `js/engine/CongaEngine.js` para explorar escaleras con comodín que saltan una carta natural intermedia liberándola para formar una pierna disjunta (p. ej. `[4 Oro, Comodín, 6 Oro]` + `[5 Oro, 5 Copa, 5 Basto]`), manteniendo aceleración `>140x–390x` en el benchmark.
- **Sincronización Online y Reenganche (`CE-18`, `CE-19`):** Sincronización bidireccional de `reenganchar` y `manoSeat` en partidas multijugador, liberación completa de listeners hijos (`subRefs`) en `FirebaseManager.desconectar()` e indicador `#mp-sync-pill` no oscurecedor con watchdog automático.
- **Audio Diferido y Ducking WebRTC (`CE-24`):** `SoundManager` crea `AudioContext` recién tras gesto del usuario, persiste silencio/volumen en `localStorage` y atenúa automáticamente los efectos durante llamadas de voz WebRTC activas.
- **Pruebas Basadas en Propiedades e Invariantes Finitos:** Ampliada `test/properties.test.js` a `24` propiedades generativas (`P1..P24`) y añadida `test/invariants.test.js` con `6` teoremas formales demostrados sobre `16,342` estados finitos exactos, además de `test/check_inconsistencies.js`.

### Mejoras de UI/UX y Características de Juegos de Cartas
- **Unificación de Chat (`CE-21`):** Consolidado el chat y voz en un único botón flotante (`#floating-chat-btn`), eliminando botones duplicados en barra superior y menú móvil.
- **Zoom y Paneo de Mesa (`TableZoom`, `CE-23`):** Acercamiento/alejamiento entre `75%` y `185%` con rueda del mouse, gesto táctil de pellizco a 2 dedos, teclas `+`/`-`/`0`, botón `#btn-reset-zoom` y compensación exacta de escala al arrastrar cartas.
- **Diálogos No Bloqueantes y Arrastrables (`CE-22`):** Los cuadros en partida no oscurecen la mesa, se ubican cuidando la visibilidad de la mano, pueden arrastrarse libremente desde su encabezado (`⠿`) e incluyen el botón `👁️ Ver Mesa` en el cierre de ronda.
- **Personalización, Táctica y Progreso:**
  - Selector de dificultad de IA en 3 niveles (`Novato`, `Normal`, `Experto`).
  - 4 temas de paño (`Verde Clásico`, `Azul Casino`, `Borgoña Real`, `Pulpería Caoba`) y control deslizante de volumen.
  - Indicador `✋ MANO`, inspección rápida de naipes (clic derecho / `Alt+Clic`) y popover de últimos descartes del pozo.
  - Nuevo `js/statsmanager.js` con estadísticas persistentes y **8 logros desbloqueables** con notificación animada.
  - Invitación a salas online en 1 toque (`navigator.share` / portapapeles) y apertura directa por enlace `?sala=CG-XXXX`.

### GEO (Generative Engine Optimization) y SEO Técnico Exhaustivo
- **Infraestructura GEO:** Creados `robots.txt` (RFC 9309 con `Allow: /` explícito para 19 crawlers de IA y bloqueo de `/test/` y `/blogger/`), `sitemap.xml` con metadatos de imagen y `hreflang`, `llms.txt` y `llms-full.txt` (`llmstxt.org`) con estadísticas combinatorias exactas del motor.
- **Guía Estática Semántica (`guia-conga-uruguaya.html`):** Estructura answer-first, 6 tablas accesibles, comparativa Conga vs Chinchón vs Rummy, probabilidades exactas verificadas ($\binom{50}{7} = 99.884.400$, 24 Congas Limpias), 8 FAQs desplegables y Schema.org `@graph` completo (`Article`, `Dataset`, `HowTo`, `BreadcrumbList`, `FAQPage`).
- **Metadatos y Banner Social `1200×630`:** Generado `assets/icons/og-conga-uruguaya.jpg` (`1200×630`), actualizado `<head>` de `index.html` con JSON-LD `@graph` (`Organization`, `Person`, `ImageObject` con licencias GSC, `WebSite`, `["VideoGame","WebApplication"]`, `FAQPage`) y auditor automático `test/check_geo.js`.
