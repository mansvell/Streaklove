import { removeMessage } from './social.js';
// Build an explicit list of metadata. Never serialize a user, gift or event object to staff.
const reportKey = (row) => row.kind + ':' + row.id + (row.kind === 'reply' ? ':' + row.rev : '');
function rows(p) {
  const result = [];
  function add(kind, id, by, at, rev = '', extra = {}) {
    const row = { pair: p.id, kind, id, by, at, rev, ...extra };
    const report = p.reports?.[reportKey(row)];
    if (report) row.report = { at: report.at, reason: report.reason };
    result.push(row);
  }
  for (const m of p.messages || []) add('chat', m.id, m.by, m.at);
  for (const g of p.items)
    add('media', g.id, g.by, g.created || g.at || p.since, g.rev || '', {
      video: !!g.video,
      scheduled: g.at || null,
    });
  for (const e of p.events) if (e.type === 'signal') add('signal', e.id, e.by, e.at);
  for (const w of p.wishes || []) {
    add('wish', w.id, w.by, w.at, w.reply?.rev || '', { hasReply: !!w.reply });
    if (w.reply)
      add(
        'reply',
        w.id,
        p.members.find((u) => u !== w.by),
        w.reply.at,
        w.reply.rev,
      );
  }
  return result;
}
export function flagItem(p, b, me, t, check) {
  const items = rows(p);
  const row = items.find((r) => r.kind === b.kind && r.id === b.id);
  check(row && row.by !== me.id, 'Envoi introuvable.', 404);
  check(
    row.kind !== 'reply' || row.rev === b.rev,
    'La réponse a changé. Vérifiez la nouvelle version.',
    409,
  );
  check(['spam', 'abuse', 'private', 'other'].includes(b.reason), 'Choisissez un motif.');
  const keep = {};
  for (const item of items) if (item.report) keep[reportKey(item)] = item.report;
  keep[reportKey(row)] ??= { at: t, reason: b.reason };
  p.reports = keep;
}
export function dashboard(db, b, check) {
  const users = db.users.map(({ id, name, handle, created }) => ({
    id,
    name,
    handle,
    created: created || null,
    paired: db.pairs.some((p) => p.members.includes(id)),
  }));
  const records = db.pairs.flatMap(rows);
  const files = records.filter((r) => r.kind === 'media').length;
  const stats = {
    users: users.length,
    pairs: db.pairs.length,
    files,
    messages: records.length - files,
    reports: records.filter((r) => r.report).length,
  };
  const filter = b.filter || 'all';
  check(
    [
      'all',
      'reports',
      'chat',
      'messages',
      'media',
      'wish',
      'reply',
      'signal',
      'video',
      'photo',
    ].includes(filter),
  );
  const exact = typeof b.query === 'string' && b.query.trim().startsWith('@');
  const query =
    typeof b.query === 'string' ? b.query.trim().toLowerCase().slice(0, 80).replace(/^@/, '') : '';
  const matches = new Set(
    users
      .filter((u) =>
        exact
          ? u.handle === query
          : (u.name + ' ' + u.handle + ' ' + u.id).toLowerCase().includes(query),
      )
      .map((u) => u.id),
  );
  const date = b.date;
  if (date)
    check(
      typeof date === 'number' &&
        Number.isFinite(date) &&
        Number.isFinite(b.end) &&
        b.end > date &&
        b.end - date <= 26 * 3600000,
    );
  const selected = records.filter(
    (r) =>
      (!date || (r.at >= date && r.at < b.end)) &&
      (!query || matches.has(r.by) || (!exact && r.id.includes(query))) &&
      (filter === 'all' ||
        filter === r.kind ||
        (filter === 'reports' && r.report) ||
        (filter === 'messages' && r.kind !== 'media') ||
        (r.kind === 'media' && filter === (r.video ? 'video' : 'photo'))),
  );
  selected.sort(
    (a, b) =>
      (filter === 'reports' ? b.report.at - a.report.at : b.at - a.at) || a.id.localeCompare(b.id),
  );
  const start = Number.isSafeInteger(b.start) && b.start >= 0 ? b.start : 0;
  return {
    stats,
    users,
    items: selected.slice(start, start + 40),
    count: selected.length,
    log: db.staff.log || [],
    pending: db.cleanup?.length || 0,
  };
}
export function moderate(db, b, t, { check, effects, removeEntry, id }) {
  const log = (kind, target) => {
    db.staff.log = [{ action: b.op, kind, id: target, at: t }, ...(db.staff.log || [])].slice(0, 80);
  };
  if (b.op === 'adminRetry') {
    for (const e of (db.cleanup || []).slice(0, 10)) effects.push({ op: 'purge', job: e.job });
    return;
  }
  check(['adminDismiss', 'adminRemove'].includes(b.op));
  const p = db.pairs.find((p) => p.id === b.pair);
  const row = p && rows(p).find((r) => r.kind === b.kind && r.id === b.id);
  check(row, 'Ce contenu n’est plus disponible.', 404);
  check(row.rev === b.rev && row.by === b.by, 'Le contenu a changé. Actualisez la liste.', 409);
  if (b.op === 'adminDismiss') {
    check(row.report && row.report.at === b.reportAt, 'Signalement introuvable.', 404);
    delete p.reports[reportKey(row)];
  } else {
    if (row.kind === 'chat') {
      removeMessage(
        p,
        p.messages.find((m) => m.id === row.id),
      );
    } else if (row.kind === 'media') {
      const item = p.items.find((g) => g.id === row.id);
      removeEntry(p, item, t);
      const job = id();
      (db.cleanup ??= []).push({ job, file: item.file, stream: item.stream });
      effects.push({ op: 'purge', job });
      p.events = p.events.filter((e) => e.ref !== row.id);
    } else if (row.kind === 'signal') {
      p.events = p.events.filter((e) => e.id !== row.id);
      if (p.favorites?.[row.by])
        p.favorites[row.by] = p.favorites[row.by].filter((f) => f.id !== row.id);
    } else if (row.kind === 'wish') {
      p.wishes = p.wishes.filter((w) => w.id !== row.id);
      p.events = p.events.filter((e) => e.ref !== row.id);
      if (row.hasReply) delete p.reports?.['reply:' + row.id + ':' + row.rev];
    } else {
      const note = p.wishes.find((w) => w.id === row.id);
      delete note.reply;
      p.events = p.events.filter((e) => !(e.ref === row.id && e.type === 'reply'));
    }
    delete p.reports?.[reportKey(row)];
  }
  log(row.kind, row.id);
}
