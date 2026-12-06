import GamePage from "@/components/games/GamePage";

/* /games/botnet-boss/[assessmentId] */
export default function Page(props: {
  params: Promise<{ assessmentId: string }>;
  searchParams: Promise<{ preview?: string; autostart?: string }>;
}) {
  return <GamePage game="botnet-boss" {...props} />;
}
