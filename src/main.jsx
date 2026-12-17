import React, { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/dm-sans';
import '@fontsource/cormorant-garamond/latin-500.css';
import '@fontsource/cormorant-garamond/latin-500-italic.css';
import '@fontsource/cormorant-garamond/latin-600.css';
import {
  Bell,
  CalendarDays,
  MessageCircleHeart,
  Radio,
  HeartHandshake,
  Coins,
  Heart,
  House,
  Fingerprint,
  User,
  Link2,
  Plus,
  LockKeyhole,
  LoaderCircle,
} from 'lucide-react';
import { tabs, labels, req, when, eventLabels, ready, chime } from './util';
import { shared, keyStore, encrypt, decrypt } from './crypto';
import { Context, useUs, Sheet, Account, Pair, Avatar, Settings } from './ui';
import { usePresence, Touch } from './live';
import { Calendar, Compose, View, Marker } from './moments';
import { QuickWords, NewWord, Love, readNotes } from './notes';
import './style.css';
import './fresh.css';
import './notes.css';
import { Admin, Report, Rename, ReportButton } from './admin';
import './admin.css';

import { Chat } from './chat';
import { Walkie } from './radio';
import { Together, StoryEdit, PlanEdit } from './together';
import { readSocial, purgeHistory } from './local';
import './update.css';
const navIcons = [House, MessageCircleHeart, CalendarDays, HeartHandshake];
const routes = [...tabs, 'touch', 'radio', 'controll'];
function Logo() {
  return (
    <span className="brand">
      <svg viewBox="0 0 58 45" aria-hidden="true">
        <path
          stroke="currentColor"
          fill="none"
          strokeWidth="3.6"
          strokeLinecap="round"
          strokeLinejoin="round"
          d="M29 36 10 21C-5 8 13-6 24 6L46 27C57 39 40 48 30 37L12 20C3 10 17 2 23 10L32 20 40 10C50-1 64 12 50 23L32 38"
        />
      </svg>
      <span className="wordmark">
        Streak<i>Love</i>
      </span>
    </span>
  );
}
const peerId = (pair, me) => pair.members.find((id) => id !== me.id);
function seenId(pair, me) {
  try {
    return localStorage.getItem('lastChat:' + me.id + ':' + pair.id);
  } catch {
    return null;
  }
}
function Tabs() {
  const { tab, go, me, pair } = useUs();
  return (
    <nav aria-label="Navigation principale">
      {tabs.map((key, i) => {
        const Icon = navIcons[i];
        return (
          <button key={key} aria-current={tab === key ? 'page' : undefined} onClick={() => go(key)}>
            <Icon />
            {labels[i]}
            {key === 'chat' &&
              pair &&
              tab !== 'chat' &&
              pair.messages.at(-1)?.by === peerId(pair, me) &&
              pair.messages.at(-1)?.id !== seenId(pair, me) && (
                <i className="pendingMark" aria-label="Nouveau message" />
              )}
          </button>
        );
      })}
    </nav>
  );
}
function Nav() {
  const { go, me, open } = useUs();
  return (
    <header>
      <div className="frame nav">
        <button aria-label="StreakLove, accueil" onClick={() => go('home')}>
          <Logo />
        </button>
        <Tabs />
        <div className="row topTools">
          {me ? (
            <>
              <button
                className="round"
                aria-label="Notifications"
                onClick={() => open('settings', { initial: 'push' })}
              >
                <Bell />
              </button>
              <button aria-label="Mon espace" onClick={() => open('settings')}>
                <Avatar user={me} />
              </button>
            </>
          ) : (
            <button className="secondary login" onClick={() => open('login')}>
              <User />
              Se connecter
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
function EventList() {
  const { pair, me, peer, go } = useUs();
  return (
    <div>
      {pair?.events.slice(0, 6).map((e) => (
        <div key={e.id} className="entry info">
          <span className="badge">
            {e.type === 'invite' || e.type === 'meet' ? (
              <Fingerprint />
            ) : e.type === 'calendar' ? (
              <CalendarDays />
            ) : (
              <Heart />
            )}
          </span>
          <div>
            <strong>{e.type === 'signal' ? e.value || 'Mot doux' : eventLabels[e.type]}</strong>
            <small>
              {e.by === me.id ? 'Vous' : peer.name} · {when(e.at)}
            </small>
          </div>
          {['radio', 'invite'].includes(e.type) && (
            <button className="textBtn tail" onClick={() => go(e.type === 'radio' ? 'radio' : 'touch')}>
              Rejoindre
            </button>
          )}
          {e.type === 'signal' && e.by !== me.id && <ReportButton kind="signal" id={e.id} />}
        </div>
      ))}
      {!pair?.events.length && <p className="sub">Vos premiers moments à deux apparaîtront ici.</p>}
    </div>
  );
}
function Home() {
  const { me, pair, peer, present, open, go, access, offset, celebrate } = useUs();
  const gifts =
    pair?.items
      .filter(
        (g) =>
          g.at &&
          !g.revoked &&
          g.by !== me.id &&
          !g.opened &&
          (!g.until || g.until > Date.now() + offset),
      )
      .sort((a, b) => a.at - b.at) || [];
  return (
    <main className="homePage page">
      <section className="hero">
        <div className="sky">
          <button
            className="heartTrigger"
            aria-label="Animer le cœur"
            onClick={() =>
              celebrate(peer ? me.name + ' & ' + peer.name : 'Rien que nous.', 'StreakLove')
            }
          >
            <Heart fill="currentColor" />
            <i />
            <i />
          </button>
        </div>
        <div className="heroContent">
          <div className="eyebrow">
            {peer ? (
              <>
                <i className={'presence ' + (present ? 'online' : '')} />
                {present ? peer.name + ' est en ligne' : 'Partenaire hors ligne'}
              </>
            ) : (
              <>
                <Heart fill="currentColor" /> Votre espace privé à deux
              </>
            )}
          </div>
          {peer ? (
            <h1 className="names">
              {me.name} <em>&amp; {peer.name}</em>
            </h1>
          ) : me ? (
            <h1>
              Bienvenue, <em>{me.name}.</em>
            </h1>
          ) : (
            <h1>
              Rien que <em>nous.</em>
            </h1>
          )}
          <p>
            {peer
              ? 'Ensemble sur StreakLove depuis le ' +
                new Date(pair.since).toLocaleDateString('fr-FR', {
                  day: 'numeric',
                  month: 'long',
                  year: 'numeric',
                }) +
                '.'
              : me
                ? 'Associez vos comptes pour partager votre premier moment.'
                : 'Retrouvez-vous du bout des doigts et préparez des surprises pour les jours à venir.'}
          </p>
          {peer && (
            <div className="scores" aria-label="Pièces reçues">
              {[me, peer].map((u) => (
                <div key={u.id}>
                  <span>{u.name}</span>
                  <strong aria-label={pair.coins[u.id] + ' pièces reçues'}>
                    <Coins />
                    {pair.coins[u.id]}
                  </strong>
                </div>
              ))}
            </div>
          )}
          <div className="heroActions">
            <button className="primary" onClick={() => (peer ? go('touch') : access('pair'))}>
              {peer ? <Fingerprint /> : me ? <Link2 /> : <Heart />}
              {peer ? 'Live Touch' : me ? 'Associer nos comptes' : 'Créer mon espace'}
            </button>
            {!me && (
              <button className="secondary" onClick={() => open('join')}>
                J’ai un code
              </button>
            )}
            {peer && (
              <button className="secondary" onClick={() => go('radio')}>
                <Radio />
                Talkie-walkie
              </button>
            )}
          </div>
        </div>
      </section>
      <QuickWords />
      {pair ? (
        <>
          <div className="columns below">
            <div className="panel">
              <div className="between">
                <h2>Prochaines surprises</h2>
                <button aria-label="Calendrier" onClick={() => go('calendar')}>
                  <CalendarDays />
                </button>
              </div>
              {gifts.length ? (
                gifts.slice(0, 4).map((g) => <Marker key={g.id} gift={g} />)
              ) : (
                <button className="textBtn sub" onClick={() => go('calendar')}>
                  <Plus />
                  Préparer une surprise
                </button>
              )}
            </div>
            <div className="panel">
              <h2>Derniers moments</h2>
              <EventList />
            </div>
          </div>
        </>
      ) : (
        <div className="privacy">
          <LockKeyhole />
          Un espace pour deux personnes, sans profil public.
        </div>
      )}
    </main>
  );
}
function Join() {
  const { open, close } = useUs();
  return (
    <Sheet title="Rejoindre mon partenaire" close={close}>
      <div className="stack">
        <p>
          Connectez-vous ou créez votre propre compte, puis entrez le code à usage unique de votre
          partenaire.
        </p>
        <button className="primary" onClick={() => open('create')}>
          Créer mon compte
        </button>
        <button className="secondary" onClick={() => open('login')}>
          Se connecter
        </button>
      </div>
    </Sheet>
  );
}
const initial = () => (routes.includes(location.hash.slice(1)) ? location.hash.slice(1) : 'home');
function App() {
  const [tab, nav] = useState(initial),
    [state, set] = useState({}),
    [modal, dialog] = useState(null),
    [alert, notify] = useState(''),
    [bloom, showBloom] = useState(null),
    [offline, fail] = useState(false),
    [listening, setListening] = useState(false),
    [loading, load] = useState(true);
  const { me, peer, pair, pushKey } = state;
  const privateKey = useRef(),
    secret = useRef({}),
    previous = useRef(),
    point = useRef(null),
    partner = useRef(null),
    offset = useRef(0),
    last = useRef(0),
    session = useRef(0),
    notimer = useRef(),
    scroll = useRef(0);
  const { present, fast, send } = usePresence(offline ? null : pair, me, tab, point, partner);
  function celebrate(text, by) {
    if (document.hidden) return;
    showBloom({ text, by, id: crypto.randomUUID() });
    chime(1);
  }
  function toast(msg) {
    notify(msg);
    clearTimeout(notimer.current);
    notimer.current = setTimeout(() => notify(''), 4800);
  }
  function go(t) {
    if (!routes.includes(t)) return;
    location.hash = t;
    nav(t);
    window.scrollTo(0, 0);
  }
  function open(name, props = {}) {
    dialog({ name, ...props });
  }
  function close() {
    dialog(null);
  }
  function access(name, props = {}) {
    if (!me) open('create');
    else if (!pair) open('pair');
    else open(name, props);
  }
  function reset() {
    session.current++;
    last.current = 0;
    set({});
    close();
    privateKey.current = null;
    secret.current = {};
    previous.current = null;
    showBloom(null);
    notify('');
    fail(false);
  }
  async function sync(key) {
    const n = session.current;
    const cached = previous.current?.pair;
    const r = await req('state', {
      chatRev: cached?.local ? cached.chatRev : null,
      knownPair: cached?.id,
      viewer: previous.current?.me?.id,
    });
    if (session.current !== n || r.now < last.current) return;
    if (previous.current?.me.id && previous.current.me.id !== r.me.id) {
      reset();
      toast('Le compte de cet appareil a changé. Rechargez la page.');
      return;
    }
    privateKey.current = key || privateKey.current || (await keyStore(r.me.id).catch(() => null));
    if (!privateKey.current) {
      reset();
      toast('Reconnectez-vous pour récupérer votre clé.');
      return;
    }
    if (r.pair) {
      if (secret.current.id !== r.pair.id) {
        let check;
        const k = await shared(privateKey.current, r.peer.pub, r.pair.id, (code) => {
          check = code;
        });
        if (session.current !== n || r.now < last.current) return;
        secret.current = { id: r.pair.id, key: k, check };
      }
      r.pair.check = secret.current.check;
      const read = (x, ctx) => decrypt(secret.current.key, x, r.pair.id + '|' + ctx).catch(() => null);
      await Promise.all([
        readNotes(r.pair, read),
        readSocial(r.pair, r.me, cached, read),
        ...r.pair.items
          .filter((g) => g.hint)
          .map(async (g) => {
            const v = await read(g.hint, 'hint');
            g.clue = typeof v === 'string' ? v.slice(0, 120) : '';
          }),
      ]);
    } else secret.current = {};
    if (session.current !== n || r.now < last.current) return;
    const before = previous.current;
    if (before?.pair?.id !== r.pair?.id && before) {
      close();
      showBloom(null);
      if (before.pair) purgeHistory(before.pair.id, before.me.id);
      if (!r.pair) {
        go('home');
        toast('Les comptes sont dissociés.');
      } else toast('Bienvenue à deux !');
    }
    if (before?.pair && r.pair?.id === before.pair.id) {
      const lastMessage = r.pair.messages.at(-1);
      if (
        lastMessage?.by === r.peer.id &&
        !before.pair.messages.some((m) => m.id === lastMessage.id) &&
        r.me.prefs.chat &&
        !document.hidden &&
        initial() !== 'chat'
      ) {
        toast('Nouveau message de ' + r.peer.name);
        chime(2);
      }
      const invite = r.pair.events.find(
        (e) =>
          e.type === 'radio' && e.by === r.peer.id && !before.pair.events.some((x) => x.id === e.id),
      );
      if (invite && r.me.prefs.radio && initial() !== 'radio')
        toast(r.peer.name + ' vous invite au talkie-walkie.');
      const incoming = r.pair.events.find(
        (e) =>
          ['signal', 'wish', 'reply'].includes(e.type) &&
          e.by === r.peer.id &&
          !before.pair.events.some((x) => x.id === e.id),
      );
      if (incoming?.type === 'signal' && r.me.prefs.signal && incoming.value)
        celebrate(incoming.value, r.peer.name);
      if (incoming && incoming.type !== 'signal' && r.me.prefs.wish && !document.hidden) {
        toast(
          r.peer.name +
            (incoming.type === 'reply' ? ' a répondu à votre envie.' : ' a partagé une envie.'),
        );
        chime(2);
      }
      const event = r.pair.events.find(
        (e) =>
          e.type === 'invite' && e.by === r.peer.id && !before.pair.events.some((x) => x.id === e.id),
      );
      if (event && r.me.prefs.invite) toast(r.peer.name + ' vous invite dans Live Touch.');
      if (
        r.me.prefs.calendar &&
        r.pair.items.some(
          (g) => g.by !== r.me.id && !g.revoked && g.at > before.now && g.at <= r.now && !g.opened,
        )
      )
        toast('Une surprise est disponible dans le calendrier.');
    }
    previous.current = r;
    offset.current = r.now - Date.now();
    last.current = r.now;
    set(r);
    fail(false);
  }
  async function refresh() {
    try {
      await sync();
    } catch (e) {
      if (e.status === 401) {
        reset();
      } else {
        fail(e.status === 503 ? 'storage' : true);
        dialog((m) => (m?.name === 'view' ? null : m));
      }
    } finally {
      load(false);
    }
  }
  async function call(op, fields = {}) {
    const r = await req(op, { pair: pair?.id, ...fields });
    if (r.warning) toast(r.warning);
    await refresh();
    return r;
  }
  async function login(key) {
    session.current++;
    last.current = 0;
    await sync(key);
    close();
    if (initial() !== 'controll' && !previous.current?.pair) open('pair');
  }
  async function logout(proof) {
    if (proof) await req('eraseAccount', { proof });
    else await req('logout');
    await keyStore(me.id, null).catch(() => {});
    reset();
    go('home');
  }
  const pack = (x, context) => encrypt(secret.current.key, x, pair.id + '|' + context);
  const unpack = (x, context) => decrypt(secret.current.key, x, pair.id + '|' + context);
  useEffect(() => {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').catch(() => {});
      navigator.serviceWorker.addEventListener('message', (e) => go(e.data));
    }
    const change = () => {
      nav(initial());
      close();
      window.scrollTo(0, 0);
    };
    const visibility = () => {
      if (!document.hidden) {
        refresh();
      } else {
        showBloom(null);
        notify('');
      }
    };
    window.addEventListener('pointerdown', ready, { passive: true });
    window.addEventListener('hashchange', change);
    document.addEventListener('visibilitychange', visibility);
    window.addEventListener('online', refresh);
    refresh();
    return () => {
      window.removeEventListener('pointerdown', ready);
      window.removeEventListener('hashchange', change);
      document.removeEventListener('visibilitychange', visibility);
      window.removeEventListener('online', refresh);
    };
  }, []);
  const live = state.live;
  useEffect(() => {
    setListening(false);
    if (!live || !pair) return;
    let cancelled = false,
      stop;
    import('./realtime')
      .then(({ listen }) => {
        if (!cancelled) stop = listen(live, setListening, refresh);
      })
      .catch(() => {
        if (!cancelled) setListening(false);
      });
    return () => {
      cancelled = true;
      stop?.();
    };
  }, [live?.topic, live?.url, live?.key, pair?.id]);
  useEffect(() => {
    if (!me && !offline) return;
    // Keep an occasional reconciliation even after the socket subscribes.
    const delay = offline ? 60000 : listening ? 45000 : pair ? (tab === 'chat' ? 3500 : 10000) : 4500;
    const t = setInterval(() => {
      if (!document.hidden) refresh();
    }, delay);
    return () => clearInterval(t);
  }, [me?.id, offline, pair?.id, tab, listening]);
  useEffect(() => {
    if (!pair) return;
    const next = pair.items
      .flatMap((g) => [g.at, g.until])
      .filter((x) => x > state.now)
      .sort((a, b) => a - b)[0];
    if (next && next - state.now < 12000) {
      const t = setTimeout(() => refresh(), next - state.now + 100);
      return () => clearTimeout(t);
    }
  }, [state]);
  const Component =
    {
      home: Home,
      chat: Chat,
      calendar: Calendar,
      nous: Together,
      controll: Admin,
      touch: Touch,
      radio: Walkie,
    }[tab] || Home;
  const modals = {
    create: Account,
    login: Account,
    join: Join,
    pair: Pair,
    settings: Settings,
    rename: Rename,
    report: Report,
    storyEdit: StoryEdit,
    planEdit: PlanEdit,
    compose: Compose,
    word: NewWord,
    view: View,
  };
  const Modal = modals[modal?.name];
  return (
    <Context.Provider
      value={{
        tab,
        go,
        me,
        peer,
        pair,
        offset: offset.current,
        pushKey,
        open,
        close,
        access,
        login,
        logout,
        call,
        pack,
        unpack,
        mediaKey: secret.current.key,
        point,
        partner,
        fast,
        present,
        send,
        toast,
        celebrate,
      }}
    >
      {tab !== 'chat' && <Nav />}
      <div className={tab === 'chat' ? 'chat-shell' : 'frame content'}>
        {offline && (
          <button className="offline" onClick={refresh}>
            {offline === 'storage'
              ? 'Service temporairement indisponible · Réessayer'
              : 'Connexion interrompue · Réessayer'}
          </button>
        )}
        {loading ? (
          <div className="busy">
            <LoaderCircle className="spin" />
          </div>
        ) : (
          <Component key={tab + (pair?.id || '')} />
        )}
        {tab === 'chat' && <Tabs />}
      </div>
      {Modal && <Modal key={modal.name} start={modal.name} {...modal} />}
      {bloom && <Love key={bloom.id} {...bloom} close={() => showBloom(null)} />}
      {alert && (
        <button
          className="toast"
          role="status"
          popover="manual"
          ref={(el) => {
            if (el?.showPopover && !el.matches(':popover-open')) el.showPopover();
          }}
          onClick={() => notify('')}
        >
          {alert}
        </button>
      )}
    </Context.Provider>
  );
}
createRoot(document.getElementById('root')).render(<App />);
