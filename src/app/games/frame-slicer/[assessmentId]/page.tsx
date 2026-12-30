import GamePage from "@/components/games/GamePage";

/* /games/frame-slicer/[assessmentId] */
export default function Page(props: {
  params: Promise<{ assessmentId: string }>;
  searchParams: Promise<{ preview?: string; autostart?: string }>;
}) {
  return <GamePage game="frame-slicer" {...props} />;
}
