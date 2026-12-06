import { HeadSkeleton, LoadingLabel, TableSkeleton } from "@/components/app/PageSkeletons";

export default function Loading() {
  return (
    <div>
      <LoadingLabel what="module" />
      <HeadSkeleton />
      <TableSkeleton rows={6} cols={2} />
    </div>
  );
}
