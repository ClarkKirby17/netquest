import GamePage from "@/components/games/GamePage";

/* /games/subnet-maze/[assessmentId] */
export default function Page(props: {
  params: Promise<{ assessmentId: string }>;
  searchParams: Promise<{ preview?: string; autostart?: string }>;
}) {
  return <GamePage game="subnet-maze" {...props} />;
}
