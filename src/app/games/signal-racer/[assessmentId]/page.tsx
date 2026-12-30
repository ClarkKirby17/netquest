import GamePage from "@/components/games/GamePage";

/* /games/signal-racer/[assessmentId] */
export default function Page(props: {
  params: Promise<{ assessmentId: string }>;
  searchParams: Promise<{ preview?: string; autostart?: string }>;
}) {
  return <GamePage game="signal-racer" {...props} />;
}
