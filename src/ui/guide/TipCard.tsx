import { Panel } from '../decisions/steps';
import type { Tip } from './tips';

/** Pantalla corta «Cómo funciona»: título y 2–3 líneas con lo que más pesa. El botón fijo «Entendido» va afuera. */
export function TipCard({ tip }: { tip: Tip }) {
  return (
    <Panel eyebrow="Cómo funciona" title={tip.title}>
      <div className="space-y-2 text-[15px] leading-snug text-ink">
        {tip.lines.map((l) => (
          <p key={l}>{l}</p>
        ))}
      </div>
    </Panel>
  );
}
