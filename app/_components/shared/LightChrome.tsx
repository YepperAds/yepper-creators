'use client';

import { useLayoutEffect } from 'react';

// Yepper is dark-only, but the marketing pages draw a light design with
// literal colors. This gives them light browser chrome (scrollbars, native
// form controls) while they're open, and hands dark back on the way out.
export default function LightChrome({ children }: { children: React.ReactNode }) {
  useLayoutEffect(() => {
    const root = document.documentElement;
    root.style.colorScheme = 'light';
    return () => { root.style.colorScheme = 'dark'; };
  }, []);

  return (
    <div className="contents" style={{ colorScheme: 'light' }}>
      {children}
    </div>
  );
}
