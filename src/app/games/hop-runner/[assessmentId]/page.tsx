import GamePage from "@/components/games/GamePage";

/* /games/hop-runner/[assessmentId] */
export default function Page(props: {
  params: Promise<{ assessmentId: string }>;
  searchParams: Promise<{ preview?: string; autostart?: string }>;
}) {
  return <GamePage game="hop-runner" {...props} />;
}
