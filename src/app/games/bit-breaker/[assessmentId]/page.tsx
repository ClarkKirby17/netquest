import GamePage from "@/components/games/GamePage";

/* /games/bit-breaker/[assessmentId] */
export default function Page(props: {
  params: Promise<{ assessmentId: string }>;
  searchParams: Promise<{ preview?: string; autostart?: string }>;
}) {
  return <GamePage game="bit-breaker" {...props} />;
}
