import type { Game, WeekReport } from '../../engine';

/** STUB (agente Partido): partido en vivo de ~3 s con eventos y tabla en vivo. */
export function MatchTicker({ report, onClose }: { game: Game; report: WeekReport; onClose: () => void }) {
  if (report.matches.length === 0) return null;
  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/70" onClick={onClose} role="presentation">
      <div className="rounded-xl bg-[#1C1C1E] p-4">Semana {report.week}</div>
    </div>
  );
}
