# Changelog — Conga Uruguaya (`conga.servicioti.com.uy`)

## [2.0.1] - 2026-12-22

### Correcciones Críticas (Online, Seguridad, WebRTC, PWA y UI)
- **Salas Públicas y Seguridad (`c22e410` regression fix):** Corregida la visualización del anfitrión (`s.creador || s.creadorName`) y persistidos ambos campos en `salas_publicas`. Eliminado `onclick` inline en la lista pública (reemplazado por `data-codigo` + delegación de eventos) y ampliado `esc()` para escapar `'`. Actualizado `P15` y añadido `P25` en `test/properties.test.js`.
- **Sincronización de Reglas y Estadísticas Online:** `sincronizarEstado` y `aplicarEstadoJuegoRemoto` ahora sincronizan `config` (`limitePuntos`, `deckSize`, `conComodines`, `limiteCorte`, `permitirReenganche`) y `partidaToken`, evitando errores de mazo de 40/48 cartas, límites y bloqueo de logros en clientes invitados. `iniciarPartidaOnline` respeta `sala.config`.
- **Robustez Multijugador:** `unirseSala` rechaza salas de otros juegos (`juego !== 'conga'`), impide que el anfitrión se una a su propia sala y usa `transaction` sobre `jugadores` para evitar condiciones de carrera. Protección contra doble clic al crear/unirse/iniciar, limpieza de salas de espera al cerrar `#modal-sala`, y `CM().habilitarChat(...)` ejecutado tras iniciar la partida.
- **Voz WebRTC (`js/chatmanager.js`):** Colas `pendingOffer`, `pendingAnswer` y `pendingIce` para evitar ofertas/candidatos perdidos si un jugador entra antes que el otro; limpieza de `localStream` y `voiceDucking` en errores; `ctx.resume()` en VAD; aviso no bloqueante (`showToast`) en lugar de `alert()`; y desconexión de chat/voz **antes** de `FM().desconectar()` en `salirAlLobby()`.
- **Service Worker PWA (`sw.js` `v16`):** Registrado finalmente en `js/app.js` (HTTP/HTTPS), con estrategia network-first para shell HTML/JS/CSS/JSON, cache-first para imágenes/iconos, exclusión de `gstatic.com` / métodos no-GET y `Response.error()` offline.
- **Motor y Flujo de Fin de Ronda:** `CongaEngine.iniciarRonda()` actualiza `this.manoSeat` cuando el mano estaba eliminado; `#btn-cerrar-fin-ronda` muestra `🏠 Volver al Lobby` + `#btn-revancha` (singleplayer) al terminar el partido y `⏳ Esperando al anfitrión...` para invitados; los avisos `.rd-reeng` persisten en `res.reenganchadosRonda`; y `modalKey` refresca el modal si alguien reengancha online.

### Mejoras UX y Accesibilidad
- Opción de sala pública/privada (`#chk-sala-publica`), copia rápida del código tocando `#sala-codigo-display` y envío con `Enter` seguro para IME en los formularios de sala.
- Porcentaje de volumen en vivo (`#cfg-volumen-val`), umbral rojo dinámico (`>= 80%`) en el marcador, estadísticas ampliadas por modo y cartas colocadas, y protección para ignorar atajos de teclado detrás de modales abiertos.
- Atributos ARIA (`role="button"`, `tabindex="0"`, `aria-label`, `aria-pressed`, `aria-expanded`, `aria-live="polite"`) y soporte de teclado en mazo, pozo y cartas en acomodo.
- Añadido test Playwright #30 (`test/browser.test.js`, `30/30`).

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
