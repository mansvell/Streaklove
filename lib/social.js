// Content stays encrypted on the devices. Only the envelope participates in access checks.
export const historySize = 150;
export function socialState(p, me, version) {
  const chatRev = p.chatRev || 'empty';
  return {
    chatRev,
    story: p.story || {},
    plans: p.plans || [],
    ...(version === chatRev
      ? {}
      : {
          messages: (p.messages || []).filter((m) => m.hidden !== me.id).map(({ hidden, ...m }) => m),
        }),
  };
}
export function removeMessage(p, message) {
  p.messages = p.messages.filter((m) => m !== message);
  p.chatRev = String(Number(p.chatRev || 0) + 1);
  delete p.reports?.['chat:' + message.id];
}
export function socialAction(p, me, b, t, { id, cipher, check, notify }) {
  const { op, payload } = b;
  if (op === 'chat') {
    check(cipher(payload, 6000), 'Message trop long ou invalide.');
    check(typeof b.id === 'string' && /^[a-f0-9]{32}$/.test(b.id));
    const list = (p.messages ??= []);
    const duplicate = list.find((m) => m.id === b.id);
    if (duplicate) {
      check(duplicate.by === me.id && duplicate.payload === payload, 'Envoi déjà traité.', 409);
      return;
    }
    check(!list.slice(-10).some((m) => m.by === me.id && t - m.at < 350), 'Attendez un instant.', 429);
    check(list.length < 10000, 'Limite de cet espace atteinte. Supprimez d’anciens messages.');
    if (b.replyTo != null)
      check(
        list.some((m) => m.id === b.replyTo && m.hidden !== me.id),
        'Le message cité a été supprimé.',
        409,
      );
    list.push({ id: b.id, by: me.id, at: t, payload, replyTo: b.replyTo ?? null });
    if (list.length > historySize) delete list[list.length - historySize - 1].payload;
    p.chatRev = String(Number(p.chatRev || 0) + 1);
    notify('chat', b.id);
  } else if (op === 'removeChat') {
    const m = p.messages?.find((m) => m.id === b.id);
    check(m && m.hidden !== me.id, 'Message introuvable.', 404);
    if (b.mineOnly === true) {
      check(m.by !== me.id, 'Action réservée au destinataire.', 403);
      m.hidden = me.id;
      p.chatRev = String(Number(p.chatRev || 0) + 1);
    } else {
      check(m.by === me.id, 'Seul l’auteur peut supprimer pour deux.', 403);
      removeMessage(p, m);
    }
  } else if (op === 'story') {
    check(['dates', 'story', ...p.members].includes(b.field), 'Rubrique invalide.');
    check(cipher(payload, 6800));
    const story = (p.story ??= {});
    check(
      (story[b.field]?.rev ?? null) === (b.rev ?? null),
      'Cette rubrique a changé. Rouvrez-la pour continuer.',
      409,
    );
    story[b.field] = { payload, rev: id() };
  } else if (op === 'plan' || op === 'removePlan') {
    const plans = (p.plans ??= []);
    const old = plans.find((x) => x.id === b.id);
    if (b.id != null || op === 'removePlan') {
      check(old, 'Événement introuvable.', 404);
      check(old.rev === b.rev, 'Événement modifié. Rouvrez-le pour continuer.', 409);
    }
    if (op === 'removePlan') {
      p.plans = plans.filter((x) => x !== old);
      return;
    }
    check(cipher(payload, 4500));
    if (old) Object.assign(old, { payload, rev: id() });
    else {
      check(plans.length < 500, 'Limite de 500 événements atteinte.');
      plans.push({ id: id(), by: me.id, payload, rev: id() });
    }
  }
}
