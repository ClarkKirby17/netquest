import { HeadSkeleton, LoadingLabel, PanelSkeleton, StatsSkeleton } from "@/components/app/PageSkeletons";

/* Next shows this the instant a navigation starts, so the screen never
   looks frozen while the server works. Pages with their own shape have
   their own loading.tsx next to them; this is the fallback. */
export default function Loading() {
  return (
    <div>
      <LoadingLabel />
      <HeadSkeleton />
      <StatsSkeleton />
      <div className="mt-4 grid gap-4 lg:grid-cols-[1.4fr_1fr]">
        <PanelSkeleton lines={6} />
        <PanelSkeleton lines={4} />
      </div>
    </div>
  );
}
