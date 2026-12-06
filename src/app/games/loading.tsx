/* Full-screen, like the game itself: no layout flash before it opens. */
export default function Loading() {
  return (
    <div className="fixed inset-0 bg-[var(--color-void)]">
      <div className="nq-game-loading" role="status">
        <div className="nq-game-loading-bar" />
        Loading game…
      </div>
    </div>
  );
}
