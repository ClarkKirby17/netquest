"use client";

import { useRef, useState } from "react";
import { ImagePlus, Loader2, X } from "lucide-react";
import { uploadImage } from "@/lib/uploads";
import { labelCx, helpCx } from "./styles";

/* Cover picture for an arcade game tile. Uploads to Blob storage with the
   same checked image upload the lesson editor uses; the URL rides along
   in a hidden field. */
export default function CoverField({ initial, terminal = false }: { initial?: string | null; terminal?: boolean }) {
  const [url, setUrl] = useState(initial ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);

  const onFile = async (file: File) => {
    setBusy(true);
    setError(null);
    const data = new FormData();
    data.append("file", file);
    data.append("folder", "covers");
    const res = await uploadImage(data);
    setBusy(false);
    if (res.error || !res.url) setError(res.error ?? "Upload failed.");
    else setUrl(res.url);
  };

  return (
    <div>
      <span className={labelCx}>{terminal ? "Picture above the objectives (optional)" : "Cover picture (optional)"}</span>
      <input type="hidden" name="coverUrl" value={url} />
      <div className="flex flex-wrap items-center gap-4">
        <div
          className="nq-arcade-thumb relative aspect-[16/10] w-48 overflow-hidden rounded-[12px] border border-[var(--color-line)]"
          style={url ? { backgroundImage: `url(${JSON.stringify(url)})`, backgroundSize: "cover", backgroundPosition: "center" } : undefined}
        >
          {!url && <span className="absolute inset-0 grid place-items-center text-xs text-[var(--color-muted)]">Default art</span>}
        </div>
        <div className="flex flex-col gap-2">
          <button type="button" onClick={() => input.current?.click()} disabled={busy} className="btn btn-ghost px-3 py-1.5 text-[.85rem]">
            {busy ? <Loader2 size={15} className="animate-spin" /> : <ImagePlus size={15} />} {url ? "Replace" : "Upload"}
          </button>
          {url && (
            <button type="button" onClick={() => setUrl("")} className="inline-flex items-center gap-1 text-xs text-[var(--color-muted)] hover:text-[var(--color-alert)]">
              <X size={13} /> Remove
            </button>
          )}
        </div>
      </div>
      <input
        ref={input}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void onFile(f);
          e.target.value = "";
        }}
      />
      {error && <p className="mt-1.5 text-xs text-[var(--color-alert)]">{error}</p>}
      <p className={helpCx}>
        {terminal
          ? "Shown in the terminal above the objectives, e.g. the lab topology. Students can click it to enlarge it. Every scenario shows the same picture."
          : "Shown on the Arcade games page. Wide pictures (16:10) look best. Without one, the game\u2019s own art is used."}
      </p>
    </div>
  );
}
