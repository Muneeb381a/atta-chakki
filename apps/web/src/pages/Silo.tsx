/** A grain silo that fills to the given share of its capacity (0 to 1), or stands empty with no scale when the capacity is unknown (null). */
export function Silo({ ratio: share, label }: { ratio: number | null; label: string }) {
  const ratio = share ?? 0;
  // Interior of the cylinder, in viewBox units.
  const TOP = 78;
  const BOTTOM = 268;
  const level = BOTTOM - (BOTTOM - TOP) * Math.min(1, Math.max(0, ratio));
  const inside = `M40 ${TOP} H200 V${BOTTOM} L140 306 H100 L40 ${BOTTOM} Z`;

  return (
    <svg viewBox="0 0 250 340" role="img" aria-label={label} className="silo h-80 w-auto" direction="ltr">
      <defs>
        <clipPath id="silo-inside"><path d={inside} /></clipPath>
        <linearGradient id="grain" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#f6cf6b" />
          <stop offset="1" stopColor="#b97a12" />
        </linearGradient>
        {/* Scattered kernels that give the fill its wheat texture. */}
        <pattern id="kernels" width="26" height="22" patternUnits="userSpaceOnUse">
          <ellipse cx="6" cy="6" rx="4.2" ry="2" fill="#fff1c2" opacity=".55" transform="rotate(-35 6 6)" />
          <ellipse cx="19" cy="15" rx="4.2" ry="2" fill="#8a5a08" opacity=".45" transform="rotate(30 19 15)" />
        </pattern>
        <linearGradient id="shine" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#000" stopOpacity=".28" />
          <stop offset=".3" stopColor="#fff" stopOpacity=".14" />
          <stop offset="1" stopColor="#000" stopOpacity=".34" />
        </linearGradient>
      </defs>

      {/* legs */}
      <path d="M52 278 L46 336 M188 278 L194 336 M100 306 L98 336 M140 306 L142 336" stroke="#7d8f86" strokeWidth="6" strokeLinecap="round" />
      <path d={inside} fill="#0f231e" />

      <g clipPath="url(#silo-inside)">
        <g className="silo-fill" style={{ transform: `translateY(${level}px)` }} opacity={ratio > 0 ? 1 : 0}>
          <path className="silo-wave" d="M-120 6 Q-90 -6 -60 6 T0 6 T60 6 T120 6 T180 6 T240 6 T300 6 T360 6 V320 H-120 Z" fill="url(#grain)" />
          <path className="silo-wave" d="M-120 6 Q-90 -6 -60 6 T0 6 T60 6 T120 6 T180 6 T240 6 T300 6 T360 6 V320 H-120 Z" fill="url(#kernels)" />
        </g>
        {/* grain pouring in */}
        {ratio > 0 && ratio < 1 && [0, 1, 2, 3, 4, 5].map((i) => (
          <ellipse
            key={i}
            className="silo-grain"
            cx={120 + ((i % 3) - 1) * 7}
            cy={TOP - 14}
            rx="2"
            ry="4"
            fill="#f6cf6b"
            style={{ animationDelay: `${i * 0.23}s`, ['--drop' as string]: `${level - TOP + 16}px` }}
          />
        ))}
      </g>

      <path d={inside} fill="url(#shine)" />
      {/* corrugated steel bands */}
      {[108, 140, 172, 204, 236].map((y) => <line key={y} x1="40" x2="200" y1={y} y2={y} stroke="#dfe9e3" strokeOpacity=".16" strokeWidth="2" />)}
      <path d={inside} fill="none" stroke="#9fb3a9" strokeWidth="3" strokeLinejoin="round" />
      {/* roof */}
      <path d="M32 80 L120 28 L208 80 Z" fill="#8a9d93" />
      <path d="M120 28 L208 80 H150 Z" fill="#6f8279" />
      <rect x="111" y="16" width="18" height="15" rx="3" fill="#c9d6cf" />

      {/* capacity scale */}
      {share !== null && [0, 25, 50, 75, 100].map((pct) => {
        const y = BOTTOM - ((BOTTOM - TOP) * pct) / 100;
        return (
          <g key={pct}>
            <line x1="204" x2="212" y1={y} y2={y} stroke="#9fb3a9" strokeWidth="1.5" />
            <text x="216" y={y + 4} fontSize="11" fill="#b9cbc1">{pct}%</text>
          </g>
        );
      })}
    </svg>
  );
}
