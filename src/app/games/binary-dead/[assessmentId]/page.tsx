import GamePage from "@/components/games/GamePage";

/* /games/binary-dead/[assessmentId] */
export default function Page(props: {
  params: Promise<{ assessmentId: string }>;
  searchParams: Promise<{ preview?: string; autostart?: string }>;
}) {
  return <GamePage game="binary-dead" {...props} />;
}
