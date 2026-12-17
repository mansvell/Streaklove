import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  Heart,
  Flame,
  Stars,
  Moon,
  Orbit,
  Flower2,
  Music2,
  Sparkles,
  Send,
  Reply,
  Trash2,
  Flag,
  Ellipsis,
  X,
  MessageCircleHeart,
  ChevronDown,
  Info,
  LockKeyhole,
} from 'lucide-react';
import { Sheet, useUs, Action } from './ui';
import { context } from './local';
import { dateKey } from './util';
function Kiss() {
  return (
    <svg viewBox="0 0 64 48" width="25" height="22" aria-hidden="true">
      <path
        fill="currentColor"
        d="M1 22C13 20 19 1 31 12 46 0 49 18 63 21 51 24 48 20 40 22 32 26 19 20 1 22ZM1 23C17 24 22 28 31 28S47 23 63 22C48 50 18 52 1 23Z"
      />
    </svg>
  );
}
const moods = {
  kiss: ['Bisou', Kiss, '#cb1542'],
  bloom: ['Pétales', Flower2, '#d14573'],
  heat: ['Flamme', Flame, '#e25325'],
  beat: ['Frisson', Heart, '#c41632'],
  orbit: ['Toi & moi', Orbit, '#914896'],
  stars: ['Minuit', Moon, '#60489e'],
  glow: ['Éclat', Sparkles, '#b86c10'],
  music: ['Slow', Music2, '#ac3870'],
  dream: ['Vœu', Stars, '#4966a3'],
};
function validMood(key) {
  return typeof key === 'string' && Object.hasOwn(moods, key);
}
function Effect({ mood }) {
  const [, Icon, color] = moods[mood];
  return (
    <div className={'effects fx-' + mood} aria-hidden="true" style={{ '--tone': color }}>
      {Array.from({ length: 24 }, (_, i) => (
        <i
          key={i}
          style={{
            '--x': ((i * 37) % 98) + '%',
            '--y': ((i * 53) % 96) + '%',
            '--a': i * 15 + 'deg',
            '--d': (i % 8) * 0.21 + 's',
            '--s': 16 + ((i * 17) % 32) + 'px',
          }}
        >
          <Icon />
        </i>
      ))}
    </div>
  );
}
export function PairPrompt({ title, children, icon: Icon = MessageCircleHeart }) {
  const { access, me } = useUs();
  return (
    <main className="pair-prompt stack">
      <span className="badge">
        <Icon />
      </span>
      <h1>{title}</h1>
      <p>{children}</p>
      <button className="primary" onClick={() => access('pair')}>
        {me ? 'Associer nos comptes' : 'Créer mon espace'}
      </button>
    </main>
  );
}
export function Chat() {
  const { pair } = useUs();
  if (!pair)
    return (
      <PairPrompt title="Notre chat">
        Une conversation à deux, avec des mots et des animations à partager.
      </PairPrompt>
    );
  return <Conversation />;
}
function Conversation() {
  const { pair, me, peer, present, call, pack, unpack, open, toast } = useUs();
  const [draft, type] = useState(''),
    [quote, reply] = useState(null),
    [menu, choose] = useState(null),
    [effect, animate] = useState(null),
    [sending, busy] = useState(false),
    [count, expand] = useState(50),
    [decoded, set] = useState([]),
    [away, scrollAway] = useState(false),
    [info, details] = useState(false);
  const box = useRef(),
    field = useRef(),
    previous = useRef(pair.messages.at(-1)?.id),
    stuck = useRef(true),
    cache = useRef(new Map()),
    pending = useRef(false),
    anchor = useRef(),
    page = useRef();
  const messages = pair.messages;
  function toEnd() {
    if (box.current) {
      box.current.scrollTop = box.current.scrollHeight;
      stuck.current = true;
      scrollAway(false);
    }
  }
  function play(key) {
    if (validMood(key)) animate({ key, id: crypto.randomUUID() });
  }
  useEffect(() => {
    if (!effect) return;
    const timer = setTimeout(() => animate(null), 5200);
    return () => clearTimeout(timer);
  }, [effect]);
  useEffect(() => {
    let stale = false;
    const byId = new Map(messages.map((m) => [m.id, m]));
    for (const id of cache.current.keys()) if (!byId.has(id)) cache.current.delete(id);
    async function decode(m) {
      if (!m?.payload) return;
      if (cache.current.has(m.id)) return cache.current.get(m.id);
      try {
        const v = await unpack(m.payload, context(m.id, m.by, m.replyTo));
        const data = {
          text: typeof v?.text === 'string' ? v.text.slice(0, 1000) : '',
          mood: validMood(v?.mood) ? v.mood : null,
        };
        if (!stale) cache.current.set(m.id, data);
        return data;
      } catch {
        return null;
      }
    }
    Promise.all(
      messages
        .slice(-count)
        .map(async (m) => ({ ...m, data: await decode(m), quote: await decode(byId.get(m.replyTo)) })),
    ).then((rows) => {
      if (stale) return;
      const last = rows.at(-1);
      if (last && previous.current !== last.id) {
        if (last.by === me.id) stuck.current = true;
        if (last.by === peer.id && !document.hidden) play(last.data?.mood);
      }
      previous.current = last?.id;
      if (last)
        try {
          localStorage.setItem('lastChat:' + me.id + ':' + pair.id, last.id);
        } catch {}
      set(rows);
    });
    return () => {
      stale = true;
    };
  }, [messages, count]);
  useLayoutEffect(() => {
    if (anchor.current != null) {
      box.current.scrollTop = box.current.scrollHeight - anchor.current;
      anchor.current = null;
    } else if (stuck.current) toEnd();
  }, [decoded]);
  useEffect(() => {
    const v = window.visualViewport;
    function fit() {
      if (!page.current) return;
      const mobile = matchMedia('(max-width:870px)').matches;
      const keyboard = mobile && v && window.innerHeight - v.height > 110;
      const top = page.current.getBoundingClientRect().top - (v?.offsetTop || 0);
      const h =
        (v?.height || window.innerHeight) -
        Math.max(0, top) -
        (mobile && !keyboard ? 68 : mobile ? 0 : 24);
      page.current.style.height =
        'calc(' + Math.max(225, h) + 'px - ' + (keyboard ? '0px' : 'env(safe-area-inset-bottom)') + ')';
      page.current.classList.toggle('keyboard', !!keyboard);
      if (stuck.current) toEnd();
    }
    fit();
    v?.addEventListener('resize', fit);
    v?.addEventListener('scroll', fit);
    window.addEventListener('resize', fit);
    return () => {
      v?.removeEventListener('resize', fit);
      v?.removeEventListener('scroll', fit);
      window.removeEventListener('resize', fit);
    };
  }, []);
  const selected = decoded.find((r) => r.id === menu),
    target = decoded.find((r) => r.id === quote);
  const summary = (data) => (data?.mood ? moods[data.mood][0] : data?.text || 'Message indisponible');
  async function send(mood) {
    if (pending.current || (!mood && !draft.trim())) return;
    pending.current = true;
    busy(true);
    const id = crypto.randomUUID().replaceAll('-', ''),
      replyTo = mood ? null : target?.id || null;
    const text = mood ? '' : draft.trim();
    if (mood) play(mood);
    try {
      const payload = await pack({ text, mood }, context(id, me.id, replyTo));
      await call('chat', { id, payload, replyTo });
      if (!mood) {
        type((s) => (s.trim() === text ? '' : s));
        reply(null);
      }
      stuck.current = true;
    } catch (e) {
      if (mood) animate(null);
      toast('Envoi impossible. ' + e.message);
    } finally {
      pending.current = false;
      busy(false);
    }
  }
  return (
    <main ref={page} className="chat-room">
      <div className="chat-top">
        <div className="chat-avatar">{Array.from(peer.name)[0]}</div>
        <div>
          <h2>{peer.name}</h2>
          <small>
            <i className={'presence ' + (present ? 'online' : '')} />
            {present ? 'En ligne' : 'Hors ligne'}
          </small>
        </div>
        <button
          className="round"
          aria-label="Confidentialité et stockage"
          onClick={() => details(true)}
        >
          <Info />
        </button>
      </div>
      <div className="mood-bar" aria-label="Envoyer une animation">
        {Object.entries(moods).map(([key, [name, Icon, color]]) => (
          <button
            key={key}
            disabled={sending}
            title={'Envoyer · ' + name}
            style={{ '--tone': color }}
            onClick={() => send(key)}
          >
            <span>
              <Icon />
            </span>
            {name}
          </button>
        ))}
      </div>
      <section className="thread">
        {effect && <Effect key={effect.id} mood={effect.key} />}
        <div
          ref={box}
          className="thread-body"
          role="log"
          aria-label="Conversation"
          onScroll={(e) => {
            const el = e.currentTarget;
            stuck.current = el.scrollHeight - el.scrollTop - el.clientHeight < 70;
            scrollAway(!stuck.current);
          }}
        >
          {messages.length > count && (
            <button
              className="textBtn older"
              onClick={() => {
                anchor.current = box.current.scrollHeight - box.current.scrollTop;
                expand(count + 50);
              }}
            >
              Messages précédents
            </button>
          )}
          {!messages.length && (
            <div className="first-word">
              <Kiss />
              <h2>Entre nous</h2>
              <p>Écrivez un mot ou touchez une animation pour l’envoyer à {peer.name}.</p>
            </div>
          )}
          {decoded.map((m, i) => {
            const mine = m.by === me.id,
              key = m.data?.mood,
              Icon = key ? moods[key][1] : null;
            return (
              <React.Fragment key={m.id}>
                {(!i || dateKey(m.at) !== dateKey(decoded[i - 1].at)) && (
                  <div className="chat-day">
                    {dateKey(m.at) === dateKey(Date.now())
                      ? 'Aujourd’hui'
                      : new Date(m.at).toLocaleDateString('fr-FR', { dateStyle: 'medium' })}
                  </div>
                )}
                <div className={'msg-row ' + (mine ? 'from-me' : '')}>
                  <div className="bubble">
                    {m.replyTo && (
                      <blockquote>
                        {m.quote ? summary(m.quote) : 'Message retiré ou indisponible'}
                      </blockquote>
                    )}
                    {Icon ? (
                      <button
                        className="play-mood"
                        onClick={() => play(key)}
                        aria-label={'Rejouer ' + summary(m.data)}
                      >
                        <Icon />
                        {summary(m.data)}
                      </button>
                    ) : (
                      <span>
                        {m.payload ? summary(m.data) : 'Ancien message absent de cet appareil'}
                      </span>
                    )}
                    <time>
                      {new Date(m.at).toLocaleTimeString('fr-FR', {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </time>
                  </div>
                  <button
                    className="chat-more"
                    aria-label="Options du message"
                    onClick={() => choose(m.id)}
                  >
                    <Ellipsis />
                  </button>
                </div>
              </React.Fragment>
            );
          })}
        </div>
        {away && (
          <button className="round bottom-msg" aria-label="Derniers messages" onClick={toEnd}>
            <ChevronDown />
          </button>
        )}
      </section>
      <div className="compose-chat">
        {!pair.local && <small>Stockage local indisponible sur cet appareil.</small>}
        {target && (
          <div className="quoted">
            <Reply />
            <span>{summary(target.data)}</span>
            <button aria-label="Annuler la réponse" onClick={() => reply(null)}>
              <X />
            </button>
          </div>
        )}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            field.current.focus();
            send(null);
          }}
        >
          <textarea
            rows="1"
            maxLength={1000}
            aria-label="Message"
            ref={field}
            placeholder="Un mot pour toi…"
            value={draft}
            onChange={(e) => {
              type(e.target.value);
            }}
            onKeyDown={(e) => {
              if (
                e.key === 'Enter' &&
                !e.shiftKey &&
                !e.nativeEvent.isComposing &&
                !matchMedia('(pointer:coarse)').matches
              ) {
                e.preventDefault();
                send(null);
              }
            }}
          />
          <button className="round" disabled={sending || !draft.trim()} aria-label="Envoyer">
            <Send />
          </button>
        </form>
      </div>
      {selected && (
        <Sheet title="Message" close={() => choose(null)}>
          <div className="stack">
            <p className="excerpt">{summary(selected.data)}</p>
            <button
              className="setting"
              onClick={() => {
                reply(selected.id);
                choose(null);
                requestAnimationFrame(() => field.current?.focus());
              }}
            >
              <Reply />
              Répondre
            </button>
            {selected.by !== me.id && (
              <button
                className="setting"
                onClick={() => {
                  choose(null);
                  open('report', { kind: 'chat', id: selected.id });
                }}
              >
                <Flag />
                Signaler
              </button>
            )}
            <Action
              cls="setting danger"
              run={async () => {
                await call('removeChat', { id: selected.id, mineOnly: selected.by !== me.id });
                choose(null);
              }}
            >
              <Trash2 />
              {selected.by === me.id ? 'Supprimer pour nous deux' : 'Supprimer pour moi'}
            </Action>
          </div>
        </Sheet>
      )}
      {info && (
        <Sheet title="Sur cet appareil" close={() => details(false)}>
          <div className="stack">
            <div className="note">
              <LockKeyhole />
              Conversation chiffrée, sans accusé de lecture.
            </div>
            <p>
              {pair.local
                ? 'Les messages synchronisés sont enregistrés chiffrés dans ce navigateur.'
                : 'Le stockage local est indisponible. Seules les copies récentes sont récupérables.'}{' '}
              Le serveur conserve le contenu des 150 derniers messages et les références des précédents
              pour gérer les suppressions.
            </p>
            <p>
              Un autre navigateur ou un appareil resté hors ligne peut manquer les anciens messages.
              Effacer les données du site ou manquer d’espace peut les faire disparaître.
            </p>
          </div>
        </Sheet>
      )}
    </main>
  );
}
