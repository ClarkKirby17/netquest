import { HeadSkeleton, LoadingLabel, TableSkeleton } from "@/components/app/PageSkeletons";

export default function Loading() {
  return (
    <div>
      <LoadingLabel />
      <HeadSkeleton action />
      <TableSkeleton />
    </div>
  );
}
