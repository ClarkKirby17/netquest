import GamePage from "@/components/games/GamePage";

/* /games/arp-bomber/[assessmentId] */
export default function Page(props: {
  params: Promise<{ assessmentId: string }>;
  searchParams: Promise<{ preview?: string; autostart?: string }>;
}) {
  return <GamePage game="arp-bomber" {...props} />;
}
