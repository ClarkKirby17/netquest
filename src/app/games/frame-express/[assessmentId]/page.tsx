import GamePage from "@/components/games/GamePage";

/* /games/frame-express/[assessmentId] */
export default function Page(props: {
  params: Promise<{ assessmentId: string }>;
  searchParams: Promise<{ preview?: string; autostart?: string }>;
}) {
  return <GamePage game="frame-express" {...props} />;
}
