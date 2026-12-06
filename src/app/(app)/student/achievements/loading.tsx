import { CardGridSkeleton, HeadSkeleton, LoadingLabel, PanelSkeleton, StatsSkeleton } from "@/components/app/PageSkeletons";

export default function Loading() {
  return (
    <div>
      <LoadingLabel what="achievements" />
      <HeadSkeleton />
      <PanelSkeleton lines={2} />
      <div className="my-5"><StatsSkeleton n={3} /></div>
      <CardGridSkeleton n={6} cols="sm:grid-cols-2 lg:grid-cols-3" />
    </div>
  );
}
