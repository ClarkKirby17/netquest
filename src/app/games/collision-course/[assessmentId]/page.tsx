import GamePage from "@/components/games/GamePage";

/* /games/collision-course/[assessmentId] */
export default function Page(props: {
  params: Promise<{ assessmentId: string }>;
  searchParams: Promise<{ preview?: string; autostart?: string }>;
}) {
  return <GamePage game="collision-course" {...props} />;
}
