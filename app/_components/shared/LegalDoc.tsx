import HomeHeader from '@/app/_components/home/HomeHeader';
import MarketingFooter from '@/app/_components/home/MarketingFooter';
import type { LegalSection } from './LegalContent';

// Turns plain-text URLs inside a policy point into real links (needed so
// Google's reviewers can click through to the YouTube Terms / Google Privacy
// Policy / permissions page referenced in the policy text).
function linkify(text: string) {
  return text.split(/(https?:\/\/[^\s)]+)/g).map((part, i) =>
    i % 2 === 1 ? (
      <a
        key={i}
        href={part}
        target="_blank"
        rel="noopener noreferrer"
        className="break-words font-medium text-[#0B0B0C] underline decoration-[#E8472B] decoration-2 underline-offset-2"
      >
        {part}
      </a>
    ) : (
      part
    ),
  );
}

function anchorFor(title: string, index: number) {
  const slug = title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  return `s${index + 1}-${slug}`;
}

// Shared layout for /privacy and /terms. Design only: the label, headline,
// intro and every section/point are rendered exactly as passed in.
export default function LegalDoc({
  label,
  headline,
  intro,
  effectiveDate,
  sections,
}: {
  label: string;
  headline: string;
  intro: string[];
  effectiveDate: string;
  sections: LegalSection[];
}) {
  return (
    <div className="min-h-screen bg-[#FAFAF8] text-[#0B0B0C]">
      <HomeHeader />

      {/* ── Header block ─────────────────────────────────────── */}
      <section className="mkt-dots-dark rounded-b-[40px] text-[#fff] sm:rounded-b-[72px]">
        <div className="mx-auto max-w-6xl px-5 py-16 sm:px-8 sm:py-24 lg:px-10">
          <p className="inline-flex items-center gap-3 text-[15px] font-semibold tracking-[-0.01em] text-[#ffffffcc]">
            <span aria-hidden="true" className="mkt-tag-num">Y</span>
            {label}
            <span aria-hidden="true" className="mkt-tag-rule" />
          </p>
          <h1 className="mt-5 max-w-4xl font-(--font-display) text-[clamp(2.4rem,5.5vw,4.25rem)] font-bold leading-[1.02] tracking-[-0.04em]">
            {headline}
          </h1>
          <div className="mt-7 max-w-2xl space-y-4 text-[17px] leading-8 text-[#ffffffb3]">
            {intro.map((paragraph, i) => <p key={i}>{paragraph}</p>)}
          </div>
          <div className="mt-8 inline-flex items-center gap-3 rounded-full border border-[#ffffff26] px-4 py-2 text-[13px]">
            <span className="font-semibold uppercase tracking-wider text-[#ffffff80]">Effective date</span>
            <span className="font-bold">{effectiveDate}</span>
          </div>
        </div>
      </section>

      {/* ── Sections ─────────────────────────────────────────── */}
      <div className="mx-auto grid max-w-6xl gap-10 px-5 py-16 sm:px-8 sm:py-20 lg:grid-cols-[240px_1fr] lg:gap-16 lg:px-10">
        <aside className="hidden lg:block">
          <nav aria-label="On this page" className="sticky top-28">
            <p className="text-[12px] font-semibold uppercase tracking-[0.14em] text-[#7A7A80]">On this page</p>
            <ol className="mt-4 space-y-1 border-l border-[#E4E2DC]">
              {sections.map((section, i) => (
                <li key={section.title}>
                  <a
                    href={`#${anchorFor(section.title, i)}`}
                    className="-ml-px block border-l-2 border-transparent py-1.5 pl-4 text-[14px] font-medium text-[#5A5A60] transition hover:border-[#E8472B] hover:text-[#0B0B0C]"
                  >
                    {section.title}
                  </a>
                </li>
              ))}
            </ol>
          </nav>
        </aside>

        <div className="space-y-4">
          {sections.map((section, i) => (
            <section
              key={section.title}
              id={anchorFor(section.title, i)}
              className="scroll-mt-24 rounded-xl border border-[#E4E2DC] bg-[#fff] p-6 sm:p-9"
            >
              <div className="flex items-baseline gap-4">
                <span className="font-(--font-display) text-[15px] font-bold tabular-nums text-[#E8472B]">{String(i + 1).padStart(2, '0')}</span>
                <h2 className="font-(--font-display) text-2xl font-bold tracking-[-0.02em] sm:text-[28px]">{section.title}</h2>
              </div>
              <ol className="mt-6 list-outside list-decimal space-y-4 pl-5 text-[16px] leading-7 text-[#4A4A50] marker:font-bold marker:text-[#0B0B0C] sm:ml-9">
                {section.points.map((point, j) => <li key={j} className="pl-1">{linkify(point)}</li>)}
              </ol>
            </section>
          ))}
        </div>
      </div>

      <MarketingFooter />
    </div>
  );
}
