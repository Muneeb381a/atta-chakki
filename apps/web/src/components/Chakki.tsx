import { useI18n } from '../i18n';

/** A stone flour mill: the upper stone turns on the lower one and flour falls off the edge. */
export function Chakki({ className = 'size-32' }: { className?: string }) {
  return (
    <svg viewBox="0 0 120 120" className={className} aria-hidden direction="ltr">
      <ellipse cx="60" cy="104" rx="52" ry="8" fill="#000" opacity=".12" />
      {/* flour collecting at the foot */}
      <path d="M14 104q10-10 22-4 12-9 24-3 14-8 26 1 12-4 20 6z" fill="#f4ead0" />
      {/* lower stone */}
      <path d="M14 70v14a46 18 0 0 0 92 0V70z" fill="#6d665c" />
      <ellipse cx="60" cy="70" rx="46" ry="18" fill="#8d857a" />
      {/* upper stone */}
      <path d="M20 52v13a40 15 0 0 0 80 0V52z" fill="#8a8277" />
      <g transform="translate(60 52) scale(1 .375)">
        <g className="chakki-spin">
          <circle r="40" fill="#b3aa9d" />
          {[0, 45, 90, 135, 180, 225, 270, 315].map((a) => (
            <path key={a} d="M10 0 36 6" stroke="#8a8277" strokeWidth="4" strokeLinecap="round" transform={`rotate(${a})`} />
          ))}
          <circle r="9" fill="#3f3a33" />
          <circle cx="4" cy="-2" r="3" fill="#e9a91f" />
          <circle cx="-4" cy="3" r="3" fill="#e9a91f" />
          <circle cx="28" cy="0" r="7" fill="#7a4a12" />
        </g>
      </g>
      {/* the wooden handle stays upright while it travels round */}
      <g className="chakki-handle">
        <rect x="-3.5" y="-24" width="7" height="24" rx="3.5" fill="#a5671d" />
        <circle cy="-25" r="5" fill="#c98a34" />
      </g>
      {[[18, 0], [26, 0.5], [96, 0.25], [104, 0.75], [60, 1]].map(([x, delay]) => (
        <circle key={x} cx={x} cy="80" r="2" fill="#fff6da" className="chakki-flour" style={{ animationDelay: `${delay}s` }} />
      ))}
    </svg>
  );
}

/** Full screen while the application starts. */
export function Splash() {
  const { t } = useI18n();
  return (
    <div role="status" className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-3 bg-gradient-to-br from-[#163a31] to-[#0b1f1a] text-[#f6f1e2]">
      <Chakki className="size-48" />
      <div className="text-2xl font-bold">{t('appName')}</div>
      <div className="h-1.5 w-48 overflow-hidden rounded-full bg-white/15">
        <div className="loading-bar h-full w-1/2 rounded-full bg-[#e9a91f]" />
      </div>
      <span className="sr-only">{t('loading')}</span>
    </div>
  );
}

/** Brief veil over the content when a page opens. It never blocks clicks or typing. */
export const PageVeil = () => (
  <div className="page-veil pointer-events-none fixed inset-0 z-10 flex items-center justify-center print:hidden" aria-hidden>
    <Chakki className="size-28" />
  </div>
);

/** While a page waits for its data. */
export function PageLoader() {
  const { t } = useI18n();
  return (
    <div role="status" className="flex flex-col items-center gap-2 py-16 text-stone-500">
      <Chakki />
      {t('loading')}
    </div>
  );
}
