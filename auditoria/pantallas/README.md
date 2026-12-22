# Medir pantallas de elecciones con estados reales

1. `node_modules/.bin/jiti auditoria/pantallas/estados.ts /tmp/estados.json` — los 50 dilemas y una muestra de los demás tipos, sacados de partidas del motor.
2. `npm run build && npx vite preview --port 4180 --strictPort`
3. `node auditoria/pantallas/medir.cjs /tmp/estados.json 320 700 /tmp/m320` (y `360 800`): toca cada opción y cuenta desbordes, controles < 44 px y textos cortados, con las fuentes reales.
