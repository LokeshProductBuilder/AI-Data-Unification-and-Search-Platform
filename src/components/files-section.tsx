"use client";

import { useEffect, useState } from "react";
import { DrivePicker } from "@/components/drive-picker";
import { UploadButton } from "@/components/upload-button";

/** Add files, and see or remove the ones Unify has. `revision` changes with the files. */
export function FilesSection({
  drive,
  revision,
  onChanged,
  onNotice,
  onError,
}: {
  drive: boolean;
  revision: string;
  onChanged: () => void;
  onNotice: (message: string) => void;
  onError: (message: string) => void;
}) {
  const [files, setFiles] = useState<{ id: string; name: string }[]>([]);

  useEffect(() => {
    let cancelled = false;
    void fetch("/api/files")
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { files: { id: string; name: string }[] } | null) => {
        if (!cancelled && data) setFiles(data.files);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [revision]);

  const remove = async (id: string) => {
    const res = await fetch(`/api/files/${id}`, { method: "DELETE" }).catch(() => null);
    if (!res?.ok) {
      onError("Couldn't remove that file. Please try again.");
      return;
    }
    setFiles((prev) => prev.filter((file) => file.id !== id));
    onChanged();
  };

  return (
    <div className="mt-4 border-t border-border-subtle pt-4">
      <div className="space-y-2">
        <UploadButton
          className="btn btn-plain w-full"
          label="Upload files"
          onDone={({ notice, error }) => {
            if (error) onError([notice, error].filter(Boolean).join(" "));
            else if (notice) onNotice(notice);
            onChanged();
          }}
        />
        {drive && (
          <DrivePicker
            onSaved={(message) => {
              onNotice(message);
              onChanged();
            }}
            onError={onError}
          />
        )}
      </div>
      {files.length > 0 ? (
        <ul className="mt-3 max-h-64 space-y-2 overflow-y-auto text-sm">
          {files.map((file) => (
            <li key={file.id} className="flex items-center gap-2">
              <span className="min-w-0 flex-1 truncate" title={file.name}>
                {file.name}
              </span>
              <button
                onClick={() => void remove(file.id)}
                aria-label={`Remove ${file.name}`}
                className="rounded px-1 text-fg-muted underline-offset-2 hover:text-danger hover:underline"
              >
                Remove
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-2 text-center text-sm text-fg-muted">PDF, Word, text or CSV, up to 4 MB</p>
      )}
    </div>
  );
}
