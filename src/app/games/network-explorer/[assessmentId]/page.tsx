import GamePage from "@/components/games/GamePage";

/* /games/network-explorer/[assessmentId] */
export default function Page(props: {
  params: Promise<{ assessmentId: string }>;
  searchParams: Promise<{ preview?: string; autostart?: string }>;
}) {
  return <GamePage game="network-explorer" {...props} />;
}
