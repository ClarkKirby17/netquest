import GamePage from "@/components/games/GamePage";

/* /games/switch-rush/[assessmentId] */
export default function Page(props: {
  params: Promise<{ assessmentId: string }>;
  searchParams: Promise<{ preview?: string; autostart?: string }>;
}) {
  return <GamePage game="switch-rush" {...props} />;
}
