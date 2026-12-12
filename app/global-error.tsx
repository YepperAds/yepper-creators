'use client';

import './globals.css';
import StatusScreen from '@/app/_components/shared/StatusScreen';

// Shown only when the root layout itself fails, so it brings its own <html>.
export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="en" data-theme="dark">
      <body style={{ margin: 0, fontFamily: 'system-ui, sans-serif' }}>
        <StatusScreen
          kind="error"
          eyebrow="Something went wrong"
          title="Yepper hit a snag."
          body="The app couldn’t start properly. Reload to try again."
          note={error.digest ? `Reference: ${error.digest}` : undefined}
        >
          <button type="button" onClick={reset} className="mkt-btn mkt-btn-coral mkt-btn-md">
            Reload
          </button>
        </StatusScreen>
      </body>
    </html>
  );
}
