import React, { useEffect, useRef, useState, createContext, useContext } from 'react';
import {
  X,
  LoaderCircle,
  Heart,
  User,
  Link2,
  Copy,
  Check,
  LockKeyhole,
  Bell,
  Volume2,
  ShieldCheck,
  LogOut,
  Unlink,
  Share2,
  ArrowLeft,
  KeyRound,
  Pencil,
} from 'lucide-react';
import { req, zone, countdown } from './util';
import { credentials, keyStore } from './crypto';
export const Context = createContext(null);
export const useUs = () => useContext(Context);
export function useTime() {
  const { offset } = useUs();
  const [, up] = useState(0);
  useEffect(() => {
    const t = setInterval(() => up((i) => i + 1), 1000);
    return () => clearInterval(t);
  }, []);
  return Date.now() + offset;
}
export function Sheet({ title, close, children, wide = false, locked = false }) {
  const ref = useRef();
  useEffect(() => {
    const el = ref.current;
    el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog
      className={wide ? 'wide' : ''}
      ref={ref}
      onCancel={(e) => {
        if (locked) e.preventDefault();
        else close();
      }}
      onClick={(e) => {
        if (!locked && e.target === ref.current) close();
      }}
      aria-label={title}
    >
      <div className="inside">
        <div className="between title">
          <h2>{title}</h2>
          <button className="round" disabled={locked} onClick={close} aria-label="Fermer">
            <X />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
export function Action({ children, run, disabled = false, cls = 'primary', type = 'button' }) {
  const [pending, set] = useState(false);
  const { toast } = useUs();
  return (
    <button
      type={type}
      disabled={disabled || pending}
      className={cls}
      onClick={
        run
          ? async () => {
              set(true);
              try {
                await run();
              } catch (e) {
                toast(e.message);
              } finally {
                set(false);
              }
            }
          : undefined
      }
    >
      {pending ? <LoaderCircle className="spin" /> : children}
    </button>
  );
}
export function Pin({ value, set, label = 'Votre code intime' }) {
  return (
    <label>
      {label}
      <input
        type="password"
        autoComplete="off"
        inputMode="numeric"
        placeholder="6 chiffres"
        value={value}
        maxLength={6}
        onChange={(e) => set(e.target.value.replace(/\D/g, ''))}
      />
    </label>
  );
}
export function Account({ start }) {
  const { close, login } = useUs();
  const [create, mode] = useState(start === 'create'),
    [pending, set] = useState(false),
    [err, fail] = useState('');
  async function submit(e) {
    e.preventDefault();
    if (pending) return;
    const f = new FormData(e.target);
    const handle = f.get('handle').trim().toLowerCase(),
      password = f.get('password');
    if (!/^[a-z0-9._-]{3,26}$/.test(handle)) {
      fail('Identifiant de 3 à 26 caractères sans accent ni espace.');
      return;
    }
    if (create && password !== f.get('confirm')) {
      fail('Les mots de passe diffèrent.');
      return;
    }
    set(true);
    fail('');
    try {
      const { body, unlock } = await credentials(handle, password, create);
      const result = await req(create ? 'register' : 'login', {
        ...body,
        name: f.get('name')?.trim(),
        zone,
      });
      const key = await unlock(result.box);
      await keyStore(result.userId, key).catch(() => {});
      await login(key);
    } catch (e) {
      fail(e.message);
    } finally {
      set(false);
    }
  }
  return (
    <Sheet title={create ? 'Créer mon compte' : 'Se connecter'} close={close}>
      <form className="stack" onSubmit={submit}>
        <p>
          {create
            ? 'Un compte par personne. Vous pourrez ensuite associer vos deux comptes avec un code.'
            : 'Retrouvez votre espace privé sur cet appareil.'}
        </p>
        {create && (
          <label>
            Prénom ou surnom
            <input
              required
              name="name"
              maxLength="24"
              autoComplete="given-name"
              placeholder="Votre prénom"
            />
          </label>
        )}
        <label>
          Identifiant
          <input
            required
            name="handle"
            autoCapitalize="none"
            autoCorrect="off"
            autoComplete="username"
            placeholder="3 à 26 lettres, chiffres, point ou _"
          />
        </label>
        <label>
          Mot de passe
          <input
            required
            minLength="12"
            maxLength="150"
            name="password"
            type="password"
            autoComplete={create ? 'new-password' : 'current-password'}
            placeholder="12 caractères minimum"
          />
        </label>
        {create && (
          <>
            <label>
              Confirmation
              <input type="password" required name="confirm" autoComplete="new-password" />
            </label>
            <small>
              L’administration peut consulter les noms, identifiants, dates et types d’envois et retirer
              un contenu. Vos échanges restent chiffrés. Conservez votre mot de passe. Sans lui, vous ne
              pourrez pas récupérer votre clé sur un nouvel appareil.
            </small>
          </>
        )}
        {err && (
          <p role="alert" className="err">
            {err}
          </p>
        )}
        <button className="primary" disabled={pending}>
          {pending ? <LoaderCircle className="spin" /> : create ? 'Créer mon compte' : 'Se connecter'}
        </button>
        <button
          type="button"
          className="textBtn"
          onClick={() => {
            fail('');
            mode(!create);
          }}
        >
          {create ? 'J’ai déjà un compte' : 'Créer mon compte'}
        </button>
      </form>
    </Sheet>
  );
}
export function Pair() {
  const { me, call, close, toast } = useUs(),
    now = useTime();
  const [code, set] = useState(''),
    [copied, mark] = useState(false);
  const own = me.valid > now && me.code;
  return (
    <Sheet title="Associer nos comptes" close={close}>
      <div className="stack">
        <p>
          Chacun crée son compte sur StreakLove. Une seule personne génère un code et le transmet en
          privé à l’autre.
        </p>
        {own ? (
          <>
            <div className="code">
              {own.match(/.{4}/g).join(' ')}
              <small>Valable encore {countdown(me.valid - now)}</small>
            </div>
            <div className="row">
              <Action
                cls="secondary"
                run={async () => {
                  await navigator.clipboard.writeText(own);
                  mark(true);
                }}
              >
                {copied ? <Check /> : <Copy />}Copier
              </Action>
              {typeof navigator.share === 'function' && (
                <Action
                  cls="secondary"
                  run={() =>
                    navigator.share({
                      text: 'Rejoins mon espace privé StreakLove avec ce code à usage unique : ' + own,
                      url: location.origin,
                    })
                  }
                >
                  <Share2 />
                  Partager
                </Action>
              )}
            </div>
          </>
        ) : null}
        <Action
          cls={own ? 'textBtn' : 'primary'}
          run={async () => {
            await call('code');
            mark(false);
          }}
        >
          <KeyRound />
          {own ? 'Remplacer ce code' : 'Générer mon code'}
        </Action>
        <div className="sep">ou</div>
        <label>
          Code reçu
          <input
            value={code}
            autoCapitalize="characters"
            placeholder="XXXX XXXX XXXX"
            onChange={(e) =>
              set(
                e.target.value
                  .toUpperCase()
                  .replace(/[^A-F0-9]/g, '')
                  .slice(0, 12),
              )
            }
          />
        </label>
        <Action
          disabled={code.length !== 12}
          run={async () => {
            await call('join', { code });
            close();
            toast('Vos comptes sont associés.');
          }}
        >
          <Link2 />
          Rejoindre mon partenaire
        </Action>
        <small>
          Ne partagez ce code qu’avec votre partenaire. Il donne accès à votre espace commun.
        </small>
      </div>
    </Sheet>
  );
}
export function Settings({ initial }) {
  const { me, peer, pair, open, call, close, toast, logout, pushKey, go } = useUs();
  const [panel, set] = useState(initial || ''),
    [pass, pw] = useState(''),
    [pin, put] = useState(''),
    [confirm, agree] = useState(false),
    [silent, mute] = useState(localStorage.silent === 'true');
  const [support, check] = useState(false),
    [subscribed, sub] = useState(false);
  useEffect(() => {
    if ('serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window) {
      check(true);
      navigator.serviceWorker.ready
        .then((r) => r.pushManager.getSubscription())
        .then((s) => sub(!!s))
        .catch(() => {});
    }
  }, []);
  const on = subscribed && me.subscribed;
  async function setup() {
    if (!on && (await Notification.requestPermission()) !== 'granted')
      throw new Error('Autorisez les notifications dans les réglages de votre appareil.');
    const reg = await navigator.serviceWorker.ready;
    const cur = await reg.pushManager.getSubscription();
    if (on) {
      await call('subscription', { subscription: null });
      if (cur) await cur.unsubscribe();
      sub(false);
    } else {
      const subscription =
        cur ||
        (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: pushKey }));
      await call('subscription', { subscription: subscription.toJSON() });
      sub(true);
      toast('Notifications activées.');
    }
  }
  return (
    <Sheet
      title={
        panel === 'erase'
          ? 'Supprimer mon compte'
          : panel === 'pin'
            ? 'Mode intime'
            : panel === 'end'
              ? 'Dissocier les comptes'
              : panel === 'push'
                ? 'Notifications'
                : 'Mon espace'
      }
      close={close}
    >
      <div className="stack">
        {panel && (
          <button className="textBtn left" onClick={() => set('')}>
            <ArrowLeft />
            Réglages
          </button>
        )}
        {!panel ? (
          <>
            <div className="person">
              <Avatar user={me} />
              <div>
                <h3>{me.name}</h3>
                <p>@{me.handle}</p>
              </div>
              <button
                className="round edit-name"
                aria-label="Modifier mon nom"
                title="Modifier mon nom"
                onClick={() => open('rename')}
              >
                <Pencil />
              </button>
            </div>
            {me.isAdmin && (
              <button
                className="setting"
                onClick={() => {
                  close();
                  go('controll');
                }}
              >
                <ShieldCheck />
                Administration
              </button>
            )}
            {peer ? (
              <div className="note">
                <Heart />
                {peer.name} et vous · {pair.zone}
              </div>
            ) : (
              <button className="primary" onClick={() => open('pair')}>
                <Link2 />
                Associer nos comptes
              </button>
            )}
            <button className="setting" onClick={() => set('push')}>
              <Bell />
              Notifications<small>{on ? 'Actives' : 'Configurer'}</small>
            </button>
            <button
              className="setting"
              onClick={() => {
                localStorage.silent = String(!silent);
                mute(!silent);
              }}
            >
              <Volume2 />
              Son et vibrations<small>{silent ? 'Désactivés' : 'Si disponibles'}</small>
            </button>
            {pair && (
              <>
                <button className="setting" onClick={() => set('pin')}>
                  <LockKeyhole />
                  Mode intime<small>{me.adult ? 'Activé' : 'Inactif'}</small>
                </button>
                <button className="setting danger" onClick={() => set('end')}>
                  <Unlink />
                  Dissocier les comptes
                </button>
              </>
            )}
            {pair && (
              <details className="verify">
                <summary>Comparer nos clés de chiffrement</summary>
                <p>
                  Vérifiez ensemble par appel ou en personne que les deux appareils affichent le même
                  code. En cas de différence, ne partagez rien.
                </p>
                <strong>{pair.check}</strong>
              </details>
            )}
            {!pair && (
              <button className="textBtn danger" onClick={() => set('erase')}>
                Supprimer mon compte
              </button>
            )}
            <Action cls="secondary" run={logout}>
              <LogOut />
              Se déconnecter
            </Action>
          </>
        ) : panel === 'erase' ? (
          <>
            <p>Cette action supprime votre compte et sa clé chiffrée de façon définitive.</p>
            {me.isAdmin && (
              <p className="err">
                Vous perdrez également l’administration. Une nouvelle activation nécessitera un nouveau
                code configuré sur le serveur.
              </p>
            )}
            <label>
              Confirmer avec mon mot de passe
              <input
                type="password"
                autoComplete="current-password"
                value={pass}
                onChange={(e) => pw(e.target.value)}
              />
            </label>
            <Action
              cls="secondary danger"
              disabled={pass.length < 12}
              run={async () => {
                const { body } = await credentials(me.handle, pass, false);
                await logout(body.proof);
              }}
            >
              Supprimer définitivement
            </Action>
          </>
        ) : panel === 'push' ? (
          <>
            <p>
              Les alertes restent discrètes, sans média ni message privé. Activez-les sur chaque
              appareil.
            </p>
            {support ? (
              <Action run={setup}>
                {on ? 'Désactiver sur cet appareil' : 'Autoriser les notifications'}
              </Action>
            ) : (
              <p className="notice">
                Sur iPhone, ouvrez ce site depuis l’écran d’accueil après l’avoir ajouté avec Safari
                (iOS 16.4 ou ultérieur).
              </p>
            )}
            {Object.entries({
              invite: 'Invitations Touch',
              calendar: 'Surprises disponibles',
              signal: 'Mots doux',
              chat: 'Messages du chat',
              radio: 'Invitations au talkie-walkie',
            }).map(([k, v]) => (
              <Action key={k} cls="setting" run={() => call('prefs', { prefs: { [k]: !me.prefs[k] } })}>
                {v}
                <span
                  className={'switch ' + (me.prefs[k] ? 'on' : '')}
                  aria-label={me.prefs[k] ? 'Activé' : 'Désactivé'}
                />
              </Action>
            ))}
            <small>Les notifications gardent le contenu de vos messages privé.</small>
          </>
        ) : panel === 'pin' ? (
          <>
            <p>
              Chaque partenaire doit confirmer sa majorité et son accord, puis choisir son propre code.
              Le code est demandé à chaque ouverture.
            </p>
            <div className="note">
              <ShieldCheck />
              {peer?.adult ? 'Votre partenaire a accepté.' : 'Votre partenaire n’a pas activé ce mode.'}
            </div>
            <small>
              Retirer votre accord verrouille les contenus intimes pour vous deux. Une image déjà vue
              peut être copiée ou capturée.
            </small>
            {me.adult ? (
              <Action cls="secondary danger" run={() => call('consent', { enable: false })}>
                Retirer mon accord
              </Action>
            ) : (
              <>
                <label className="tick">
                  <input type="checkbox" checked={confirm} onChange={(e) => agree(e.target.checked)} />
                  J’ai au moins 18 ans et je consens à ce mode avec mon partenaire adulte.
                </label>
                <Pin
                  value={pin}
                  set={put}
                  label={me.hasPin ? 'Mon code personnel' : 'Choisir mon code personnel'}
                />
                <Action
                  disabled={!confirm || pin.length !== 6}
                  run={async () => {
                    await call('consent', { enable: true, pin });
                    put('');
                    set('');
                  }}
                >
                  Activer le mode intime
                </Action>
              </>
            )}
          </>
        ) : (
          <>
            <p>
              Cette action ferme l’espace pour vous deux. Les surprises, souvenirs et interactions
              partagés seront supprimés définitivement. Vos comptes individuels resteront disponibles.
            </p>
            <Action
              cls="secondary danger"
              run={async () => {
                await call('leave');
                close();
              }}
            >
              Confirmer la dissociation
            </Action>
          </>
        )}
      </div>
    </Sheet>
  );
}
export function Avatar({ user }) {
  return <span className="avatar">{user?.name?.slice(0, 1).toUpperCase() || <User />}</span>;
}
