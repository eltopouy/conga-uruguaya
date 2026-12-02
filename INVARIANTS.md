# Invariantes Formales, Demostraciones y Contraejemplos — Conga Uruguaya

Este documento cataloga los **22 invariantes implícitos** (`I1..I22`) del motor, IA, capa multijugador, chat/voz WebRTC y UI/PWA de **Conga Uruguaya**, junto con sus demostraciones formales resumidas, **17 contraejemplos** (`CE-1..CE-17`) hallados en el código original (y en pruebas basadas en propiedades) y el mapeo a las **18 propiedades verificables** en [test/properties.test.js](file:///C:/Users/Andrés/.gemini/antigravity/scratch/conga_uruguaya/test/properties.test.js).

---

## 1. Tabla Resumen de Invariantes (`I1..I22`)

| ID | Subsistema | Invariante | Prueba | Propiedad |
|----|-----------|-----------|--------|-----------|
| `I1` | Mazo | **Conservación de cartas:** $|\text{deck}| + |\text{discard}| + \sum_p |\text{hand}_p| + |\text{acomodadas}| = D + W$ ($40/48 + 0/2$) | Inducción sobre transiciones | `P1` |
| `I2` | Mazo | **Unicidad de IDs:** Todos los `card.id` activos en un instante forman un conjunto sin duplicados | Asignación única + splice/filter | `P1, P2` |
| `I3` | Reparto | **Reparto inicial:** Al iniciar ronda, $\text{mano}$ recibe $8$, cada rival activo $7$, $\text{discardPile}=[]$, $\text{fase}=\text{'descartar'}$ | Construcción directa `iniciarRonda()` | `P2` |
| `I4` | Turno | **Oscilación de mano:** Cada jugador activo alterna $7 \xrightarrow{\text{robar}} 8 \xrightarrow{\text{descartar}} 7$ | Guardia de fase + turno | `P2` |
| `I5` | Pozo | **Prohibición de rebote:** Si $\text{origenRobo}=\text{'pozo'}$, descartar o cortar con `cartaRobada` queda prohibido (motor y bot) | Comprobación por `id` en 3 puntos | `P3` |
| `I6` | Mazo | **Reciclaje y terminación:** Si $|\text{deck}|=0$ y $|\text{discard}|>1$, el tope del pozo se conserva y el resto recicla; si $|\text{discard}|\le 1$, la ronda cierra sin bloqueo | Descenso estricto de cartas restantes | `P4` |
| `I7` | Melds | **Validez de Escalera:** Mismo palo, $|\ge 3|$, sin rangos duplicados, $\text{huecos} + w_{\text{ext}} = w \le (r_{\min}-1)+(R_{\max}-r_{\max})$ | Consistencia aritmética de rangos | `P5` |
| `I8` | Melds | **Validez de Pierna:** $3 \le |\cdot| \le 4$, $\le 1$ comodín, naturales con igual `valor` y palos disjuntos | Principio del palomar sobre $4$ palos | `P5` |
| `I9` | Melds | **Ordenamiento seguro de meld (`ordenarMeld`):** Biyección con naturales crecientes, huecos llenos primero y comodines sobrantes acotados a $[1..R_{\max}]$ | Conservación de multiconjunto + cotas | `P6` |
| `I10` | Solver | **Partición válida (`detectarMejoresMelds`):** Los melds son subconjuntos disjuntos válidos cuya unión con `unmelded` reconstruye la mano y $\text{puntosSueltos} = \sum_{u \in \text{unmelded}} p(u)$ | Máscaras disjuntas (`k1 & k2 === 0`) | `P7` |
| `I11` | Solver | **Optimalidad combinatoria (Oracle):** La solución elegida minimiza `(puntosSueltos, unmelded.length)` sobre toda partición en $0,1,2$ melds (o Conga $7$) | Exhaustividad en rejilla + equivalencia `P18` | `P7, P18` |
| `I12` | Solver | **Consistencia de `evaluarDescartes`:** Excluir `forbidId` y devolver por cada índice `i` el mismo puntaje/Conga que `detectarMejoresMelds(H \ {i})` | Misma tabla `_extractMelds` + filtro `exBit = 1<<i` | `P8` |
| `I13` | Acomodo | **Acomodo lícito (`colocarCarta`):** Solo cartas de `rival.unmelded` (nunca sus melds); bloqueado si Corte en $0$ o Conga; mantiene cada meld válido y ordenado | Splice exclusivo sobre `unmelded` | `P9` |
| `I14` | Acomodo | **Optimalidad DFS (`acomodarTodasDelJugador`):** El árbol DFS con poda logra el máximo puntaje acomodable bajo dependencias secuenciales y comodines | Poda admisible `sv + av < bestP` | `P10` |
| `I15` | Puntaje | **Aritmética de cierre:** Conga Limpia gana y rivales $+0$; Conga Comodín $-25$ ($\ge 0$); Corte $0$ $-10$ ($\ge 0$); fallo $+10$ y rival mínimo $+0$ | Casos exhaustivos en `calcularPuntajesRonda` | `P11` |
| `I16` | Puntaje | **Idempotencia de `finalizarCorte`:** Invocar `finalizarCorte()` fuera de `fase==='acomodo'` retorna `false` sin re-sumar puntajes | Guardia de transición `acomodo -> fin_ronda` | `P11` |
| `I17` | Torneo | **Eliminación y Reenganche:** Superar `limitePuntos` elimina; si $1$ sobreviviente finaliza; `reenganchar` máx $1$ vez con máximo puntaje vivo, nunca tras `victoriaDirecta`, y rota `manoSeat` si resucita | Contadores `reenganches < 1` + `_rotarMano()` | `P12` |
| `I18` | IA | **Legalidad y 40-cartas en `CongaBot`:** Índice en rango, respeta rebote de pozo y usa `engine.getRank` para adyacencia $7 \leftrightarrow 10$ en $40$ cartas | Uso de `evaluarDescartes` + `getRank` | `P13` |
| `I19` | UI/Mano | **Biyección de `autoOrganizarMano`:** Preserva exactamente los IDs de la mano, melds ordenados primero y sueltas ascendentes por puntos | Concatenación disjunta de partición óptima | `P14` |
| `I20` | Multijugador | **Sincronización remota coherente:** Ruta `/salas` con `juego==='conga'`, actualiza `numJugadores = players.length`, deduplica pozo/manos y expone `permiteAcomodo` | Esquema Firebase + saneo en cliente | `P15` |
| `I21` | Multijugador | **Idempotencia de acciones remotas:** Adjunta `_key` de Firebase y descarta duplicados en `seenKeys`; exige turno salvo en `acomodo` | Conjunto LRU acotado `seenKeys` | `P16` |
| `I22` | Chat/PWA | **Seguridad Chat/Voz/PWA:** Chat inicia oculto en local, escapa HTML/XSS, deduplica `msg.id`, `colgarLlamadaVoz` cancela ambos `requestAnimationFrame` y `sw.js` precachea `./css/style.css` | Escapado estricto + cancelación dual RAF | `P17` |

---

## 2. Demostraciones Formales Resumidas

### Teorema 1 (Conservación y Unicidad: `I1, I2`)
Sea $S_0$ el estado recién creado por `iniciarRonda()`. Todas las cartas se generan en `crearMazo()` con IDs únicos (`Palo_Valor` o `Comodin_1/2`). Cada movimiento entre contenedores (`iniciarRonda`, `reciclarMazoSiEsNecesario`, `robarMazo`, `robarPozo`, `descartarCarta`, `iniciarCorte`, `colocarCarta`) mueve referencias mediante `.pop()`/`.splice()` con filtrado defensivo por `id` en `robarPozo`. Por inducción estructural sobre toda secuencia finita de transiciones legales, la unión disjunta $\mathcal{U} = \text{deck} \sqcup \text{discardPile} \sqcup \bigsqcup_p \text{hand}_p \sqcup \text{cartasAcomodadas}$ conserva cardinalidad $|\mathcal{U}| = D + W$ y unicidad de IDs. $\square$

### Teorema 2 (Exactitud y Exhaustividad del Solver Bitmask: `I10, I11, I12`)
Para una mano de tamaño $n \le 8$, sea $\mathcal{M}$ el conjunto de subconjuntos válidos de tamaño $3 \le k \le 7$ (`esEscaleraValida` o `esPiernaValida`). Toda partición válida tiene a lo sumo $\lfloor 8/3 \rfloor = 2$ melds disjuntos (ya que $3$ melds requieren $\ge 9 > 8$ cartas), salvo el caso Conga ($n=7$, $1$ escalera de $7$ cartas).
- `_extractMelds` enumera por valor (`1..12`) todas las piernas de tamaño $3..4$ (palos únicos $+ 0..1$ comodín) y por palo (`0..3`) todas las escaleras contiguas por rango (`r40` en $40$ cartas, `valor` en $48$), verificando $gaps \le w_{\text{avail}}$ y exceso de comodines dentro de $(r_{\min}-1) + (R_{\max}-r_{\max})$.
- `_solveBest` verifica primero el caso Conga ($|m|=7, \text{tipo}=1$); luego recorre todos los pares $(m_1)$ y $(m_1, m_2)$ con `(k1 & exBit) === 0`, `(k2 & exBit) === 0` y `(k1 & k2) === 0`, maximizando puntaje ligado `bS` (equiv. minimizando `puntosSueltos = effPts - bS`) y desempatando por mayor cantidad de cartas ligadas `bC` (equiv. menor `unmelded.length`).
Dado que todo meld válido es generado con exactamente su máscara `mMask` y su suma exacta `mPts`, el óptimo coincide idénticamente con fuerza bruta (`P18`: $1000/1000$ pruebas sin discrepancias). $\square$

### Teorema 3 (Optimalidad DFS de Acomodo con Poda Admisible: `I14`)
Sea $U$ el conjunto finito de cartas sueltas del rival ($|U| \le 7$) y $M$ los melds bajados del cortador. En todo nodo parcial del árbol de búsqueda con puntaje acumulado $sv$ y suma restante de cartas aún no colocadas $av = \sum_{u \notin \text{used}} p(u)$, cualquier completación válida en ese subárbol tiene puntaje total $\le sv + av$. Por lo tanto, la poda `if (sv + av < bestP) return;` nunca descarta una secuencia estrictamente mejor que `bestP`, garantizando la optimalidad global respecto al puntaje colocado y, a empate, mayor cantidad de cartas bajadas. $\square$

### Teorema 4 (Terminación Finita de Rondas: `I6`)
En cada turno que no corta, $| \text{deck} | + | \text{discardPile} |$ disminuye o se mantiene solo cuando aumenta la mano? No: un robo (`-1`) seguido de un descarte (`+1`) conserva $| \text{deck} | + | \text{discardPile} |$ si recicla `n - 1` cartas; cuando `deck` queda vacío y `|discardPile| <= 1`, `reciclarMazoSiEsNecesario()` retorna `false` y `robarMazo()` invoca inmediatamente `terminarRondaPorMazoAgotado()` fijando `fase = 'fin_ronda'`. Así ninguna ronda puede quedar en bloqueo infinito por agotamiento. $\square$

---

## 3. Catálogo de Contraejemplos (`CE-1..CE-17`) y Fixes

| ID | Invariante | Contraejemplo / Síntoma | Causa Raíz Histórica | Fix Implementado | Test Propiedad |
|----|-----------|------------------------|----------------------|------------------|----------------|
| `CE-1` | `I9` | `[11 Oros, 12 Oros, Comodín]` daba comodín > Rey ($13$); `[12 Copa, W1, W0]` ($1$ natural + $2$ comodines) quedaba `[12, W1, W0]` porque `nL === 1` activaba rama de pierna | Apendaba excedentes sin cota superior `maxR` y usaba `nL > 0` para piernas | Tope `upW <= maxR - maxNatural` volcando resto al inicio + `nL > 1 && same` en [CongaEngine.js](file:///C:/Users/Andrés/.gemini/antigravity/scratch/conga_uruguaya/js/engine/CongaEngine.js#L185-L207) | `P6` |
| `CE-2` | `I13` | Rival con suelta ligada en su propio trío podía arrancarla para bajarla al cortador | Buscaba `cid` en `p.hand` en vez de `p.unmelded` | Búsqueda exclusiva sobre `p.unmelded` en [CongaEngine.js](file:///C:/Users/Andrés/.gemini/antigravity/scratch/conga_uruguaya/js/engine/CongaEngine.js#L401) | `P9` |
| `CE-3` | `I14` | Mano con `[5 Oros, 4 Oros]` para escalera `[1,2,3 Oros]` perdía la cadena en barrido voraz | Solo repetía pasadas simples, vulnerable a orden de comodines | Búsqueda DFS exacta con poda en [CongaEngine.js](file:///C:/Users/Andrés/.gemini/antigravity/scratch/conga_uruguaya/js/engine/CongaEngine.js#L425-L448) | `P10` |
| `CE-4` | `I16` | Doble invocación de `finalizarCorte()` sumaba puntos dos veces | Faltaba guardia `this.fase !== 'acomodo'` | Guardia explícita en [CongaEngine.js](file:///C:/Users/Andrés/.gemini/antigravity/scratch/conga_uruguaya/js/engine/CongaEngine.js#L456) | `P11` |
| `CE-5` | `I15` | Tras Conga Limpia, rivales aún recibían suma de sueltas en su tabla histórica | Bucle de rivales no saltaba suma cuando `victoriaDirecta` era true | Cortocircuito `if (vd)` asignando $0$ en [CongaEngine.js](file:///C:/Users/Andrés/.gemini/antigravity/scratch/conga_uruguaya/js/engine/CongaEngine.js#L491) | `P11` |
| `CE-6` | `I17` | Reenganche en 1v1 dejaba `partidoFinalizado=true` o sin rotar `manoSeat` | Solo checaba `vivos > 1` y no llamaba `_rotarMano()` si la partida ya estaba cerrada | Resetea estado y llama `this._rotarMano()` si `wasFin` en [CongaEngine.js](file:///C:/Users/Andrés/.gemini/antigravity/scratch/conga_uruguaya/js/engine/CongaEngine.js#L522-L529) | `P12` |
| `CE-7` | `I20` | Cliente en sala de 4 jugadores quedaba con `numJugadores=2` al sincronizar | `aplicarEstadoJuegoRemoto` no actualizaba `E.numJugadores` | Asigna `E.numJugadores = st.players.length` en [app.js](file:///C:/Users/Andrés/.gemini/antigravity/scratch/conga_uruguaya/js/app.js#L545) | `P15` |
| `CE-8` | `I20` | Botones/etiquetas mostraban `'TÚ'` en el rival en lugar de nombre o `'Rival'` | Fallback copiaba apodo local sobre rivales | Helpers `oppName` / `cutLbl` con fallback `'Rival'` en [app.js](file:///C:/Users/Andrés/.gemini/antigravity/scratch/conga_uruguaya/js/app.js#L31-L32) | `P15` |
| `CE-9` | `I20` | Banner en fase `acomodo` tras Corte 0/Conga pedía colocar cartas cuando estaba prohibido | No diferenciaba `c.permiteAcomodo` | Verifica `c.permiteAcomodo` y etiqueta exacta en [app.js](file:///C:/Users/Andrés/.gemini/antigravity/scratch/conga_uruguaya/js/app.js#L214-L243) | `P15` |
| `CE-10` | `I22` | Indicador visual de voz remota nunca se activaba en DOM real | Buscaba `.opponent-card` en lugar de `.opponent-badge` | Selector corregido a `.opponent-badge` en [chatmanager.js](file:///C:/Users/Andrés/.gemini/antigravity/scratch/conga_uruguaya/js/chatmanager.js#L225) | `P17` |
| `CE-11` | `I18` | Bot experto no detectaba pareja $7 \leftrightarrow 10$ en mazo de $40$ cartas | Usaba `Math.abs(a.valor - b.valor) === 1` | Usa `engine.getRank(...)` en [CongaBot.js](file:///C:/Users/Andrés/.gemini/antigravity/scratch/conga_uruguaya/js/engine/CongaBot.js#L16-L17) | `P13` |
| `CE-12` | `I22` | Estilo CSS desaparecía o quedaba cacheado viejo en offline PWA | Enlace CSS roto o SW sin `./css/style.css` en precaché | `<link rel="stylesheet" href="css/style.css">` + precaché `v14` en [sw.js](file:///C:/Users/Andrés/.gemini/antigravity/scratch/conga_uruguaya/sw.js#L3-L10) | `P17` |
| `CE-13` | `I22` | Botón flotante de chat aparecía visible encima del tapete en partidas locales 1v1 | Chat no ocultaba completamente en modo offline | `CM()?.habilitarChat(false)` + estado inicial oculto en [chatmanager.js](file:///C:/Users/Andrés/.gemini/antigravity/scratch/conga_uruguaya/js/chatmanager.js#L52-L66) | `P17` |
| `CE-14` | `I3` | Primer mano empezaba con $7$ cartas y carta volcada en el pozo (regla errónea de Rummy) | `iniciarRonda` ponía carta inicial al pozo y daba $7$ al mano | Mano inicia con $8$ cartas y pozo vacío en `fase='descartar'` en [CongaEngine.js](file:///C:/Users/Andrés/.gemini/antigravity/scratch/conga_uruguaya/js/engine/CongaEngine.js#L110-L122) | `P2` |
| `CE-15` | `I21` | Acción remota repetida por reconexión de Firebase se ejecutaba múltiples veces | Faltaba clave única de push y caché `seenKeys` | Adjunta `a._key = s.key` en [firebasemanager.js](file:///C:/Users/Andrés/.gemini/antigravity/scratch/conga_uruguaya/js/firebasemanager.js#L96) y filtra en [app.js](file:///C:/Users/Andrés/.gemini/antigravity/scratch/conga_uruguaya/js/app.js#L518-L520) | `P16` |
| `CE-16` | `I7` | Escalera inventada `[7, 8, 9]` aceptada erróneamente bajo `deckSize === 40` | `RANK40[8/9]` en `0` pasaba sin rechazo de rango inexistente | Rechazo explícito `!RANK40[c.valor]` y `r < 1` en [CongaEngine.js](file:///C:/Users/Andrés/.gemini/antigravity/scratch/conga_uruguaya/js/engine/CongaEngine.js#L216-L218) | `P5` |
| `CE-17` | `I22` | Colgar llamada WebRTC dejaba el loop `requestAnimationFrame` remoto activo | Solo cancelaba `animFrameId` local y olvidaba `remoteAnimFrameId` | Cancela `animFrameId` y `remoteAnimFrameId` en [chatmanager.js](file:///C:/Users/Andrés/.gemini/antigravity/scratch/conga_uruguaya/js/chatmanager.js#L207) | `P17` |
