/**
 * Estadio y obras → Comercial → Campaña en la ciudad (Siguiente paso): una subpantalla con lo que dice
 * `getCityCampaignQuote` (costo exacto, hinchas que suma, ingreso extra estimado por temporada y recupero) y el botón fijo
 * que confirma con `startCityCampaign` vía `act`. Con la campaña en marcha muestra las semanas que quedan; si no se puede
 * lanzar, el motivo. Solo lee el selector: ningún número se calcula acá.
 */
import { CITY_CAMPAIGN, getCityCampaignQuote, startCityCampaign, userClub, type CityCampaignQuote, type Game } from '../../engine';
import { Screen, type Act, type Say } from '../kit';
import { Panel } from '../decisions/steps';
import { Figure } from '../market/MarketDecisions';
import { DockButton } from '../shell/ActionDock';
import { fmtExact } from '../match/money';
import { fmtDec, fmtInt } from './parts';

const weeksWord = (n: number): string => `${n} ${n === 1 ? 'semana' : 'semanas'}`;

/** Recupero en una frase corta: «≈ 1,7 temp.» o «no se paga». */
export const campaignPayback = (p: number | null): string => (p === null ? 'no se paga' : `≈ ${fmtDec(p)} temp.`);

/** Semanas que quedan de la campaña en marcha de esta temporada (0 si no hay). */
export function campaignWeeksLeft(game: Game): number {
  const k = userClub(game).campaign;
  return k && k.season === game.season ? Math.max(0, k.weeksLeft) : 0;
}

/** Subtítulo de la fila de salto de Comercial. */
export function campaignRowSub(game: Game, q: CityCampaignQuote = getCityCampaignQuote(game)): string {
  const left = campaignWeeksLeft(game);
  if (left > 0) return `En marcha · faltan ${weeksWord(left)}`;
  return q.available ? `${fmtExact(q.cost)} · +${fmtInt(q.extraFans)} hinchas` : (q.reason ?? 'No disponible ahora');
}

/** Tarjeta de la campaña (presentacional: recibe la cotización del selector y las semanas que quedan). */
export function CampaignCard({ quote: q, weeksLeft }: { quote: CityCampaignQuote; weeksLeft: number }) {
  return (
    <Panel eyebrow="Una por temporada" title="Campaña en la ciudad" sub={`Durante ${weeksWord(q.weeks)} el club sale a la calle y acerca a la gente: la hinchada se acerca a su techo, sin pasarlo.`}>
      <div data-campaign-figures className="grid grid-cols-2 gap-1.5">
        <Figure label="Costo" value={fmtExact(q.cost)} sub="una sola vez" />
        <Figure label="Hinchas que suma" value={`+${fmtInt(q.extraFans)}`} sub={`de ${fmtInt(q.ceiling)} de techo`} />
        <Figure label="Ingreso extra" value={`+${fmtExact(q.extraIncomePerSeason)}`} sub="por temporada" />
        <Figure label="Recupero" value={campaignPayback(q.paybackSeasons)} sub={q.paybackSeasons === null ? 'no rinde con esta hinchada' : 'con el desgaste anual'} />
      </div>
      {weeksLeft > 0 ? (
        <p data-campaign-active className="mt-3 text-sm font-semibold text-info">
          En marcha: faltan {weeksWord(weeksLeft)}.
        </p>
      ) : !q.available ? (
        <p data-campaign-reason className="mt-3 text-sm font-semibold leading-snug text-warn">
          {q.reason ?? 'No disponible ahora'}
        </p>
      ) : (
        <p className="mt-3 text-xs leading-snug text-mute">
          Disponible entre la semana {CITY_CAMPAIGN.fromWeek} y la {CITY_CAMPAIGN.toWeek}. Cuenta como gasto operativo y entra en el FFP.
        </p>
      )}
    </Panel>
  );
}

export function CampaignScreen({ game, act, say, onBack }: { game: Game; act: Act; say: Say; onBack: () => void }) {
  const q = getCityCampaignQuote(game);
  const left = campaignWeeksLeft(game);
  const confirm = () => {
    if (!q.available) return;
    const r = act((g) => startCityCampaign(g));
    say(r?.message);
    if (r?.ok) onBack();
  };
  return (
    <Screen
      title="Campaña"
      backLabel="Comercial"
      onBack={onBack}
      dock={
        <DockButton disabled={!q.available} onClick={confirm}>
          {left > 0 ? `En marcha · faltan ${weeksWord(left)}` : q.available ? 'Lanzar campaña' : 'No disponible'}
        </DockButton>
      }
    >
      <CampaignCard quote={q} weeksLeft={left} />
    </Screen>
  );
}
