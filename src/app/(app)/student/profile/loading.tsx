import { HeadSkeleton, LoadingLabel, PanelSkeleton, StatsSkeleton } from "@/components/app/PageSkeletons";

export default function Loading() {
  return (
    <div>
      <LoadingLabel what="profile" />
      <HeadSkeleton />
      <div className="mb-4"><PanelSkeleton lines={3} /></div>
      <StatsSkeleton />
      <div className="mt-4 grid gap-4 lg:grid-cols-[1.3fr_1fr]">
        <PanelSkeleton lines={6} />
        <PanelSkeleton lines={5} />
      </div>
    </div>
  );
}
