import { AlertTriangle, Check } from "lucide-react";

/* Success / error message carried in the URL after a server action
   redirects (?saved= / ?error=). Icon + text, never colour alone. */
export function FlashBanner({ saved, error }: { saved?: string; error?: string }) {
  if (error) {
    return (
      <div
        role="alert"
        className="mb-4 flex items-start gap-2.5 rounded-[12px] border border-[rgba(255,77,109,.35)] bg-[rgba(255,77,109,.08)] px-5 py-3.5 text-sm text-[var(--color-alert)]"
      >
        <AlertTriangle size={16} className="mt-0.5 shrink-0" />
        <span>{error.slice(0, 400)}</span>
      </div>
    );
  }
  if (saved) {
    return (
      <div
        role="status"
        className="mb-4 flex items-start gap-2.5 rounded-[12px] border border-[rgba(0,245,160,.3)] bg-[var(--color-signal-soft)] px-5 py-3.5 text-sm text-[var(--color-signal)]"
      >
        <Check size={16} className="mt-0.5 shrink-0" />
        <span>{saved.slice(0, 400)}</span>
      </div>
    );
  }
  return null;
}
