import { makeRelay } from './relay';
import React, { useEffect, useRef, useState } from 'react';
import { Mic, Radio, Volume2, ArrowLeft, Bell, Power, LoaderCircle } from 'lucide-react';
import { useUs, Action } from './ui';
import { req } from './util';
import { PairPrompt } from './chat';
const waitIce = (pc) =>
  new Promise((resolve) => {
    if (pc.iceGatheringState === 'complete') return resolve();
    const timer = setTimeout(resolve, 3000);
    pc.onicegatheringstatechange = () => {
      if (pc.iceGatheringState === 'complete') {
        clearTimeout(timer);
        resolve();
      }
    };
  });
export function Walkie() {
  const { pair } = useUs();
  if (!pair)
    return (
      <PairPrompt icon={Radio} title="Talkie-walkie">
        Associez vos comptes pour vous parler en direct.
      </PairPrompt>
    );
  return <Station />;
}
function Station() {
  const { pair, peer, me, call, pack, unpack, toast, go } = useUs();
  const audio = useRef(),
    session = useRef(),
    held = useRef(null);
  const [phase, set] = useState('idle'),
    [speaking, talk] = useState(false),
    [incoming, hear] = useState(false),
    [problem, fail] = useState(''),
    [blocked, allow] = useState(false);
  const leader = pair.members[0] === me.id;
  function mute() {
    const s = session.current;
    held.current = null;
    if (s) {
      clearTimeout(s.limit);
      if (s.track) s.track.enabled = false;
      s.relay?.gate(false);
      if (s.line?.readyState === 'open') s.line.send('off');
    }
    talk(false);
  }
  function leave(reason = '') {
    const s = session.current;
    mute();
    session.current = null;
    if (s) {
      clearTimeout(s.timer);
      clearTimeout(s.connectTimer);
      s.cancel.abort();
      s.track?.stop();
      s.audio?.close().catch(() => {});
      s.pc?.close();
      req('pulse', { pair: pair.id, space: 'home' }).catch(() => {});
    }
    if (audio.current) audio.current.srcObject = null;
    set('idle');
    hear(false);
    fail(reason);
    allow(false);
  }
  useEffect(() => {
    const hide = () => {
      if (document.hidden && session.current) leave('Micro coupé. Rejoignez à nouveau le canal.');
    };
    const exit = () => leave();
    window.addEventListener('blur', mute);
    window.addEventListener('pagehide', exit);
    window.addEventListener('pointerup', mute);
    window.addEventListener('pointercancel', mute);
    document.addEventListener('visibilitychange', hide);
    return () => {
      window.removeEventListener('blur', mute);
      window.removeEventListener('pagehide', exit);
      window.removeEventListener('pointerup', mute);
      window.removeEventListener('pointercancel', mute);
      document.removeEventListener('visibilitychange', hide);
      leave();
    };
  }, []);
  async function listen() {
    const s = session.current;
    try {
      if (s?.relay) await s.audio.resume();
      else await audio.current.play();
      if (s === session.current) allow(false);
    } catch {
      if (s === session.current) allow(true);
    }
  }
  function press(token) {
    const s = session.current;
    if (
      held.current !== null ||
      !s ||
      (!s.relay && s.line?.readyState !== 'open') ||
      s.receiving ||
      s.track.readyState !== 'live'
    )
      return;
    held.current = token;
    if (s.relay) {
      s.audio.resume().catch(() => allow(true));
      s.relay.gate(true);
    } else s.line.send('on');
    s.track.enabled = true;
    talk(true);
    s.limit = setTimeout(mute, 30000);
  }
  async function start() {
    if (session.current) return;
    if (!navigator.mediaDevices?.getUserMedia) {
      fail('Micro indisponible. Ouvrez StreakLove dans un navigateur compatible en HTTPS.');
      return;
    }
    const s = (session.current = {
      id: crypto.randomUUID(),
      cancel: new AbortController(),
      last: Date.now(),
    });
    const active = () => session.current === s;
    fail('');
    set('permission');
    try {
      try {
        s.audio = new AudioContext();
        s.audio.resume().catch(() => {});
      } catch {}
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true },
        video: false,
      });
      if (!active() || document.hidden) {
        stream.getTracks().forEach((t) => t.stop());
        if (active()) leave();
        return;
      }
      s.track = stream.getAudioTracks()[0];
      s.track.enabled = false;
      s.track.onended = () => {
        if (active()) leave('Micro interrompu. Reconnectez-vous.');
      };
      set('waiting');
      async function relay() {
        if (!active() || s.fallback) return;
        s.fallback = true;
        clearTimeout(s.connectTimer);
        mute();
        s.receiving = false;
        hear(false);
        set('connecting');
        const prev = s.pc;
        s.pc = null;
        s.line = null;
        prev?.close();
        audio.current.srcObject = null;
        try {
          s.out = await pack({ from: s.id, to: s.remote, relay: true }, 'radio|' + me.id);
          if (!active()) return;
          s.relay = await makeRelay(
            s,
            pack,
            unpack,
            active,
            (on) => {
              s.receiving = on;
              hear(on);
            },
            () => {
              if (active()) leave('Erreur de transmission.');
            },
            allow,
          );
          if (active())
            s.connectTimer = setTimeout(() => {
              if (active() && !s.relayReady) leave('Votre partenaire ne répond pas. Rouvrez le canal.');
            }, 15000);
        } catch {
          if (active())
            leave(
              'La liaison directe et le relais sont indisponibles. Changez de réseau puis réessayez.',
            );
        }
      }
      async function connect(token) {
        if (!window.RTCPeerConnection) {
          await relay();
          return;
        }
        const pc = (s.pc = new RTCPeerConnection({
          iceServers: [{ urls: 'stun:stun.l.google.com:19302' }],
        }));
        pc.addTrack(s.track, stream);
        const ok = () => active() && s.pc === pc;
        pc.ontrack = ({ track }) => {
          if (ok()) {
            audio.current.srcObject = new MediaStream([track]);
            listen();
          }
        };
        pc.onconnectionstatechange = () => {
          if (ok() && ['disconnected', 'failed', 'closed'].includes(pc.connectionState)) relay();
        };
        function line(ch) {
          s.line = ch;
          ch.onopen = () => {
            if (ok()) {
              clearTimeout(s.connectTimer);
              set('ready');
            }
          };
          ch.onclose = () => {
            if (ok()) leave('Canal fermé. Le micro est coupé.');
          };
          ch.onmessage = ({ data }) => {
            if (!ok()) return;
            if (data === 'on' && held.current !== null && !leader) mute();
            s.receiving = data === 'on';
            hear(s.receiving);
          };
        }
        set('connecting');
        s.connectTimer = setTimeout(() => {
          if (ok()) relay();
        }, 12000);
        if (leader) {
          line(pc.createDataChannel('radio'));
          await pc.setLocalDescription(await pc.createOffer());
        } else {
          pc.ondatachannel = (e) => {
            if (ok()) line(e.channel);
          };
          await pc.setRemoteDescription(token.sdp);
          await pc.setLocalDescription(await pc.createAnswer());
        }
        await waitIce(pc);
        if (ok() && !pc.localDescription.sdp.includes('a=candidate:')) {
          await relay();
          return;
        }
        if (ok()) {
          const out = await pack(
            { from: s.id, to: token.from, sdp: pc.localDescription.toJSON() },
            'radio|' + me.id,
          );
          if (ok()) s.out = out;
        }
      }
      s.out = await pack({ from: s.id }, 'radio|' + me.id);
      async function poll() {
        if (!active()) return;
        if (document.hidden) {
          leave();
          return;
        }
        try {
          const r = await req(
            'pulse',
            {
              pair: pair.id,
              space: 'radio',
              rtc: s.out,
              frames: s.relay?.send(),
              after: s.relay?.after,
            },
            s.cancel.signal,
          );
          if (!active()) return;
          const o = r.other;
          if (s.remote && o && o.space !== 'radio') {
            leave('Votre partenaire a quitté le canal.');
            return;
          }
          if (o?.space === 'radio' && o.rtc && r.now - o.at < 11000) {
            const token = await unpack(o.rtc, 'radio|' + peer.id);
            if (!active()) return;
            if (s.remote && s.remote !== token.from) {
              leave('Le canal a changé. Reconnectez-vous.');
              return;
            }
            if (token.relay && token.to === s.id) {
              s.remote = token.from;
              if (!s.fallback) await relay();
              if (s.relay && active()) {
                if (!s.relayReady) {
                  s.relayReady = true;
                  clearTimeout(s.connectTimer);
                  set('relay');
                }
                await s.relay.receive(o.frames, o.after);
              }
            } else if (
              !s.fallback &&
              !s.pc &&
              (leader || (token.to === s.id && token.sdp?.type === 'offer'))
            ) {
              s.remote = token.from;
              await connect(token).catch(relay);
            } else if (
              leader &&
              s.pc &&
              !s.pc.remoteDescription &&
              token.to === s.id &&
              token.sdp?.type === 'answer'
            ) {
              await s.pc.setRemoteDescription(token.sdp);
            }
            s.last = Date.now();
          } else if ((s.pc || s.fallback) && Date.now() - s.last > 15000) {
            leave('Votre partenaire a quitté le canal.');
            return;
          }
          s.failures = 0;
        } catch (e) {
          if (!active()) return;
          s.failures = (s.failures || 0) + 1;
          if (s.failures > 3 || [401, 409].includes(e.status)) {
            leave('Connexion indisponible. Rejoignez à nouveau le canal.');
            return;
          }
        }
        if (active())
          s.timer = setTimeout(poll, s.relay ? 420 : s.line?.readyState === 'open' ? 3200 : 900);
      }
      poll();
    } catch (e) {
      if (active())
        leave(
          e.name === 'NotAllowedError'
            ? 'Autorisez le microphone dans les réglages du site pour vous connecter.'
            : 'Impossible d’activer le micro. Vérifiez sa disponibilité.',
        );
    }
  }
  const ready = phase === 'ready' || phase === 'relay';
  const status = {
    idle: 'Canal fermé',
    permission: 'Autorisez le microphone',
    waiting: 'En attente de ' + peer.name,
    connecting: 'Connexion avec ' + peer.name,
    relay: speaking ? 'Vous parlez' : incoming ? peer.name + ' parle' : 'En liaison avec ' + peer.name,
    ready: speaking ? 'Vous parlez' : incoming ? peer.name + ' parle' : 'En direct avec ' + peer.name,
  }[phase];
  return (
    <main className="radio-page page">
      <button className="textBtn" aria-label="Retour à l’accueil" onClick={() => go('home')}>
        <ArrowLeft />
        Accueil
      </button>
      <h1>
        Talkie-<em>walkie</em>
      </h1>
      <section className={'station ' + (speaking ? 'transmit' : incoming ? 'receive' : '')}>
        <audio ref={audio} autoPlay playsInline />
        <div className="band">
          <Radio />
          {phase === 'relay' ? 'RELAIS CHIFFRÉ' : 'STREAKLOVE · 01'}
        </div>
        <h2 role="status">{status}</h2>
        <div className="radio-meter" aria-hidden="true">
          {Array.from({ length: 43 }, (_, i) => (
            <i key={i} style={{ '--n': ((i * 7) % 11) + 2, '--delay': -i * 0.07 + 's' }} />
          ))}
        </div>
        <button
          className="ptt"
          disabled={!ready || (incoming && !speaking)}
          aria-label="Maintenir pour parler"
          aria-pressed={speaking}
          onPointerDown={(e) => {
            if (!e.isPrimary || e.button !== 0) return;
            e.preventDefault();
            e.currentTarget.setPointerCapture(e.pointerId);
            press(e.pointerId);
          }}
          onPointerUp={mute}
          onLostPointerCapture={mute}
          onPointerCancel={mute}
          onContextMenu={(e) => e.preventDefault()}
          onBlur={mute}
          onKeyDown={(e) => {
            if ([' ', 'Enter'].includes(e.key)) {
              e.preventDefault();
              if (!e.repeat) press('keyboard');
            }
          }}
          onKeyUp={(e) => {
            if ([' ', 'Enter'].includes(e.key)) mute();
          }}
        >
          {incoming && !speaking ? (
            <Volume2 />
          ) : phase === 'connecting' || phase === 'permission' ? (
            <LoaderCircle className="spin" />
          ) : (
            <Mic />
          )}
        </button>
        <p>
          {ready
            ? speaking
              ? 'Relâchez pour écouter'
              : incoming
                ? 'Écoutez votre partenaire…'
                : 'Maintenez pour parler · 30 s maximum'
            : 'Ouvrez tous les deux le canal. Votre voix est transmise uniquement quand vous maintenez le bouton.'}
        </p>
        {problem && (
          <p role="alert" className="err">
            {problem}
          </p>
        )}
        {blocked && (
          <button className="secondary" onClick={listen}>
            <Volume2 />
            Activer le son
          </button>
        )}
        <div className="radio-actions">
          {phase === 'idle' ? (
            <button className="primary" onClick={start}>
              <Power />
              Rejoindre le canal
            </button>
          ) : (
            <button className="secondary" onClick={() => leave()}>
              <Power />
              Quitter le canal
            </button>
          )}
          {!ready && (
            <Action
              cls="textBtn"
              run={async () => {
                const r = await call('radio');
                if (!r.warning) toast('Invitation envoyée à ' + peer.name + '.');
              }}
            >
              <Bell />
              Inviter {peer.name}
            </Action>
          )}
        </div>
      </section>
      <small>
        Gardez cette page ouverte. Si la liaison directe échoue, un relais conserve quelques secondes de
        son chiffré, sans historique.
      </small>
    </main>
  );
}
