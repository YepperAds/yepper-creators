// Section label and headline shared by the marketing pages.
// The label is a numbered speech-bubble tag (Yepper's signature corner)
// followed by the plain label and a short rule that draws in on reveal.
export function Eyebrow({ children, tone = 'light', n }: { children: React.ReactNode; tone?: 'light' | 'dark'; n?: number }) {
  return (
    <p className={`inline-flex items-center gap-3 text-[15px] font-semibold tracking-[-0.01em] ${tone === 'dark' ? 'text-[#ffffffcc]' : 'text-[#3A3A3F]'}`}>
      <span className="mkt-tag-num" aria-hidden={n === undefined}>
        {n !== undefined ? String(n).padStart(2, '0') : '•'}
      </span>
      {children}
      <span aria-hidden="true" className="mkt-tag-rule" />
    </p>
  );
}

export function SectionTitle({ children, tone = 'light', className = '' }: { children: React.ReactNode; tone?: 'light' | 'dark'; className?: string }) {
  return (
    <h2 className={`mt-4 font-(--font-display) text-[clamp(2.1rem,4.6vw,3.75rem)] font-bold leading-[1.02] tracking-[-0.035em] ${tone === 'dark' ? 'text-[#fff]' : 'text-[#0B0B0C]'} ${className}`}>
      {children}
    </h2>
  );
}
