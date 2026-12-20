import { useMemo, useState } from 'react';
import { APPROVAL, approvalBand, emergencyKeeper, getUrgentDecisions, userClub, type Game, type NewsItem, type UrgentItem } from '../../engine';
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
const COLUMN = /^Columna de (.+?) en (.+?): «([\s\S]*)»$/;
const CLUB_FIRST = /^(Columna de |Logro desbloqueado|Alerta de Administración|FFP|Contagio|Boicot|Terminó la obra|Obra iniciada|Firmaste con|El estadio lleva|Asumiste|Arrancamos con)/;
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
  if (ALERT.test(text)) return 'bg-bad';
  const cat = newsCategory(text);
  return cat === 'partidos' ? 'bg-info' : cat === 'mercado' ? 'bg-warn' : 'bg-mute';
}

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
  // Sin arquero sano: ataja un juvenil de emergencia (no es decisión; el partido se juega igual).
  if (!club.squad.some((p) => p.pos === 'POR' && p.injury <= 0)) {
    out.push({
      kind: 'squad',
      title: 'Sin arquero sano',
      detail: `Ataja un juvenil de emergencia (OVR ${emergencyKeeper(club).ovr}) hasta que vuelva un arquero.`,
      weeksLeft: null,
      urgency: 'media',
    });
  }
  // Lesionados: no son decisiones (no suman insignias), pero se ven acá con sus semanas de baja.
  const injured = club.squad.filter((p) => p.injury > 0).sort((a, b) => b.injury - a.injury);
  if (injured.length > 0) {
    const list = injured
      .slice(0, 3)
      .map((p) => `${p.name} (${p.injury} sem)`)
      .join(', ');
    out.push({
      kind: 'squad',
      title: injured.length === 1 ? '1 lesionado' : `${injured.length} lesionados`,
      detail: `${list}${injured.length > 3 ? ` y ${injured.length - 3} más` : ''}. No pueden jugar ni ir al banco.`,
      weeksLeft: null,
      urgency: 'baja',
    });
  }
  return out;
}

/** Historial de noticias (lista con scroll, al pie de Alertas): último resultado y los eventos, más nuevos primero, por semana. */
export function NewsScreen({ game, onClose }: { game: Game; onClose: () => void }) {
  const [filter, setFilter] = useState<Filter>('todas');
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
    <Screen title="Noticias" backLabel="Alertas" onBack={onClose} scroll>
      {results.length > 0 && (
        <section aria-label="Último resultado" className="mb-3">
          <h3 className="label mb-1.5">Último resultado</h3>
          <div className="surface space-y-2.5 rounded-2xl px-3 py-2.5">
            {results.map((r) => (
              <ResultLine key={r.key} r={r} />
            ))}
          </div>
        </section>
      )}
      <div role="group" aria-label="Filtrar noticias" className="sticky -top-3 z-10 -mx-3 mb-2 grid grid-cols-4 gap-1.5 bg-bg/95 px-3 py-1.5 backdrop-blur">
        {FILTERS.map((f) => {
          const active = filter === f.id;
          return (
            <button
              key={f.id}
              type="button"
              aria-pressed={active}
              onClick={() => setFilter(f.id)}
              className={`flex min-h-[44px] min-w-0 flex-col items-center justify-center rounded-xl border px-1 text-xs font-semibold leading-tight ${
                active ? 'border-accent/50 bg-accent/15 text-accent' : 'border-line bg-card text-mute active:bg-raised'
              }`}
            >
              <span className="max-w-full truncate">{f.label}</span>
              <span className={`text-[10px] tabular-nums ${active ? 'text-accent/80' : 'text-dim'}`}>{counts[f.id]}</span>
            </button>
          );
        })}
      </div>

      {groups.length === 0 ? (
        <Empty>{game.news.length === 0 ? 'Sin novedades todavía.' : 'No hay noticias de este tema.'}</Empty>
      ) : (
        <div key={filter} className="stagger space-y-3">
          {groups.map((grp) => (
            <section key={grp.key} aria-label={`Temporada ${grp.season}, semana ${grp.week}`}>
              <h3 className="label mb-1.5 tabular-nums">
                Temporada {grp.season} · Semana {grp.week}
              </h3>
              <ul className="divide-y divide-line/70 overflow-hidden rounded-2xl border border-line bg-card/70">
                {grp.items.map((n, i) => {
                  const col = COLUMN.exec(n.text);
                  if (col)
                    return (
                      <li key={`${grp.key}:${i}`} data-news-column className="relative bg-info/5 px-3 py-2.5 text-sm leading-snug text-ink">
                        <span aria-hidden className="absolute inset-y-2 left-0 w-[3px] rounded-r-full bg-info" />
                        <p className="flex min-w-0 items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-info">
                          <span className="shrink-0 rounded-md bg-info/15 px-1.5 py-0.5">Columna</span>
                          <span className="min-w-0 truncate normal-case tracking-normal">
                            {col[1]} · {col[2]}
                          </span>
                        </p>
                        <p className="mt-1 break-words italic text-ink">«{col[3]}»</p>
                      </li>
                    );
                  return (
                    <li key={`${grp.key}:${i}`} className="flex gap-2.5 px-3 py-2.5 text-sm leading-snug text-ink">
                      <span aria-hidden className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${dotClass(n.text)}`} />
                      <span className="min-w-0 break-words tabular-nums">{n.text}</span>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </div>
      )}
    </Screen>
  );
}
