import { useId, type ReactElement } from 'react';

const W = '#ffffff';

type Dot = [number, number, number, number?, string?];

type Seg = [number, number, number, number, number?, string?];

function dots(pts: Dot[], color: string, fill = color): ReactElement {
  void color;
  return <>{pts.map(([x, y, r, o, c], i) => <circle key={i} cx={x} cy={y} r={r} fill={c ?? fill} opacity={o ?? 1} />)}</>;
}

function lines(segs: Seg[], color: string, width = 1.2): ReactElement {
  return <>{segs.map(([x1, y1, x2, y2, o, c], i) => <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} stroke={c ?? color} strokeWidth={width} strokeLinecap="round" opacity={o ?? 1} />)}</>;
}

/** One hand-built SVG composition per preset motif. Palettes make every card unique. */
function Motif({ motif, a, b }: { motif: string; a: string; b: string }): ReactElement {
  switch (motif) {
    case 'tree':
      return (<g>
        <rect x="152" y="150" width="16" height="26" fill="#4a2f1c" />
        {[0, 1, 2, 3].map((i) => <polygon key={i} points={`160,${38 + i * 28} ${118 - i * 12},${96 + i * 22} ${202 + i * 12},${96 + i * 22}`} fill={a} opacity={0.78 + i * 0.05} />)}
        <polygon points="160,28 164,38 175,38 166,45 169,56 160,49 151,56 154,45 145,38 156,38" fill={b} />
        {dots([[140, 88, 3.4], [176, 104, 3.4], [156, 122, 3.4], [192, 132, 3], [132, 138, 3], [168, 150, 3.4], [150, 70, 2.6]], b)}
        {dots([[140, 88, 7, 0.25], [176, 104, 7, 0.25], [156, 122, 7, 0.25], [192, 132, 6, 0.25], [168, 150, 7, 0.25]], b)}
        {dots([[40, 30, 1.3, 0.8], [80, 60, 1, 0.6], [250, 40, 1.4, 0.8], [275, 90, 1, 0.5], [60, 120, 1.1, 0.6], [230, 140, 1.2, 0.7], [100, 20, 1, 0.5]], W)}
        <rect x="110" y="172" width="22" height="16" fill={b} opacity="0.85" /><rect x="192" y="174" width="18" height="14" fill="#ff6b6b" opacity="0.85" />
      </g>);
    case 'koi':
      return (<g>
        {[0, 1, 2].map((i) => <ellipse key={i} cx="160" cy="112" rx={132 - i * 34} ry={76 - i * 20} fill="none" stroke={b} strokeWidth="1" opacity={0.35 - i * 0.08} />)}
        {[{ x: 118, y: 92, r: -0.5, c: a }, { x: 200, y: 118, r: 0.6, c: b }, { x: 150, y: 140, r: 2.6, c: a }].map((f, i) => (
          <g key={i} transform={`translate(${f.x} ${f.y}) rotate(${(f.r * 180) / Math.PI})`}>
            <ellipse cx="0" cy="0" rx="30" ry="11" fill={f.c} /><polygon points="26,0 44,-11 44,11" fill={f.c} opacity="0.8" />
            <ellipse cx="-8" cy="0" rx="8" ry="10" fill={W} opacity="0.75" /><circle cx="-20" cy="-3" r="1.8" fill="#0a1014" />
          </g>
        ))}
        <circle cx="70" cy="150" r="17" fill={a} opacity="0.28" /><path d="M70 150 L88 150" stroke={a} strokeWidth="1.4" />
        {dots([[235, 70, 3, 0.5], [246, 58, 2, 0.5], [258, 44, 1.4, 0.5]], W)}
      </g>);
    case 'forest':
      return (<g>
        {[30, 72, 110, 206, 246, 286].map((x, i) => <polygon key={i} points={`${x},${58 + (i % 3) * 16} ${x - 22},168 ${x + 22},168`} fill="#0b2b25" />)}
        {[52, 92, 140, 182, 226, 266].map((x, i) => <rect key={i} x={x - 3} y="160" width="6" height="22" fill="#0b1d1a" />)}
        {[{ x: 118, y: 158, s: 1.2 }, { x: 202, y: 164, s: 0.9 }, { x: 166, y: 150, s: 1 }, { x: 84, y: 168, s: 0.7 }].map((m, i) => (
          <g key={i}>
            <rect x={m.x - 3 * m.s} y={m.y} width={6 * m.s} height={14 * m.s} fill="#cfd8d2" opacity="0.7" />
            <path d={`M${m.x - 14 * m.s} ${m.y} Q${m.x} ${m.y - 22 * m.s} ${m.x + 14 * m.s} ${m.y} Z`} fill={a} />
            <ellipse cx={m.x} cy={m.y - 8 * m.s} rx={22 * m.s} ry={16 * m.s} fill={a} opacity="0.18" />
          </g>
        ))}
        {dots([[50, 50, 2, 0.9], [92, 84, 1.6, 0.8], [150, 66, 2, 0.9], [230, 54, 1.8, 0.8], [272, 96, 2, 0.9], [190, 96, 1.5, 0.7], [120, 116, 1.4, 0.6], [240, 132, 1.6, 0.7]], b)}
        <rect y="182" width="320" height="18" fill="#04100d" />
      </g>);
    case 'butterfly':
      return (<g>
        {[{ x: 104, y: 84, s: 1.15, r: -18, c: a, d: b }, { x: 206, y: 108, s: 1, r: 14, c: b, d: a }, { x: 152, y: 138, s: 0.75, r: 4, c: b, d: W }].map((f, i) => (
          <g key={i} transform={`translate(${f.x} ${f.y}) rotate(${f.r}) scale(${f.s})`}>
            <ellipse cx="-20" cy="-10" rx="20" ry="15" fill={f.c} opacity="0.9" /><ellipse cx="20" cy="-10" rx="20" ry="15" fill={f.c} opacity="0.9" />
            <ellipse cx="-14" cy="12" rx="13" ry="10" fill={f.d} opacity="0.85" /><ellipse cx="14" cy="12" rx="13" ry="10" fill={f.d} opacity="0.85" />
            <circle cx="-24" cy="-12" r="3.4" fill={W} opacity="0.6" /><circle cx="24" cy="-12" r="3.4" fill={W} opacity="0.6" />
            <rect x="-1.5" y="-16" width="3" height="34" rx="1.5" fill="#1a1408" />
            <path d="M-2 -16 Q-8 -26 -12 -26 M2 -16 Q8 -26 12 -26" stroke="#1a1408" strokeWidth="1.2" fill="none" />
          </g>
        ))}
        <path d="M0 188 Q60 160 120 180 T240 172 T320 182 V200 H0 Z" fill="#1d3517" opacity="0.8" />
        {dots([[40, 44, 1.6, 0.6], [268, 52, 1.6, 0.6], [286, 140, 1.4, 0.5], [36, 132, 1.3, 0.5]], W)}
      </g>);
    case 'fish':
      return (<g>
        <path d="M0 0 H320 V54 Q240 84 160 58 T0 62 Z" fill={a} opacity="0.16" />
        <path d="M30 0 L70 92 M150 0 L184 78 M262 0 L286 92" stroke={W} strokeWidth="10" opacity="0.07" />
        {[{ x: 100, y: 90, s: 1, c: a }, { x: 196, y: 120, s: 0.72, c: b }, { x: 142, y: 152, s: 0.55, c: a }, { x: 240, y: 78, s: 0.5, c: b }].map((f, i) => (
          <g key={i} transform={`translate(${f.x} ${f.y}) scale(${f.s})`}>
            <ellipse cx="0" cy="0" rx="28" ry="12" fill={f.c} /><polygon points="24,0 44,-12 44,12" fill={f.c} opacity="0.85" />
            <circle cx="-16" cy="-3" r="2" fill="#04121c" /><path d="M-2 -12 L4 -19 L8 -11" fill={f.c} opacity="0.8" />
          </g>
        ))}
        <path d="M52 168 Q64 140 76 168 Z M222 172 Q236 138 250 172 Z" fill={b} opacity="0.55" />
        <path d="M150 186 Q160 150 170 186 Z M178 188 Q186 160 194 188 Z" fill={a} opacity="0.5" />
        {dots([[64, 118, 4, 0.45], [72, 102, 2.6, 0.45], [60, 88, 1.8, 0.45], [206, 72, 3.4, 0.45], [214, 58, 2, 0.45], [118, 58, 2.2, 0.4]], W)}
      </g>);
    case 'zen':
      return (<g>
        {[14, 28, 42, 56].map((r) => <circle key={r} cx="118" cy="108" r={r} fill="none" stroke={b} strokeWidth="1.2" opacity="0.5" />)}
        {[16, 30, 44, 58, 72, 86].map((o, i) => <path key={i} d={`M0 ${96 + o} Q80 ${86 + o} 160 ${98 + o} T320 ${94 + o}`} fill="none" stroke={a} strokeWidth="1" opacity="0.32" />)}
        <ellipse cx="112" cy="106" rx="28" ry="19" fill="#4a4034" /><ellipse cx="108" cy="100" rx="26" ry="17" fill={a} opacity="0.35" />
        <ellipse cx="236" cy="140" rx="20" ry="13" fill="#4a4034" /><ellipse cx="233" cy="136" rx="18" ry="11" fill={a} opacity="0.3" />
        <ellipse cx="268" cy="92" rx="14" ry="9" fill="#4a4034" />
        <path d="M60 166 Q72 128 86 166 Z M80 168 Q90 140 100 168 Z" fill="#a84a38" opacity="0.85" />
        <rect x="72" y="164" width="5" height="18" fill="#3a2a1c" />
        {[70, 100, 140, 180, 220, 260].map((x, i) => <path key={i} d={`M${x} 178 q6 -4 12 0`} stroke={a} strokeWidth="1" opacity="0.35" fill="none" />)}
      </g>);
    case 'flower':
      return (<g>
        {[{ x: 100, y: 86, r: 26, c: a, n: 6 }, { x: 190, y: 112, r: 34, c: b, n: 8 }, { x: 250, y: 76, r: 18, c: a, n: 5 }, { x: 52, y: 138, r: 15, c: b, n: 5 }, { x: 152, y: 158, r: 20, c: a, n: 7 }].map((f, i) => (
          <g key={i}>
            <path d={`M${f.x} ${f.y} Q${f.x - 8} ${f.y + 40} ${f.x + 4} 190`} stroke="#2f6b3a" strokeWidth="2.4" fill="none" />
            {Array.from({ length: f.n }).map((_, k) => {
              const ang = (k / f.n) * Math.PI * 2;
              return <ellipse key={k} cx={f.x + Math.cos(ang) * f.r * 0.62} cy={f.y + Math.sin(ang) * f.r * 0.62} rx={f.r * 0.48} ry={f.r * 0.3} transform={`rotate(${(ang * 180) / Math.PI} ${f.x + Math.cos(ang) * f.r * 0.62} ${f.y + Math.sin(ang) * f.r * 0.62})`} fill={f.c} opacity="0.88" />;
            })}
            <circle cx={f.x} cy={f.y} r={f.r * 0.24} fill={W} opacity="0.85" />
          </g>
        ))}
        {dots([[30, 40, 1.4, 0.6], [276, 128, 1.6, 0.6], [130, 30, 1.2, 0.5], [224, 168, 1.4, 0.5]], W)}
      </g>);
    case 'islands':
      return (<g>
        {[{ x: 124, y: 92, s: 1.2 }, { x: 236, y: 64, s: 0.7 }, { x: 78, y: 142, s: 0.55 }].map((i, k) => (
          <g key={k} transform={`translate(${i.x} ${i.y}) scale(${i.s})`}>
            <polygon points="-46,0 46,0 24,38 6,52 -12,36 -30,44" fill="#26303a" />
            <polygon points="-36,-14 36,-14 46,0 -46,0" fill={a} opacity="0.65" />
            <polygon points="-10,0 -5,0 -7,60 -14,58" fill={b} opacity="0.55" />
            <circle cx="-12" cy="-24" r="12" fill="#1d5a44" /><rect x="-14" y="-10" width="3" height="10" fill="#2a1c12" />
            <circle cx="18" cy="-20" r="8" fill="#1d5a44" /><rect x="17" y="-10" width="2" height="10" fill="#2a1c12" />
          </g>
        ))}
        {[{ x: 190, y: 44, w: 34 }, { x: 60, y: 70, w: 24 }, { x: 268, y: 128, w: 30 }, { x: 150, y: 160, w: 40 }].map((c, i) => (
          <g key={i} opacity="0.3" fill={W}><ellipse cx={c.x} cy={c.y} rx={c.w} ry={c.w * 0.32} /><ellipse cx={c.x + c.w * 0.4} cy={c.y - c.w * 0.18} rx={c.w * 0.55} ry={c.w * 0.28} /></g>
        ))}
        <path d="M0 184 Q80 170 160 180 T320 176 V200 H0 Z" fill="#0c2228" opacity="0.8" />
      </g>);
    case 'aurora':
      return (<g>
        {[{ x: 60, c: a }, { x: 130, c: b }, { x: 205, c: a }, { x: 270, c: b }].map((r, i) => (
          <path key={i} d={`M${r.x - 50} 168 Q${r.x + 22} 98 ${r.x - 6} 30 Q${r.x + 18} 96 ${r.x + 6} 172 Z`} fill={r.c} opacity={0.5 - i * 0.05} />
        ))}
        <path d="M0 168 L52 118 L96 156 L150 104 L206 160 L262 124 L320 164 V200 H0 Z" fill="#0a1426" />
        <path d="M52 118 L66 126 L58 136 L72 142 L60 152 L96 156 Z" fill={W} opacity="0.28" />
        <path d="M150 104 L164 116 L154 126 L170 134 L156 144 L206 160 Z" fill={W} opacity="0.24" />
        {dots([[30, 30, 1.6, 0.9], [90, 46, 1.2, 0.7], [180, 26, 1.5, 0.8], [236, 40, 1.1, 0.6], [290, 66, 1.4, 0.8], [130, 20, 1, 0.6]], W)}
        <rect y="172" width="320" height="28" fill="#061224" /><path d="M0 182 H320" stroke={a} strokeWidth="1" opacity="0.35" />
      </g>);
    case 'ocean':
      return (<g>
        <circle cx="236" cy="62" r="26" fill={b} opacity="0.85" /><circle cx="236" cy="62" r="42" fill={b} opacity="0.14" />
        {[118, 140, 162, 184].map((y, i) => <path key={i} d={`M0 ${y} Q40 ${y - 14} 80 ${y} T160 ${y} T240 ${y} T320 ${y} V200 H0 Z`} fill={i % 2 ? a : '#0c3f7a'} opacity={0.55 + i * 0.1} />)}
        {dots([[40, 124, 2.4, 0.7], [120, 146, 2.6, 0.6], [200, 168, 2.6, 0.6], [286, 150, 2.2, 0.6], [76, 170, 2, 0.6], [250, 186, 2, 0.5]], W)}
        <path d="M120 140 Q150 130 180 140" stroke={W} strokeWidth="1.6" fill="none" opacity="0.5" />
      </g>);
    case 'jellyfish':
      return (<g>
        {[{ x: 96, y: 86, s: 1, c: a, d: b }, { x: 200, y: 66, s: 0.7, c: b, d: a }, { x: 240, y: 132, s: 0.85, c: a, d: b }, { x: 142, y: 146, s: 0.55, c: b, d: W }].map((j, i) => (
          <g key={i} transform={`translate(${j.x} ${j.y}) scale(${j.s})`}>
            <ellipse cx="0" cy="26" rx="42" ry="26" fill={j.c} opacity="0.16" />
            <path d="M-30 10 A30 30 0 0 1 30 10 Q22 24 14 12 Q6 26 -4 12 Q-14 26 -22 12 Q-26 16 -30 10 Z" fill={j.c} opacity="0.85" />
            <path d="M-18 14 q-8 18 2 34 q8 14 -2 30 M-4 16 q8 16 -2 32 q-6 14 4 26 M10 16 q8 16 -2 30 M22 14 q8 14 0 28" stroke={j.d} strokeWidth="2" fill="none" opacity="0.8" strokeLinecap="round" />
            <ellipse cx="-8" cy="-2" rx="10" ry="6" fill={W} opacity="0.4" />
          </g>
        ))}
        {dots([[40, 40, 3, 0.4], [58, 58, 2, 0.35], [282, 50, 2.6, 0.4], [268, 92, 1.8, 0.35], [164, 40, 1.8, 0.4], [74, 160, 2.2, 0.3]], W)}
      </g>);
    case 'galaxy':
      return (<g transform="translate(160 100) rotate(-22)">
        <ellipse cx="0" cy="0" rx="128" ry="36" fill={a} opacity="0.14" /><ellipse cx="0" cy="0" rx="92" ry="24" fill={b} opacity="0.14" />
        {Array.from({ length: 54 }).map((_, i) => {
          const arm = i % 3; const t = (i / 54) * 5.2 + arm * 2.09; const r = 10 + t * 20;
          return <circle key={i} cx={Math.cos(t) * r} cy={Math.sin(t) * r * 0.34} r={1.3 + ((i * 7) % 5) * 0.5} fill={i % 2 ? a : b} opacity={0.9 - (i / 54) * 0.45} />;
        })}
        <ellipse cx="0" cy="0" rx="26" ry="14" fill={b} opacity="0.4" /><circle cx="0" cy="0" r="8" fill={W} />
      </g>);
    case 'blackhole':
      return (<g>
        <ellipse cx="160" cy="100" rx="118" ry="30" fill="none" stroke={a} strokeWidth="12" opacity="0.35" transform="rotate(-14 160 100)" />
        <ellipse cx="160" cy="100" rx="92" ry="22" fill="none" stroke={a} strokeWidth="5" opacity="0.85" transform="rotate(-14 160 100)" />
        <ellipse cx="160" cy="100" rx="62" ry="44" fill="none" stroke={b} strokeWidth="2" opacity="0.7" transform="rotate(-14 160 100)" />
        <circle cx="160" cy="100" r="36" fill="#020204" /><circle cx="160" cy="100" r="39" fill="none" stroke={b} strokeWidth="2" opacity="0.8" />
        {dots([[56, 84, 1.6], [262, 70, 1.8], [280, 118, 1.4], [40, 128, 1.5], [112, 62, 1.2], [216, 144, 1.4], [70, 156, 1.2], [250, 154, 1.3]], b, b)}
      </g>);
    case 'solar':
      return (<g>
        <circle cx="160" cy="104" r="24" fill={a} /><circle cx="160" cy="104" r="36" fill={a} opacity="0.22" />
        {[44, 70, 96, 126].map((r, i) => <ellipse key={r} cx="160" cy="104" rx={r} ry={r * 0.42} fill="none" stroke={W} strokeWidth="0.8" opacity="0.22" transform={`rotate(${-12 + i * 3} 160 104)`} />)}
        {[{ r: 44, ang: 0.4, s: 5, c: b }, { r: 70, ang: 2.5, s: 7, c: a }, { r: 96, ang: 4.4, s: 6, c: b }, { r: 126, ang: 1.4, s: 8, c: '#e8d8c0' }].map((p, i) => (
          <g key={i}><circle cx={160 + Math.cos(p.ang) * p.r} cy={104 + Math.sin(p.ang) * p.r * 0.42} r={p.s} fill={p.c} />
            <circle cx={160 + Math.cos(p.ang) * p.r + 10} cy={104 + Math.sin(p.ang) * p.r * 0.42 - 6} r="2" fill={W} opacity="0.8" /></g>
        ))}
      </g>);
    case 'nebula':
      return (<g>
        {[{ x: 120, y: 96, rx: 76, ry: 46, c: a, r: -22 }, { x: 200, y: 108, rx: 72, ry: 40, c: b, r: 18 }, { x: 150, y: 78, rx: 46, ry: 28, c: b, r: 0 }, { x: 232, y: 74, rx: 36, ry: 24, c: a, r: 30 }, { x: 84, y: 142, rx: 44, ry: 22, c: b, r: -12 }].map((n, i) => (
          <ellipse key={i} cx={n.x} cy={n.y} rx={n.rx} ry={n.ry} fill={n.c} opacity={0.2 - i * 0.015} transform={`rotate(${n.r} ${n.x} ${n.y})`} />
        ))}
        {dots([[60, 50, 1.5, 0.9], [110, 36, 2, 0.95], [164, 54, 1.2, 0.8], [220, 40, 1.6, 0.9], [270, 70, 1.8, 0.9], [286, 120, 1.2, 0.7], [44, 110, 1.3, 0.8], [140, 92, 1.6, 0.9], [198, 84, 1.3, 0.9], [246, 150, 1.4, 0.8], [92, 164, 1.2, 0.7], [160, 170, 1.5, 0.8]], W)}
        <path d="M128 92 l8 -6 l8 6 l-8 6 Z" fill={W} opacity="0.7" />
      </g>);
    case 'dust':
      return (<g>
        {Array.from({ length: 90 }).map((_, i) => {
          const ang = i * 0.55; const r = 8 + i * 1.35;
          return <circle key={i} cx={160 + Math.cos(ang) * r * 0.95} cy={100 + Math.sin(ang) * r * 0.45} r={i % 4 === 0 ? 2.2 : 1.1} fill={i % 2 ? a : b} opacity={0.85 - (i / 90) * 0.6} />;
        })}
        {dots([[40, 40, 1.4, 0.5], [284, 36, 1.6, 0.5], [54, 164, 1.2, 0.4], [270, 160, 1.5, 0.5], [110, 24, 1.2, 0.4]], W)}
      </g>);
    case 'planet':
      return (<g>
        <circle cx="160" cy="102" r="48" fill={a} />
        <path d="M118 84 Q140 108 126 138 Q146 146 160 148 Q150 120 172 96 Q160 74 136 66 Z" fill="#3f8f5a" opacity="0.75" />
        <circle cx="160" cy="102" r="48" fill="none" stroke={W} strokeWidth="6" opacity="0.12" />
        <ellipse cx="160" cy="102" rx="84" ry="18" fill="none" stroke={b} strokeWidth="6" opacity="0.75" transform="rotate(-18 160 102)" />
        <ellipse cx="160" cy="102" rx="92" ry="22" fill="none" stroke={b} strokeWidth="1.5" opacity="0.4" transform="rotate(-18 160 102)" />
        {dots([[60, 40, 1.6, 0.8], [250, 36, 1.4, 0.7], [282, 82, 1.8, 0.8], [36, 108, 1.2, 0.6], [96, 168, 1.5, 0.6]], W)}
      </g>);
    case 'constellation':
      return (<g>
        <polyline points="36,140 82,86 128,104 164,52 212,84 252,46 286,92" fill="none" stroke={a} strokeWidth="1.3" opacity="0.65" />
        <polyline points="82,86 104,148 164,166 212,84 196,140" fill="none" stroke={b} strokeWidth="1.1" opacity="0.55" />
        {dots([[36, 140, 3.4, 1, a], [82, 86, 4.2, 1, b], [128, 104, 3, 1, a], [164, 52, 4.6, 1, b], [212, 84, 3.6, 1, a], [252, 46, 3.2, 1, b], [286, 92, 3, 1, a], [104, 148, 3, 1, b], [164, 166, 3.6, 1, a], [196, 140, 2.8, 1, b]], b, a)}
        {dots([[36, 140, 10, 0.25], [164, 52, 12, 0.25], [212, 84, 10, 0.25], [82, 86, 11, 0.25]], b, b)}
        {dots([[60, 30, 1.2, 0.7], [120, 26, 1, 0.6], [230, 150, 1.3, 0.6], [276, 166, 1.1, 0.6], [30, 60, 1, 0.5]], W)}
      </g>);
    case 'wormhole':
      return (<g>
        {[130, 108, 88, 70, 54, 40, 28, 18, 10].map((r, i) => (
          <rect key={i} x={160 - r * 0.9} y={100 - r * 0.62} width={r * 1.8} height={r * 1.24} rx={r * 0.18} fill="none" stroke={i % 2 ? a : b} strokeWidth={2.4 - i * 0.16} opacity={0.75 - i * 0.05} transform={`rotate(${i * 11} 160 100)`} />
        ))}
        <circle cx="160" cy="100" r="7" fill={W} />
        {dots([[34, 34, 2, 0.8, a], [286, 40, 2.4, 0.8, b], [52, 172, 2, 0.7, b], [276, 162, 2.2, 0.8, a], [22, 100, 1.6, 0.6, a], [300, 108, 1.8, 0.6, b]], b, b)}
      </g>);
    case 'meteor':
      return (<g>
        {[[30, 20, 130, 96, b, 2.2], [150, 14, 268, 92, a, 3], [200, 44, 300, 106, b, 1.6], [16, 76, 100, 138, a, 1.4]].map((m, i) => (
          <g key={i}><line x1={m[0] as number} y1={m[1] as number} x2={m[2] as number} y2={m[3] as number} stroke={m[4] as string} strokeWidth={m[5] as number} strokeLinecap="round" opacity="0.85" />
            <circle cx={m[2] as number} cy={m[3] as number} r={(m[5] as number) + 1.4} fill={W} /></g>
        ))}
        {dots([[60, 54, 1.4, 0.7], [110, 34, 1, 0.6], [190, 120, 1.3, 0.6], [240, 62, 1.1, 0.6], [280, 150, 1.5, 0.6], [130, 160, 1, 0.5], [40, 150, 1.2, 0.5]], W)}
        <path d="M0 174 Q80 158 160 170 T320 166 V200 H0 Z" fill="#070b18" />
      </g>);
    case 'clock':
      return (<g>
        <circle cx="160" cy="100" r="72" fill="none" stroke={a} strokeWidth="2.4" opacity="0.85" /><circle cx="160" cy="100" r="62" fill="none" stroke={a} strokeWidth="0.8" opacity="0.45" />
        <ellipse cx="160" cy="100" rx="98" ry="34" fill="none" stroke={b} strokeWidth="1.2" opacity="0.55" transform="rotate(-16 160 100)" />
        {Array.from({ length: 12 }).map((_, i) => { const ang = (i / 12) * Math.PI * 2; return <line key={i} x1={160 + Math.cos(ang) * 60} y1={100 + Math.sin(ang) * 60} x2={160 + Math.cos(ang) * 67} y2={100 + Math.sin(ang) * 67} stroke={a} strokeWidth={i % 3 === 0 ? 2.4 : 1.2} />; })}
        <line x1="160" y1="100" x2="128" y2="68" stroke={a} strokeWidth="4" strokeLinecap="round" />
        <line x1="160" y1="100" x2="206" y2="120" stroke={b} strokeWidth="2.6" strokeLinecap="round" />
        <circle cx="160" cy="100" r="6" fill={a} /><circle cx="160" cy="100" r="2.4" fill="#0a0a12" />
        <circle cx="160" cy="100" r="98" fill="none" stroke={a} strokeWidth="0.6" opacity="0.25" />
        <circle cx="62" cy="112" r="5" fill={b} /><circle cx="260" cy="72" r="4" fill={a} />
      </g>);
    case 'particles':
      return (<g>
        {Array.from({ length: 120 }).map((_, i) => {
          const layer = i % 3; const ang = i * 2.399; const r = 10 + Math.sqrt(i) * 10.5;
          return <circle key={i} cx={160 + Math.cos(ang) * r * 1.18} cy={100 + Math.sin(ang) * r * 0.68} r={layer === 0 ? 2.4 : 1.3} fill={i % 3 === 0 ? W : i % 2 ? a : b} opacity={0.85 - (i / 120) * 0.55} />;
        })}
        <circle cx="160" cy="100" r="26" fill={a} opacity="0.12" /><circle cx="160" cy="100" r="12" fill={b} opacity="0.25" />
      </g>);
    case 'liquid':
      return (<g>
        <path d="M70 150 C40 110 80 60 130 74 C160 40 230 50 240 94 C282 100 286 152 240 158 C200 178 100 176 70 150 Z" fill={a} opacity="0.85" />
        <path d="M96 132 C84 108 108 88 132 96 C150 78 196 82 202 106 C228 112 228 140 200 144 C170 154 116 150 96 132 Z" fill={W} opacity="0.22" />
        <path d="M60 60 C84 34 116 44 124 66 C140 50 170 58 168 78 C140 92 76 88 60 60 Z" fill={b} opacity="0.75" />
        <ellipse cx="110" cy="104" rx="20" ry="8" fill={W} opacity="0.55" transform="rotate(-24 110 104)" />
        {dots([[50, 40, 1.4, 0.6], [276, 52, 1.8, 0.6], [286, 138, 1.3, 0.5], [40, 170, 1.2, 0.5], [252, 170, 1.5, 0.5]], W)}
      </g>);
    case 'magnet':
      return (<g>
        {[-3, -2, -1, 0, 1, 2, 3].map((k, i) => (
          <path key={i} d={`M${160 + k * 6} 118 C${160 + k * 34} 70 ${160 + k * 34 + 20} 30 ${160 + k * 12 + 60} 22`} fill="none" stroke={i % 2 ? a : b} strokeWidth={1.4} opacity={0.7 - Math.abs(k) * 0.12} />
        ))}
        {[-3, -2, -1, 1, 2, 3].map((k, i) => (
          <path key={i} d={`M${160 + k * 6} 118 C${160 + k * 34} 150 ${160 + k * 30 - 10} 176 ${160 + k * 14 - 50} 180`} fill="none" stroke={i % 2 ? b : a} strokeWidth={1.4} opacity={0.65 - Math.abs(k) * 0.12} />
        ))}
        <rect x="140" y="108" width="40" height="10" rx="5" fill={a} /><rect x="146" y="92" width="14" height="66" rx="7" fill={b} /><rect x="160" y="92" width="14" height="66" rx="7" fill={a} />
        {dots([[112, 60, 1.6, 0.8], [212, 48, 1.4, 0.8], [70, 104, 1.3, 0.7], [250, 112, 1.6, 0.7], [86, 156, 1.2, 0.6], [236, 162, 1.4, 0.6]], W)}
      </g>);
    case 'plasma':
      return (<g>
        {[[160, 100, 30, 24, 58, 40], [160, 100, 250, 56, 216, 34], [160, 100, 286, 128, 250, 102], [160, 100, 76, 150, 44, 132], [160, 100, 128, 24, 100, 48], [160, 100, 232, 172, 204, 150]].map((p, i) => (
          <polyline key={i} points={`${p[0]},${p[1]} ${(p[0] + p[2]) / 2 + (i % 2 ? 12 : -12)},${(p[1] + p[3]) / 2} ${p[2]},${p[3]} ${p[4]},${p[5]}`} fill="none" stroke={i % 2 ? a : b} strokeWidth={2.2} opacity="0.8" strokeLinejoin="round" />
        ))}
        <circle cx="160" cy="100" r="30" fill={a} opacity="0.25" /><circle cx="160" cy="100" r="15" fill={b} /><circle cx="155" cy="95" r="5" fill={W} opacity="0.8" />
        <ellipse cx="160" cy="100" rx="112" ry="42" fill="none" stroke={a} strokeWidth="1" opacity="0.35" transform="rotate(-20 160 100)" />
        {dots([[48, 40, 1.6, 0.7], [276, 60, 1.6, 0.7], [290, 168, 1.3, 0.6], [36, 168, 1.3, 0.6]], W)}
      </g>);
    case 'polyhedra':
      return (<g>
        <polygon points="160,36 226,74 226,134 160,170 94,134 94,74" fill="none" stroke={a} strokeWidth="2.2" />
        <path d="M160,36 L160,102 L94,74 M160,102 L226,74 M160,102 L160,170 M160,102 L94,134 M160,102 L226,134" fill="none" stroke={a} strokeWidth="1.1" opacity="0.65" />
        <polygon points="160,66 198,130 122,130" fill={b} opacity="0.4" />
        <rect x="62" y="76" width="38" height="38" fill="none" stroke={b} strokeWidth="1.6" transform="rotate(24 81 95)" />
        <circle cx="258" cy="100" r="22" fill="none" stroke={b} strokeWidth="1.6" /><polygon points="258,78 277,111 239,111" fill={a} opacity="0.5" />
        {dots([[44, 44, 1.4, 0.6], [282, 46, 1.5, 0.6], [276, 158, 1.3, 0.6], [48, 160, 1.4, 0.6]], W)}
      </g>);
    case 'fractal':
      return (<g>
        {Array.from({ length: 12 }).map((_, i) => {
          const ang = (i / 12) * Math.PI * 2; const r1 = 18 + (i % 4) * 8; const r2 = 54 + (i % 4) * 18;
          const x1 = 160 + Math.cos(ang) * r1, y1 = 100 + Math.sin(ang) * r1; const x2 = 160 + Math.cos(ang + 0.25) * r2, y2 = 100 + Math.sin(ang + 0.25) * r2;
          const x3 = 160 + Math.cos(ang - 0.25) * r2, y3 = 100 + Math.sin(ang - 0.25) * r2;
          return <g key={i}><line x1={x1} y1={y1} x2={x2} y2={y2} stroke={i % 2 ? a : b} strokeWidth="1.8" opacity="0.8" /><line x1={x1} y1={y1} x2={x3} y2={y3} stroke={i % 2 ? b : a} strokeWidth="1.3" opacity="0.6" /><circle cx={x2} cy={y2} r="2" fill={b} /><circle cx={x3} cy={y3} r="1.6" fill={a} /></g>;
        })}
        <polygon points="160,70 186,114 134,114" fill="none" stroke={a} strokeWidth="2" /><polygon points="160,128 142,108 178,108" fill="none" stroke={b} strokeWidth="1.6" />
        <circle cx="160" cy="100" r="5" fill={W} />
      </g>);
    case 'tunnel':
      return (<g>
        {Array.from({ length: 9 }).map((_, i) => { const r = 130 - i * 13; return <rect key={i} x={160 - r * 0.86} y={100 - r * 0.6} width={r * 1.72} height={r * 1.2} fill="none" stroke={i % 2 ? a : b} strokeWidth={2.6 - i * 0.2} opacity={0.85 - i * 0.07} transform={`rotate(${i * 14} 160 100)`} />; })}
        <rect x="148" y="88" width="24" height="24" fill={W} opacity="0.9" transform="rotate(45 160 100)" />
        {dots([[20, 100, 2.2, 0.7, a], [300, 100, 2.4, 0.7, b], [160, 6, 2, 0.7, b], [160, 192, 2.2, 0.7, a]], b, b)}
      </g>);
    case 'orb':
      return (<g>
        <circle cx="160" cy="100" r="62" fill={a} opacity="0.14" /><circle cx="160" cy="100" r="42" fill={b} opacity="0.85" /><circle cx="160" cy="100" r="42" fill="none" stroke={W} strokeWidth="2" opacity="0.4" />
        <ellipse cx="146" cy="84" rx="16" ry="10" fill={W} opacity="0.55" transform="rotate(-24 146 84)" />
        {[78, 96, 114].map((r, i) => <ellipse key={r} cx="160" cy="100" rx={r} ry={r * 0.3} fill="none" stroke={i === 1 ? b : a} strokeWidth={2.4 - i * 0.5} opacity={0.7 - i * 0.12} transform={`rotate(${-28 + i * 34} 160 100)`} />)}
        {dots([[86, 66, 3, 1, b], [240, 126, 2.6, 1, a], [196, 36, 2.2, 1, W], [114, 158, 2.4, 1, b], [262, 72, 2, 1, a]], b, b)}
        {Array.from({ length: 16 }).map((_, i) => { const ang = (i / 16) * Math.PI * 2; return <line key={i} x1={160 + Math.cos(ang) * 66} y1={100 + Math.sin(ang) * 66} x2={160 + Math.cos(ang) * 74} y2={100 + Math.sin(ang) * 74} stroke={a} strokeWidth="1.6" opacity="0.55" />; })}
      </g>);
    case 'typography':
      return (<g>
        <text x="160" y="128" textAnchor="middle" fontFamily="Georgia, 'Times New Roman', serif" fontWeight="700" fontSize="96" fill={a} letterSpacing="-4">MV</text>
        <text x="160" y="128" textAnchor="middle" fontFamily="Georgia, 'Times New Roman', serif" fontWeight="700" fontSize="96" fill="none" stroke={b} strokeWidth="0.8" opacity="0.65" letterSpacing="-4">MV</text>
        <rect x="66" y="152" width="188" height="3" fill={b} opacity="0.8" />
        {[0, 1, 2, 3, 4].map((i) => <rect key={i} x={66 + i * 45} y="162" width={i === 2 ? 26 : 14} height="4" fill={W} opacity="0.3" />)}
        {dots([[34, 36, 1.6, 0.6], [286, 44, 1.4, 0.6], [44, 168, 1.2, 0.5], [278, 164, 1.4, 0.5]], W)}
      </g>);
    case 'rain':
      return (<g>
        {Array.from({ length: 11 }).map((_, c) => {
          const x = 22 + c * 28; const len = 4 + ((c * 5) % 5);
          return <g key={c}>{Array.from({ length: len }).map((_, g) => <rect key={g} x={x} y={10 + g * 15} width={9} height={9} rx="1.4" fill={a} opacity={Math.max(0.16, 0.95 - g * 0.16)} />)}<rect x={x} y={10 + (len - 1) * 15} width={9} height={9} rx="1.4" fill={W} opacity="0.95" /></g>;
        })}
        <rect y="182" width="320" height="18" fill="#010403" opacity="0.7" />
      </g>);
    case 'lattice':
      return (<g>
        {Array.from({ length: 5 }).map((_, i) => <line key={`a${i}`} x1={60 + i * 40} y1="42" x2={34 + i * 40} y2="148" stroke={a} strokeWidth="0.9" opacity="0.4" />)}
        {[0, 1, 2, 3].map((j) => <line key={`b${j}`} x1={60 + j * 22} y1={48 + j * 32} x2={220 + j * 22} y2={48 + j * 32} stroke={b} strokeWidth="0.9" opacity="0.35" />)}
        {Array.from({ length: 15 }).map((_, i) => { const col = i % 5, row = Math.floor(i / 5); const x = 60 + col * 40 + row * 22; const y = 42 + row * 32; return <g key={i}><circle cx={x} cy={y} r="5" fill={i % 2 ? b : a} /><circle cx={x} cy={y} r="10" fill={a} opacity="0.18" /></g>; })}
        <polyline points="60,42 100,42 122,74 82,74" fill="none" stroke={W} strokeWidth="1.2" opacity="0.5" />
      </g>);
    case 'lanterns':
      return (<g>
        {[{ x: 76, y: 88, s: 1 }, { x: 150, y: 56, s: 0.8 }, { x: 216, y: 96, s: 1.1 }, { x: 270, y: 50, s: 0.65 }, { x: 118, y: 142, s: 0.6 }].map((l, i) => (
          <g key={i} transform={`translate(${l.x} ${l.y}) scale(${l.s})`}>
            <ellipse cx="0" cy="8" rx="34" ry="30" fill={a} opacity="0.2" />
            <rect x="-14" y="-22" width="28" height="38" rx="6" fill={a} /><rect x="-10" y="-30" width="20" height="8" rx="2" fill="#3a2412" />
            <rect x="-14" y="-4" width="28" height="2" fill={b} opacity="0.7" /><ellipse cx="0" cy="6" rx="7" ry="11" fill={b} /><circle cx="0" cy="6" r="3.4" fill={W} />
          </g>
        ))}
        <rect y="172" width="320" height="28" fill="#2a1408" opacity="0.7" />
        {[70, 140, 214, 268].map((x, i) => <ellipse key={i} cx={x} cy={180 + (i % 2) * 6} rx="22" ry="3.4" fill={a} opacity="0.3" />)}
        {dots([[40, 40, 1.4, 0.7], [186, 30, 1.2, 0.6], [296, 92, 1.4, 0.6], [46, 132, 1.2, 0.5]], W)}
      </g>);
    case 'spell':
      return (<g>
        <circle cx="160" cy="100" r="62" fill="none" stroke={a} strokeWidth="2" opacity="0.8" /><circle cx="160" cy="100" r="48" fill="none" stroke={b} strokeWidth="1.2" opacity="0.6" />
        <polygon points="160,48 202,128 118,128" fill="none" stroke={b} strokeWidth="1.4" opacity="0.7" /><polygon points="160,152 202,72 118,72" fill="none" stroke={a} strokeWidth="1.2" opacity="0.5" />
        {Array.from({ length: 16 }).map((_, i) => { const ang = (i / 16) * Math.PI * 2; return <circle key={i} cx={160 + Math.cos(ang) * 70} cy={100 + Math.sin(ang) * 70} r={i % 4 === 0 ? 3 : 1.8} fill={i % 2 ? a : b} />; })}
        <path d="M34 168 C84 130 108 168 150 126 C184 92 208 118 244 76 C260 58 276 50 288 44" fill="none" stroke={b} strokeWidth="4" opacity="0.8" strokeLinecap="round" />
        <circle cx="288" cy="44" r="7" fill={W} opacity="0.9" /><ellipse cx="160" cy="100" rx="28" ry="28" fill={a} opacity="0.16" />
        <path d="M160 84 l6 10 l10 6 l-10 6 l-6 10 l-6 -10 l-10 -6 l10 -6 Z" fill={W} opacity="0.9" />
      </g>);
    case 'crystal':
      return (<g>
        {[{ p: '96,172 112,72 132,104 146,172', c: a }, { p: '146,172 160,40 182,92 190,172', c: b }, { p: '186,172 204,84 224,112 234,172', c: a }, { p: '62,172 72,112 86,126 94,172', c: b }].map((s, i) => (
          <g key={i}><polygon points={s.p} fill={s.c} opacity="0.8" /><polygon points={s.p} fill={W} opacity="0.14" /></g>
        ))}
        <path d="M160,40 L160,172 M112,72 L146,172 M204,84 L190,172 M72,112 L94,172" fill="none" stroke={W} strokeWidth="0.8" opacity="0.35" />
        <ellipse cx="160" cy="172" rx="110" ry="12" fill={a} opacity="0.16" />
        {dots([[60, 52, 1.8, 0.8], [250, 44, 1.6, 0.7], [282, 100, 2, 0.7], [36, 112, 1.4, 0.6], [266, 148, 1.5, 0.6], [118, 36, 1.6, 0.7]], b)}
        <rect y="172" width="320" height="28" fill="#080a14" />
      </g>);
    case 'fairy':
      return (<g>
        <path d="M30 154 C72 132 96 166 132 122 C162 86 138 52 184 48 C226 44 238 86 274 68 C290 60 298 48 302 38" fill="none" stroke={b} strokeWidth="2" opacity="0.6" />
        {Array.from({ length: 46 }).map((_, i) => {
          const t = i * 0.42; const x = 160 + Math.cos(t) * (18 + t * 5.6); const y = 100 + Math.sin(t * 1.3) * (14 + t * 2.4);
          return <circle key={i} cx={x} cy={y} r={i % 5 === 0 ? 3 : 1.5} fill={i % 2 ? a : b} opacity={0.9 - (i / 46) * 0.55} />;
        })}
        {dots([[52, 46, 1.8, 0.8], [96, 32, 1.2, 0.7], [262, 36, 1.6, 0.8], [290, 108, 1.4, 0.7], [36, 100, 1.2, 0.6], [240, 156, 1.6, 0.7], [112, 168, 1.3, 0.6]], W)}
        <circle cx="160" cy="100" r="26" fill={a} opacity="0.14" />
        <path d="M160 84 l4 12 l12 4 l-12 4 l-4 12 l-4 -12 l-12 -4 l12 -4 Z" fill={W} opacity="0.9" />
      </g>);
    case 'egg':
      return (<g>
        {[0, 1, 2, 3, 4].map((i) => <path key={i} d={`M${58 + i * 6} 176 Q${90 + i * 34} 152 ${132 + i * 34} 176`} fill="none" stroke="#5a3a1c" strokeWidth="3" opacity="0.8" />)}
        <ellipse cx="160" cy="98" rx="46" ry="60" fill={a} /><ellipse cx="146" cy="76" rx="16" ry="22" fill={W} opacity="0.2" />
        {dots([[148, 62, 4, 0.8, b], [176, 88, 5, 0.8, b], [138, 110, 3.4, 0.7, b], [182, 128, 4, 0.8, b], [162, 144, 3, 0.7, b], [188, 64, 3, 0.6, b], [130, 86, 2.6, 0.6, b]], b, b)}
        <polyline points="138,44 150,64 140,78 156,96 144,112 160,128 150,144" fill="none" stroke={b} strokeWidth="1.8" opacity="0.95" />
        <ellipse cx="160" cy="98" rx="66" ry="80" fill={a} opacity="0.12" />
        {dots([[60, 56, 2, 0.8, b], [258, 72, 2.2, 0.8, b], [84, 124, 1.6, 0.7, b], [246, 134, 2, 0.8, b], [110, 40, 1.6, 0.7, b]], b, b)}
      </g>);
    case 'portal':
      return (<g>
        {[36, 52, 68].map((r, i) => <ellipse key={r} cx="160" cy="100" rx={r} ry={r * 1.24} fill="none" stroke={i === 1 ? b : a} strokeWidth={3 - i * 0.6} opacity={0.85 - i * 0.16} transform={`rotate(${-16 + i * 8} 160 100)`} />)}
        <ellipse cx="160" cy="100" rx="24" ry="32" fill={b} opacity="0.35" /><ellipse cx="160" cy="100" rx="11" ry="16" fill={W} opacity="0.85" />
        {Array.from({ length: 12 }).map((_, i) => { const ang = (i / 12) * Math.PI * 2; return <circle key={i} cx={160 + Math.cos(ang) * 86} cy={100 + Math.sin(ang) * 100} r="2.6" fill={i % 2 ? a : b} opacity="0.85" />; })}
        {dots([[54, 44, 2.2, 0.8, b], [264, 52, 2, 0.8, a], [40, 150, 1.8, 0.7, a], [282, 146, 2.2, 0.8, b]], b, b)}
        <path d="M70 178 Q160 160 250 178" fill="none" stroke={a} strokeWidth="2" opacity="0.4" />
      </g>);
    case 'phoenix':
      return (<g>
        <path d="M160 112 C132 90 94 70 40 56 C74 88 92 112 122 122 C96 124 74 136 54 156 C96 148 126 140 150 128 Z" fill={a} opacity="0.9" />
        <path d="M160 112 C188 90 226 70 280 56 C246 88 228 112 198 122 C224 124 246 136 266 156 C224 148 194 140 170 128 Z" fill={b} opacity="0.9" />
        <path d="M160 86 C150 70 152 54 162 40 C166 54 176 60 174 74 C172 86 168 92 160 86 Z" fill={a} />
        <path d="M160 116 C150 140 140 162 128 184 C148 172 158 156 162 138 C166 156 178 170 196 180 C182 160 172 138 160 116 Z" fill={b} opacity="0.85" />
        <circle cx="160" cy="106" r="12" fill={W} opacity="0.85" />
        {dots([[70, 40, 2, 0.9, b], [250, 36, 1.8, 0.9, a], [100, 164, 1.8, 0.8, b], [224, 160, 2, 0.8, a], [34, 100, 1.6, 0.7, a], [288, 104, 1.6, 0.7, b], [160, 24, 2, 0.8, b]], b, b)}
      </g>);
    case 'castle':
      return (<g>
        <circle cx="256" cy="46" r="22" fill={a} /><circle cx="256" cy="46" r="34" fill={a} opacity="0.16" />
        {[{ x: 150, y: 70, w: 30, h: 90 }, { x: 186, y: 92, w: 26, h: 68 }, { x: 118, y: 104, w: 24, h: 56 }, { x: 206, y: 118, w: 20, h: 42 }].map((t, i) => (
          <g key={i}><rect x={t.x} y={t.y} width={t.w} height={t.h} fill="#1b2244" /><polygon points={`${t.x - 5},${t.y} ${t.x + t.w / 2},${t.y - 30} ${t.x + t.w + 5},${t.y}`} fill="#2c3a78" />
            <rect x={t.x + t.w / 2 - 3} y={t.y + 18} width="6" height="10" fill={b} /><rect x={t.x + t.w / 2 - 3} y={t.y + 40} width="6" height="10" fill={b} opacity="0.8" /></g>
        ))}
        <polygon points="94,160 250,160 226,196 118,196" fill="#12162c" /><ellipse cx="160" cy="196" rx="80" ry="10" fill="#2c3a78" opacity="0.5" />
        {[{ x: 56, y: 132, w: 34 }, { x: 240, y: 168, w: 38 }, { x: 92, y: 66, w: 26 }].map((c, i) => <ellipse key={i} cx={c.x} cy={c.y} rx={c.w} ry={c.w * 0.3} fill={W} opacity="0.16" />)}
        {dots([[40, 36, 1.6, 0.8], [100, 28, 1.2, 0.7], [204, 30, 1.6, 0.8], [290, 92, 1.4, 0.7], [36, 96, 1.2, 0.6], [270, 140, 1.4, 0.6]], W)}
      </g>);
    case 'molecule':
      return (<g>
        {[[160, 100, 58, 100], [160, 100, 116, 64], [160, 100, 106, 142], [160, 100, 212, 80], [160, 100, 220, 148], [116, 64, 76, 42]].map((l, i) => <line key={i} x1={l[0]} y1={l[1]} x2={l[2]} y2={l[3]} stroke={W} strokeWidth={i === 5 ? 2 : 4} opacity="0.35" />)}
        <line x1="212" y1="80" x2="220" y2="148" stroke={W} strokeWidth="2" opacity="0.3" />
        {[[160, 100, 17, a], [116, 64, 11, b], [106, 142, 11, b], [212, 80, 12, a], [220, 148, 12, a], [76, 42, 8, b]].map((s, i) => (
          <g key={i}><circle cx={s[0] as number} cy={s[1] as number} r={s[2] as number} fill={s[3] as string} /><circle cx={(s[0] as number) - (s[2] as number) * 0.3} cy={(s[1] as number) - (s[2] as number) * 0.35} r={(s[2] as number) * 0.28} fill={W} opacity="0.6" /></g>
        ))}
        <circle cx="160" cy="100" r="34" fill={a} opacity="0.12" />
        {dots([[50, 150, 1.4, 0.6], [270, 46, 1.5, 0.6], [282, 164, 1.3, 0.6], [44, 44, 1.2, 0.5]], W)}
      </g>);
    case 'dna':
      return (<g>
        {Array.from({ length: 13 }).map((_, i) => { const y = 18 + i * 13.6; const x1 = 160 + Math.sin(i * 0.7) * 58; const x2 = 160 - Math.sin(i * 0.7) * 58; return <g key={i}><line x1={x1} y1={y} x2={x2} y2={y} stroke={i % 2 ? a : b} strokeWidth="2.4" opacity="0.6" /><circle cx={x1} cy={y} r="5" fill={a} /><circle cx={x2} cy={y} r="5" fill={b} /></g>; })}
        <path d="M160 12 C218 40 218 74 160 100 C102 126 102 160 160 188" fill="none" stroke={a} strokeWidth="2" opacity="0.55" />
        <path d="M160 12 C102 40 102 74 160 100 C218 126 218 160 160 188" fill="none" stroke={b} strokeWidth="2" opacity="0.55" />
        {dots([[46, 40, 1.5, 0.6], [276, 54, 1.6, 0.6], [52, 158, 1.4, 0.6], [268, 152, 1.5, 0.6]], W)}
      </g>);
    case 'music':
      return (<g>
        {[56, 72, 88, 104, 120].map((y, i) => <line key={y} x1="30" y1={y} x2="290" y2={y} stroke={W} strokeWidth="1" opacity={0.14 + i * 0.02} />)}
        {[{ x: 96, y: 108, c: a }, { x: 156, y: 92, c: b }, { x: 216, y: 112, c: a }].map((n, i) => (
          <g key={i}><ellipse cx={n.x} cy={n.y} rx="13" ry="10" fill={n.c} transform={`rotate(-20 ${n.x} ${n.y})`} /><rect x={n.x + 10} y={n.y - 52} width="4" height="52" fill={n.c} /><path d={`M${n.x + 14} ${n.y - 52} q18 4 16 22`} stroke={n.c} strokeWidth="4" fill="none" /></g>
        ))}
        <rect x="44" y="146" width="232" height="4" rx="2" fill={W} opacity="0.15" /><rect x="44" y="146" width="86" height="4" rx="2" fill={a} />
        {[0, 1, 2, 3, 4, 5, 6].map((i) => <rect key={i} x={56 + i * 32} y={158 + (i % 3) * 2} width="6" height={18 + (i % 4) * 6} rx="2" fill={i % 2 ? b : a} opacity={0.6 + (i % 3) * 0.12} />)}
        {dots([[52, 36, 1.6, 0.6], [268, 40, 1.5, 0.6]], W)}
      </g>);
    case 'sand':
      return (<g>
        <path d="M0 132 Q70 98 132 124 T250 110 T320 128 V200 H0 Z" fill={a} opacity="0.9" />
        <path d="M0 152 Q80 124 150 148 T286 132 T320 150 V200 H0 Z" fill={b} opacity="0.55" />
        <path d="M0 150 Q80 122 150 146 T286 130 T320 148" fill="none" stroke={W} strokeWidth="1.6" opacity="0.35" />
        {dots([[40, 110, 1.4, 0.6], [72, 104, 1, 0.5], [110, 112, 1.3, 0.5], [180, 118, 1.5, 0.5], [230, 106, 1.2, 0.5], [272, 116, 1.4, 0.5], [96, 170, 1.2, 0.4], [206, 176, 1.4, 0.4], [150, 70, 1.2, 0.5], [120, 48, 1, 0.4]], W)}
        <path d="M132 124 q14 -10 26 0" fill="none" stroke={W} strokeWidth="2" opacity="0.5" />
        <circle cx="252" cy="46" r="20" fill={b} opacity="0.5" />
      </g>);
    case 'fluid':
      return (<g>
        <path d="M24 120 C70 60 110 150 158 96 C196 54 232 130 296 74" fill="none" stroke={a} strokeWidth="26" opacity="0.55" strokeLinecap="round" />
        <path d="M34 156 C84 110 124 176 170 130 C212 90 250 158 290 118" fill="none" stroke={b} strokeWidth="16" opacity="0.5" strokeLinecap="round" />
        <path d="M56 84 C92 54 122 92 152 62" fill="none" stroke={b} strokeWidth="8" opacity="0.7" strokeLinecap="round" />
        <ellipse cx="230" cy="118" rx="38" ry="20" fill={a} opacity="0.3" /><ellipse cx="88" cy="134" rx="30" ry="16" fill={b} opacity="0.3" />
        {dots([[44, 44, 1.6, 0.7], [280, 40, 1.5, 0.7], [298, 164, 1.3, 0.6], [30, 176, 1.2, 0.5]], W)}
      </g>);
    case 'voxel':
      return (<g>
        <polygon points="160,182 44,144 160,106 276,144" fill={W} opacity="0.07" />
        {[{ x: 160, y: 148, c: a }, { x: 132, y: 138, c: b }, { x: 188, y: 138, c: b }, { x: 160, y: 128, c: a }, { x: 104, y: 128, c: a }, { x: 216, y: 128, c: a }, { x: 132, y: 118, c: b }, { x: 188, y: 118, c: b }, { x: 160, y: 108, c: a }, { x: 76, y: 118, c: b }, { x: 244, y: 118, c: b }].map((v, i) => (
          <g key={i}><polygon points={`${v.x},${v.y - 14} ${v.x + 15},${v.y - 7} ${v.x},${v.y} ${v.x - 15},${v.y - 7}`} fill={v.c} /><polygon points={`${v.x - 15},${v.y - 7} ${v.x},${v.y} ${v.x},${v.y + 15} ${v.x - 15},${v.y + 8}`} fill={v.c} opacity="0.7" /><polygon points={`${v.x + 15},${v.y - 7} ${v.x},${v.y} ${v.x},${v.y + 15} ${v.x + 15},${v.y + 8}`} fill={v.c} opacity="0.45" /></g>
        ))}
        <polygon points="160,64 178,72 160,80 142,72" fill={W} opacity="0.65" />
        {dots([[52, 48, 1.5, 0.6], [272, 46, 1.5, 0.6]], W)}
      </g>);
    case 'origami':
      return (<g>
        {[{ x: 118, y: 96, s: 1.15, r: -10, c: a, d: b }, { x: 216, y: 70, s: 0.75, r: 12, c: b, d: W }, { x: 214, y: 144, s: 0.65, r: -6, c: a, d: W }].map((c, i) => (
          <g key={i} transform={`translate(${c.x} ${c.y}) rotate(${c.r}) scale(${c.s})`}>
            <polygon points="-44,22 34,26 0,4" fill={c.c} /><polygon points="34,26 78,-22 12,0" fill={c.d} opacity="0.9" /><polygon points="-44,22 0,4 10,-22" fill={c.c} opacity="0.8" />
            <polygon points="10,-22 42,-64 26,-4" fill={c.c} /><polygon points="-10,4 -38,-28 2,-10" fill={c.c} opacity="0.75" />
            <polyline points="-44,22 0,4 34,26" fill="none" stroke={W} strokeWidth="1.2" opacity="0.4" />
          </g>
        ))}
        <ellipse cx="160" cy="178" rx="112" ry="12" fill={a} opacity="0.16" />
        <path d="M30 164 Q160 148 290 164" fill="none" stroke={b} strokeWidth="1.2" opacity="0.4" />
      </g>);
    case 'mansion':
      return (<g>
        <circle cx="262" cy="42" r="20" fill={a} opacity="0.9" /><circle cx="262" cy="42" r="34" fill={a} opacity="0.18" />
        <path d="M0 170 Q80 150 160 160 T320 156 V200 H0 Z" fill="#120a22" />
        <rect x="118" y="102" width="92" height="64" fill="#1a112e" /><polygon points="108,102 164,64 220,102" fill="#0d0820" />
        <rect x="94" y="80" width="26" height="86" fill="#1a112e" /><polygon points="88,80 107,46 126,80" fill="#0d0820" />
        <rect x="204" y="92" width="24" height="74" fill="#1a112e" /><polygon points="198,92 216,60 234,92" fill="#0d0820" />
        {[[132, 118], [164, 110], [192, 118], [102, 108], [212, 112]].map((w, i) => <rect key={i} x={w[0]} y={w[1]} width="8" height="12" fill={i % 2 ? a : b} opacity="0.95" />)}
        <rect x="156" y="138" width="16" height="28" rx="7" fill="#07040f" />
        {dots([[56, 56, 2.6, 0.9], [74, 46, 2, 0.8], [244, 92, 2.2, 0.8], [40, 96, 2, 0.8]], '#0a0614')}
        <path d="M50 54 q6 -8 12 0 M68 44 q5 -7 10 0" stroke={a} strokeWidth="1.4" fill="none" opacity="0.7" />
        {[[36, 160], [268, 158], [286, 164]].map((p, i) => <g key={i}><ellipse cx={p[0]} cy={p[1]} rx="10" ry="7" fill={a} /><circle cx={p[0]} cy={p[1]} r="14" fill={a} opacity="0.2" /></g>)}
      </g>);
    case 'blossom':
      return (<g>
        <path d="M44 188 C64 140 76 100 130 72 C160 56 186 46 204 28" fill="none" stroke="#3a2420" strokeWidth="8" strokeLinecap="round" />
        <path d="M106 88 C130 92 150 84 168 68 M78 132 C60 122 44 118 26 120" fill="none" stroke="#3a2420" strokeWidth="4" strokeLinecap="round" />
        {[[140, 54, 46, 30], [84, 70, 34, 24], [188, 34, 30, 20], [54, 104, 26, 18], [164, 78, 26, 18]].map((c, i) => (
          <g key={i}><ellipse cx={c[0]} cy={c[1]} rx={c[2]} ry={c[3]} fill={a} opacity="0.9" /><ellipse cx={(c[0] as number) - 8} cy={(c[1] as number) - 6} rx={(c[2] as number) * 0.5} ry={(c[3] as number) * 0.5} fill={W} opacity="0.35" /></g>
        ))}
        <rect x="240" y="112" width="8" height="62" fill={b} /><rect x="286" y="112" width="8" height="62" fill={b} /><rect x="226" y="110" width="82" height="8" rx="2" fill={b} /><rect x="234" y="128" width="66" height="6" rx="2" fill={b} />
        <ellipse cx="164" cy="186" rx="150" ry="18" fill="#6f8f6a" opacity="0.55" />
        {dots([[200, 96, 4, 0.9, a], [232, 62, 3, 0.85, a], [258, 142, 3.6, 0.85, a], [178, 150, 3, 0.8, a], [290, 70, 3, 0.8, a], [118, 152, 3.4, 0.8, a], [216, 168, 2.8, 0.7, a], [70, 36, 3, 0.75, a], [300, 160, 2.6, 0.7, a]], a, a)}
      </g>);
    case 'snowglobe':
      return (<g>
        <circle cx="160" cy="94" r="68" fill={W} opacity="0.07" /><circle cx="160" cy="94" r="68" fill="none" stroke={W} strokeWidth="2.4" opacity="0.55" />
        <path d="M120 62 A54 54 0 0 1 168 42" fill="none" stroke={W} strokeWidth="5" opacity="0.4" strokeLinecap="round" />
        <ellipse cx="160" cy="144" rx="56" ry="12" fill="#f2f7ff" opacity="0.85" />
        {[{ x: 136, y: 122, s: 1 }, { x: 190, y: 118, s: 0.85 }, { x: 168, y: 132, s: 0.7 }].map((t, i) => <g key={i}><polygon points={`${t.x},${t.y - 34 * t.s} ${t.x - 13 * t.s},${t.y} ${t.x + 13 * t.s},${t.y}`} fill="#2f7a5a" /><polygon points={`${t.x},${t.y - 34 * t.s} ${t.x - 7 * t.s},${t.y - 24 * t.s} ${t.x + 7 * t.s},${t.y - 24 * t.s}`} fill={W} opacity="0.7" /><rect x={t.x - 2} y={t.y} width="4" height={8 * t.s} fill="#3a2418" /></g>)}
        <rect x="164" y="130" width="22" height="16" fill="#8a3a2a" /><polygon points="162,130 175,118 188,130" fill={W} /><rect x="172" y="136" width="6" height="6" fill={b} />
        {dots([[112, 70, 2, 0.9], [196, 56, 1.6, 0.8], [214, 96, 2, 0.8], [128, 100, 1.4, 0.8], [148, 52, 1.4, 0.7], [188, 140, 1.6, 0.8], [104, 120, 1.4, 0.7], [226, 126, 1.6, 0.7]], W)}
        <rect x="92" y="164" width="136" height="26" rx="10" fill="#3a2418" /><rect x="100" y="160" width="120" height="8" rx="4" fill={b} opacity="0.8" />
        {dots([[70, 46, 1.4, 0.6], [252, 40, 1.6, 0.6], [284, 108, 1.3, 0.5], [38, 128, 1.2, 0.5]], W)}
      </g>);
    case 'fireworks':
      return (<g>
        {[{ x: 118, y: 76, c: a, n: 14, r: 46 }, { x: 218, y: 100, c: b, n: 12, r: 36 }, { x: 176, y: 44, c: W, n: 10, r: 24 }].map((f, k) => (
          <g key={k}>{Array.from({ length: f.n }).map((_, i) => { const ang = (i / f.n) * Math.PI * 2; const r2 = f.r * (0.72 + (i % 3) * 0.14); return <g key={i}><line x1={f.x + Math.cos(ang) * 6} y1={f.y + Math.sin(ang) * 6} x2={f.x + Math.cos(ang) * r2} y2={f.y + Math.sin(ang) * r2} stroke={f.c} strokeWidth="2" opacity="0.85" strokeLinecap="round" /><circle cx={f.x + Math.cos(ang) * r2} cy={f.y + Math.sin(ang) * r2} r="2.6" fill={f.c} /></g>; })}<circle cx={f.x} cy={f.y} r="14" fill={f.c} opacity="0.28" /></g>
        ))}
        {dots([[48, 40, 1.4, 0.7], [286, 50, 1.6, 0.7], [40, 124, 1.2, 0.6], [290, 146, 1.4, 0.6], [152, 130, 1.2, 0.6], [94, 166, 1.2, 0.5]], W)}
        <rect y="164" width="320" height="36" fill="#060c22" opacity="0.85" />
        {[40, 76, 104, 150, 196, 236, 270].map((x, i) => <rect key={i} x={x} y={164 - (10 + (i % 3) * 8)} width="18" height={10 + (i % 3) * 8 + 10} fill="#0a1228" />)}
        {dots([[64, 176, 1.4, 0.8, b], [104, 168, 1.2, 0.8, b], [198, 176, 1.4, 0.8, b], [242, 166, 1.2, 0.8, b], [274, 174, 1.2, 0.8, b]], b, b)}
        {[88, 150, 288].map((x, i) => <ellipse key={i} cx={x} cy={184} rx="22" ry="3" fill={a} opacity="0.3" />)}
      </g>);
    case 'rainbow':
      return (<g>
        {[{ r: 112, c: '#ff5a5a' }, { r: 104, c: '#ff9a3c' }, { r: 96, c: '#ffe14d' }, { r: 88, c: '#5dff8a' }, { r: 80, c: '#4db8ff' }, { r: 72, c: '#9a6bff' }].map((arc, i) => (
          <path key={i} d={`M${160 - arc.r} 160 A${arc.r} ${arc.r} 0 0 1 ${160 + arc.r} 160`} fill="none" stroke={arc.c} strokeWidth="5.2" opacity="0.7" />
        ))}
        <rect x="140" y="34" width="40" height="132" fill={b} opacity="0.2" /><rect x="148" y="34" width="5" height="132" fill={W} opacity="0.5" /><rect x="160" y="34" width="10" height="132" fill={a} opacity="0.6" /><rect x="174" y="34" width="3" height="132" fill={W} opacity="0.45" />
        <ellipse cx="160" cy="170" rx="92" ry="16" fill={a} opacity="0.3" />
        <path d="M84 30 L112 76 M236 28 L208 78" stroke="#1a2a44" strokeWidth="16" opacity="0.85" strokeLinecap="round" />
        {dots([[120, 166, 2.6, 0.7], [196, 168, 2.4, 0.7], [146, 174, 2, 0.6], [218, 160, 2, 0.6], [100, 160, 1.8, 0.5]], W)}
        {dots([[40, 40, 1.5, 0.7], [282, 42, 1.5, 0.7], [286, 112, 1.2, 0.6], [34, 112, 1.2, 0.6]], W)}
      </g>);
    default:
      return <circle cx="160" cy="100" r="40" fill={a} opacity="0.5" />;
  }
}

export function PreviewArt({ palette, motif, name, className }: { palette: [string, string, string]; motif: string; name: string; className?: string }) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const [bg, a, b] = palette;
  const gid = `bg${uid}`;
  const vid = `vg${uid}`;
  return (
    <svg className={className} viewBox="0 0 320 200" preserveAspectRatio="xMidYMid slice" role="img" aria-label={`${name} — generative preview artwork`}>
      <defs>
        <radialGradient id={gid} cx="50%" cy="44%" r="78%">
          <stop offset="0%" stopColor={a} stopOpacity="0.5" />
          <stop offset="52%" stopColor={bg} stopOpacity="1" />
          <stop offset="100%" stopColor={bg} stopOpacity="1" />
        </radialGradient>
        <linearGradient id={vid} x1="0" y1="0" x2="0" y2="1">
          <stop offset="55%" stopColor="#000000" stopOpacity="0" />
          <stop offset="100%" stopColor="#000000" stopOpacity="0.5" />
        </linearGradient>
      </defs>
      <rect width="320" height="200" fill={bg} />
      <rect width="320" height="200" fill={`url(#${gid})`} />
      <Motif motif={motif} a={a} b={b} />
      <rect width="320" height="200" fill={`url(#${vid})`} />
    </svg>
  );
}
