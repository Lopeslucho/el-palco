import { useEffect, useRef, useState } from 'react';
import { CALENDAR, TIERS, userClub, type Game } from '../../engine';
import { Btn, Sheet, useMatchSpeed, type MatchSpeed } from '../kit';
import { CloudBackup } from '../CloudBackup';
import { exportGame, importGame, saveGame } from '../storage';
import { seasonYears } from './format';

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3 py-1 text-sm">
      <dt className="shrink-0 text-[#A1A1AA]">{label}</dt>
      <dd className="min-w-0 truncate text-right font-semibold tabular-nums text-[#F5F5F7]">{value}</dd>
    </div>
  );
}

function SectionTitle({ children }: { children: string }) {
  return <h3 className="mb-1 mt-4 font-display text-sm font-semibold uppercase tracking-wider text-[#A1A1AA] first:mt-0">{children}</h3>;
}

type Notice = { tone: 'ok' | 'error'; text: string } | null;

function NoticeLine({ notice }: { notice: Notice }) {
  if (!notice) return null;
  return (
    <p
      role={notice.tone === 'error' ? 'alert' : 'status'}
      className={`mt-2 rounded-lg border px-2 py-1.5 text-sm tabular-nums ${
        notice.tone === 'error' ? 'border-[#EF4444]/40 bg-[#EF4444]/10 text-[#EF4444]' : 'border-[#10B981]/40 bg-[#10B981]/10 text-[#10B981]'
      }`}
    >
      {notice.text}
    </p>
  );
}

const SPEEDS: { id: MatchSpeed; label: string }[] = [
  { id: '3s', label: '3 s' },
  { id: 'instant', label: 'Instantáneo' },
];

function hhmm(d: Date): string {
  return d.toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
}

/**
 * Ajustes: datos de la partida, guardar ahora, velocidad del partido, exportar/importar JSON,
 * respaldo en GitHub Gist y nueva carrera con confirmación en dos pasos.
 */
export function SettingsSheet({ game, open, onClose, onImport, onReset }: { game: Game; open: boolean; onClose: () => void; onImport: (g: Game) => void; onReset: () => void }) {
  const club = userClub(game);
  const file = useRef<HTMLInputElement>(null);
  const [speed, setSpeed] = useMatchSpeed();
  const [confirming, setConfirming] = useState(false);
  const [saveMsg, setSaveMsg] = useState<Notice>(null);
  const [fileMsg, setFileMsg] = useState<Notice>(null);

  // Al cerrar la hoja se olvidan la confirmación pendiente y los avisos.
  useEffect(() => {
    if (!open) {
      setConfirming(false);
      setSaveMsg(null);
      setFileMsg(null);
    }
  }, [open]);

  const onFile = async (f: File | undefined) => {
    if (!f) return;
    try {
      const g = await importGame(f);
      setFileMsg(null);
      onImport(g);
    } catch (err) {
      setFileMsg({ tone: 'error', text: err instanceof Error ? err.message : 'No se pudo importar el archivo.' });
    } finally {
      if (file.current) file.current.value = '';
    }
  };

  return (
    <Sheet open={open} onClose={onClose} title="Ajustes">
      <SectionTitle>Partida</SectionTitle>
      <dl className="rounded-lg border border-[#2C2C2E] bg-[#121212]/60 px-3 py-1.5">
        <Row label="Club" value={club.name} />
        <Row label="División" value={`${TIERS[club.tier].code} · ${TIERS[club.tier].name}`} />
        <Row label="Temporada" value={`${game.season} (${seasonYears(game.year)})`} />
        <Row label="Semana" value={`${game.week} de ${CALENDAR.weeks}`} />
        <Row label="Semilla" value={String(game.seed)} />
      </dl>
      <div className="mt-2">
        <Btn
          full
          onClick={() =>
            setSaveMsg(
              saveGame(game)
                ? { tone: 'ok', text: `Guardado a las ${hhmm(new Date())}: temporada ${game.season}, semana ${game.week}.` }
                : { tone: 'error', text: 'No se pudo guardar: el almacenamiento del navegador está lleno o bloqueado. Exportá el JSON.' },
            )
          }
        >
          Guardar ahora
        </Btn>
        <NoticeLine notice={saveMsg} />
        <p className="mt-1 text-xs text-[#A1A1AA]">La partida también se guarda sola en este dispositivo después de cada acción.</p>
      </div>

      <SectionTitle>Velocidad de partido por defecto</SectionTitle>
      <div role="radiogroup" aria-label="Velocidad de partido por defecto" className="grid grid-cols-2 gap-1 rounded-lg border border-[#2C2C2E] bg-[#121212]/60 p-1">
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
      <p className="mt-1 text-xs text-[#A1A1AA]">
        {speed === '3s' ? 'Cada partido en vivo dura unos 3 segundos.' : 'Se muestra el resultado final al instante.'}
      </p>

      <SectionTitle>Copia de seguridad</SectionTitle>
      <div className="grid grid-cols-2 gap-2">
        <Btn
          onClick={() => {
            exportGame(game, club.short);
            setFileMsg({ tone: 'ok', text: 'Partida exportada: revisá tus descargas.' });
          }}
        >
          Exportar JSON
        </Btn>
        <Btn onClick={() => file.current?.click()}>Importar JSON</Btn>
      </div>
      <input ref={file} type="file" accept="application/json,.json" className="hidden" onChange={(e) => void onFile(e.target.files?.[0])} />
      <p className="mt-1 text-xs text-[#A1A1AA]">Importar reemplaza la partida actual. Los guardados de versiones anteriores se actualizan solos.</p>
      <NoticeLine notice={fileMsg} />
      <CloudBackup game={game} onReplace={onImport} />

      <SectionTitle>Reiniciar partida</SectionTitle>
      {confirming ? (
        <div className="space-y-2 rounded-lg border border-[#EF4444]/50 bg-[#EF4444]/10 p-3">
          <p className="text-sm font-semibold text-[#EF4444]">¿Abandonar a {club.name}?</p>
          <p className="text-sm text-[#F5F5F7] tabular-nums">
            Se borra el guardado automático (temporada {game.season}, semana {game.week}). Si querés conservarla, exportala antes.
          </p>
          <div className="grid grid-cols-2 gap-2">
            <Btn onClick={() => setConfirming(false)}>Cancelar</Btn>
            <Btn tone="danger" onClick={onReset}>
              Sí, reiniciar
            </Btn>
          </div>
        </div>
      ) : (
        <Btn tone="ghost" full onClick={() => setConfirming(true)}>
          <span className="text-[#EF4444]">Reiniciar partida (Nueva Carrera)…</span>
        </Btn>
      )}
    </Sheet>
  );
}
