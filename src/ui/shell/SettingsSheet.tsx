import type { Game } from '../../engine';
import { Sheet } from '../kit';
import { CloudBackup } from '../CloudBackup';

/** STUB (agente Shell): ajustes (exportar/importar JSON, respaldo en Gist, nueva partida). */
export function SettingsSheet({ game, open, onClose, onImport, onReset }: { game: Game; open: boolean; onClose: () => void; onImport: (g: Game) => void; onReset: () => void }) {
  return (
    <Sheet open={open} onClose={onClose} title="Ajustes">
      <CloudBackup game={game} onReplace={onImport} />
      <button type="button" className="mt-3 min-h-[44px]" onClick={onReset}>
        Nueva partida
      </button>
    </Sheet>
  );
}
