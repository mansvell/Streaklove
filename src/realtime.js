import { RealtimeClient } from '@supabase/realtime-js';

// This channel is an untrusted wake-up signal. The only data source is
// the authenticated, same-origin API. Never render a broadcast payload.
export function listen({ url, key, topic }, status, refresh) {
  if (
    !/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(url) ||
    !key?.startsWith('sb_publishable_') ||
    !/^sl_[0-9a-f]{64}$/.test(topic)
  )
    return () => {};
  const socket = new RealtimeClient(url.replace('https:', 'wss:') + '/realtime/v1', {
    params: { apikey: key },
  });
  let timer,
    closed = false;
  function wake() {
    if (closed || document.hidden || timer) return;
    timer = setTimeout(() => {
      timer = null;
      if (!document.hidden && !closed) refresh();
    }, 350);
  }
  socket
    .channel(topic)
    .on('broadcast', { event: 'refresh' }, wake)
    .subscribe((state) => {
      if (closed) return;
      status(state === 'SUBSCRIBED');
      if (state === 'SUBSCRIBED') wake();
    });
  return () => {
    closed = true;
    clearTimeout(timer);
    socket.disconnect();
  };
}
