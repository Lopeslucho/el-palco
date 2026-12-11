# Chairman XI

Simulador móvil de presidencia de un club del fútbol inglés **ficticio**. Empezás en la Regional Amateur (N6) y el objetivo es llegar a la Premier League (N1). El DT ficha y vos decidís: aprobás, contraofertás o vetás.

## Desarrollo

```bash
npm ci
npm run dev        # servidor local
npm test           # 10 invariantes de balance (Vitest, headless)
npm run build      # tsc --noEmit + build de Vite en dist/
```

## Estructura

- `src/engine/`: motor puro en TypeScript (sin React ni DOM). Todas las anclas en `tiers.config.ts`.
- `src/tests/`: invariantes de balance con bots que solo usan acciones del presidente.
- `src/ui/`: interfaz React + Tailwind, autoguardado en `localStorage` y exportar/importar JSON.

## Despliegue

Cada push a `main` construye y publica `dist/` en GitHub Pages (`.github/workflows/deploy.yml`).
Requiere activar una vez **Settings → Pages → Source: GitHub Actions** en el repositorio.

Las reglas del proyecto están en `CLAUDE.md`.
