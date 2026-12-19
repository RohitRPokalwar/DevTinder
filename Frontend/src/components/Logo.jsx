// FILE: components/Logo.jsx
// The MatchStack mark (two cards in a stack) with the name next to it.
// Colours come from the theme, so it follows dark and light.
function Logo({ withName = true }) {
  return (
    <span className="inline-flex items-center gap-2">
      <svg viewBox="0 0 32 32" className="h-7 w-7" aria-hidden="true">
        <rect x="7" y="7" width="14" height="18" rx="3" className="fill-secondary" transform="rotate(-9 14 16)" />
        <rect x="11" y="6" width="14" height="19" rx="3" className="fill-primary" transform="rotate(7 18 15.5)" />
      </svg>
      {withName && <span className="font-serif text-xl font-semibold tracking-tight">MatchStack</span>}
    </span>
  );
}

export default Logo;
