import { useId, useState, type ReactNode } from 'react';
import type { Game } from '../engine';
import { GIST_FILENAME, clearGistCredentials, downloadFromGist, loadGistCredentials, uploadToGist } from './storage';

/**
 * Respaldo opcional de la partida en un GitHub Gist privado.
 * El token y el Gist ID se guardan solo en este navegador (localStorage), nunca dentro de la partida.
 */
type Busy = 'subir' | 'bajar' | null;
type Status = { tone: 'ok' | 'error' | 'info'; text: string } | null;

const TONES: Record<NonNullable<Status>['tone'], string> = {
  ok: 'border-[#10B981]/40 bg-[#10B981]/10 text-[#10B981]',
  error: 'border-[#EF4444]/40 bg-[#EF4444]/10 text-[#EF4444]',
  info: 'border-[#38BDF8]/40 bg-[#38BDF8]/10 text-[#38BDF8]',
};

function describe(g: Game): string {
  const club = g.clubs[g.userId];
  const season = `temporada ${g.year}/${String((g.year + 1) % 100).padStart(2, '0')}`;
  return `${club?.name ?? 'Club'} · ${season} · semana ${g.week}`;
}

function shortId(id: string): string {
  return id.length > 10 ? `${id.slice(0, 8)}…` : id;
}

function ActionButton({
  children,
  onClick,
  tone = 'neutral',
  disabled,
}: {
  children: ReactNode;
  onClick: () => void;
  tone?: 'neutral' | 'primary' | 'danger';
  disabled?: boolean;
}) {
  const tones = {
    neutral: 'bg-[#2C2C2E] text-[#F5F5F7]',
    primary: 'bg-[#10B981] text-[#121212]',
    danger: 'bg-[#EF4444] text-white',
  };
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={`min-h-[44px] w-full rounded-lg px-3 py-1.5 text-sm font-semibold disabled:opacity-40 ${tones[tone]}`}
    >
      {children}
    </button>
  );
}

const INPUT =
  'mt-1 min-h-[44px] w-full min-w-0 rounded-lg border border-[#2C2C2E] bg-[#121212] px-3 text-base text-[#F5F5F7] tabular-nums placeholder:text-[#A1A1AA]/60 focus:border-[#38BDF8] focus:outline-none';

export function CloudBackup({ game, onReplace, alwaysOpen = false }: { game: Game; onReplace: (g: Game) => void; alwaysOpen?: boolean }) {
  const ids = useId();
  const bodyId = `${ids}-cuerpo`;
  const tokenId = `${ids}-token`;
  const gistFieldId = `${ids}-gist`;
  const [initial] = useState(() => loadGistCredentials());
  const [openState, setOpen] = useState(false);
  const open = alwaysOpen || openState;
  const [linked, setLinked] = useState(initial !== null);
  const [token, setToken] = useState(initial?.token ?? '');
  const [gistId, setGistId] = useState(initial?.gistId ?? '');
  const [busy, setBusy] = useState<Busy>(null);
  const [status, setStatus] = useState<Status>(null);
  const [pending, setPending] = useState<Game | null>(null);

  const upload = async () => {
    setBusy('subir');
    setStatus(null);
    setPending(null);
    const res = await uploadToGist(game, { token, gistId });
    setBusy(null);
    if (!res.ok) {
      setStatus({ tone: 'error', text: res.error });
      return;
    }
    setGistId(res.gistId);
    setLinked(true);
    setStatus({
      tone: 'ok',
      text: res.created
        ? `Gist privado creado (ID ${res.gistId}). Anotá el ID para recuperar la partida desde otro dispositivo.`
        : `Partida subida al gist ${shortId(res.gistId)} (${describe(game)}).`,
    });
  };

  const download = async () => {
    setBusy('bajar');
    setStatus(null);
    setPending(null);
    const res = await downloadFromGist({ token, gistId });
    setBusy(null);
    if (!res.ok) {
      setStatus({ tone: 'error', text: res.error });
      return;
    }
    setLinked(true);
    setPending(res.game);
  };

  const confirmReplace = () => {
    if (!pending) return;
    onReplace(pending);
    setPending(null);
    setStatus({ tone: 'ok', text: `Partida reemplazada por la del gist (${describe(pending)}).` });
  };

  const forget = () => {
    clearGistCredentials();
    setToken('');
    setGistId('');
    setLinked(false);
    setPending(null);
    setStatus({ tone: 'info', text: 'Credenciales borradas de este navegador. El gist sigue en tu cuenta de GitHub.' });
  };

  const locked = busy !== null;

  return (
    <div className={alwaysOpen ? 'min-w-0 pt-1' : 'mt-3 rounded-lg border border-[#2C2C2E] bg-[#121212]/60'} aria-busy={locked}>
      {!alwaysOpen && (
      <button
        type="button"
        aria-expanded={open}
        aria-controls={bodyId}
        onClick={() => setOpen((v) => !v)}
        className="flex min-h-[44px] w-full items-center gap-2 px-3 py-2 text-left"
      >
        <span className="min-w-0 flex-1 text-sm font-semibold text-[#F5F5F7]">Respaldo GitHub Gist privado</span>
        {linked && <span className="shrink-0 rounded bg-[#10B981]/15 px-1.5 py-0.5 text-[11px] font-semibold text-[#10B981]">Vinculado</span>}
        <span aria-hidden className="shrink-0 text-[#A1A1AA]">
          {open ? '▾' : '▸'}
        </span>
      </button>
      )}

      {open && (
        <div id={bodyId} className={alwaysOpen ? 'space-y-2.5' : 'space-y-3 px-3 pb-3'}>
          <div>
            <label htmlFor={tokenId} className="block text-sm font-semibold text-[#F5F5F7]">
              Token
            </label>
            <input
              id={tokenId}
              type="password"
              autoComplete="off"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              value={token}
              disabled={locked}
              onChange={(e) => setToken(e.target.value)}
              className={INPUT}
            />
            <p className="mt-1 text-xs text-[#A1A1AA]">
              Personal Access Token con permiso <code className="text-[#F5F5F7]">gist</code> (clásico) o con el permiso de cuenta Gists en lectura y escritura
              (fine-grained). Se guarda solo en este dispositivo, nunca dentro de la partida ni del JSON exportado.
            </p>
          </div>

          <div>
            <label htmlFor={gistFieldId} className="block text-sm font-semibold text-[#F5F5F7]">
              Gist ID <span className="font-normal text-[#A1A1AA]">(opcional)</span>
            </label>
            <input
              id={gistFieldId}
              type="text"
              autoComplete="off"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              placeholder="Vacío: se crea uno nuevo al subir"
              value={gistId}
              disabled={locked}
              onChange={(e) => setGistId(e.target.value)}
              className={INPUT}
            />
            <p className="mt-1 text-xs text-[#A1A1AA]">Para recuperar la partida en otro dispositivo, pegá el ID (o la dirección) del gist.</p>
          </div>

          {pending ? (
            <div className="space-y-2 rounded-lg border border-[#F59E0B]/50 bg-[#F59E0B]/10 p-2 text-sm tabular-nums">
              <p className="font-semibold text-[#F59E0B]">¿Reemplazar la partida actual por la del gist?</p>
              <p className="text-[#F5F5F7]">
                <span className="text-[#A1A1AA]">Actual: </span>
                {describe(game)}
              </p>
              <p className="text-[#F5F5F7]">
                <span className="text-[#A1A1AA]">Del gist: </span>
                {describe(pending)}
              </p>
              <p className="text-xs text-[#A1A1AA]">La partida actual se pierde si no la exportaste o subiste antes.</p>
              <ActionButton tone="danger" onClick={confirmReplace}>
                Confirmar: reemplazar partida
              </ActionButton>
              <ActionButton onClick={() => setPending(null)}>Cancelar</ActionButton>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2">
              <ActionButton tone="primary" disabled={locked} onClick={() => void upload()}>
                {busy === 'subir' ? 'Subiendo…' : 'Subir a Gist'}
              </ActionButton>
              <ActionButton disabled={locked} onClick={() => void download()}>
                {busy === 'bajar' ? 'Bajando…' : 'Bajar de Gist'}
              </ActionButton>
            </div>
          )}

          <ActionButton disabled={locked} onClick={forget}>
            Borrar credenciales
          </ActionButton>

          {status && (
            <p role={status.tone === 'error' ? 'alert' : 'status'} className={`rounded-lg border px-2 py-1.5 text-sm tabular-nums ${TONES[status.tone]}`}>
              {status.text}
            </p>
          )}
          <p className="text-xs text-[#A1A1AA]">
            La subida reemplaza el archivo {GIST_FILENAME} del gist; GitHub guarda las versiones anteriores en el historial del gist.
          </p>
        </div>
      )}
    </div>
  );
}
