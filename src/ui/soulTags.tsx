/** Etiquetas de la capa de alma (Fase 3): clásicos, hazañas e ídolos. Texto en mayúsculas, sin íconos. */
import { CLASSIC_LABEL, classicKind, type Game } from '../engine';

const TAG = 'inline-flex shrink-0 items-center rounded px-1.5 py-0.5 text-[10px] font-bold uppercase leading-none tracking-wider';

/** CLÁSICO HISTÓRICO (rojo) o RIVALIDAD (ámbar) si el rival lo es del club del usuario. */
export function ClassicTag({ game, rivalId }: { game: Game; rivalId: string | null | undefined }) {
  if (!rivalId) return null;
  const k = classicKind(game, game.userId, rivalId);
  if (!k) return null;
  const tone = k === 'historico' ? 'bg-[#EF4444]/15 text-[#EF4444]' : 'bg-[#F59E0B]/15 text-[#F59E0B]';
  return <span className={`${TAG} ${tone}`}>{CLASSIC_LABEL[k]}</span>;
}

export function IdolTag() {
  return <span className={`${TAG} bg-[#F59E0B]/15 text-[#F59E0B]`}>Ídolo</span>;
}

export function GiantKillingTag() {
  return <span className={`${TAG} bg-[#10B981]/15 text-[#10B981]`}>Hazaña de copa</span>;
}
