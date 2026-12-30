import GamePage from "@/components/games/GamePage";

/* /games/console-quest/[assessmentId] */
export default function Page(props: {
  params: Promise<{ assessmentId: string }>;
  searchParams: Promise<{ preview?: string; autostart?: string }>;
}) {
  return <GamePage game="console-quest" {...props} />;
}
