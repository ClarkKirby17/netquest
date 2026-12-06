import GamePage from "@/components/games/GamePage";

/* /games/firewall-defense/[assessmentId] */
export default function Page(props: {
  params: Promise<{ assessmentId: string }>;
  searchParams: Promise<{ preview?: string; autostart?: string }>;
}) {
  return <GamePage game="firewall-defense" {...props} />;
}
