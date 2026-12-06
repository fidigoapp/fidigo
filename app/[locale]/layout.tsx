import { Suspense, type ReactNode } from "react";

type LocaleLayoutProps = {
  children: ReactNode;
};

function RouteLoadingFallback() {
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex min-h-screen items-center justify-center bg-background px-4 text-sm text-secondary-text"
    >
      Chargement de Fidigo…
    </div>
  );
}

export default function LocaleLayout({ children }: LocaleLayoutProps) {
  return <Suspense fallback={<RouteLoadingFallback />}>{children}</Suspense>;
}
