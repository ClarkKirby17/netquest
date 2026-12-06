import GamePage from "@/components/games/GamePage";

/* /games/door-challenge/[assessmentId] */
export default function Page(props: {
  params: Promise<{ assessmentId: string }>;
  searchParams: Promise<{ preview?: string; autostart?: string }>;
}) {
  return <GamePage game="door-challenge" {...props} />;
}
