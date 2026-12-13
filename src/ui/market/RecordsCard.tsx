import { fmtMoney, type Club } from '../../engine';
import { Card } from '../kit';

function RecordRow({ label, rec }: { label: string; rec: { player: string; amount: number; season: number } | null }) {
  return (
    <div className="flex min-h-[48px] min-w-0 items-center justify-between gap-3 border-b border-line/50 py-1.5 last:border-b-0">
      <div className="min-w-0">
        <div className="label">{label}</div>
        <div className={`truncate text-sm ${rec ? 'font-semibold text-ink' : 'text-dim'}`}>{rec ? rec.player : 'Sin registro todavía'}</div>
      </div>
      {rec && (
        <div className="shrink-0 text-right">
          <div className="font-display text-xl font-bold leading-tight tabular-nums text-ink">{fmtMoney(rec.amount)}</div>
          <div className="text-[11px] tabular-nums text-mute">temporada {rec.season}</div>
        </div>
      )}
    </div>
  );
}

/** Récords de mercado del club. */
export function RecordsCard({ club }: { club: Club }) {
  return (
    <Card title="Récords del club">
      <RecordRow label="Fichaje récord" rec={club.records.recordSigning} />
      <RecordRow label="Venta récord" rec={club.records.recordSale} />
    </Card>
  );
}
