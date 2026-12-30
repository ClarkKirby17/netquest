import GamePage from "@/components/games/GamePage";

/* /games/net-strike/[assessmentId] */
export default function Page(props: {
  params: Promise<{ assessmentId: string }>;
  searchParams: Promise<{ preview?: string; autostart?: string }>;
}) {
  return <GamePage game="net-strike" {...props} />;
}
