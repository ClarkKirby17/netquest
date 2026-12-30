import GamePage from "@/components/games/GamePage";

/* /games/mac-table-rush/[assessmentId] */
export default function Page(props: {
  params: Promise<{ assessmentId: string }>;
  searchParams: Promise<{ preview?: string; autostart?: string }>;
}) {
  return <GamePage game="mac-table-rush" {...props} />;
}
