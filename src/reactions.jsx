import React from 'react';
import { Heart } from 'lucide-react';
import './reactions.css';

export function Astonished() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="23"
      height="23"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="9.5" />
      <path d="M7 8q1-1 2.5-.6M17 8q-1-1-2.5-.6M8.5 10v1.3M15.5 10v1.3" />
      <ellipse cx="12" cy="16" rx="1.9" ry="2.4" />
    </svg>
  );
}

export function FireworkIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="23"
      height="23"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      aria-hidden="true"
    >
      <path d="M10 19q0-4-3-5m6 5q0-4 3-5M7 11q-3-1-5 2m14-2q3-1 5 2M8 8Q6 5 3 6m12 2q2-3 5-2M11.5 7V2m0 9v.3M4 17v.2M19 18v.2M21 2v.2M6 2v.2" />
    </svg>
  );
}

export function Fireworks() {
  return (
    <div className="sky-show">
      {[
        [26, 34, 0.1, '#ffb971'],
        [76, 51, 0.7, '#ffc1d6'],
        [52, 23, 1.4, '#a896ff'],
        [23, 65, 2.1, '#f179ae'],
        [69, 40, 2.7, '#ffde8a'],
      ].map(([x, y, delay, color]) => (
        <div key={x} style={{ left: x + '%', top: y + '%', '--delay': delay + 's', color }}>
          <svg viewBox="-110 -110 220 220">
            {Array.from({ length: 28 }, (_, i) => (
              <g key={i} transform={'rotate(' + i * (360 / 28) + ')'}>
                <path
                  d={i % 2 ? 'M0 0Q-2-45 0-68' : 'M0 0Q4-62 0-96'}
                  stroke={i % 3 ? 'currentColor' : '#fff6dc'}
                />
                <circle cy={i % 2 ? -74 : -102} r={i % 3 ? 1.6 : 2.3} fill="currentColor" />
              </g>
            ))}
          </svg>
        </div>
      ))}
    </div>
  );
}

export function Bubbles() {
  return Array.from({ length: 22 }, (_, i) => (
    <span
      className="soap"
      key={i}
      style={{
        left: ((i * 43) % 98) + '%',
        '--size': 25 + ((i * 17) % 61) + 'px',
        '--drift': (i % 2 ? 1 : -1) * (15 + (i % 5) * 9) + 'px',
        '--delay': (i % 11) * 0.16 + 's',
        '--duration': 2.2 + (i % 4) * 0.35 + 's',
      }}
    />
  ));
}

export function Surprise() {
  return (
    <svg className="wow-art" viewBox="0 0 200 200">
      <g className="wow-rays" stroke="#dc4f3e" strokeWidth="4" strokeLinecap="round">
        {Array.from({ length: 20 }, (_, i) => (
          <path
            key={i}
            transform={'rotate(' + i * 18 + ' 100 100)'}
            d={i % 2 ? 'M100 16v9' : 'M100 4v16'}
          />
        ))}
      </g>
      <circle cx="100" cy="100" r="62" fill="#ffb356" />
      <circle cx="100" cy="96" r="59" fill="#ffdb83" />
      <g fill="#f98373">
        <ellipse cx="61" cy="111" rx="13" ry="7" />
        <ellipse cx="139" cy="111" rx="13" ry="7" />
      </g>
      <g className="wow-eyes" fill="#582039">
        <path
          d="M58 76Q66 62 81 66 M142 76Q134 62 119 66"
          stroke="#582039"
          fill="none"
          strokeWidth="5"
          strokeLinecap="round"
        />
        {[74, 126].map((x) => (
          <g key={x}>
            <ellipse cx={x} cy="91" rx="9" ry="13" />
            <circle cx={x - 2} cy="87" r="3.5" fill="#fff" />
          </g>
        ))}
      </g>
      <ellipse className="wow-mouth" cx="100" cy="125" rx="13" ry="17" fill="#7e2a41" />
    </svg>
  );
}

function Bear({ fur, shade }) {
  return (
    <g>
      {[32, 90].map((x) => (
        <g key={x}>
          <circle cx={x} cy="49" r="17" fill={fur} />
          <circle cx={x} cy="49" r="10" fill={shade} />
        </g>
      ))}
      <ellipse cx="57" cy="137" rx="44" ry="49" fill={fur} />
      <ellipse cx="66" cy="147" rx="29" ry="34" fill="#fff2db" />
      <rect x="14" y="40" width="96" height="83" rx="41" fill={fur} />
      <ellipse cx="78" cy="96" rx="24" ry="19" fill="#fff4e6" />
      <path
        d="M48 77q6 9 13 0m27 0q6 9 13 0m-23 13v6m-8 2q4 5 8-2 4 7 8 2"
        fill="none"
        stroke="#593127"
        strokeWidth="3"
        strokeLinecap="round"
      />
      <path d="M71 87Q78 83 85 87Q85 92 78 93Q71 92 71 87" fill="#593127" />
      <ellipse cx="40" cy="93" rx="10" ry="6" fill="#ec8880" />
      <path
        className="hug-paw"
        d="M47 135Q75 159 124 141"
        fill="none"
        stroke={shade}
        strokeWidth="25"
        strokeLinecap="round"
      />
    </g>
  );
}

export function Hug() {
  return (
    <div className="bear-hug">
      <svg viewBox="0 0 240 210">
        <g className="hug-left">
          <Bear fur="#e3ac77" shade="#c88a5d" />
        </g>
        <g transform="translate(240 0) scale(-1 1)">
          <g className="hug-right">
            <Bear fur="#fff1d9" shade="#f3cfb4" />
          </g>
        </g>
      </svg>
      {[0, 1, 2].map((i) => (
        <Heart key={i} style={{ '--i': i }} />
      ))}
    </div>
  );
}

// Place single illustrations in the largest clear space beside the messages.
// The text stays fully readable, even during a replay in a busy conversation.
export function positionArt(thread) {
  const art = thread.parentElement.querySelector('.bear-hug, .wow-art');
  if (!art) return;
  const frame = thread.getBoundingClientRect();
  const messages = Array.from(thread.querySelectorAll('.bubble, .chat-day, .first-word'), (el) =>
    el.getBoundingClientRect(),
  ).filter((r) => r.bottom > frame.top && r.top < frame.bottom);
  const max = Math.min(frame.height - 12, frame.width * 0.7, 260);
  for (let size = max; size >= 48; size -= 10) {
    const dx = frame.width - size,
      dy = frame.height - size;
    for (let i = 0; i <= 16; i++) {
      const y = dy * (0.5 + ((i % 2 ? 1 : -1) * Math.ceil(i / 2)) / 16);
      for (const x of [dx / 2, 4, dx - 4]) {
        const left = frame.left + x,
          top = frame.top + y;
        if (
          messages.some(
            (r) => r.left < left + size && r.right > left && r.top < top + size && r.bottom > top,
          )
        )
          continue;
        art.style.width = size + 'px';
        art.style.inset = y + 'px auto auto ' + x + 'px';
        return;
      }
    }
  }
}
