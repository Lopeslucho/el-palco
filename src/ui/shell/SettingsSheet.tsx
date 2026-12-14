import { useRef, useState } from 'react';
import { CALENDAR, TIERS, userClub, type Game } from '../../engine';
import { Btn, JumpRow, Screen, useMatchSpeed, type MatchSpeed } from '../kit';
import { CloudBackup } from '../CloudBackup';
import { Crest } from '../Crest';
import { useGuide } from '../guide/useGuide';
import { exportGame, importGame, loadGistCredentials, saveGame } from '../storage';
import { seasonYears } from './format';

type Notice = { tone: 'ok' | 'error'; text: string } | null;

function NoticeLine({ notice }: { notice: Notice }) {
  if (!notice) return null;
  return (
    <p
      role={notice.tone === 'error' ? 'alert' : 'status'}
      className={`mt-2 line-clamp-2 animate-enter-up rounded-xl border px-2.5 py-2 text-xs tabular-nums ${
        notice.tone === 'error' ? 'border-bad/40 bg-bad/10 text-bad' : 'border-ok/40 bg-ok/10 text-ok'
      }`}
    >
      {notice.text}
    </p>
  );
}

function Label({ children }: { children: string }) {
  return <h3 className="label mb-1">{children}</h3>;
}

const SPEEDS: { id: MatchSpeed; label: string }[] = [
  { id: '3s', label: '3 s' },
  { id: 'instant', label: 'Instantáneo' },
];

function hhmm(d: Date): string {
  return d.toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
}

type Sub = 'gist' | 'reset' | null;

/**
 * Ajustes (subpantalla fija, sin scroll): guardar ahora, velocidad del partido, exportar/importar JSON,
 * respaldo en GitHub Gist (subpantalla propia) y nueva carrera con confirmación en dos pasos.
 */
export function SettingsScreen({ game, onClose, onImport, onReset }: { game: Game; onClose: () => void; onImport: (g: Game) => void; onReset: () => void }) {
  const club = userClub(game);
  const file = useRef<HTMLInputElement>(null);
  const [speed, setSpeed] = useMatchSpeed();
  const guide = useGuide(game);
  const [reseen, setReseen] = useState(false);
  const [sub, setSub] = useState<Sub>(null);
  const [notice, setNotice] = useState<Notice>(null);
  const linked = loadGistCredentials() !== null;

  const onFile = async (f: File | undefined) => {
    if (!f) return;
    try {
      const g = await importGame(f);
      setNotice(null);
      onImport(g);
    } catch (err) {
      setNotice({ tone: 'error', text: err instanceof Error ? err.message : 'No se pudo importar el archivo.' });
    } finally {
      if (file.current) file.current.value = '';
    }
  };

  if (sub === 'gist')
    return (
      <Screen title="Respaldo en Gist" backLabel="Ajustes" onBack={() => setSub(null)}>
        <p className="text-xs leading-snug text-mute">Gist privado de GitHub. El token y el ID se guardan solo en este dispositivo, nunca dentro de la partida.</p>
        <CloudBackup game={game} onReplace={onImport} alwaysOpen />
      </Screen>
    );

  if (sub === 'reset')
    return (
      <Screen
        title="Nueva carrera"
        backLabel="Ajustes"
        onBack={() => setSub(null)}
        footer={
          <div className="grid grid-cols-2 gap-2">
            <Btn onClick={() => setSub(null)}>Cancelar</Btn>
            <Btn tone="danger" onClick={onReset}>
              Sí, reiniciar
            </Btn>
          </div>
        }
      >
        <div className="animate-enter-up rounded-2xl border border-bad/40 bg-bad/10 p-4">
          <div className="flex items-center gap-3">
            <Crest crest={club.crest} size={44} />
            <p className="min-w-0 font-display text-2xl font-bold leading-tight text-bad">¿Abandonar a {club.name}?</p>
          </div>
          <p className="mt-2 text-sm leading-snug tabular-nums text-ink">
            Se borra el guardado automático (temporada {game.season}, semana {game.week}). Si querés conservarla, exportala antes.
          </p>
        </div>
      </Screen>
    );

  return (
    <Screen title="Ajustes" onBack={onClose}>
      <div className="stagger space-y-3">
        <div>
          <Label>Partida</Label>
          <div className="surface flex min-w-0 items-center gap-3 rounded-2xl p-3">
            <Crest crest={club.crest} size={40} />
            <div className="min-w-0 flex-1">
              <p className="truncate font-display text-lg font-bold leading-tight text-ink">
                {club.name} <span className="text-mute">· {TIERS[club.tier].code}</span>
              </p>
              <p className="truncate text-xs tabular-nums text-mute">
                Temporada {game.season} ({seasonYears(game.year)}) · Sem {game.week}/{CALENDAR.weeks}
              </p>
              <p className="truncate text-[11px] tabular-nums text-dim">Semilla {game.seed}</p>
            </div>
          </div>
          <div className="mt-2">
            <Btn
              full
              onClick={() =>
                setNotice(
                  saveGame(game)
                    ? { tone: 'ok', text: `Guardado a las ${hhmm(new Date())}: temporada ${game.season}, semana ${game.week}.` }
                    : { tone: 'error', text: 'No se pudo guardar: el almacenamiento está lleno o bloqueado. Exportá el JSON.' },
                )
              }
            >
              Guardar ahora
            </Btn>
          </div>
        </div>

        <div>
          <Label>Velocidad de partido</Label>
          <div role="radiogroup" aria-label="Velocidad de partido por defecto" className="grid grid-cols-2 gap-1 rounded-xl border border-line bg-bg/60 p-1">
            {SPEEDS.map((s) => {
              const active = speed === s.id;
              return (
                <button
                  key={s.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => setSpeed(s.id)}
                  className={`min-h-[44px] rounded-lg text-sm font-semibold tabular-nums ${active ? 'bg-accent/15 text-accent ring-1 ring-inset ring-accent/50' : 'text-mute active:bg-raised'}`}
                >
                  {s.label}
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <Label>Consejos</Label>
          <div role="radiogroup" aria-label="Consejos de cómo funciona cada sistema" className="grid grid-cols-2 gap-1 rounded-xl border border-line bg-bg/60 p-1">
            {[
              { on: true, label: 'Sí' },
              { on: false, label: 'No' },
            ].map((o) => {
              const active = guide.state.enabled === o.on;
              return (
                <button
                  key={o.label}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => guide.setEnabled(o.on)}
                  className={`min-h-[44px] rounded-lg text-sm font-semibold tabular-nums ${active ? 'bg-accent/15 text-accent ring-1 ring-inset ring-accent/50' : 'text-mute active:bg-raised'}`}
                >
                  {o.label}
                </button>
              );
            })}
          </div>
          <div className="mt-2">
            <Btn
              full
              onClick={() => {
                guide.reset();
                setReseen(true);
              }}
            >
              {reseen ? 'Listo: se verán de nuevo ✓' : 'Volver a ver los consejos'}
            </Btn>
          </div>
        </div>

        <div>
          <Label>Copia de seguridad</Label>
          <div className="grid grid-cols-2 gap-2">
            <Btn
              onClick={() => {
                exportGame(game, club.short);
                setNotice({ tone: 'ok', text: 'Partida exportada: revisá tus descargas.' });
              }}
            >
              Exportar JSON
            </Btn>
            <Btn onClick={() => file.current?.click()}>Importar JSON</Btn>
          </div>
          <input ref={file} type="file" accept="application/json,.json" className="hidden" onChange={(e) => void onFile(e.target.files?.[0])} />
          <div className="mt-2">
            <JumpRow title="Respaldo en GitHub Gist" sub={linked ? 'Vinculado en este dispositivo' : 'Privado · token solo en el dispositivo'} onClick={() => setSub('gist')} />
          </div>
          <NoticeLine notice={notice} />
        </div>

        <button
          type="button"
          onClick={() => setSub('reset')}
          className="min-h-[44px] w-full rounded-xl border border-bad/30 bg-bad/5 px-4 text-sm font-bold text-bad active:bg-bad/15"
        >
          Nueva carrera…
        </button>
      </div>
    </Screen>
  );
}
