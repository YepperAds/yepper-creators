import { ArrowLeftIcon } from "@/app/_components/shared/flaticon-icons";

// Page title for dashboard panels: a back pill and a confident display
// heading, sitting on the panel itself (no boxed bar), with enough room
// above and below that content never feels jammed against it.
export default function PageHeader({ title, onBack }: { title: string; onBack?: () => void }) {
  return (
    <div className="shrink-0 pb-4 pt-6 sm:pt-8">
      {onBack && (
        <button
          onClick={onBack}
          className="mb-4 inline-flex h-9 items-center gap-1.5 rounded-full bg-glass px-3.5 text-sm font-semibold text-subtle ring-1 ring-hairline transition-colors hover:bg-glass-strong hover:text-main"
        >
          <ArrowLeftIcon className="h-4 w-4" /> Back
        </button>
      )}
      <h1 className="font-(--font-display) text-2xl font-bold tracking-tight text-main sm:text-3xl">{title}</h1>
    </div>
  );
}
