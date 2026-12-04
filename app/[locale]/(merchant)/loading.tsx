export default function MerchantLoading() {
  return (
    <div className="min-h-[60vh] space-y-6" role="status" aria-live="polite" aria-label="Chargement de la page">
      <div className="flex items-center justify-between gap-4">
        <div className="space-y-2">
          <div className="h-8 w-52 animate-pulse rounded-lg bg-muted" />
          <div className="h-4 w-72 max-w-full animate-pulse rounded bg-muted" />
        </div>
        <div className="hidden h-10 w-32 animate-pulse rounded-lg bg-muted sm:block" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, index) => (
          <div key={index} className="h-28 animate-pulse rounded-xl border border-border bg-card" />
        ))}
      </div>
      <div className="space-y-4 rounded-xl border border-border bg-card p-5">
        <div className="h-6 w-40 animate-pulse rounded bg-muted" />
        {Array.from({ length: 5 }).map((_, index) => (
          <div key={index} className="h-12 animate-pulse rounded-lg bg-muted" />
        ))}
      </div>
      <span className="sr-only">Chargement en cours…</span>
    </div>
  );
}
