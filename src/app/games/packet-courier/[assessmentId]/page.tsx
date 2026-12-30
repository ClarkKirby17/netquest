import GamePage from "@/components/games/GamePage";

/* /games/packet-courier/[assessmentId] */
export default function Page(props: {
  params: Promise<{ assessmentId: string }>;
  searchParams: Promise<{ preview?: string; autostart?: string }>;
}) {
  return <GamePage game="packet-courier" {...props} />;
}
