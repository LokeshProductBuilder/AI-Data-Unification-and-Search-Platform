"use client";

import { useRef, useState } from "react";
import { MAX_UPLOAD_BYTES, UPLOAD_ACCEPT } from "@/lib/upload-limits";

/** Lets someone choose files from their device, and uploads them one at a time. */
export function UploadButton({
  className,
  label,
  onDone,
}: {
  className: string;
  label: string;
  onDone: (result: { saved: number; notice: string | null; error: string | null }) => void;
}) {
  const input = useRef<HTMLInputElement | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const upload = async (files: File[]) => {
    let saved = 0;
    const cut: string[] = [];
    const problems: string[] = [];
    for (const [i, file] of files.entries()) {
      setBusy(files.length > 1 ? `Adding ${i + 1} of ${files.length}…` : "Adding your file…");
      if (file.size > MAX_UPLOAD_BYTES) {
        problems.push(`${file.name}: That file is over 4 MB.`);
        continue;
      }
      const body = new FormData();
      body.append("file", file);
      try {
        const res = await fetch("/api/files", { method: "POST", body });
        const data = (await res.json()) as { cut?: boolean; error?: string };
        if (!res.ok) throw new Error(data.error);
        saved += 1;
        if (data.cut) cut.push(file.name);
      } catch (e) {
        const reason = e instanceof Error && !(e instanceof SyntaxError || e instanceof TypeError) && e.message;
        problems.push(`${file.name}: ${reason || "Couldn't upload. Please try again."}`);
      }
    }
    setBusy(null);
    if (input.current) input.current.value = "";
    onDone({
      saved,
      error: problems.length > 0 ? problems.join(" ") : null,
      notice:
        saved === 0
          ? null
          : `Saved ${saved} file${saved === 1 ? "" : "s"}. You can ask about ${saved === 1 ? "it" : "them"} now.${
              cut.length > 0 ? ` Only the first part of ${cut.join(", ")} fits, about 70 pages.` : ""
            }`,
    });
  };

  return (
    <>
      <input
        ref={input}
        type="file"
        multiple
        accept={UPLOAD_ACCEPT}
        aria-label="Files to upload"
        className="hidden"
        onChange={(e) => {
          const files = [...(e.target.files ?? [])];
          if (files.length > 0) void upload(files);
        }}
      />
      <button
        type="button"
        onClick={() => input.current?.click()}
        disabled={busy !== null}
        className={className}
      >
        {busy ?? label}
      </button>
    </>
  );
}
