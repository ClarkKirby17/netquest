import GamePage from "@/components/games/GamePage";

/* /games/data-center-chase/[assessmentId] */
export default function Page(props: {
  params: Promise<{ assessmentId: string }>;
  searchParams: Promise<{ preview?: string; autostart?: string }>;
}) {
  return <GamePage game="data-center-chase" {...props} />;
}
