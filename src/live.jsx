import React, { useEffect, useRef, useState } from 'react';
import { Radio, Pointer, Heart } from 'lucide-react';
import { useUs, Action } from './ui';
import { req, chime } from './util';
// Pair-only ephemeral signaling. A direct data channel carries pointer samples when ICE succeeds.
export function usePresence(pair, me, tab, point, partner) {
  const [present, set] = useState(null),
    [fast, direct] = useState(false);
  const wire = useRef(null);
  useEffect(() => {
    set(null);
    direct(false);
    partner.current = null;
    if (!pair || tab === 'radio') return;
    const touch = tab === 'touch',
      leader = pair.members[0] === me.id;
    let closed = false,
      timer,
      conn,
      link = '',
      remoteId = '',
      epoch = 0,
      stamp = 0,
      was = false;
    const waitIce = async (pc) => {
      if (pc.iceGatheringState !== 'complete')
        await new Promise((r) => {
          const t = setTimeout(r, 2800);
          pc.onicegatheringstatechange = () => {
            if (pc.iceGatheringState === 'complete') {
              clearTimeout(t);
              r();
            }
          };
        });
    };
    function channel(ch) {
      ch.onopen = () => {
        if (closed) return;
        wire.current = ch;
        direct(true);
        ch.send(JSON.stringify(point.current));
      };
      ch.onmessage = (e) => {
        if (closed || typeof e.data !== 'string' || e.data.length > 90) return;
        try {
          const p = JSON.parse(e.data);
          if (
            p === null ||
            (Array.isArray(p) &&
              p.length === 2 &&
              p.every((n) => Number.isFinite(n) && n >= 0 && n <= 1))
          )
            partner.current = p;
        } catch {}
      };
      ch.onclose = () => {
        if (wire.current === ch) {
          wire.current = null;
          partner.current = null;
          direct(false);
        }
      };
    }
    async function connect(data) {
      if (!window.RTCPeerConnection) return;
      let remote;
      try {
        remote = JSON.parse(data || 'null');
      } catch {
        return;
      }
      if (leader && conn) {
        if (remote?.answer === remoteId && !conn.remoteDescription)
          await conn.setRemoteDescription(remote.sdp);
        if (
          conn.connectionState !== 'failed' &&
          conn.connectionState !== 'disconnected' &&
          (wire.current || Date.now() - epoch < 20000)
        )
          return;
      }
      if (!leader && (!remote?.offer || remote.offer === remoteId)) return;
      conn?.close();
      link = '';
      epoch = Date.now();
      const pc = (conn = new RTCPeerConnection({
        iceServers: [{ urls: 'stun:stun.l.google.com:19302' }],
      }));
      remoteId = leader ? crypto.randomUUID() : remote.offer;
      if (leader) {
        channel(pc.createDataChannel('touch', { ordered: true, maxPacketLifeTime: 500 }));
        await pc.setLocalDescription(await pc.createOffer());
      } else {
        pc.ondatachannel = (e) => channel(e.channel);
        await pc.setRemoteDescription(remote.sdp);
        await pc.setLocalDescription(await pc.createAnswer());
      }
      await waitIce(pc);
      if (!closed)
        link = JSON.stringify({ [leader ? 'offer' : 'answer']: remoteId, sdp: pc.localDescription });
    }
    let connecting = false;
    async function pulse() {
      if (closed || document.hidden) return;
      try {
        if (wire.current?.readyState === 'open') wire.current.send(JSON.stringify(point.current));
        const r = await req('pulse', {
          pair: pair.id,
          space: tab,
          point: touch && !wire.current ? point.current : null,
          rtc: link,
        });
        if (closed) return;
        const o = r.other;
        set(o?.space || null);
        was = o?.space === 'touch' && r.now - o.at < 12500;
        if (touch) {
          if (!wire.current) partner.current = was && r.now - o.at < 2000 ? o.point : null;
          if (was && !connecting) {
            connecting = true;
            connect(o.rtc)
              .catch(() => {})
              .finally(() => {
                connecting = false;
              });
          }
          if (!was && conn) {
            conn.close();
            conn = null;
            link = '';
            remoteId = '';
            partner.current = null;
          }
        }
      } catch {
        if (closed) return;
        set(null);
        partner.current = null;
        was = false;
      }
      if (!closed)
        timer = setTimeout(
          pulse,
          touch
            ? wire.current
              ? 3100
              : was
                ? point.current || partner.current
                  ? 120
                  : 650
                : 1600
            : 10500,
        );
    }
    function visible() {
      clearTimeout(timer);
      if (document.hidden) {
        point.current = null;
        partner.current = null;
        set(null);
        if (wire.current?.readyState === 'open') wire.current.send('null');
      } else pulse();
    }
    pulse();
    document.addEventListener('visibilitychange', visible);
    return () => {
      closed = true;
      point.current = null;
      partner.current = null;
      conn?.close();
      wire.current = null;
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', visible);
    };
  }, [pair?.id, me?.id, tab]);
  function send(p) {
    point.current = p;
    if (wire.current?.readyState === 'open' && wire.current.bufferedAmount < 8000)
      wire.current.send(JSON.stringify(p));
  }
  return { present, fast, send };
}
export function Touch() {
  const { pair, peer, point, partner, fast, present, send, access, toast, call } = useUs();
  const canvas = useRef(null);
  const [stage, change] = useState('idle');
  useEffect(() => {
    const el = canvas.current,
      c = el.getContext('2d');
    let frame,
      hit = false,
      particles = [],
      last = -1000,
      since = 0,
      complete = false,
      mode = 'idle';
    const quiet = matchMedia('(prefers-reduced-motion: reduce)').matches;
    function paint(t) {
      frame = requestAnimationFrame(paint);
      const ratio = Math.min(2, window.devicePixelRatio || 1),
        w = el.clientWidth,
        h = el.clientHeight;
      if (!w || !h) return;
      if (el.width !== Math.floor(w * ratio) || el.height !== Math.floor(h * ratio)) {
        el.width = w * ratio;
        el.height = h * ratio;
      }
      c.setTransform(ratio, 0, 0, ratio, 0, 0);
      c.clearRect(0, 0, w, h);
      const a = point.current,
        b = partner.current;
      function glow(x, y, r, color) {
        const g = c.createRadialGradient(x, y, 0, x, y, r);
        g.addColorStop(0, color);
        g.addColorStop(1, color.slice(0, 7) + '00');
        c.fillStyle = g;
        c.fillRect(x - r, y - r, 2 * r, 2 * r);
      }
      for (let i = 0; i < 75; i++) {
        c.fillStyle = 'rgba(226,122,128,' + (0.35 + Math.sin(t / 800 + i) * 0.3) + ')';
        c.fillRect((35.8 * i * i + 12) % w, (41 * i + 0.005 * t) % h, 1.5, 1.5);
      }
      const cross = a && b && Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.095;
      if (!cross) {
        since = 0;
        complete = false;
      } else if (!hit) since = t;
      const progress = cross ? Math.min(1, (t - since) / 2000) : 0;
      const next =
        progress === 1
          ? 'heart'
          : cross
            ? 'hold'
            : a && b
              ? 'near'
              : a
                ? 'wait'
                : b
                  ? 'follow'
                  : 'idle';
      if (next !== mode) {
        mode = next;
        change(next);
      }
      if (a && b && !cross) {
        c.save();
        c.beginPath();
        c.moveTo(a[0] * w, a[1] * h);
        c.lineTo(b[0] * w, b[1] * h);
        c.strokeStyle = '#9f284684';
        c.lineWidth = 2;
        c.setLineDash([3, 8]);
        c.lineDashOffset = quiet ? 0 : -t / 60;
        c.stroke();
        c.restore();
      }
      if (cross && !hit) chime(0);
      if (progress === 1 && !complete && t - last > 900) {
        complete = true;
        last = t;
        chime(1);
        call('meet').catch(() => {});
        for (let n = 0; n < (quiet ? 0 : 85); n++)
          particles.push({
            x: a[0] * w,
            y: a[1] * h,
            v: Math.random() * 5 + 1,
            d: Math.random() * 6.28,
            life: 1,
          });
      }
      hit = cross;
      if (cross) glow(a[0] * w, a[1] * h, w, '#f65c6788');
      for (const [p, col] of [
        [a, '#f63c4a'],
        [b, '#7744b4'],
      ]) {
        if (!p) continue;
        const x = p[0] * w,
          y = p[1] * h;
        glow(x, y, 100, col + 'be');
        glow(x, y, 39, col + 'ff');
        for (let n = 0; n < 3; n++) {
          c.strokeStyle = col + '85';
          c.lineWidth = 1.2;
          c.beginPath();
          c.arc(x, y, 21 + 13 * n + Math.sin(t / 400) * 4, 0, 7);
          c.stroke();
        }
        c.fillStyle = 'white';
        c.beginPath();
        c.arc(x, y, 8, 0, 7);
        c.fill();
      }
      if (cross) {
        c.save();
        const x = ((a[0] + b[0]) * w) / 2,
          y = ((a[1] + b[1]) * h) / 2;
        c.translate(x, y);
        c.strokeStyle = '#fff';
        c.lineWidth = 4;
        c.lineCap = 'round';
        c.beginPath();
        c.arc(0, 0, 58, -Math.PI / 2, Math.PI * (progress * 2 - 0.5));
        c.stroke();
        if (complete) {
          const beat = quiet ? 1 : 1 + 0.07 * Math.sin((t - since) / 105);
          c.scale(beat, beat);
          c.beginPath();
          c.moveTo(0, 33);
          c.bezierCurveTo(-72, -12, -22, -52, 0, -23);
          c.bezierCurveTo(22, -52, 72, -12, 0, 33);
          c.fillStyle = '#fffcfb';
          c.fill();
        }
        c.restore();
      }
      for (const p of particles) {
        p.x += p.v * Math.cos(p.d);
        p.y += p.v * Math.sin(p.d);
        p.v *= 0.966;
        p.life -= 0.016;
        c.fillStyle = 'rgba(187,27,42,' + p.life + ')';
        c.fillRect(p.x, p.y, 3, 3);
      }
      particles = particles.filter((p) => p.life > 0);
    }
    frame = requestAnimationFrame(paint);
    return () => cancelAnimationFrame(frame);
  }, [pair?.id]);
  function move(e) {
    if (!elCaptured(e)) return;
    const r = canvas.current.getBoundingClientRect();
    const clamp = (x) => Math.min(1, Math.max(x, 0));
    send([clamp((e.clientX - r.left) / r.width), clamp((e.clientY - r.top) / r.height)]);
  }
  const elCaptured = (e) => e.currentTarget.hasPointerCapture(e.pointerId);
  return (
    <div className="page">
      <div className="sectionTitle">
        <div>
          <h1>
            Live <em>Touch</em>
          </h1>
          <p>
            {peer && present === 'touch'
              ? peer.name + ' est ici · ' + (fast ? 'Connexion directe' : 'Synchronisation réseau')
              : 'Invitez votre partenaire, puis ouvrez Live Touch en même temps.'}
          </p>
        </div>
        <Action
          run={async () => {
            if (!pair) return access('pair');
            const r = await call('invite');
            if (!r.warning) toast('Invitation envoyée.');
          }}
        >
          <Radio />
          Inviter {peer?.name || 'mon partenaire'}
        </Action>
      </div>
      <div className="touchZone">
        <canvas
          ref={canvas}
          aria-label="Zone de rencontre tactile"
          onPointerDown={(e) => {
            if (!pair) return access('pair');
            e.currentTarget.setPointerCapture(e.pointerId);
            move(e);
          }}
          onPointerMove={move}
          onLostPointerCapture={() => send(null)}
          onPointerUp={() => send(null)}
          onPointerCancel={() => send(null)}
        />
        {stage === 'idle' && (
          <div className="touchGuide">
            <Pointer />
            <small>{pair ? 'Maintenez un doigt ici' : 'Associez vos comptes pour jouer'}</small>
          </div>
        )}
      </div>
      <div className="touchStatus" role="status">
        <Heart fill={stage === 'heart' ? 'currentColor' : 'none'} />
        {
          {
            idle: 'Faites se rejoindre les points pendant 2 secondes.',
            near: 'Suivez le trait pour vous rejoindre.',
            hold: 'Restez ensemble…',
            heart: 'Un seul cœur, deux écrans.',
            wait: 'Gardez votre doigt posé pour guider votre partenaire.',
            follow: 'Touchez le point violet de votre partenaire.',
          }[stage]
        }
      </div>
      <div className="legend touchLegend">
        <span>
          <i className="sent" />
          Vous
        </span>
        <span>
          <i />
          {peer?.name || 'Partenaire'}
        </span>
      </div>
      <small className="mapText">
        À deux dans Touch, une connexion directe peut révéler votre adresse IP au partenaire. En cas
        d’échec, les positions transitent par le serveur avec plus de latence.
      </small>
    </div>
  );
}
