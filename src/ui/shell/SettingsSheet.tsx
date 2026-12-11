import { useEffect, useRef, useState } from 'react';
import { TIERS, userClub, type Game } from '../../engine';
import { Btn, Sheet } from '../kit';
import { CloudBackup } from '../CloudBackup';
import { exportGame, importGame } from '../storage';
import { seasonYears } from './format';

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3 py-1 text-sm">
      <dt className="shrink-0 text-neutral-400">{label}</dt>
      <dd className="min-w-0 truncate text-right font-semibold tabular-nums">{value}</dd>
    </div>
  );
}

function SectionTitle({ children }: { children: string }) {
  return <h3 className="mb-1 mt-4 font-display text-sm font-semibold uppercase tracking-wider text-neutral-400 first:mt-0">{children}</h3>;
}

/** Ajustes: datos de la partida, exportar/importar JSON, respaldo en Gist y nueva partida con doble confirmación. */
export function SettingsSheet({ game, open, onClose, onImport, onReset }: { game: Game; open: boolean; onClose: () => void; onImport: (g: Game) => void; onReset: () => void }) {
  const club = userClub(game);
  const file = useRef<HTMLInputElement>(null);
  const [confirming, setConfirming] = useState(false);
  const [msg, setMsg] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);

  // Al cerrar la hoja se olvida la confirmación pendiente y el último aviso.
  useEffect(() => {
    if (!open) {
      setConfirming(false);
      setMsg(null);
    }
  }, [open]);

  const onFile = async (f: File | undefined) => {
    if (!f) return;
    try {
      const g = await importGame(f);
      setMsg(null);
      onImport(g);
    } catch (err) {
      setMsg({ tone: 'error', text: err instanceof Error ? err.message : 'No se pudo importar el archivo.' });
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
        <Row label="Semana" value={`${game.week} de 52`} />
        <Row label="Semilla" value={String(game.seed)} />
      </dl>
      <p className="mt-1 text-xs text-neutral-500">La partida se guarda sola en este navegador después de cada acción.</p>

      <SectionTitle>Copia de seguridad</SectionTitle>
      <div className="grid grid-cols-2 gap-2">
        <Btn
          onClick={() => {
            exportGame(game, club.short);
            setMsg({ tone: 'ok', text: 'Partida exportada: revisá tus descargas.' });
          }}
        >
          Exportar JSON
        </Btn>
        <Btn onClick={() => file.current?.click()}>Importar JSON</Btn>
      </div>
      <input ref={file} type="file" accept="application/json,.json" className="hidden" onChange={(e) => void onFile(e.target.files?.[0])} />
      <p className="mt-1 text-xs text-neutral-500">Importar reemplaza la partida actual por la del archivo.</p>
      {msg && (
        <p
          role={msg.tone === 'error' ? 'alert' : 'status'}
          className={`mt-2 rounded-lg border px-2 py-1.5 text-sm ${msg.tone === 'error' ? 'border-red-500/40 bg-red-500/10 text-red-300' : 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'}`}
        >
          {msg.text}
        </p>
      )}

      <CloudBackup game={game} onReplace={onImport} />

      <SectionTitle>Nueva partida</SectionTitle>
      {confirming ? (
        <div className="space-y-2 rounded-lg border border-red-500/50 bg-red-500/10 p-3">
          <p className="text-sm font-semibold text-red-300">¿Abandonar a {club.name}?</p>
          <p className="text-sm text-neutral-200">
            Se borra el guardado automático de la temporada {game.season}, semana {game.week}. Si querés conservarla, exportala antes.
          </p>
          <div className="grid grid-cols-2 gap-2">
            <Btn onClick={() => setConfirming(false)}>Cancelar</Btn>
            <Btn tone="danger" onClick={onReset}>
              Sí, borrar
            </Btn>
          </div>
        </div>
      ) : (
        <Btn tone="ghost" full onClick={() => setConfirming(true)}>
          <span className="text-red-300">Nueva partida…</span>
        </Btn>
      )}
    </Sheet>
  );
}
