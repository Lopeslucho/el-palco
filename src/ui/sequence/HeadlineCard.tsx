/**
 * Tarjeta de un titular (una pantalla, poca información): rótulo, figura grande (escudos con marcador en font-display,
 * cifra roja, monto), título y una línea de contexto. Va apoyada en el centro-bajo por el SequenceView, con jerarquía
 * clara y sin huecos: nada de listas largas ni botones propios (el botón fijo de abajo avanza).
 */
import { Crest } from '../Crest';
import type { Headline, HeadlineTeam, HeadlineTone } from './headlines';

const TONE_TEXT: Record<HeadlineTone, string> = { good: 'text-ok', bad: 'text-bad', warn: 'text-warn', info: 'text-info', neutral: 'text-ink' };
const TONE_BAR: Record<HeadlineTone, string> = { good: 'bg-ok', bad: 'bg-bad', warn: 'bg-warn', info: 'bg-info', neutral: 'bg-line' };

function Side({ team }: { team: HeadlineTeam }) {
  return (
    <div className="flex min-w-0 flex-1 flex-col items-center gap-1.5 text-center">
      <span className="drop-shadow-md">
        <Crest crest={team.crest} size={52} />
      </span>
      <span className={`line-clamp-2 max-w-full font-display text-[15px] font-bold uppercase leading-[0.95] tracking-wide [overflow-wrap:anywhere] ${team.isUser ? 'text-ink' : 'text-mute'}`}>{team.name}</span>
    </div>
  );
}

function Figure({ h }: { h: Headline }) {
  const f = h.figure;
  if (!f) return null;
  if (f.type === 'score')
    return (
      <div className="flex min-w-0 items-center gap-1">
        <Side team={f.home} />
        <div className="flex shrink-0 flex-col items-center px-1">
          <span className={`font-display text-[56px] font-bold leading-none tracking-tight tabular-nums ${TONE_TEXT[h.tone]}`}>
            {f.hg}–{f.ag}
          </span>
          {f.pens && (
            <span className="mt-0.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-mute tabular-nums">
              pen. {f.pens.home}–{f.pens.away}
            </span>
          )}
        </div>
        <Side team={f.away} />
      </div>
    );
  return (
    <div className={`truncate text-center font-display text-[52px] font-bold uppercase leading-none tracking-tight tabular-nums min-[360px]:text-[60px] ${TONE_TEXT[f.tone ?? h.tone]}`}>{f.text}</div>
  );
}

export function HeadlineCard({ h }: { h: Headline }) {
  return (
    <section data-headline={h.kind} className="surface relative min-w-0 overflow-hidden rounded-2xl px-4 pb-4 pt-3.5">
      <span aria-hidden className={`absolute inset-x-0 top-0 h-[3px] ${TONE_BAR[h.tone]}`} />
      <p className="label mb-3 truncate">{h.eyebrow}</p>
      {h.items ? (
        <>
          <h3 className="font-display text-[26px] font-bold leading-[1.05] text-ink">{h.title}</h3>
          <ul className="mt-2.5 space-y-1.5">
            {h.items.slice(0, 5).map((t, i) => (
              <li key={i} className="flex gap-2 text-sm leading-snug text-ink">
                <span aria-hidden className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-mute" />
                <span className="line-clamp-2 min-w-0">{t}</span>
              </li>
            ))}
          </ul>
          {h.items.length > 5 && <p className="mt-1.5 text-xs text-mute">y {h.items.length - 5} más en el historial de noticias.</p>}
        </>
      ) : (
        <>
          <Figure h={h} />
          <h3 className={`font-display text-2xl font-bold leading-[1.05] text-ink ${h.figure ? 'mt-3.5 text-center' : ''}`}>{h.title}</h3>
          {h.context && <p className={`mt-1.5 text-sm leading-snug text-mute ${h.figure ? 'text-center' : ''}`}>{h.context}</p>}
        </>
      )}
    </section>
  );
}
