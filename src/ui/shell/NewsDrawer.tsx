import { useMemo, useState } from 'react';
import type { Game, NewsItem } from '../../engine';
import { Empty, Sheet } from '../kit';

export type NewsCategory = 'partidos' | 'mercado' | 'club';
type Filter = 'todas' | NewsCategory;

const FILTERS: { id: Filter; label: string }[] = [
  { id: 'todas', label: 'Todas' },
  { id: 'partidos', label: 'Partidos' },
  { id: 'mercado', label: 'Mercado' },
  { id: 'club', label: 'Club' },
];

/* Heurística por palabras clave sobre el texto plano del motor (el motor no etiqueta las noticias). */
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

const DOT: Record<NewsCategory, string> = {
  partidos: 'bg-sky-400',
  mercado: 'bg-amber-300',
  club: 'bg-emerald-400',
};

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

/** Cajón de noticias (campana): más nuevas primero, agrupadas por semana y con filtros por tema. */
export function NewsDrawer({ game, open, onClose }: { game: Game; open: boolean; onClose: () => void }) {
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

  return (
    <Sheet open={open} onClose={onClose} title="Noticias">
      <div role="group" aria-label="Filtrar noticias" className="sticky top-0 z-10 -mx-3 mb-2 grid grid-cols-4 gap-1.5 bg-[#1C1C1E] px-3 py-1">
        {FILTERS.map((f) => {
          const active = filter === f.id;
          return (
            <button
              key={f.id}
              type="button"
              aria-pressed={active}
              onClick={() => setFilter(f.id)}
              className={`flex min-h-[44px] min-w-0 flex-col items-center justify-center rounded-full border px-1 text-xs font-semibold leading-tight ${
                active ? 'border-emerald-500 bg-emerald-600/25 text-white' : 'border-[#2C2C2E] bg-[#121212]/60 text-neutral-300'
              }`}
            >
              <span className="max-w-full truncate">{f.label}</span>
              <span className={`text-[10px] tabular-nums ${active ? 'text-emerald-200' : 'text-neutral-500'}`}>{counts[f.id]}</span>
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
              <h3 className="mb-1 font-display text-xs font-semibold uppercase tracking-wider text-neutral-400 tabular-nums">
                Temporada {grp.season} · Semana {grp.week}
              </h3>
              <ul className="divide-y divide-[#2C2C2E] overflow-hidden rounded-lg border border-[#2C2C2E] bg-[#121212]/50">
                {grp.items.map((n, i) => {
                  const cat = newsCategory(n.text);
                  return (
                    <li key={`${grp.key}:${i}`} className="flex gap-2 px-2.5 py-2 text-sm leading-snug">
                      <span aria-hidden className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${DOT[cat]}`} />
                      <span className="min-w-0 break-words">{n.text}</span>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </div>
      )}
    </Sheet>
  );
}
