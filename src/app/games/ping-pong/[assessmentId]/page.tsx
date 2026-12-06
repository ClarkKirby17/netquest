import GamePage from "@/components/games/GamePage";

/* /games/ping-pong/[assessmentId] */
export default function Page(props: {
  params: Promise<{ assessmentId: string }>;
  searchParams: Promise<{ preview?: string; autostart?: string }>;
}) {
  return <GamePage game="ping-pong" {...props} />;
}
