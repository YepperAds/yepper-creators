// Eyebrow label and section headline shared by the marketing pages.
export function Eyebrow({ children, tone = 'light' }: { children: React.ReactNode; tone?: 'light' | 'dark' }) {
  return (
    <p className={`inline-flex items-center gap-2 text-[13px] font-semibold uppercase tracking-[0.14em] ${tone === 'dark' ? 'text-[#ffffff99]' : 'text-[#6B6B70]'}`}>
      <span className="h-2 w-2 rounded-full bg-[#E8472B]" />
      {children}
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
