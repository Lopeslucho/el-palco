import { useRef, useState } from 'react';
import { CALENDAR, TIERS, userClub, type Game } from '../../engine';
import { Btn, JumpRow, Screen, useMatchSpeed, type MatchSpeed } from '../kit';
import { CloudBackup } from '../CloudBackup';
import { exportGame, importGame, loadGistCredentials, saveGame } from '../storage';
import { seasonYears } from './format';

type Notice = { tone: 'ok' | 'error'; text: string } | null;

function NoticeLine({ notice }: { notice: Notice }) {
  if (!notice) return null;
  return (
    <p
      role={notice.tone === 'error' ? 'alert' : 'status'}
      className={`mt-2 line-clamp-2 rounded-lg border px-2 py-1.5 text-xs tabular-nums ${
        notice.tone === 'error' ? 'border-[#EF4444]/40 bg-[#EF4444]/10 text-[#EF4444]' : 'border-[#10B981]/40 bg-[#10B981]/10 text-[#10B981]'
      }`}
    >
      {notice.text}
    </p>
  );
}

function Label({ children }: { children: string }) {
  return <h3 className="mb-1 font-display text-xs font-semibold uppercase tracking-wider text-[#A1A1AA]">{children}</h3>;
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
        <p className="text-xs text-[#A1A1AA]">Gist privado de GitHub. El token y el ID se guardan solo en este dispositivo, nunca dentro de la partida.</p>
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
        <div className="rounded-xl border border-[#EF4444]/50 bg-[#EF4444]/10 p-3">
          <p className="font-display text-xl font-bold text-[#EF4444]">¿Abandonar a {club.name}?</p>
          <p className="mt-1 text-sm tabular-nums text-[#F5F5F7]">
            Se borra el guardado automático (temporada {game.season}, semana {game.week}). Si querés conservarla, exportala antes.
          </p>
        </div>
      </Screen>
    );

  return (
    <Screen title="Ajustes" onBack={onClose}>
      <div className="space-y-4">
        <div>
          <Label>Partida</Label>
          <p className="truncate text-sm tabular-nums text-[#F5F5F7]">
            {club.name} · {TIERS[club.tier].code}
          </p>
          <p className="truncate text-xs tabular-nums text-[#A1A1AA]">
            Temporada {game.season} ({seasonYears(game.year)}) · Sem {game.week}/{CALENDAR.weeks} · semilla {game.seed}
          </p>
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
          <div role="radiogroup" aria-label="Velocidad de partido por defecto" className="grid grid-cols-2 gap-1 rounded-lg border border-[#2C2C2E] bg-[#1C1C1E] p-1">
            {SPEEDS.map((s) => {
              const active = speed === s.id;
              return (
                <button
                  key={s.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => setSpeed(s.id)}
                  className={`min-h-[44px] rounded-md text-sm font-semibold tabular-nums ${active ? 'bg-[#10B981] text-[#121212]' : 'text-[#A1A1AA]'}`}
                >
                  {s.label}
                </button>
              );
            })}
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

        <Btn tone="ghost" full onClick={() => setSub('reset')}>
          <span className="text-[#EF4444]">Nueva carrera…</span>
        </Btn>
      </div>
    </Screen>
  );
}
