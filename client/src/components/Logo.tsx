/** The bridge mark: a chalk arc over a green road, on an ink tile. */
export function Logo({ className = 'h-9 w-9' }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
      <rect width="64" height="64" rx="16" fill="#14213d" />
      <path d="M22 33v13M32 25v21M42 33v13" stroke="#ffc933" strokeWidth="3" strokeLinecap="round" opacity=".55" />
      <path d="M11 45c5-14 12-21 21-21s16 7 21 21" fill="none" stroke="#ffc933" strokeWidth="5" strokeLinecap="round" />
      <path d="M9 47h46" stroke="#17a35a" strokeWidth="5" strokeLinecap="round" />
      <circle cx="32" cy="14" r="3" fill="#17a35a" />
    </svg>
  )
}

export function Wordmark({ light = false }: { light?: boolean }) {
  return (
    <span className={`font-display text-lg font-extrabold tracking-tight ${light ? 'text-white' : 'text-ink'}`}>
      Maths<span className={light ? 'text-brand-500' : 'text-brand-600'}> AI </span>Bridge
    </span>
  )
}
