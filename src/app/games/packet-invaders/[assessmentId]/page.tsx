import GamePage from "@/components/games/GamePage";

/* /games/packet-invaders/[assessmentId] */
export default function Page(props: {
  params: Promise<{ assessmentId: string }>;
  searchParams: Promise<{ preview?: string; autostart?: string }>;
}) {
  return <GamePage game="packet-invaders" {...props} />;
}
