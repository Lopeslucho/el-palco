import { fmtMoney, type Club } from '../../engine';
import { Card } from '../kit';

function RecordRow({ label, rec }: { label: string; rec: { player: string; amount: number; season: number } | null }) {
  return (
    <div className="flex min-h-[44px] min-w-0 items-center justify-between gap-3 border-b border-[#2C2C2E]/60 py-1 last:border-b-0">
      <div className="min-w-0">
        <div className="text-[10px] font-semibold uppercase tracking-wider text-[#A1A1AA]">{label}</div>
        <div className="truncate text-sm font-semibold text-[#F5F5F7]">{rec ? rec.player : 'Sin registro todavía'}</div>
      </div>
      {rec && (
        <div className="shrink-0 text-right">
          <div className="font-display text-lg font-bold tabular-nums text-[#F5F5F7]">{fmtMoney(rec.amount)}</div>
          <div className="text-[11px] tabular-nums text-[#A1A1AA]">temporada {rec.season}</div>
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
