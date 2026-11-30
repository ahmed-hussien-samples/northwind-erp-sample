// Brand mark: an N whose right stem turns into an arrow pointing north.
// Colours come from CSS variables so it adapts to light and dark.
export function Logo({ size = 32 }: { size?: number }) {
  const p = { fill: 'none', strokeWidth: 9, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      <path d="M11 54V17L45 54V13" stroke="var(--primary)" {...p} />
      <path d="M33 25L45 13L57 25" stroke="var(--accent)" {...p} />
    </svg>
  );
}
