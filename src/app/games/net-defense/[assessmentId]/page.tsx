import GamePage from "@/components/games/GamePage";

/* /games/net-defense/[assessmentId] */
export default function Page(props: {
  params: Promise<{ assessmentId: string }>;
  searchParams: Promise<{ preview?: string; autostart?: string }>;
}) {
  return <GamePage game="net-defense" {...props} />;
}
