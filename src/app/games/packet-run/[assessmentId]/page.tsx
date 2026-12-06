import GamePage from "@/components/games/GamePage";

/* /games/packet-run/[assessmentId] */
export default function Page(props: {
  params: Promise<{ assessmentId: string }>;
  searchParams: Promise<{ preview?: string; autostart?: string }>;
}) {
  return <GamePage game="packet-run" {...props} />;
}
