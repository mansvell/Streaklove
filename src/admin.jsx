import React, { useEffect, useRef, useState } from 'react';
import {
  Flag,
  ShieldCheck,
  LockKeyhole,
  RefreshCw,
  Trash2,
  ArrowRight,
  Users,
  Image,
  MessagesSquare,
  Heart,
  History,
  Check,
  LoaderCircle,
  Search,
  ChevronLeft,
  ChevronRight,
  Video,
  MessageCircle,
} from 'lucide-react';
import { useUs, Sheet, Action } from './ui';
import { credentials } from './crypto';
import { req } from './util';

const reasons = {
  private: 'Atteinte à la vie privée',
  abuse: 'Harcèlement ou contenu offensant',
  spam: 'Spam',
  other: 'Autre problème',
};
const names = { chat: 'Message', signal: 'Mot doux', wish: 'Envie', reply: 'Réponse', media: 'Média' };
const title = (r) => (r.kind === 'media' ? (r.video ? 'Vidéo' : 'Photo') : names[r.kind]);
const stamp = (t) =>
  new Date(t).toLocaleString('fr-FR', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
const ref = (r) => r.id.slice(0, 8);
export function Rename() {
  const { me, call, open, toast } = useUs();
  const [value, set] = useState(me.name);
  const back = () => open('settings');
  return (
    <Sheet title="Modifier mon nom" close={back}>
      <div className="stack">
        <label>
          Prénom ou surnom
          <input
            value={value}
            onChange={(e) => set(e.target.value)}
            maxLength={24}
            autoComplete="nickname"
          />
        </label>
        <p>
          Votre partenaire verra ce nom. Votre identifiant de connexion reste{' '}
          <strong>@{me.handle}</strong>.
        </p>
        <Action
          disabled={!value.trim() || value.trim() === me.name}
          run={async () => {
            await call('rename', { name: value });
            back();
            toast('Nom mis à jour.');
          }}
        >
          Enregistrer
        </Action>
      </div>
    </Sheet>
  );
}
export function ReportButton({ kind, id, rev, long }) {
  const { open } = useUs();
  return (
    <button
      type="button"
      className={'report-item' + (long ? ' full' : '')}
      aria-label="Signaler ce contenu"
      title="Signaler ce contenu"
      onClick={() => open('report', { kind, id, rev })}
    >
      <Flag />
      {long && 'Signaler ce contenu'}
    </button>
  );
}
export function Report({ kind, id, rev }) {
  const { call, close, toast } = useUs();
  const [reason, choose] = useState('');
  return (
    <Sheet title="Signaler ce contenu" close={close}>
      <div className="stack">
        <p>
          L’administration recevra le motif, la référence de l’envoi, son type, sa date et le compte de
          l’auteur. Le contenu reste chiffré.
        </p>
        <label>
          Motif du signalement
          <select value={reason} onChange={(e) => choose(e.target.value)}>
            <option value="" disabled>
              Choisir un motif
            </option>
            {Object.entries(reasons).map(([v, n]) => (
              <option key={v} value={v}>
                {n}
              </option>
            ))}
          </select>
        </label>
        <Action
          disabled={!reason}
          run={async () => {
            await call('report', { kind, id, rev, reason });
            close();
            toast('Signalement transmis.');
          }}
        >
          Envoyer le signalement
        </Action>
      </div>
    </Sheet>
  );
}

export function Admin() {
  const { me, open, go } = useUs();
  if (!me || (!me.isAdmin && !me.canActivate))
    return (
      <section className="admin-gate stack">
        <span className="admin-symbol">
          <ShieldCheck />
        </span>
        <h1>Administration</h1>
        {!me ? (
          <>
            <p>Connectez-vous avec votre compte StreakLove pour continuer.</p>
            <button className="primary" onClick={() => open('login')}>
              Se connecter <ArrowRight />
            </button>
            <button className="textBtn" onClick={() => open('create')}>
              Créer mon compte
            </button>
          </>
        ) : (
          <>
            <p>Ce compte n’a pas accès à l’administration.</p>
            <button className="secondary" onClick={() => go('home')}>
              Retour à l’accueil
            </button>
          </>
        )}
      </section>
    );
  return <Session key={me.id} me={me} />;
}
function Session({ me }) {
  const { call, offset, close } = useUs();
  const [session, set] = useState(null),
    [busy, wait] = useState(false),
    [error, fail] = useState('');
  const activate = me.canActivate && !me.isAdmin;
  useEffect(() => {
    if (!session) return;
    function lock() {
      close();
      set(null);
    }
    function hide() {
      if (document.hidden) lock();
    }
    const timer = setTimeout(lock, Math.max(0, session.until - Date.now() - offset));
    document.addEventListener('visibilitychange', hide);
    window.addEventListener('pagehide', lock);
    if (document.hidden) lock();
    return () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', hide);
      window.removeEventListener('pagehide', lock);
      req('adminLock', { grant: session.grant }).catch(() => {});
    };
  }, [session]);
  async function unlock(e) {
    e.preventDefault();
    if (busy) return;
    const f = new FormData(e.currentTarget);
    e.currentTarget.reset();
    wait(true);
    fail('');
    try {
      const { body } = await credentials(me.handle, f.get('password'), false);
      const r = await call('adminStart', { proof: body.proof, code: f.get('code')?.trim() });
      set(r);
    } catch (err) {
      fail(err.message);
    } finally {
      wait(false);
    }
  }
  if (session) return <Board grant={session.grant} lock={() => set(null)} />;
  return (
    <form className="admin-gate stack" onSubmit={unlock}>
      <span className="admin-symbol">
        <ShieldCheck />
      </span>
      <h1>Administration</h1>
      <p>
        {activate ? (
          <>
            Vous allez attribuer l’administration à <strong>@{me.handle}</strong>. Vérifiez ce compte
            avant d’utiliser votre code unique.
          </>
        ) : (
          <>
            Confirmez votre mot de passe pour accéder à la modération avec <strong>@{me.handle}</strong>
            .
          </>
        )}
      </p>
      <input type="hidden" name="username" value={me.handle} autoComplete="username" />
      {activate && (
        <label>
          Code d’activation
          <input
            name="code"
            type="password"
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            required
            placeholder="Code privé à usage unique"
          />
        </label>
      )}
      <label>
        Mot de passe StreakLove
        <input
          name="password"
          type="password"
          autoComplete="current-password"
          maxLength="150"
          required
        />
      </label>
      {error && (
        <p role="alert" className="err">
          {error}
        </p>
      )}
      <button className="primary" disabled={busy}>
        {busy ? (
          <LoaderCircle className="spin" />
        ) : activate ? (
          'Activer l’administration'
        ) : (
          'Déverrouiller'
        )}
      </button>
      <small>Verrouillage automatique après 15 minutes ou dès que vous quittez cet écran.</small>
    </form>
  );
}

function Preview({ row }) {
  const { pair, open } = useUs();
  if (!pair || pair.id !== row.pair) return null;
  if (row.kind === 'media')
    return pair.items.some((g) => g.id === row.id && (g.rev || '') === row.rev) ? (
      <button className="textBtn" onClick={() => open('view', { id: row.id })}>
        Voir dans mon espace
      </button>
    ) : null;
  if (row.kind === 'chat')
    return (
      <button className="textBtn" onClick={() => (location.hash = 'chat')}>
        Voir mon chat
      </button>
    );
  const w = pair.wishes.find((w) => w.id === row.id);
  const text =
    row.kind === 'signal'
      ? pair.events.find((e) => e.id === row.id)?.value
      : row.kind === 'wish'
        ? w?.text
        : w?.reply?.rev === row.rev
          ? [w.reply.vote === 'yes' ? 'Pour' : w.reply.vote === 'no' ? 'Contre' : '', w.reply.text]
              .filter(Boolean)
              .join(' · ')
          : '';
  return text ? <p className="mod-preview">{text}</p> : null;
}
const sections = [
  ['all', 'Envois'],
  ['reports', 'Signalements'],
  ['users', 'Comptes'],
  ['log', 'Journal'],
];
const filters = {
  all: 'Tous les types',
  messages: 'Tous les messages',
  signal: 'Mots doux',
  chat: 'Chat',
  wish: 'Anciennes envies',
  reply: 'Réponses',
  media: 'Tous les médias',
  photo: 'Photos',
  video: 'Vidéos',
};
const stats = [
  ['users', 'Comptes', Users],
  ['pairs', 'Couples', Heart],
  ['messages', 'Messages', MessagesSquare],
  ['files', 'Médias', Image],
];
function Board({ grant, lock }) {
  const { toast, call } = useUs();
  const [data, show] = useState(null),
    [error, fail] = useState(''),
    [loading, wait] = useState(false),
    [section, tab] = useState('all'),
    [kind, filter] = useState('all'),
    [q, query] = useState(''),
    [day, date] = useState(''),
    [start, page] = useState(0),
    [version, refresh] = useState(0),
    [confirm, ask] = useState(null);
  const top = useRef();
  const list = section === 'all' || section === 'reports';
  function reset(next = section) {
    tab(next);
    query('');
    filter('all');
    date('');
    page(0);
  }
  function reload() {
    refresh((i) => i + 1);
  }
  useEffect(() => {
    const abort = new AbortController();
    wait(true);
    fail('');
    const t = setTimeout(
      async () => {
        const d = day && list ? new Date(day + 'T00:00:00') : null;
        try {
          const r = await req(
            'adminList',
            {
              grant,
              filter: section === 'reports' ? 'reports' : kind,
              query: q,
              start,
              date: d?.valueOf(),
              end: d?.setDate(d.getDate() + 1),
            },
            abort.signal,
          );
          if (abort.signal.aborted) return;
          if (start && start >= r.count) {
            page(0);
            return;
          }
          show(r);
        } catch (e) {
          if (!abort.signal.aborted) {
            if ([401, 403].includes(e.status)) lock();
            else fail(e.message);
          }
        } finally {
          if (!abort.signal.aborted) wait(false);
        }
      },
      q ? 240 : 0,
    );
    return () => {
      clearTimeout(t);
      abort.abort();
    };
  }, [section, kind, q, day, start, version]);
  async function perform(op, row = {}) {
    try {
      const result = await call(op, {
        grant,
        pair: row.pair,
        id: row.id,
        kind: row.kind,
        by: row.by,
        rev: row.rev,
        reportAt: row.report?.at,
      });
      if (!result.warning)
        toast(
          op === 'adminDismiss'
            ? 'Signalement classé.'
            : op === 'adminRetry'
              ? 'Nettoyage relancé.'
              : 'Contenu supprimé.',
        );
    } catch (e) {
      if ([401, 403].includes(e.status)) lock();
      throw e;
    } finally {
      ask(null);
      reload();
    }
  }
  const by = (id) => data?.users.find((u) => u.id === id);
  const people =
    data?.users.filter((u) =>
      (u.name + ' ' + u.handle + ' ' + u.id)
        .toLowerCase()
        .includes(q.trim().toLowerCase().replace(/^@/, '')),
    ) || [];
  const count = list ? data?.count : section === 'users' ? people.length : data?.log.length;
  return (
    <section className="admin-board">
      <div className="between mod-head">
        <h1>Administration</h1>
        <div className="mod-actions">
          <button className="round" onClick={reload} aria-label="Actualiser" title="Actualiser">
            <RefreshCw className={loading ? 'spin' : ''} />
          </button>
          <button className="round" onClick={lock} aria-label="Verrouiller" title="Verrouiller">
            <LockKeyhole />
          </button>
        </div>
      </div>
      {error && (
        <p role="alert" className="err">
          {error}
        </p>
      )}
      {data && (
        <>
          <div className="mod-stats">
            {stats.map(([k, label, Icon]) => (
              <div key={k}>
                <span>
                  <Icon />
                  {label}
                </span>
                <b>{data.stats[k]}</b>
              </div>
            ))}
          </div>
          <p className="mod-privacy">
            <ShieldCheck />
            Seuls les envois de votre propre couple peuvent être lus sur cet appareil.
          </p>
          {data.pending > 0 && (
            <div className="note">
              Fichiers en attente de suppression · {data.pending}{' '}
              <Action cls="textBtn" run={() => perform('adminRetry')}>
                Réessayer
              </Action>
            </div>
          )}
          <div className="mod-tabs" ref={top}>
            {sections.map(([key, label]) => (
              <button key={key} aria-pressed={section === key} onClick={() => reset(key)}>
                {label}
                {key === 'reports' && data.stats.reports > 0 && <b>{data.stats.reports}</b>}
              </button>
            ))}
          </div>
          {section !== 'log' && (
            <div className="mod-filters">
              <label className="mod-search">
                <Search />
                <input
                  type="search"
                  aria-label="Rechercher"
                  placeholder={list ? 'Auteur, @identifiant ou référence' : 'Nom ou @identifiant'}
                  value={q}
                  onChange={(e) => {
                    query(e.target.value);
                    page(0);
                  }}
                />
              </label>
              {section === 'all' && (
                <select
                  aria-label="Type d’envoi"
                  value={kind}
                  onChange={(e) => {
                    filter(e.target.value);
                    page(0);
                  }}
                >
                  {Object.entries(filters).map(([key, label]) => (
                    <option key={key} value={key}>
                      {label}
                    </option>
                  ))}
                </select>
              )}
              {list && (
                <label className="mod-date">
                  <span>Date d’envoi</span>
                  <input
                    type="date"
                    aria-label="Date d’envoi"
                    value={day}
                    onChange={(e) => {
                      date(e.target.value);
                      page(0);
                    }}
                  />
                </label>
              )}
            </div>
          )}
          <div className="between mod-count">
            <small>
              {count} {count === 1 ? 'résultat' : 'résultats'}
            </small>
            {(q || day || kind !== 'all') && (
              <button className="textBtn" onClick={() => reset()}>
                Effacer les filtres
              </button>
            )}
          </div>
          <div aria-busy={loading} className="mod-list">
            {!error && !loading && !count && (
              <div className="mod-empty">
                <Check />
                <p>
                  {section === 'reports'
                    ? 'Aucun signalement en attente.'
                    : section === 'log'
                      ? 'Aucune action de modération.'
                      : 'Aucun résultat.'}
                </p>
              </div>
            )}
            {list &&
              !error &&
              data.items.map((r) => {
                const u = by(r.by),
                  Icon = r.kind === 'media' ? (r.video ? Video : Image) : MessageCircle;
                return (
                  <div key={r.kind + r.id} className="mod-row">
                    <span className={'mod-icon mod-kind-' + r.kind}>
                      <Icon />
                    </span>
                    <div className="mod-info">
                      <strong>
                        {title(r)} <span>@{u?.handle}</span>
                      </strong>
                      <small>
                        {stamp(r.at)} · #{ref(r)}
                      </small>
                      {r.scheduled && <small>Ouverture prévue le {stamp(r.scheduled)}</small>}
                      {r.report && (
                        <div className="mod-flag">
                          <Flag />
                          {reasons[r.report.reason]}
                          <button onClick={() => ask({ row: r, dismiss: true })}>Classer</button>
                        </div>
                      )}
                      <Preview row={r} />
                    </div>
                    <button
                      className="round mod-delete"
                      disabled={loading || !!error}
                      onClick={() => ask({ row: r })}
                      aria-label={'Supprimer ' + title(r) + ' de @' + u?.handle}
                      title="Supprimer"
                    >
                      <Trash2 />
                    </button>
                  </div>
                );
              })}
            {section === 'users' &&
              people.map((u) => (
                <div key={u.id} className="mod-row">
                  <span className="mod-icon">{u.name.slice(0, 1).toUpperCase()}</span>
                  <div className="mod-info">
                    <strong>
                      {u.name} <span>· @{u.handle}</span>
                    </strong>
                    <small>
                      {u.paired ? 'En couple' : 'Non associé'}
                      {u.created ? ' · Inscription le ' + stamp(u.created) : ''}
                    </small>
                  </div>
                  <button
                    className="textBtn"
                    onClick={() => {
                      reset('all');
                      query('@' + u.handle);
                    }}
                  >
                    Envois <ArrowRight />
                  </button>
                </div>
              ))}
            {section === 'log' &&
              data.log.map((e, i) => (
                <div className="mod-row" key={i}>
                  <span className="mod-icon">
                    <History />
                  </span>
                  <div className="mod-info">
                    <strong>
                      {e.action === 'adminDismiss' ? 'Signalement classé' : 'Suppression'} ·{' '}
                      {names[e.kind]}
                    </strong>
                    <small>
                      {stamp(e.at)} · #{ref(e)}
                    </small>
                  </div>
                </div>
              ))}
          </div>
          {list && count > 40 && (
            <div className="between mod-pages">
              <button
                className="round"
                disabled={!start}
                aria-label="Page précédente"
                onClick={() => {
                  page(start - 40);
                  top.current.scrollIntoView();
                }}
              >
                <ChevronLeft />
              </button>
              <small>
                {start + 1} – {Math.min(start + 40, count)} sur {count}
              </small>
              <button
                aria-label="Page suivante"
                className="round"
                disabled={start + 40 >= count}
                onClick={() => {
                  page(start + 40);
                  top.current.scrollIntoView();
                }}
              >
                <ChevronRight />
              </button>
            </div>
          )}
          {confirm && (
            <Sheet
              title={confirm.dismiss ? 'Classer ce signalement ?' : 'Supprimer cet envoi ?'}
              close={() => ask(null)}
            >
              <div className="stack">
                <div>
                  <strong>
                    {title(confirm.row)} de @{by(confirm.row.by)?.handle}
                  </strong>
                  <p>
                    {stamp(confirm.row.at)} · #{ref(confirm.row)}
                  </p>
                </div>
                <p>
                  {confirm.dismiss ? (
                    'Le contenu restera disponible pour le couple.'
                  ) : (
                    <>
                      Ce retrait est définitif pour les deux partenaires.{' '}
                      {confirm.row.hasReply
                        ? 'La réponse associée sera également supprimée.'
                        : confirm.row.kind === 'signal'
                          ? 'Le raccourci associé sera aussi retiré.'
                          : confirm.row.kind === 'media'
                            ? 'Les copies déjà enregistrées hors de l’application ne sont pas effacées.'
                            : ''}
                    </>
                  )}
                </p>
                <Action
                  run={() => perform(confirm.dismiss ? 'adminDismiss' : 'adminRemove', confirm.row)}
                >
                  {confirm.dismiss ? 'Classer sans supprimer' : 'Supprimer définitivement'}
                </Action>
                <button className="textBtn" onClick={() => ask(null)}>
                  Annuler
                </button>
              </div>
            </Sheet>
          )}
        </>
      )}
    </section>
  );
}
