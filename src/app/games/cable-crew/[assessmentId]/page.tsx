import GamePage from "@/components/games/GamePage";

/* /games/cable-crew/[assessmentId] */
export default function Page(props: {
  params: Promise<{ assessmentId: string }>;
  searchParams: Promise<{ preview?: string; autostart?: string }>;
}) {
  return <GamePage game="cable-crew" {...props} />;
}
