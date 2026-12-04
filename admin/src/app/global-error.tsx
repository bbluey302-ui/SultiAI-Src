'use client';

/**
 * This screen replaces the root layout, so the stylesheet may not be present.
 * Values are therefore inlined, and they mirror the `midnightTeal` tokens in
 * `globals.css` so the crash screen still looks like the product.
 */
export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="en">
      <body style={{ margin: 0 }}>
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            minHeight: '100vh',
            fontFamily: 'system-ui, -apple-system, sans-serif',
            padding: 32,
            textAlign: 'center',
            backgroundColor: '#0b0f14',
            color: '#e6eaf0',
          }}
        >
          <div
            style={{
              width: 64,
              height: 64,
              borderRadius: 12,
              backgroundColor: 'rgba(239, 68, 68, 0.12)',
              border: '1px solid rgba(239, 68, 68, 0.3)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              marginBottom: 20,
            }}
          >
            <svg
              width="30"
              height="30"
              viewBox="0 0 24 24"
              fill="none"
              stroke="#ef4444"
              strokeWidth="2"
              strokeLinecap="round"
              aria-hidden="true"
            >
              <circle cx="12" cy="12" r="10" />
              <line x1="12" y1="8" x2="12" y2="12" />
              <line x1="12" y1="16" x2="12.01" y2="16" />
            </svg>
          </div>
          <h2
            style={{ fontSize: 20, fontWeight: 700, margin: '0 0 8px', letterSpacing: '-0.01em' }}
          >
            Something went wrong
          </h2>
          <p style={{ fontSize: 14, color: '#8b95a5', margin: '0 0 26px', maxWidth: 400 }}>
            {error?.message || 'An unexpected error occurred.'}
          </p>
          <button
            onClick={() => reset()}
            style={{
              padding: '11px 24px',
              borderRadius: 8,
              border: 'none',
              cursor: 'pointer',
              backgroundColor: '#14b8a6',
              color: '#06231f',
              fontWeight: 600,
              fontSize: 14,
            }}
          >
            Try Again
          </button>
        </div>
      </body>
    </html>
  );
}
