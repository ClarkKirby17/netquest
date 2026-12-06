import { CardGridSkeleton, HeadSkeleton, LoadingLabel } from "@/components/app/PageSkeletons";

export default function Loading() {
  return (
    <div>
      <LoadingLabel what="games" />
      <HeadSkeleton />
      <CardGridSkeleton n={6} cols="sm:grid-cols-2 lg:grid-cols-3" thumb />
    </div>
  );
}
