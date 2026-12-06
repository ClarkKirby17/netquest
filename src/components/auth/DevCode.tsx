/* Shown only when email isn't configured (development): the code that
   would have been emailed. */
export function DevCode({ code }: { code: string }) {
  return (
    <div className="mt-6 rounded-[10px] border border-[rgba(255,184,77,.35)] bg-[rgba(255,184,77,.08)] px-4 py-3 text-sm">
      <p className="text-[#ffe2b3]">Email isn&apos;t set up on this server, so here is the code:</p>
      <p className="mt-1 font-[family-name:var(--font-mono-src)] text-xl font-bold tracking-[.3em] text-[var(--color-warn)]">{code}</p>
    </div>
  );
}
