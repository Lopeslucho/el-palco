/**
 * Crónica de la temporada (Siguiente paso): el texto de `SeasonSummary.chronicle` (2–4 oraciones, ya armado por el motor)
 * en una subpantalla. Se abre desde el Resumen del cierre y desde Tabla → Historial → Años. Sin crónica (partidas viejas)
 * no hay fila ni pantalla.
 */
import { Screen } from '../kit';
import { Panel } from '../decisions/steps';

/** Subpantalla «Crónica» de una temporada. */
export function ChronicleScreen({ season, year, text, backLabel, onBack }: { season: number; year?: number | null; text: string; backLabel: string; onBack: () => void }) {
  return (
    <Screen title="Crónica" backLabel={backLabel} onBack={onBack}>
      <Panel eyebrow={`Temporada ${season}${year ? ` · ${year}` : ''}`} title="Así fue el año">
        <p data-chronicle className="text-[15px] leading-relaxed text-ink">
          {text}
        </p>
      </Panel>
    </Screen>
  );
}
