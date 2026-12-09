// Shared title treatment for every dashboard panel (Hot Deals, Notifications,
// Wallet, Analytics, Profile, ...) so they read as one consistent system
// instead of each page inventing its own heading style.
export default function PanelHeader({
  title,
  subtitle,
  action,
  align = 'left',
}: {
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
  align?: 'center' | 'left';
}) {
  if (align === 'center') {
    return (
      <div className="mb-8 text-center">
        <h1 className="font-(--font-display) text-2xl font-bold tracking-tight text-main sm:text-3xl">{title}</h1>
        {subtitle && <p className="mx-auto mt-2 max-w-xl text-[15px] text-subtle">{subtitle}</p>}
      </div>
    );
  }

  return (
    <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        <h1 className="font-(--font-display) text-2xl font-bold tracking-tight text-main sm:text-3xl">{title}</h1>
        {subtitle && <p className="mt-2 max-w-2xl text-[15px] text-subtle">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}
