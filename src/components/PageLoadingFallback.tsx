import { LoaderCircle } from 'lucide-react';

export function PageLoadingFallback() {
  return (
    <div className="flex min-h-48 items-center justify-center gap-2 text-sm text-slate-700" role="status" aria-live="polite">
      <LoaderCircle className="h-5 w-5 animate-spin" aria-hidden="true" />
      <span>Loading dashboard view…</span>
    </div>
  );
}
