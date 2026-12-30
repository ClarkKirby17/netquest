import GamePage from "@/components/games/GamePage";

/* /games/route-architect/[assessmentId] */
export default function Page(props: {
  params: Promise<{ assessmentId: string }>;
  searchParams: Promise<{ preview?: string; autostart?: string }>;
}) {
  return <GamePage game="route-architect" {...props} />;
}
