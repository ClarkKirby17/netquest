import { HeadSkeleton, LoadingLabel, PanelSkeleton } from "@/components/app/PageSkeletons";

export default function Loading() {
  return (
    <div>
      <LoadingLabel what="assessment" />
      <HeadSkeleton action />
      <div className="grid gap-4 lg:grid-cols-[1.5fr_1fr]">
        <PanelSkeleton lines={8} />
        <PanelSkeleton lines={5} />
      </div>
    </div>
  );
}
