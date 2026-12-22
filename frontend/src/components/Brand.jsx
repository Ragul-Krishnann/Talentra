/** Talentra logo mark: two interlocked loops, as in the reference. */
export function LogoMark({ size = 36, className = '' }) {
  return (
    <svg width={size} height={size * 0.64} viewBox="0 0 64 40" fill="none" className={className} aria-hidden="true">
      <path d="M32 20c0-8-6.5-14-14-14C10.5 6 5 11.5 5 20s5.500 14 13 14c7.500 0 14-6 14-14Zm0 0c0 8 6.500 14 14 14 7.500 0 13-5.500 13-14S53.500 6 46 6c-7.500 0-14 6-14 14Z"
        stroke="#2b7fff" strokeWidth="8" strokeLinejoin="round" />
    </svg>
  )
}

export function Logo({ dark = true, className = '' }) {
  return (
    <span className={`inline-flex items-center gap-2.5 ${className}`}>
      <LogoMark />
      <span className={`text-xl font-semibold tracking-tight ${dark ? 'text-white' : 'text-ink'}`}>Talentra</span>
    </span>
  )
}

/** Four-point sparkle used as the page's single decorative motif. */
export function Sparkle({ size = 40, className = '' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" className={className} aria-hidden="true">
      <path d="M20 0c1.500 11.500 8.500 18.500 20 20-11.500 1.500-18.500 8.500-20 20-1.500-11.500-8.500-18.500-20-20C11.500 18.500 18.500 11.500 20 0Z" fill="currentColor" />
    </svg>
  )
}

/** Jagged starburst frame with an abstract skyline inside (no photography needed). */
export function Starburst({ className = '' }) {
  const pts = Array.from({ length: 28 }, (_, i) => {
    const a = (i / 28) * Math.PI * 2
    const r = i % 2 === 0 ? 100 : 80 + (i % 4) * 4
    return `${(110 + Math.cos(a) * r).toFixed(1)},${(110 + Math.sin(a) * r).toFixed(1)}`
  }).join(' ')
  return (
    <svg viewBox="0 0 220 220" className={className} aria-hidden="true">
      <defs><clipPath id="burst"><polygon points={pts} /></clipPath></defs>
      <g clipPath="url(#burst)">
        <rect width="220" height="220" fill="#e8eef6" />
        <rect x="0" y="150" width="220" height="70" fill="#c9d4e4" />
        <rect x="26" y="70" width="38" height="110" fill="#aab9cf" />
        <rect x="70" y="40" width="46" height="140" fill="#8ea1bc" />
        <rect x="122" y="84" width="34" height="96" fill="#aab9cf" />
        <rect x="160" y="58" width="40" height="122" fill="#7f93b0" />
        {[56, 78, 100, 122].map((y) => <rect key={y} x="80" y={y} width="8" height="10" fill="#e8eef6" />)}
        {[56, 78, 100, 122].map((y) => <rect key={`b${y}`} x="98" y={y} width="8" height="10" fill="#e8eef6" />)}
        {[80, 104, 128].map((y) => <rect key={`c${y}`} x="170" y={y} width="8" height="10" fill="#e8eef6" />)}
        <circle cx="150" cy="40" r="14" fill="#2b7fff" />
      </g>
    </svg>
  )
}
