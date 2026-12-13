# Auditoría general — cómo retomar

Rama: `claude/auditoria-general` (sale de `main` 91f2a90). Solo guarda hallazgos y scripts; no toca el juego.

Tres agentes Sonnet high, solo lectura:
- `fuzz/`: carreras largas con decisiones al azar de un "humano caótico" (invariantes por semana).
- `motor/`: revisión estática de `src/engine/**` contra CLAUDE.md, con scripts de reproducción.
- `ui/`: juego real en Chromium a 360×800 y 320×700 (Playwright, vite en el puerto 4340).

Cada carpeta tiene `FINDINGS.md`: Confirmados, Sospechas, Cubierto y Próximo paso.

## Para retomar tras un corte
1. Si el contenedor se reinició: `git fetch origin claude/auditoria-general` y copiar `auditoria/<agente>/` a la carpeta de trabajo del agente.
2. Relanzar cada agente con su prompt original más: "Leé tu FINDINGS.md y seguí desde Próximo paso; no repitas lo Cubierto."
3. Al terminar los 3: el coordinador (Opus) verifica cada hallazgo, quita duplicados y le pasa al usuario la lista por gravedad. Nada se arregla sin el OK del usuario; nada va a `main` sin su OK.
