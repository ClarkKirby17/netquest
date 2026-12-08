import GamePage from "@/components/games/GamePage";

/* /games/net-cli/[assessmentId] */
export default function Page(props: {
  params: Promise<{ assessmentId: string }>;
  searchParams: Promise<{ preview?: string; autostart?: string; scenario?: string; level?: string; topology?: string }>;
}) {
  return <GamePage game="net-cli" {...props} />;
}
