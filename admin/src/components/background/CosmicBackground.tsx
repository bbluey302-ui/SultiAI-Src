/**
 * Flat page substrate: solid background colour plus a barely-visible static
 * grain (<=3% opacity, defined in globals.css). No nebulae, stars, or drift —
 * decorative motion was removed in the console redesign.
 *
 * `variant` is kept for API compatibility; both variants render the same
 * quiet surface.
 */
export function CosmicBackground(props: { variant?: 'app' | 'focused' }) {
  void props;
  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
      <div className="cosmic-base absolute inset-0" />
      <div className="cosmic-stars absolute inset-0" />
    </div>
  );
}
