import { useMemo, useState } from 'react';
import { APPROVAL, approvalBand, getUrgentDecisions, userClub, type Game, type NewsItem, type UrgentItem, type Urgency } from '../../engine';
import { Empty, Screen } from '../kit';
import { ResultLine, lastUserResults } from '../club/LastResult';

export type NewsCategory = 'partidos' | 'mercado' | 'club';
type Filter = 'todas' | NewsCategory;

const FILTERS: { id: Filter; label: string }[] = [
  { id: 'todas', label: 'Todas' },
  { id: 'partidos', label: 'Partidos' },
  { id: 'mercado', label: 'Mercado' },
  { id: 'club', label: 'Club' },
];

/* Heurística por palabras clave sobre el texto plano del motor (el motor no etiqueta las noticias). */
const ALERT = /^(Alerta de Administración|FFP|Boicot|Contagio|Descenso|Arrancamos con)/;
const CLUB_FIRST = /^(Logro desbloqueado|Alerta de Administración|FFP|Contagio|Boicot|Terminó la obra|Obra iniciada|Firmaste con|El estadio lleva|Asumiste|Arrancamos con)/;
const MATCHES = /Copa Nacional|Copa Continental|Play-off|play-off|Fin de la temporada|¡Ascenso!|^Descenso|\d+–\d+|penales|campeón/;
const MARKET =
  /pedido|fich|traspaso|transferible|oferta|libre|cláusula|cedid|cesi[oó]n|renov|contrato|Vendiste|nuevo jugador|negociaci|contraoferta|refuerzos|rescind|Rescind|Autocompletado|juveniles|plantel/;

export function newsCategory(text: string): NewsCategory {
  if (CLUB_FIRST.test(text)) return 'club';
  if (MATCHES.test(text)) return 'partidos';
  if (MARKET.test(text)) return 'mercado';
  return 'club';
}

/** Punto de color: alertas en rojo; el resto por tema. */
function dotClass(text: string): string {
  if (ALERT.test(text)) return 'bg-[#EF4444]';
  const cat = newsCategory(text);
  return cat === 'partidos' ? 'bg-[#38BDF8]' : cat === 'mercado' ? 'bg-[#F59E0B]' : 'bg-[#A1A1AA]';
}

const URGENCY_DOT: Record<Urgency, string> = { alta: 'bg-[#EF4444]', media: 'bg-[#F59E0B]', baja: 'bg-[#38BDF8]' };

interface Group {
  key: string;
  season: number;
  week: number;
  items: NewsItem[];
}

/** Agrupa por temporada y semana, de la más nueva a la más vieja (el motor las guarda en orden cronológico). */
function groupNews(news: readonly NewsItem[]): Group[] {
  const groups: Group[] = [];
  for (let i = news.length - 1; i >= 0; i--) {
    const n = news[i];
    if (!n) continue;
    const key = `${n.season}:${n.week}`;
    const last = groups[groups.length - 1];
    if (last && last.key === key) last.items.push(n);
    else groups.push({ key, season: n.season, week: n.week, items: [n] });
  }
  return groups;
}

function deadline(weeksLeft: number | null): string | null {
  if (weeksLeft === null) return null;
  if (weeksLeft <= 0) return 'Vence esta semana';
  return `Vence en ${weeksLeft} sem`;
}

/** Alertas vigentes: las del motor más el boicot de la hinchada (que no es una decisión). */
export function newsAlerts(game: Game): UrgentItem[] {
  const club = userClub(game);
  const out = getUrgentDecisions(game);
  if (approvalBand(club.approval).name === 'Boicot') {
    const left = Math.max(0, APPROVAL.boycottMatches - club.boycottStreak);
    out.unshift({
      kind: 'admin',
      title: 'Hinchada en boicot',
      detail: `Asistencia, abonos y sponsors se derrumban. Si siguen ${left} fecha${left === 1 ? '' : 's'} así, el DT renuncia y los 2 mejores piden irse.`,
      weeksLeft: null,
      urgency: 'alta',
    });
  }
  return out;
}

/** Subpantalla de Noticias (lista con scroll): alertas vigentes arriba y luego los eventos, más nuevos primero, por semana. */
export function NewsScreen({ game, onClose }: { game: Game; onClose: () => void }) {
  const [filter, setFilter] = useState<Filter>('todas');
  const alerts = useMemo(() => newsAlerts(game), [game]);
  const counts = useMemo(() => {
    const c: Record<Filter, number> = { todas: game.news.length, partidos: 0, mercado: 0, club: 0 };
    for (const n of game.news) c[newsCategory(n.text)]++;
    return c;
  }, [game.news]);
  const groups = useMemo(
    () => groupNews(filter === 'todas' ? game.news : game.news.filter((n) => newsCategory(n.text) === filter)),
    [game.news, filter],
  );

  const results = useMemo(() => lastUserResults(game), [game]);

  return (
    <Screen title="Noticias" backLabel="Club" onBack={onClose} scroll>
      {results.length > 0 && (
        <section aria-label="Último resultado" className="mb-3">
          <h3 className="mb-1 font-display text-xs font-semibold uppercase tracking-wider text-[#A1A1AA]">Último resultado</h3>
          <div className="space-y-2 rounded-lg border border-[#2C2C2E] bg-[#1C1C1E] px-2.5 py-2">
            {results.map((r) => (
              <ResultLine key={r.key} r={r} />
            ))}
          </div>
        </section>
      )}
      {alerts.length > 0 && (
        <section aria-label="Alertas y pendientes" className="mb-3">
          <h3 className="mb-1 font-display text-xs font-semibold uppercase tracking-wider text-[#A1A1AA]">Alertas y pendientes</h3>
          <ul className="divide-y divide-[#2C2C2E] overflow-hidden rounded-lg border border-[#2C2C2E] bg-[#121212]/50">
            {alerts.map((a, i) => {
              const due = deadline(a.weeksLeft);
              return (
                <li key={`${a.kind}:${a.decisionId ?? i}:${a.title}`} className="flex gap-2 px-2.5 py-2">
                  <span aria-hidden className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${URGENCY_DOT[a.urgency]}`} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="min-w-0 text-sm font-semibold text-[#F5F5F7]">{a.title}</span>
                      {due && <span className={`shrink-0 text-[11px] font-semibold tabular-nums ${a.urgency === 'alta' ? 'text-[#EF4444]' : 'text-[#A1A1AA]'}`}>{due}</span>}
                    </div>
                    <p className="text-[13px] leading-snug text-[#A1A1AA] tabular-nums break-words">{a.detail}</p>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <div role="group" aria-label="Filtrar noticias" className="sticky -top-3 z-10 -mx-3 mb-2 grid grid-cols-4 gap-1.5 bg-[#121212] px-3 py-1">
        {FILTERS.map((f) => {
          const active = filter === f.id;
          return (
            <button
              key={f.id}
              type="button"
              aria-pressed={active}
              onClick={() => setFilter(f.id)}
              className={`flex min-h-[44px] min-w-0 flex-col items-center justify-center rounded-full border px-1 text-xs font-semibold leading-tight ${
                active ? 'border-[#10B981] bg-[#10B981]/15 text-[#F5F5F7]' : 'border-[#2C2C2E] bg-[#121212]/60 text-[#A1A1AA]'
              }`}
            >
              <span className="max-w-full truncate">{f.label}</span>
              <span className={`text-[10px] tabular-nums ${active ? 'text-[#10B981]' : 'text-[#A1A1AA]'}`}>{counts[f.id]}</span>
            </button>
          );
        })}
      </div>

      {groups.length === 0 ? (
        <Empty>{game.news.length === 0 ? 'Sin novedades todavía.' : 'No hay noticias de este tema.'}</Empty>
      ) : (
        <div className="space-y-3">
          {groups.map((grp) => (
            <section key={grp.key} aria-label={`Temporada ${grp.season}, semana ${grp.week}`}>
              <h3 className="mb-1 font-display text-xs font-semibold uppercase tracking-wider text-[#A1A1AA] tabular-nums">
                Temporada {grp.season} · Semana {grp.week}
              </h3>
              <ul className="divide-y divide-[#2C2C2E] overflow-hidden rounded-lg border border-[#2C2C2E] bg-[#121212]/50">
                {grp.items.map((n, i) => (
                  <li key={`${grp.key}:${i}`} className="flex gap-2 px-2.5 py-2 text-sm leading-snug text-[#F5F5F7]">
                    <span aria-hidden className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${dotClass(n.text)}`} />
                    <span className="min-w-0 break-words tabular-nums">{n.text}</span>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </Screen>
  );
}
