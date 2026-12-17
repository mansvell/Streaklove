import React, { useState } from 'react';
import {
  Pencil,
  Heart,
  CalendarHeart,
  MapPin,
  Flower2,
  Flame,
  Cake,
  Trash2,
  CalendarDays,
  PartyPopper,
  Clock,
} from 'lucide-react';
import { useUs, Sheet, Action, useTime } from './ui';
import { PairPrompt } from './chat';
import { dateKey } from './util';
const steps = [
  ['met', 'Notre rencontre', MapPin],
  ['date', 'Premier rendez-vous', Flower2],
  ['kiss', 'Premier bisou', Heart],
  ['start', 'Début de notre relation', CalendarHeart],
  ['first', 'Premier X', Flame],
];
const validDate = (value) =>
  typeof value === 'string' &&
  /^\d{4}-\d\d-\d\d$/.test(value) &&
  Number.isFinite(Date.parse(value)) &&
  new Date(value).toISOString().slice(0, 10) === value;
const label = (value) =>
  validDate(value)
    ? new Date(value + 'T12:00').toLocaleDateString('fr-FR', { dateStyle: 'long' })
    : 'À compléter';
const get = (pair, field) => pair?.story?.[field]?.value || {};
const years = (birth, today) =>
  Number(today.slice(0, 4)) - Number(birth.slice(0, 4)) - (today.slice(5) < birth.slice(5) ? 1 : 0);
function Edit({ field, name }) {
  const { open } = useUs();
  return (
    <button
      className="round"
      aria-label={'Modifier ' + name}
      onClick={() => open('storyEdit', { field })}
    >
      <Pencil />
    </button>
  );
}
export function Together() {
  const { pair, me, peer } = useUs(),
    now = useTime(),
    today = dateKey(now);
  if (!pair)
    return (
      <PairPrompt icon={Heart} title="Nous deux">
        Reliez vos comptes pour raconter votre histoire et retrouver vos dates importantes.
      </PairPrompt>
    );
  const dates = get(pair, 'dates'),
    story = get(pair, 'story').text,
    start = dates.start;
  const days =
    validDate(start) && start <= today
      ? Math.round((Date.parse(today) - Date.parse(start)) / 86400000)
      : null;
  const timeline = steps.slice().sort(([a], [b]) => (dates[a] || 'z').localeCompare(dates[b] || 'z'));
  return (
    <main className="together page">
      <div className="together-head">
        <h1>
          Notre <em>histoire</em>
        </h1>
      </div>
      <section className="since-card">
        <div className="twin-hearts">
          <Heart />
          <Heart />
        </div>
        <Edit field="dates" name="le début de notre relation" />
        <span>
          {me.name} &amp; {peer.name}
        </span>
        <h2>
          {days === null ? (
            'Depuis quand ?'
          ) : days === 0 ? (
            'Depuis aujourd’hui'
          ) : (
            <>
              {days.toLocaleString('fr-FR')} <em>jour{days > 1 ? 's' : ''}</em>
            </>
          )}
        </h2>
        <p>
          {days === null
            ? 'Ajoutez votre date de début avec le crayon.'
            : 'Ensemble depuis le ' + label(start)}
        </p>
      </section>
      <div className="duo-profiles">
        {[me, peer].map((u) => {
          const { birthday, height } = get(pair, u.id),
            age = validDate(birthday) ? years(birthday, today) : null;
          return (
            <section className="panel" key={u.id}>
              <div className="between">
                <span className="chat-avatar">{Array.from(u.name)[0]}</span>
                <Edit field={u.id} name={'la fiche de ' + u.name} />
              </div>
              <h3>{u.name}</h3>
              <div className="facts">
                {age != null && age >= 0 && <b>{age} ans</b>}
                {height && Number(height) > 0 && (
                  <b>{(Number(height) / 100).toFixed(2).replace('.', ',')} m</b>
                )}
              </div>
              <small>
                <Cake />
                {validDate(birthday) ? label(birthday) : 'Anniversaire à ajouter'}
              </small>
            </section>
          );
        })}
      </div>
      <div className="story-panels">
        <section className="panel">
          <div className="between">
            <h2>Nos premières fois</h2>
            <Edit field="dates" name="nos dates" />
          </div>
          {timeline.map(([key, title, Icon]) => (
            <div className="milestone" key={key}>
              <span>
                <Icon />
              </span>
              <div>
                <strong>{title}</strong>
                <small>{label(dates[key])}</small>
              </div>
            </div>
          ))}
        </section>
        <section className="panel meet-story">
          <div className="between">
            <h2>Notre rencontre</h2>
            <Edit field="story" name="notre rencontre" />
          </div>
          <span aria-hidden="true">“</span>
          <p>{story || 'Où étiez-vous ? Qui a fait le premier pas ?'}</p>
        </section>
      </div>
    </main>
  );
}
export function StoryEdit({ field }) {
  const { pair, me, peer, call, pack, close, toast } = useUs();
  const [original] = useState(pair.story[field]);
  const [v, set] = useState(original?.value || {});
  const today = dateKey(useTime());
  const partner = field === me.id ? me : peer;
  const [height, setHeight] = useState(
    v.height ? (Number(v.height) / 100).toFixed(2).replace('.', ',') : '',
  );
  const change = (k) => (e) => set({ ...v, [k]: e.target.value });
  async function save() {
    let data;
    if (field === 'dates') {
      data = Object.fromEntries(steps.map(([k]) => [k, v[k] || '']));
      if (Object.values(data).some((d) => d && (!validDate(d) || d > today || d < '1900-01-01')))
        throw Error('Choisissez des dates passées ou la date du jour.');
    } else if (field === 'story') data = { text: v.text?.trim() || '' };
    else {
      const n = Number(height.trim().replace(',', '.')),
        cm = Math.round(n < 3 ? n * 100 : n);
      if (height.trim() && (!Number.isFinite(cm) || cm < 50 || cm > 260))
        throw Error('Indiquez une taille en mètres ou en centimètres.');
      if (v.birthday && (!validDate(v.birthday) || v.birthday > today || v.birthday < '1900-01-01'))
        throw Error('Vérifiez la date de naissance.');
      data = { height: height.trim() ? String(cm) : '', birthday: v.birthday || '' };
    }
    await call('story', { field, rev: original?.rev, payload: await pack(data, 'story|' + field) });
    close();
    toast('Votre histoire est à jour.');
  }
  const date = (k, title) => (
    <label key={k}>
      {title}
      <input type="date" min="1900-01-01" max={today} value={v[k] || ''} onChange={change(k)} />
    </label>
  );
  return (
    <Sheet
      title={field === 'dates' ? 'Nos dates' : field === 'story' ? 'Notre rencontre' : partner.name}
      close={close}
    >
      <div className="stack story-form">
        {field === 'dates' ? (
          steps.map(([k, title]) => date(k, title))
        ) : field === 'story' ? (
          <label>
            Comment vous êtes-vous rencontrés ?
            <textarea
              rows="7"
              maxLength={1000}
              value={v.text || ''}
              onChange={change('text')}
              placeholder="Tout a commencé…"
            />
          </label>
        ) : (
          <>
            {date('birthday', 'Date de naissance')}
            <label>
              Taille en m ou en cm
              <input
                inputMode="decimal"
                value={height}
                onChange={(e) => setHeight(e.target.value)}
                placeholder="1,82 ou 182"
                maxLength={6}
              />
            </label>
            <small>L’âge est calculé à partir de la date de naissance.</small>
          </>
        )}
        <small>Champs facultatifs, partagés entre vous deux.</small>
        <Action run={save}>Enregistrer</Action>
      </div>
    </Sheet>
  );
}
export function allPlans(pair, me, peer, year) {
  if (!pair) return [];
  const plans = pair.plans.filter((p) => p.value && validDate(p.value.date));
  const add = (date, title, field) => {
    if (!validDate(date) || year <= Number(date.slice(0, 4))) return;
    const stamp = year + date.slice(4);
    if (validDate(stamp))
      plans.push({ id: 'year-' + field, field, value: { date: stamp, title, time: '', note: '' } });
  };
  add(get(pair, 'dates').start, 'Notre anniversaire', 'dates');
  for (const u of [me, peer]) add(get(pair, u.id).birthday, 'Anniversaire de ' + u.name, u.id);
  return plans.sort((a, b) => a.value.time.localeCompare(b.value.time));
}
export function PlanRow({ plan, onDate }) {
  const { open } = useUs();
  const { title, time, note } = plan.value,
    Icon = plan.field ? PartyPopper : time ? Clock : CalendarDays;
  return (
    <button
      className="plan-row"
      aria-label={'Modifier ' + title}
      onClick={() =>
        plan.field ? open('storyEdit', { field: plan.field }) : open('planEdit', { plan, onDate })
      }
    >
      <span className="badge">
        <Icon />
      </span>
      <span>
        <strong>{title}</strong>
        <small>
          {time || 'Toute la journée'}
          {note && ' · ' + note}
        </small>
      </span>
      <Pencil />
    </button>
  );
}
export function PlanEdit({ date, plan, onDate }) {
  const { close, call, pack, toast } = useUs();
  const [v, set] = useState(plan?.value || { title: '', note: '', date, time: '' }),
    [confirm, ask] = useState(false);
  const change = (k) => (e) => set({ ...v, [k]: e.target.value });
  async function save() {
    if (!validDate(v.date) || v.date < '1900-01-01' || v.date > '2200-12-31')
      throw Error('Vérifiez la date.');
    const payload = await pack({ ...v, title: v.title.trim(), note: v.note.trim() }, 'plan');
    await call('plan', { id: plan?.id, rev: plan?.rev, payload });
    close();
    onDate(v.date);
    toast(plan ? 'Événement modifié.' : 'Événement ajouté pour vous deux.');
  }
  return (
    <Sheet
      title={confirm ? 'Supprimer cet événement ?' : plan ? 'Modifier l’événement' : 'Nouvel événement'}
      close={close}
    >
      <div className="stack story-form">
        {confirm ? (
          <>
            <p>« {plan.value.title} » sera retiré de vos deux calendriers.</p>
            <Action
              run={async () => {
                await call('removePlan', { id: plan.id, rev: plan.rev });
                close();
              }}
            >
              Supprimer pour deux
            </Action>
            <button className="textBtn" onClick={() => ask(false)}>
              Annuler
            </button>
          </>
        ) : (
          <>
            <label>
              Événement
              <input
                value={v.title}
                onChange={change('title')}
                maxLength="90"
                placeholder="Dîner en tête-à-tête"
              />
            </label>
            <label>
              Date de l’événement
              <input
                type="date"
                value={v.date}
                min="1900-01-01"
                max="2200-12-31"
                onChange={change('date')}
              />
            </label>
            <label>
              Heure (facultative, identique sur les deux appareils)
              <input type="time" value={v.time} onChange={change('time')} />
            </label>
            <label>
              Lieu ou note (facultatif)
              <textarea rows="2" value={v.note} onChange={change('note')} maxLength="500" />
            </label>
            <Action disabled={!v.title.trim() || !v.date} run={save}>
              Enregistrer
            </Action>
            {plan && (
              <button className="textBtn danger" onClick={() => ask(true)}>
                <Trash2 />
                Supprimer l’événement
              </button>
            )}
          </>
        )}
      </div>
    </Sheet>
  );
}
