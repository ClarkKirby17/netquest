import GamePage from "@/components/games/GamePage";

/* /games/night-shift/[assessmentId] */
export default function Page(props: {
  params: Promise<{ assessmentId: string }>;
  searchParams: Promise<{ preview?: string; autostart?: string }>;
}) {
  return <GamePage game="night-shift" {...props} />;
}
