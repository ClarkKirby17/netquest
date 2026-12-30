import GamePage from "@/components/games/GamePage";

/* /games/bit-blaster/[assessmentId] */
export default function Page(props: {
  params: Promise<{ assessmentId: string }>;
  searchParams: Promise<{ preview?: string; autostart?: string }>;
}) {
  return <GamePage game="bit-blaster" {...props} />;
}
