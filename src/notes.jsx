import { ReportButton } from './admin';
import React, { useEffect, useRef, useState } from 'react';
import {
  Heart,
  HeartCrack,
  HandHeart,
  Phone,
  Plus,
  Send,
  Moon,
  X,
  MessageCircleHeart,
  Pencil,
} from 'lucide-react';
import { useUs, Sheet, Action } from './ui';
import { when } from './util';

const words = [
  ['Je pense à toi', MessageCircleHeart],
  ['Je t’aime', Heart],
  ['Tu me manques', Moon],
  ['Un câlin ?', HandHeart],
  ['Appelle-moi', Phone],
];
const clean = (x, max) => (typeof x === 'string' ? x.slice(0, max) : '');
export async function readNotes(pair, read) {
  await Promise.all([
    ...[...pair.events.filter((e) => e.type === 'signal'), ...pair.favorites].map(async (e) => {
      const note = await read(e.payload, 'signal');
      e.value = clean(note?.text, 90);
    }),
    ...pair.wishes.map(async (w) => {
      const [note, reply] = await Promise.all([
        read(w.payload, 'wish'),
        w.reply ? read(w.reply.payload, 'reply|' + w.id) : null,
      ]);
      w.text = clean(note, 320);
      if (w.reply) {
        w.reply.text = clean(reply?.text, 240);
        w.reply.vote = ['yes', 'no'].includes(reply?.vote) ? reply.vote : '';
      }
    }),
  ]);
}
function useWords() {
  const { call, pack, celebrate, toast } = useUs();
  return async function post(text, favorite = false) {
    const r = await call('signal', { payload: await pack({ text }, 'signal'), favorite });
    if (!r.warning) celebrate(text, 'Mot doux envoyé');
    else toast('Mot enregistré. Notification non confirmée.');
  };
}
export function QuickWords() {
  const { access, pair, toast } = useUs(),
    post = useWords();
  const [waiting, wait] = useState(false);
  const favorites = pair?.favorites.filter((f) => f.value) || [];
  async function send(text) {
    if (!pair) return access('pair');
    if (waiting) return;
    wait(true);
    try {
      await post(text);
    } catch (e) {
      toast(e.message);
    } finally {
      wait(false);
    }
  }
  return (
    <section className="quick">
      <div className="between">
        <h2>
          Un mot <em>doux</em>
        </h2>
        {favorites.length > 0 && (
          <button className="textBtn" onClick={() => access('word')}>
            Gérer
          </button>
        )}
      </div>
      <div className="wordGrid">
        {words.map(([label, Icon], i) => (
          <button
            key={label}
            disabled={waiting}
            className={'shortWord hue' + i}
            onClick={() => send(label)}
          >
            <span>
              <Icon fill={i === 1 ? 'currentColor' : 'none'} />
            </span>
            {label}
          </button>
        ))}
        <button
          className="shortWord moreWord"
          onClick={() => access('word')}
          aria-label="Écrire un mot doux"
        >
          <span>
            <Plus />
          </span>
          Autre mot
        </button>
      </div>
      {favorites.length > 0 && (
        <div className="favorites">
          {favorites.map((f) => (
            <button key={f.id} onClick={() => send(f.value)} disabled={waiting}>
              <Heart />
              {f.value}
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
export function NewWord() {
  const { close, call, pair } = useUs(),
    post = useWords();
  const [value, set] = useState(''),
    [pin, save] = useState(false);
  return (
    <Sheet title="Un mot doux" close={close}>
      <div className="stack">
        <label>
          Votre message
          <textarea
            autoFocus
            value={value}
            onChange={(e) => set(e.target.value)}
            maxLength={90}
            rows={2}
            placeholder="J’ai hâte de te retrouver…"
          />
        </label>
        <label className="tick">
          <input type="checkbox" checked={pin} onChange={(e) => save(e.target.checked)} />
          Garder comme raccourci
        </label>
        {pin && pair.favorites.length === 4 && <small>Ce raccourci remplacera le plus ancien.</small>}
        <Action
          disabled={!value.trim()}
          run={async () => {
            await post(value.trim(), pin);
            close();
          }}
        >
          <Send />
          Envoyer
        </Action>
        {pair.favorites.length > 0 && (
          <div className="pinnedWords">
            <strong>Mes raccourcis</strong>
            {pair.favorites.map((f) => (
              <div key={f.id} className="between">
                <span>{f.value}</span>
                <Action cls="textBtn" run={() => call('unpin', { id: f.id })}>
                  Retirer
                </Action>
              </div>
            ))}
          </div>
        )}
      </div>
    </Sheet>
  );
}
function Reply({ note, done }) {
  const { call, pack, celebrate, toast } = useUs();
  const [old] = useState(note.reply);
  const [text, set] = useState(old?.text || ''),
    [vote, pick] = useState(old?.vote || '');
  const stale = old?.rev !== note.reply?.rev;
  async function answer() {
    const payload = await pack({ text: text.trim(), vote }, 'reply|' + note.id);
    const r = await call('reply', { id: note.id, rev: old?.rev, payload });
    done();
    if (!r.warning) {
      if (vote === 'yes') celebrate('Je suis pour !', 'Réponse envoyée');
      else toast('Réponse envoyée.');
    }
  }
  return (
    <div className="replyBox">
      <div className="voteRow">
        {[
          ['yes', 'Pour', Heart],
          ['no', 'Contre', HeartCrack],
        ].map(([key, label, Icon]) => (
          <button
            key={key}
            className={'vote ' + key}
            aria-pressed={vote === key}
            onClick={() => pick(vote === key ? '' : key)}
          >
            <Icon fill={vote === key && key === 'yes' ? 'currentColor' : 'none'} />
            {label}
          </button>
        ))}
      </div>
      <div className="replyInput">
        <textarea
          rows={1}
          aria-label="Votre réponse"
          placeholder="Écrire une réponse…"
          maxLength={240}
          value={text}
          onChange={(e) => set(e.target.value)}
        />
        <Action cls="primary sendReply" disabled={stale || (!text.trim() && !vote)} run={answer}>
          <Send />
          <span>Répondre</span>
        </Action>
      </div>
      {stale && (
        <small>La réponse a changé sur un autre appareil. Fermez puis rouvrez la réponse.</small>
      )}
      {old && (
        <button className="textBtn" onClick={done}>
          Annuler
        </button>
      )}
    </div>
  );
}
function Wish({ note }) {
  const { me, peer } = useUs(),
    mine = note.by === me.id,
    r = note.reply;
  const [editing, edit] = useState(false);
  return (
    <article className="wish">
      <div className="author">
        <span className={'initial ' + (mine ? 'my' : '')}>
          {(mine ? me : peer).name.slice(0, 1).toUpperCase()}
        </span>
        <strong>{mine ? 'Vous' : peer.name}</strong>
        {!mine && <ReportButton kind="wish" id={note.id} />}
        <time dateTime={new Date(note.at).toISOString()}>{when(note.at)}</time>
      </div>
      <p>{note.text || 'Message illisible'}</p>
      {!mine && (!r || editing) && note.text ? (
        <Reply note={note} done={() => edit(false)} />
      ) : r ? (
        <div className="answered">
          <div className="between">
            <strong>{mine ? peer.name : 'Votre réponse'}</strong>
            {mine && <ReportButton kind="reply" id={note.id} rev={r.rev} />}
            {!mine && (
              <button className="textBtn" onClick={() => edit(true)}>
                <Pencil />
                Modifier
              </button>
            )}
          </div>
          {r.vote && (
            <span className={'decision ' + r.vote}>
              {r.vote === 'yes' ? (
                <>
                  <Heart fill="currentColor" />
                  Pour
                </>
              ) : (
                <>
                  <HeartCrack />
                  Contre
                </>
              )}
            </span>
          )}
          {r.text && <p>{r.text}</p>}
          {!r.text && !r.vote && <small>Réponse illisible</small>}
        </div>
      ) : (
        <small>En attente d’une réponse</small>
      )}
    </article>
  );
}
export function Wishes() {
  const { pair, peer, me, access, call, pack, toast } = useUs();
  const [text, set] = useState(''),
    [filter, show] = useState('all'),
    [size, limit] = useState(8);
  const notes = pair?.wishes || [],
    pending = notes.filter((x) => x.by !== me.id && !x.reply);
  const visible =
    filter === 'all' ? notes : filter === 'reply' ? pending : notes.filter((x) => x.by === me.id);
  async function send() {
    if (!pair) return access('pair');
    const r = await call('wish', { payload: await pack(text.trim(), 'wish') });
    set('');
    show('all');
    limit(8);
    if (!r.warning) toast('Envie partagée avec ' + peer.name + '.');
  }
  return (
    <main className="page wishes">
      <div className="sectionTitle">
        <h1>
          Nos <em>envies</em>
        </h1>
      </div>
      <section className="writeWish">
        <label htmlFor="want">De quoi as-tu envie en ce moment ?</label>
        <textarea
          id="want"
          value={text}
          onChange={(e) => set(e.target.value)}
          maxLength={320}
          rows={3}
          placeholder="Et si on regardait un film ensemble ce soir ?"
        />
        <div className="between">
          <small>{text.length} / 320</small>
          <Action disabled={!!pair && !text.trim()} run={send}>
            <Send />
            {pair ? 'Partager' : me ? 'Associer nos comptes' : 'Créer mon espace'}
          </Action>
        </div>
      </section>
      {pair && (
        <>
          <div className="wishFilters">
            {[
              ['all', 'Tout'],
              ['reply', 'À répondre'],
              ['mine', 'Mes envies'],
            ].map(([key, label]) => (
              <button
                key={key}
                onClick={() => {
                  show(key);
                  limit(8);
                }}
                aria-pressed={filter === key}
              >
                {label}
                {key === 'reply' && pending.length > 0 ? ' · ' + pending.length : ''}
              </button>
            ))}
          </div>
          {!visible.length ? (
            <div className="emptyWishes">
              <MessageCircleHeart />
              <p>
                {filter === 'reply'
                  ? 'Vous êtes à jour.'
                  : filter === 'mine'
                    ? 'Vous n’avez pas encore partagé d’envie.'
                    : 'Partage une idée. ' + peer.name + ' pourra voter pour ou contre et te répondre.'}
              </p>
            </div>
          ) : (
            visible.slice(0, size).map((w) => <Wish note={w} key={w.id} />)
          )}
          {visible.length > size && (
            <button className="textBtn showMore" onClick={() => limit(size + 8)}>
              Voir les envies précédentes
            </button>
          )}
        </>
      )}
    </main>
  );
}

// Each petal moves from its own curved trajectory onto a parametric heart.
export function Love({ text, by, close }) {
  const ref = useRef(),
    box = useRef();
  useEffect(() => {
    const el = ref.current,
      root = box.current;
    if (root.showPopover) root.showPopover();
    const c = el.getContext('2d'),
      d = Math.min(devicePixelRatio || 1, 2),
      w = el.clientWidth,
      h = el.clientHeight;
    el.width = w * d;
    el.height = h * d;
    c.scale(d, d);
    const quiet = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const petals = Array.from({ length: 460 }, (_, i) => {
      const t = (2 * Math.PI * i) / 460,
        k = Math.random(),
        r = ((i % 5 === 0 ? 0.97 : 0.72 + 0.29 * Math.sqrt(k)) * Math.min(w, h)) / 38;
      return {
        x: w / 2 + 16 * Math.sin(t) ** 3 * r,
        y:
          h * 0.45 -
          (13 * Math.cos(t) - 5 * Math.cos(t * 2) - 2 * Math.cos(t * 3) - Math.cos(t * 4)) * r,
        a: Math.random() * 6.28,
        delay: Math.random() * 0.55,
        spin: (Math.random() - 0.5) * 8,
        rad: 1 + 4 * k,
        col: ['#c31338', '#f66a85', '#fd9c9b', '#e83d61', '#9f1337', '#ffcfad'][i % 6],
      };
    });
    let frame;
    const begin = performance.now();
    function draw(now) {
      const t = quiet ? 2 : (now - begin) / 1000;
      c.clearRect(0, 0, w, h);
      const beat = 1 + (quiet ? 0 : 0.027 * Math.sin(t * 7) + 0.012 * Math.sin(t * 14));
      for (const p of petals) {
        const left = Math.max(0, 1 - (t - p.delay) / 1.05),
          out = Math.max(0, (t - 3.1 - p.delay) / 1.1);
        const u = left ** 2 + out ** 2,
          turn = p.a + u * p.spin;
        const x = w / 2 + (p.x - w / 2) * beat + Math.cos(turn) * u * w * 0.8;
        const y = h * 0.45 + (p.y - h * 0.45) * beat + Math.sin(turn) * u * h * 0.8 - out * 60;
        c.save();
        c.translate(x, y);
        c.rotate(turn + t * 0.42);
        c.globalAlpha = Math.min(1, Math.max(0, 1 - u));
        c.fillStyle = p.col;
        c.beginPath();
        c.ellipse(0, 0, p.rad, p.rad * 0.56, 0, 0, Math.PI * 2);
        c.fill();
        c.restore();
      }
      if (!quiet && t < 4.8) frame = requestAnimationFrame(draw);
    }
    draw(begin);
    const timer = setTimeout(close, quiet ? 3000 : 4550);
    return () => {
      clearTimeout(timer);
      cancelAnimationFrame(frame);
    };
  }, []);
  return (
    <button
      className="bloom"
      popover="manual"
      ref={box}
      onClick={close}
      aria-label="Fermer le mot doux"
    >
      <canvas ref={ref} aria-hidden="true" />
      <div role="status">
        <small>{by}</small>
        <strong>{text}</strong>
      </div>
      <X />
    </button>
  );
}
