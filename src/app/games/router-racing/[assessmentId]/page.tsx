import GamePage from "@/components/games/GamePage";

/* /games/router-racing/[assessmentId] */
export default function Page(props: {
  params: Promise<{ assessmentId: string }>;
  searchParams: Promise<{ preview?: string; autostart?: string }>;
}) {
  return <GamePage game="router-racing" {...props} />;
}
