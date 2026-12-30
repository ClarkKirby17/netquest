import GamePage from "@/components/games/GamePage";

/* /games/stack-drop/[assessmentId] */
export default function Page(props: {
  params: Promise<{ assessmentId: string }>;
  searchParams: Promise<{ preview?: string; autostart?: string }>;
}) {
  return <GamePage game="stack-drop" {...props} />;
}
