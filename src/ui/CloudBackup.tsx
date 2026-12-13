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
  ok: 'border-ok/40 bg-ok/10 text-ok',
  error: 'border-bad/40 bg-bad/10 text-bad',
  info: 'border-info/40 bg-info/10 text-info',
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
    neutral: 'border border-line bg-raised text-ink active:bg-line',
    primary: 'bg-accent font-bold text-on-accent shadow-lg shadow-accent/20 active:brightness-95',
    danger: 'bg-bad font-bold text-bg',
  };
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={`min-h-[44px] w-full rounded-xl px-3 py-1.5 text-sm font-semibold disabled:opacity-40 disabled:shadow-none ${tones[tone]}`}
    >
      {children}
    </button>
  );
}

const INPUT =
  'mt-1 min-h-[44px] w-full min-w-0 rounded-xl border border-line bg-bg/70 px-3 text-base text-ink tabular-nums transition-colors placeholder:text-dim focus:border-accent/70 focus:bg-bg focus:outline-none';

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
    <div className={alwaysOpen ? 'min-w-0 pt-1' : 'mt-3 rounded-xl border border-line bg-bg/60'} aria-busy={locked}>
      {!alwaysOpen && (
      <button
        type="button"
        aria-expanded={open}
        aria-controls={bodyId}
        onClick={() => setOpen((v) => !v)}
        className="flex min-h-[44px] w-full items-center gap-2 px-3 py-2 text-left"
      >
        <span className="min-w-0 flex-1 text-sm font-semibold text-ink">Respaldo GitHub Gist privado</span>
        {linked && <span className="shrink-0 rounded bg-ok/15 px-1.5 py-0.5 text-[11px] font-semibold text-ok">Vinculado</span>}
        <span aria-hidden className="shrink-0 text-mute">
          {open ? '▾' : '▸'}
        </span>
      </button>
      )}

      {open && (
        <div id={bodyId} className={alwaysOpen ? 'space-y-2.5' : 'space-y-3 px-3 pb-3'}>
          <div>
            <label htmlFor={tokenId} className="block text-sm font-semibold text-ink">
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
            <p className="mt-1 text-xs text-mute">
              Personal Access Token con permiso <code className="text-ink">gist</code> (clásico) o con el permiso de cuenta Gists en lectura y escritura
              (fine-grained). Se guarda solo en este dispositivo, nunca dentro de la partida ni del JSON exportado.
            </p>
          </div>

          <div>
            <label htmlFor={gistFieldId} className="block text-sm font-semibold text-ink">
              Gist ID <span className="font-normal text-mute">(opcional)</span>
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
            <p className="mt-1 text-xs text-mute">Para recuperar la partida en otro dispositivo, pegá el ID (o la dirección) del gist.</p>
          </div>

          {pending ? (
            <div className="animate-enter-up space-y-2 rounded-xl border border-warn/40 bg-warn/10 p-2.5 text-sm tabular-nums">
              <p className="font-semibold text-warn">¿Reemplazar la partida actual por la del gist?</p>
              <p className="text-ink">
                <span className="text-mute">Actual: </span>
                {describe(game)}
              </p>
              <p className="text-ink">
                <span className="text-mute">Del gist: </span>
                {describe(pending)}
              </p>
              <p className="text-xs text-mute">La partida actual se pierde si no la exportaste o subiste antes.</p>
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
            <p role={status.tone === 'error' ? 'alert' : 'status'} className={`animate-enter-up rounded-xl border px-2.5 py-2 text-sm tabular-nums ${TONES[status.tone]}`}>
              {status.text}
            </p>
          )}
          <p className="text-xs text-mute">
            La subida reemplaza el archivo {GIST_FILENAME} del gist; GitHub guarda las versiones anteriores en el historial del gist.
          </p>
        </div>
      )}
    </div>
  );
}
