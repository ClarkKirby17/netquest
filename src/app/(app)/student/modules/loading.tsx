import { CardGridSkeleton, HeadSkeleton, LoadingLabel } from "@/components/app/PageSkeletons";

export default function Loading() {
  return (
    <div>
      <LoadingLabel what="modules" />
      <HeadSkeleton />
      <CardGridSkeleton n={6} />
    </div>
  );
}
