# NOTAS UI Bloque 4 (se borra antes de mergear)

## Hecho
- src/ui/club/SoldOut.tsx (nuevo): `soldOutOf`, `SoldOutNote` (Pill tone good "ENTRADAS AGOTADAS" + linea "Quedaron N hinchas afuera: ampliar tribunas sumaria taquilla.").
- src/ui/club/LastResult.tsx: `UserResult.soldOut`, indicador en `ResultLine` (se ve en Club -> Noticias -> "Ultimo resultado"); solo local no neutral.
- src/ui/match/liveModel.ts: LiveGame.capacity/demand.
- src/ui/match/MatchTicker.tsx: pestana Caja: "Asistencia: X / CAP espectadores" + SoldOutNote (un indicador por pantalla).
- tsc OK tras estos cambios.

## Verificacion visual (estado)
- Fixtures generados con scratch-b4-ui/gen*.ts (JSON en scratchpad, no versionados). Script: scratch-b4-ui/shot.js (modos `pre` = Caja del partido en vivo, `post` = Noticias). Correr con NODE_PATH=$(npm root -g) y vite en 4360.
- `pre` lanzado (360x800 y 320x700); `post` pendiente.

## Proximo paso
- Revisar resultados de `shot.js pre` y `post`, ajustar, correr tsc/npm test/npm run build, commit final, parar vite (PID en scratchpad/b4-ui/vite.pid).
