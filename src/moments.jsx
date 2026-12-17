import { PlanRow, allPlans } from './together';
import { Download } from 'lucide-react';
import { ReportButton } from './admin';
import React, { useEffect, useRef, useState } from 'react';
import {
  LockKeyhole,
  Clock,
  CalendarHeart,
  ChevronLeft,
  ChevronRight,
  Gift,
  Plus,
  Trash2,
  Pencil,
  Video,
  Camera,
  ImagePlus,
  ShieldCheck,
  Image as Frame,
  Coins,
  Maximize2,
  ZoomIn,
  ZoomOut,
  Eye,
  Heart,
  Unlock,
  X,
  Check,
} from 'lucide-react';
import { useUs, Sheet, Action, Pin, useTime } from './ui';
import { uploadVideo, downloadVideo, checkVideo, mediaType } from './video';
import { dateKey, when, clock, countdown, picture, zone } from './util';

const dt = (t) =>
  dateKey(t) + 'T' + clock(new Date(t).getHours()) + ':' + clock(new Date(t).getMinutes());
export function Marker({ gift: g }) {
  const { me, open, peer } = useUs(),
    now = useTime(),
    mine = me.id === g.by;
  const locked = !mine && (g.at > now || (g.kind === 'gps' && !g.opened && !g.released));
  const Icon = locked ? LockKeyhole : g.intimate ? ShieldCheck : g.kind !== 'calendar' ? Frame : Gift;
  return (
    <button className="entry" onClick={() => open('view', { id: g.id })}>
      <span className={'badge ' + (g.at ? 'rose' : '')}>
        <Icon />
      </span>
      <div>
        <strong>
          {g.clue ||
            (g.kind !== 'calendar'
              ? 'Souvenir'
              : g.intimate
                ? 'Surprise privée'
                : g.video
                  ? 'Surprise vidéo'
                  : 'Surprise photo')}
        </strong>
        <small>
          {mine ? 'Pour ' + peer.name : 'De ' + peer.name}
          {g.at ? ' · ' + when(g.at) : ''}
        </small>
      </div>
      <span className="tail">
        {g.revoked ? (
          'Accès retiré'
        ) : g.award > 0 ? (
          <span className="given">
            <Coins />
            {g.award}
          </span>
        ) : g.at > now ? (
          countdown(g.at - now)
        ) : g.opened ? (
          'Ouverte'
        ) : locked ? (
          'Verrouillée'
        ) : mine ? (
          'Voir'
        ) : (
          'Ouvrir'
        )}
      </span>
      <ChevronRight className="tiny" />
    </button>
  );
}
export function Calendar() {
  const { pair, me, access, peer } = useUs(),
    now = useTime(),
    today = dateKey(now);
  const [choice, choose] = useState(null),
    [filter, show] = useState('day');
  const selected = choice || today,
    d = new Date(selected + 'T12:00'),
    month = d.getMonth(),
    year = d.getFullYear(),
    days = new Date(year, month + 1, 0).getDate(),
    space = (new Date(year, month, 1).getDay() + 6) % 7;
  const gifts =
    pair?.items
      .filter((g) => g.kind === 'calendar' && (!g.until || g.until > now))
      .sort((a, b) => a.at - b.at) || [];
  const memories = pair?.items.filter((g) => g.kind !== 'calendar') || [];
  const byDay = new Map();
  for (const g of gifts) {
    const key = dateKey(g.at);
    if (!byDay.has(key)) byDay.set(key, []);
    byDay.get(key).push(g);
  }
  const list = byDay.get(selected) || [];
  const events = allPlans(pair, me, peer, year);
  const daysWithEvents = new Set(events.map((p) => p.value.date));
  const appointments = events.filter((p) => p.value.date === selected);
  function set(key) {
    choose(key);
  }
  function turn(n) {
    const date = new Date(year, month + n, 1, 12);
    set(dateKey(date).slice(0, 7) === today.slice(0, 7) ? today : dateKey(date));
  }
  function plan() {
    if (filter === 'events') return access('planEdit', { date: selected, onDate: set });
    access('compose', {
      kind: 'calendar',
      onDate: set,
      date: selected >= today ? selected : today,
    });
  }
  const dateTitle = d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' });
  return (
    <main className="page calendarPage">
      <div className="sectionTitle">
        <div>
          <h1>
            Notre <em>calendrier</em>
          </h1>
        </div>
      </div>
      <div className="columns">
        <section className="panel monthPanel">
          <div className="between">
            <button className="round" aria-label="Mois précédent" onClick={() => turn(-1)}>
              <ChevronLeft />
            </button>
            <h2 className="month" aria-live="polite">
              {d.toLocaleString('fr-FR', { month: 'long', year: 'numeric' })}
            </h2>
            <button className="round" aria-label="Mois suivant" onClick={() => turn(1)}>
              <ChevronRight />
            </button>
          </div>
          <div className="days">
            {['Lu', 'Ma', 'Me', 'Je', 'Ve', 'Sa', 'Di'].map((l) => (
              <span key={l}>{l}</span>
            ))}
            {Array.from({ length: space }, (_, i) => (
              <i key={i} />
            ))}
            {Array.from({ length: days }, (_, n) => {
              const date = new Date(year, month, n + 1, 12),
                key = dateKey(date),
                items = byDay.get(key) || [];
              return (
                <button
                  key={key}
                  className={
                    (key === selected ? 'selected ' : '') +
                    (key === today ? 'today ' : '') +
                    (key < today ? 'past ' : '') +
                    (items.length
                      ? 'hasGift ' +
                        (items.some((g) => g.by !== me.id)
                          ? items.some((g) => g.by === me.id)
                            ? 'both'
                            : 'received'
                          : 'sentDay')
                      : '')
                  }
                  aria-label={
                    date.toLocaleDateString('fr-FR', { dateStyle: 'long' }) +
                    (daysWithEvents.has(key) ? ', événement' : '') +
                    (items.length
                      ? ', ' + items.length + ' surprise' + (items.length > 1 ? 's' : '')
                      : '')
                  }
                  aria-pressed={key === selected}
                  aria-current={key === today ? 'date' : undefined}
                  onClick={() => set(key)}
                >
                  {n + 1}
                  <small>
                    {items.some((g) => g.by !== me.id) && <i />}
                    {items.some((g) => g.by === me.id) && <i className="sent" />}
                    {daysWithEvents.has(key) && <i className="event-dot" />}
                  </small>
                </button>
              );
            })}
          </div>
          <div className="legend">
            <span>
              <i />
              Pour moi
            </span>
            <span>
              <i className="sent" />
              Envoyée
            </span>
            <span>
              <i className="event-dot" />
              Événement
            </span>
            <button className="textBtn" onClick={() => set(today)}>
              Aujourd’hui
            </button>
          </div>
        </section>
        <div className="stack">
          <section className="panel stack agenda">
            <div className="filters" aria-label="Contenu du jour">
              <button aria-pressed={filter === 'day'} onClick={() => show('day')}>
                Surprises{list.length > 0 && ' · ' + list.length}
              </button>
              <button aria-pressed={filter === 'events'} onClick={() => show('events')}>
                Événements{appointments.length > 0 && ' · ' + appointments.length}
              </button>
            </div>
            <h2 aria-live="polite">{dateTitle}</h2>
            {filter === 'events' ? (
              appointments.length ? (
                <div>
                  {appointments.map((p) => (
                    <PlanRow key={p.id} plan={p} onDate={set} />
                  ))}
                </div>
              ) : (
                <p>Aucun événement ce jour-là.</p>
              )
            ) : list.length ? (
              <div>
                {list.map((g) => (
                  <Marker key={g.id} gift={g} />
                ))}
              </div>
            ) : (
              <p>Aucune surprise ce jour-là.</p>
            )}
            {(filter === 'events' || selected >= today) && (
              <button className="primary" onClick={plan}>
                <Plus />
                {filter === 'events' ? 'Ajouter un événement' : 'Programmer une surprise'}
              </button>
            )}
          </section>
          {memories.length > 0 && (
            <details className="panel">
              <summary>Souvenirs précédents</summary>
              {memories.map((g) => (
                <Marker key={g.id} gift={g} />
              ))}
            </details>
          )}
        </div>
      </div>
    </main>
  );
}
function Award({ gift: g }) {
  const { me, peer, call } = useUs();
  const [value, set] = useState(null);
  const mine = me.id === g.by;
  if (g.award !== undefined) {
    if (!g.award && mine) return null;
    return (
      <div className="given">
        <Coins />
        {g.award
          ? g.award +
            ' pièce' +
            (g.award > 1 ? 's' : '') +
            (mine ? ' reçue' : ' offerte') +
            (g.award > 1 ? 's' : '')
          : 'Vous n’avez donné aucune pièce.'}
      </div>
    );
  }
  if (mine || !g.opened) return null;
  return (
    <section className="rate">
      <div className="between">
        <strong>Des pièces pour {peer.name} ?</strong>
        <span>{value ?? '–'} / 10</span>
      </div>
      <div className="coinRow" aria-label="Nombre de pièces">
        {Array.from({ length: 10 }, (_, i) => (
          <button
            key={i}
            aria-pressed={value === i + 1}
            className={value > i ? 'lit' : ''}
            onClick={() => set(i + 1)}
            aria-label={i + 1 + ' pièce' + (i ? 's' : '')}
          >
            <span>{i + 1}</span>
          </button>
        ))}
      </div>
      <div className="between">
        <button className="textBtn" onClick={() => set(0)}>
          Ne rien donner
        </button>
        <Action disabled={value === null} run={() => call('award', { id: g.id, amount: value })}>
          {value === 0
            ? 'Confirmer 0 pièce'
            : value
              ? 'Offrir ' + value + ' pièce' + (value > 1 ? 's' : '')
              : 'Offrir'}
        </Action>
      </div>
      <small>Une seule note par surprise. Vous pouvez aussi décider plus tard.</small>
    </section>
  );
}
function Photo({ src }) {
  const viewer = useRef(),
    [zoom, setZoom] = useState(false);
  return (
    <>
      <button
        className="photoButton"
        aria-label="Agrandir la photo"
        onClick={() => {
          setZoom(false);
          viewer.current.showModal();
        }}
      >
        <img alt="Photo de la surprise" src={src} />
        <span>
          <Maximize2 />
        </span>
      </button>
      <dialog ref={viewer} aria-label="Photo en plein écran" className="lightbox">
        <div className="photoBar">
          <button
            className="round"
            aria-label={zoom ? 'Réduire' : 'Zoomer'}
            onClick={() => setZoom(!zoom)}
          >
            {zoom ? <ZoomOut /> : <ZoomIn />}
          </button>
          <button className="round" onClick={() => viewer.current.close()} aria-label="Fermer la photo">
            <X />
          </button>
        </div>
        <div className="photoScroll">
          <img
            className={zoom ? 'zoomed' : ''}
            alt="Photo agrandie"
            src={src}
            onClick={() => setZoom(!zoom)}
          />
        </div>
      </dialog>
    </>
  );
}
function Player({ file, preview = false, onError }) {
  const ref = useRef();
  useEffect(() => {
    if (!file) return;
    const url = URL.createObjectURL(file),
      node = ref.current;
    node.src = url;
    return () => {
      node.pause();
      node.removeAttribute('src');
      node.load();
      URL.revokeObjectURL(url);
    };
  }, [file]);
  return (
    <video
      ref={ref}
      controls
      playsInline
      preload="metadata"
      aria-label={preview ? 'Aperçu de la vidéo' : 'Vidéo de la surprise'}
      onError={onError}
    />
  );
}
function LocalMedia({ photo, video, change, disabled }) {
  const { toast } = useUs();
  const [loading, setLoading] = useState(false);
  const sequence = useRef(0);
  async function pick(e) {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    const i = ++sequence.current;
    setLoading(true);
    try {
      if (mediaType(f) || f.type.startsWith('video/')) {
        checkVideo(f);
        change(null, f);
      } else {
        const img = await picture(f);
        if (i === sequence.current) change(img, null);
      }
    } catch (err) {
      toast(err.message);
    } finally {
      if (i === sequence.current) setLoading(false);
    }
  }
  return (
    <div className="mediaPicker">
      <strong>Photo ou vidéo</strong>
      {photo || video ? (
        <div className="mediaPreview">
          {video ? (
            <Player
              file={video}
              preview
              onError={() => {
                toast('Vidéo illisible sur cet appareil. Essayez un MP4 en H.264.');
                change(null, null);
              }}
            />
          ) : (
            <img src={photo} alt="Aperçu de la photo" />
          )}
          <button
            className="round"
            disabled={disabled}
            onClick={() => change(null, null)}
            aria-label="Retirer le média avant publication"
          >
            <X />
          </button>
        </div>
      ) : (
        <div className="pickerRow">
          <label>
            <ImagePlus />
            Galerie
            <input
              hidden
              type="file"
              accept="image/*,video/*,.mov,.mp4,.webm"
              onChange={pick}
              disabled={disabled || loading}
            />
          </label>
          <label>
            <Camera />
            Photo
            <input
              hidden
              type="file"
              accept="image/*"
              capture="environment"
              onChange={pick}
              disabled={disabled || loading}
            />
          </label>
          <label>
            <Video />
            Filmer
            <input
              hidden
              type="file"
              accept="video/*"
              capture="environment"
              onChange={pick}
              disabled={disabled || loading}
            />
          </label>
        </div>
      )}
      <small>
        {loading
          ? 'Préparation…'
          : video
            ? 'Vidéo · ' +
              (video.size / 1000000).toFixed(1) +
              ' Mo · Le fichier original peut contenir des données de localisation.'
            : 'MP4, MOV ou WebM · 25 Mo max.'}
      </small>
    </div>
  );
}
export function Compose({ kind, date, edit: g, onDate }) {
  const { call, pack, close, me, peer, toast, pair, mediaKey } = useUs();
  const now = useTime(),
    today = dateKey(now);
  const suggestion = new Date(now + 30 * 60000);
  const [day, setDay] = useState(g?.at ? dateKey(g.at) : date && date > today ? date : today);
  const [time, select] = useState(
    g?.at
      ? dt(g.at).slice(11)
      : day > today
        ? '12:00'
        : dateKey(suggestion) === today
          ? dt(+suggestion).slice(11)
          : '23:59',
  );
  const [photo, img] = useState(null),
    [video, clip] = useState(null),
    [msg, write] = useState(''),
    [clue, hint] = useState(''),
    [intimate, lock] = useState(!!g?.intimate),
    [pin, put] = useState(''),
    [ttl, expire] = useState(0);
  const [sending, busy] = useState(false),
    [progress, tick] = useState(null),
    [issue, fail] = useState('');
  const abort = useRef();
  useEffect(() => () => abort.current?.abort(), []);
  const ok = me.adult && peer.adult;
  const at = +new Date(day + 'T' + time);
  const invalid = !day || !time || !Number.isFinite(at) || at <= now || dt(at) !== day + 'T' + time;
  async function save() {
    if (sending) return;
    fail('');
    if (invalid) {
      fail('Choisissez une date et une heure d’ouverture à venir.');
      return;
    }
    if (!g && !photo && !video) {
      fail('Choisissez une photo ou une vidéo.');
      return;
    }
    const controller = (abort.current = new AbortController());
    busy(true);
    try {
      let result;
      if (g) {
        result = await call('reschedule', { id: g.id, at, pin });
      } else {
        let uploaded = {};
        if (video) {
          tick(0);
          uploaded = await uploadVideo(video, mediaKey, pair.id, at, tick, controller.signal);
        }
        const payload = await pack({ photo, video: uploaded.video, msg: msg.trim() }, kind);
        if (controller.signal.aborted) return;
        result = await call('save', {
          kind,
          at,
          ttl,
          intimate,
          pin: pin || undefined,
          hint: clue.trim() ? await pack(clue.trim(), 'hint') : '',
          payload,
          upload: uploaded.upload,
          receipts: uploaded.receipts,
        });
      }
      onDate?.(day);
      close();
      if (!result.warning) toast(g ? 'Date modifiée.' : 'Surprise programmée.');
    } catch (e) {
      if (!controller.signal.aborted) fail(e.message);
    } finally {
      busy(false);
      tick(null);
    }
  }
  return (
    <Sheet
      title={g ? 'Reprogrammer l’ouverture' : 'Programmer une surprise'}
      close={close}
      locked={sending}
    >
      <div className="stack lighter">
        <div className="todayLine">
          <CalendarHeart />
          <span>
            Aujourd’hui,{' '}
            <strong>
              {new Date(now).toLocaleDateString('fr-FR', {
                day: 'numeric',
                month: 'long',
                year: 'numeric',
              })}
            </strong>
          </span>
        </div>
        <fieldset className="stack composition" disabled={sending}>
          <div className="dateRow">
            <label>
              Date d’ouverture
              <input
                type="date"
                lang="fr"
                min={today}
                value={day}
                onChange={(e) => setDay(e.target.value)}
              />
            </label>
            <label>
              Heure d’ouverture
              <input type="time" value={time} onChange={(e) => select(e.target.value)} />
            </label>
          </div>
          <small className="zoneText">
            {invalid ? 'Choisissez une heure à venir.' : 'Heure locale · ' + zone.replaceAll('_', ' ')}
          </small>
          {g ? (
            <small>
              Seuls la date et l’horaire peuvent être modifiés. Le média et le message restent
              identiques.
            </small>
          ) : (
            <>
              <LocalMedia
                photo={photo}
                video={video}
                disabled={sending}
                change={(p, v) => {
                  img(p);
                  clip(v);
                  fail('');
                }}
              />
              <label>
                Message à l’ouverture <small>· facultatif</small>
                <textarea
                  rows="2"
                  placeholder="Un mot pour toi…"
                  maxLength={1200}
                  value={msg}
                  onChange={(e) => write(e.target.value)}
                />
              </label>
              <details className="extra">
                <summary>Indice, durée et mode intime</summary>
                <div className="stack">
                  <label>
                    Indice visible avant l’ouverture <small>· facultatif</small>
                    <input
                      placeholder="Un détail pour éveiller sa curiosité"
                      maxLength={120}
                      value={clue}
                      onChange={(e) => hint(e.target.value)}
                    />
                  </label>
                  <label>
                    Disponibilité après l’ouverture prévue
                    <select value={ttl} onChange={(e) => expire(+e.target.value)}>
                      {[
                        [0, 'Sans expiration'],
                        [1, '1 minute'],
                        [10, '10 minutes'],
                        [60, '1 heure'],
                        [1440, '24 heures'],
                        [10080, '7 jours'],
                      ].map(([n, l]) => (
                        <option key={n} value={n}>
                          {l}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="tick">
                    <input
                      type="checkbox"
                      checked={intimate}
                      disabled={!ok}
                      onChange={(e) => {
                        lock(e.target.checked);
                        put('');
                      }}
                    />
                    Mode intime · code personnel requis
                  </label>
                  {!ok && (
                    <small>
                      Pour le mode intime, chacun doit confirmer sa majorité et son accord dans Mon
                      espace.
                    </small>
                  )}
                </div>
              </details>
            </>
          )}
          {intimate && (
            <>
              <Pin value={pin} set={put} />
              <small>Accès révocable. Une copie ou une capture reste possible.</small>
            </>
          )}
          {!g && (
            <div className="publicationNote">
              <LockKeyhole />
              <span>
                Publication définitive.
                {!!ttl &&
                  ' Disparition après ' + (ttl >= 1440 ? ttl / 1440 + ' j' : ttl + ' min') + '.'}
              </span>
            </div>
          )}
        </fieldset>
        {issue && (
          <p role="alert" className="err">
            {issue}
          </p>
        )}
        {progress !== null && (
          <div className="transfer">
            <progress value={progress} max="100" />
            <small>{progress < 100 ? 'Envoi chiffré · ' + progress + ' %' : 'Publication…'}</small>
          </div>
        )}
        <button
          type="button"
          className="primary"
          disabled={
            sending || invalid || (intimate && (!ok || pin.length !== 6)) || (!g && !photo && !video)
          }
          onClick={save}
        >
          <Heart />
          {sending ? 'Enregistrement…' : g ? 'Enregistrer la date' : 'Publier la surprise'}
        </button>
      </div>
    </Sheet>
  );
}

function LocalCopy({ data }) {
  const [file] = useState(() => {
    const type = data.clip?.type || 'image/jpeg';
    const suffix = data.clip
      ? type.includes('quicktime')
        ? 'mov'
        : type.includes('webm')
          ? 'webm'
          : 'mp4'
      : 'jpg';
    if (!data.clip && !data.photo?.startsWith('data:image/jpeg;base64,')) return null;
    try {
      const bytes =
        data.clip || Uint8Array.from(atob(data.photo.split(',')[1]), (c) => c.charCodeAt(0));
      return new File([bytes], 'StreakLove-' + Date.now() + '.' + suffix, { type });
    } catch {
      return null;
    }
  });
  if (!file) return null;
  return (
    <Action
      cls="secondary"
      run={async () => {
        if (navigator.canShare?.({ files: [file] })) {
          try {
            await navigator.share({ files: [file] });
            return;
          } catch (e) {
            if (e.name === 'AbortError') return;
          }
        }
        const link = document.createElement('a');
        link.href = URL.createObjectURL(file);
        link.download = file.name;
        document.body.append(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(link.href), 60000);
      }}
    >
      <Download />
      Enregistrer sur cet appareil
    </Action>
  );
}
export function View({ id }) {
  const { pair, me, peer, call, unpack, open, close, toast, mediaKey } = useUs(),
    now = useTime(),
    g = pair?.items.find((i) => i.id === id);
  const [data, set] = useState(null),
    [pin, put] = useState(''),
    [del, confirm] = useState(false);
  const rev = useRef(g?.rev),
    transfer = useRef(),
    [progress, tick] = useState(null),
    [videoError, playError] = useState(false);
  const invalid = !g || g.rev !== rev.current || (g.until && now >= g.until);
  const suspended = !!(g?.intimate && (!(me.adult && peer?.adult) || (g.revoked && g.by !== me.id)));
  useEffect(() => {
    if (suspended) {
      transfer.current?.abort();
      set(null);
      put('');
    }
  }, [suspended]);
  useEffect(() => {
    if (invalid) close();
  }, [!!invalid]);
  useEffect(() => {
    const hide = () => {
      if (document.hidden) {
        transfer.current?.abort();
        set(null);
        put('');
      }
    };
    document.addEventListener('visibilitychange', hide);
    return () => {
      transfer.current?.abort();
      document.removeEventListener('visibilitychange', hide);
    };
  }, []);
  if (invalid) return null;
  const mine = g.by === me.id,
    locked = !mine && g.at > now,
    blocked = suspended;
  async function reveal() {
    const controller = (transfer.current = new AbortController());
    playError(false);
    const result = await call('open', { id, pin });
    const payload = await unpack(result.payload, g.kind);
    put('');
    if (!payload || typeof payload !== 'object' || (payload.photo && typeof payload.photo !== 'string'))
      throw new Error('Contenu illisible.');
    if (controller.signal.aborted) return;
    if (g.video) {
      tick(0);
      try {
        payload.clip = await downloadVideo(
          payload.video,
          result.playback,
          id,
          mediaKey,
          pair.id,
          tick,
          controller.signal,
        );
      } finally {
        tick(null);
      }
    }
    if (!document.hidden && !controller.signal.aborted) set(payload);
  }
  return (
    <Sheet
      wide={!!data && !blocked}
      title={g.kind === 'memory' ? 'Souvenir' : mine ? 'Pour ' + peer.name : 'De ' + peer.name}
      close={close}
    >
      <div className="stack">
        {data && !blocked ? (
          <div className="reveal">
            {typeof data.photo === 'string' && data.photo.startsWith('data:image/jpeg;') && (
              <Photo src={data.photo} />
            )}
            {data.clip && <Player file={data.clip} onError={() => playError(true)} />}
            {videoError && <p className="err">Lecture vidéo indisponible sur ce navigateur.</p>}
            {typeof data.audio === 'string' && data.audio.startsWith('data:audio/') && (
              <audio controls src={data.audio} />
            )}
            {typeof data.msg === 'string' && data.msg && <p>{data.msg}</p>}
          </div>
        ) : (
          <>
            <div className="parcel">
              <div className="painting art1" />
              {locked || blocked ? <LockKeyhole /> : <Gift />}
            </div>
            {g.clue && <h3>{g.clue}</h3>}
            {g.at && <p>{when(g.at, true)}</p>}
            {g.revoked && !mine ? (
              <p>L’auteur a retiré le partage de cette surprise.</p>
            ) : g.kind === 'gps' && !g.opened && !mine && !g.released ? (
              <p>Votre partenaire peut maintenant déverrouiller ce souvenir depuis son calendrier.</p>
            ) : locked ? (
              <h2 className="center">{countdown(g.at - now)}</h2>
            ) : blocked ? (
              <p>Les deux partenaires doivent avoir activé le mode intime.</p>
            ) : (
              <>
                {g.intimate && <Pin value={pin} set={put} />}
                {progress !== null && (
                  <div className="transfer">
                    <progress value={progress} max="100" />
                    <small>Ouverture de la vidéo · {progress} %</small>
                  </div>
                )}
                <Action disabled={g.intimate && pin.length !== 6} run={reveal}>
                  <Unlock />
                  Ouvrir
                </Action>
              </>
            )}
          </>
        )}
        {data && !blocked && g.kind === 'calendar' && <Award gift={g} />}
        {data && !blocked && !g.revoked && !g.until && !g.intimate && g.kind === 'calendar' && (
          <LocalCopy data={data} />
        )}
        {data && !blocked && !mine && <ReportButton kind="media" id={id} long />}
        {!!g.until && <small>Disparition dans {countdown(g.until - now)}</small>}
        {g.kind === 'calendar' && (
          <small>
            Publiée le {when(g.created, true)} · {g.video ? 'Vidéo' : 'Photo'}
          </small>
        )}
        {mine && g.kind === 'calendar' && (
          <>
            {!g.opened && g.at > now && !g.revoked && !g.until && (
              <button className="secondary" onClick={() => open('compose', { kind: g.kind, edit: g })}>
                <Pencil />
                Modifier la date et l’heure
              </button>
            )}
            {g.intimate &&
              (g.revoked ? (
                <small>Le partage avec votre partenaire est retiré.</small>
              ) : del ? (
                <Action
                  cls="secondary danger"
                  run={async () => {
                    await call('withdraw', { id });
                    close();
                    toast('Accès retiré. Le média est conservé.');
                  }}
                >
                  Confirmer le retrait du partage
                </Action>
              ) : (
                <button className="textBtn danger" onClick={() => confirm(true)}>
                  Retirer l’accès à mon partenaire
                </button>
              ))}
          </>
        )}
        {mine && g.kind === 'gps' && !g.opened && !g.released && (
          <Action cls="secondary" run={() => call('releaseMemory', { id })}>
            <Unlock />
            Déverrouiller pour {peer.name}
          </Action>
        )}
        {mine &&
          g.kind !== 'calendar' &&
          (del ? (
            <Action
              cls="secondary danger"
              run={async () => {
                const r = await call('delete', { id });
                close();
                if (!r.warning) toast('Accès retiré.');
              }}
            >
              Confirmer la suppression définitive
            </Action>
          ) : (
            <button className="textBtn danger" onClick={() => confirm(true)}>
              <Trash2 />
              Supprimer et révoquer
            </button>
          ))}
      </div>
    </Sheet>
  );
}
