import { Skeleton } from "@/components/ui";

/* Placeholders shaped like the real pages, shown by each route's
   loading.tsx the instant a link is clicked. Shapes, not spinners: the
   page "arrives" where the content will be, so nothing jumps. */

function Line({ w, h = "h-4" }: { w: string; h?: string }) {
  return <Skeleton className={h} style={{ width: w }} />;
}

export function HeadSkeleton({ action = false }: { action?: boolean }) {
  return (
    <div className="mb-8 flex flex-wrap items-end justify-between gap-4" aria-hidden>
      <div className="min-w-0 flex-1">
        <Skeleton className="h-3 w-28" />
        <Skeleton className="mt-3 h-9 w-72 max-w-full" />
        <Skeleton className="mt-2.5 h-4 w-[26rem] max-w-full" />
      </div>
      {action && <Skeleton className="h-10 w-36 rounded-[10px]" />}
    </div>
  );
}

export function StatsSkeleton({ n = 4 }: { n?: number }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4" aria-hidden>
      {Array.from({ length: n }, (_, i) => (
        <div key={i} className="nq-card flex items-start gap-3 p-5">
          <Skeleton className="h-10 w-10 shrink-0 rounded-[10px]" />
          <div className="flex-1">
            <Skeleton className="h-3 w-16" />
            <Skeleton className="mt-2.5 h-6 w-20" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function CardGridSkeleton({ n = 6, cols = "md:grid-cols-2", thumb = false }: { n?: number; cols?: string; thumb?: boolean }) {
  return (
    <div className={`grid gap-4 ${cols}`} aria-hidden>
      {Array.from({ length: n }, (_, i) => (
        <div key={i} className="nq-card overflow-hidden">
          {thumb && <Skeleton className="aspect-[16/10] w-full rounded-none" />}
          <div className="space-y-2.5 p-5">
            <Skeleton className="h-3 w-20" />
            <Skeleton className="h-5 w-3/4" />
            <Skeleton className="h-3.5 w-full" />
            <Skeleton className="h-3.5 w-5/6" />
            {!thumb && <Skeleton className="mt-4 h-1.5 w-full rounded-full" />}
          </div>
        </div>
      ))}
    </div>
  );
}

export function TableSkeleton({ rows = 8, cols = 4 }: { rows?: number; cols?: number }) {
  const widths = ["40%", "24%", "18%", "12%", "16%", "10%"];
  return (
    <div className="nq-card overflow-hidden" aria-hidden>
      <div className="flex items-center justify-between border-b border-[var(--color-line)] px-5 py-4">
        <Skeleton className="h-4 w-40" />
        <Skeleton className="h-8 w-28 rounded-[8px]" />
      </div>
      {Array.from({ length: rows }, (_, r) => (
        <div key={r} className="flex items-center gap-6 border-b border-[var(--color-line)] px-5 py-3.5 last:border-0">
          <Skeleton className="h-8 w-8 shrink-0 rounded-full" />
          {Array.from({ length: cols }, (_, c) => (
            <Line key={c} w={widths[c % widths.length]} h="h-3.5" />
          ))}
        </div>
      ))}
    </div>
  );
}

export function PanelSkeleton({ lines = 5 }: { lines?: number }) {
  return (
    <div className="nq-card p-5" aria-hidden>
      <Skeleton className="h-4 w-40" />
      <div className="mt-5 space-y-3">
        {Array.from({ length: lines }, (_, i) => (
          <Line key={i} w={`${[92, 78, 86, 64, 72, 90][i % 6]}%`} h="h-3.5" />
        ))}
      </div>
    </div>
  );
}

/* For screen readers: say what's happening once, not per shape. */
export function LoadingLabel({ what = "page" }: { what?: string }) {
  return <span className="sr-only" role="status">Loading {what}…</span>;
}
