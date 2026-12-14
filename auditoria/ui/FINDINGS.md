# UI — terminado (reporte final, copiado por el coordinador)
Cobertura: 360×800 y 320×700; carreras completas N6 (5 temp.), N6→N5 (4), N4 (3); estados inyectados (administración, boicot, interino, sin ARQ, 25/16, FFP, N1, game over, partida vieja). 0 errores de consola, 0 scroll horizontal, 0 controles <44 px, 0 hex en className.
## Confirmados
1. MEDIO Dilema "Robo en la sede" opción "Solo la denuncia −£360" cobró −£840 (costRisk, dilemmas.ts:1276); la tarjeta no avisa el riesgo.
2. MEDIO ManagerMarket.tsx:215 dice "se contrata al mejor que la caja permite" pero el motor bloquea al humano.
3. BAJO/MEDIO Botón "Jugar Fecha N vs. <rival>" se corta y oculta el rival (360 y casi siempre a 320). PrimaryAction.tsx ~44.
4. BAJO Textos cortados a 320 (subtítulo pretemporada, "También esta semana…", "TE QUIEREN ROBAR AL DT", trofeos National League North/South, premios).
5. BAJO Montos redondeados contra la regla de £ exactas: confirmPricing (season.ts:1232, fmtMoney) y StadiumCard.tsx:105.
6. BAJO Doble punto "Se renueva en 2 sem.." (ManagerMarket.tsx:169+215).
7. BAJO (escritorio) Escape cierra todas las Screen apiladas (kit.tsx:209-213).
8. BAJO Textos: "temporada pasada" en T1; robo de DT repite la consecuencia; renovación "Conforme" + "Rechaza".
