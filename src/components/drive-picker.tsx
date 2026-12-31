"use client";

import { useEffect, useState } from "react";

interface PickerDoc {
  id?: string;
}

interface PickerResponse {
  action: string;
  docs?: PickerDoc[];
}

interface PickerBuilder {
  addView: (view: unknown) => PickerBuilder;
  enableFeature: (feature: unknown) => PickerBuilder;
  setOAuthToken: (token: string) => PickerBuilder;
  setDeveloperKey: (key: string) => PickerBuilder;
  setAppId: (id: string) => PickerBuilder;
  setCallback: (cb: (data: PickerResponse) => void) => PickerBuilder;
  build: () => { setVisible: (visible: boolean) => void };
}

declare global {
  interface Window {
    gapi?: { load: (name: string, cb: () => void) => void };
    google?: {
      picker: {
        PickerBuilder: new () => PickerBuilder;
        ViewId: { DOCS: unknown };
        Feature: { MULTISELECT_ENABLED: unknown };
        Action: { PICKED: string; CANCEL: string };
        DocsView: new (view?: unknown) => { setMode: (mode: unknown) => unknown };
        DocsViewMode: { LIST: unknown };
      };
    };
  }
}

function loadPicker(): Promise<void> {
  if (window.google?.picker) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const start = () => {
      if (!window.gapi) {
        reject(new Error("picker"));
        return;
      }
      window.gapi.load("picker", () => resolve());
    };
    if (window.gapi) {
      start();
      return;
    }
    const script = document.createElement("script");
    script.src = "https://apis.google.com/js/api.js";
    script.onload = start;
    script.onerror = () => reject(new Error("picker"));
    document.body.appendChild(script);
  });
}

export function DrivePicker({
  onSaved,
  onRemoved,
  onError,
}: {
  onSaved: (message: string) => void;
  onRemoved: () => void;
  onError: (message: string) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [files, setFiles] = useState<{ id: string; name: string }[]>([]);

  const loadFiles = async () => {
    const res = await fetch("/api/drive/files");
    if (!res.ok) return;
    const data = (await res.json()) as { files: { id: string; name: string }[] };
    setFiles(data.files);
  };

  useEffect(() => {
    let cancelled = false;
    void fetch("/api/drive/files")
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { files: { id: string; name: string }[] } | null) => {
        if (!cancelled && data) setFiles(data.files);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const choose = async () => {
    setBusy(true);
    try {
      const res = await fetch("/api/drive/picker");
      const setup = (await res.json()) as {
        accessToken?: string;
        apiKey?: string;
        appId?: string;
        error?: string;
      };
      if (!res.ok || !setup.accessToken || !setup.apiKey || !setup.appId) {
        throw new Error(setup.error ?? "picker");
      }
      await loadPicker();
      const pickerApi = window.google?.picker;
      if (!pickerApi) throw new Error("picker");

      const view = new pickerApi.DocsView(pickerApi.ViewId.DOCS);
      view.setMode(pickerApi.DocsViewMode.LIST);

      await new Promise<void>((resolve, reject) => {
        const picker = new pickerApi.PickerBuilder()
          .addView(view)
          .enableFeature(pickerApi.Feature.MULTISELECT_ENABLED)
          .setOAuthToken(setup.accessToken!)
          .setDeveloperKey(setup.apiKey!)
          .setAppId(setup.appId!)
          .setCallback((data) => {
            // It also reports "loaded" as it opens, which isn't an ending.
            if (data.action === pickerApi.Action.CANCEL) resolve();
            if (data.action !== pickerApi.Action.PICKED) return;
            const fileIds = (data.docs ?? []).map((doc) => doc.id).filter((id): id is string => Boolean(id));
            void fetch("/api/drive/files", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ fileIds }),
            })
              .then(async (saved) => {
                const result = (await saved.json()) as { saved?: number; skipped?: number; error?: string };
                if (!saved.ok) throw new Error(result.error ?? "save");
                await loadFiles();
                const count = result.saved ?? 0;
                onSaved(
                  count === 0
                    ? "Those files had no text Unify can read. Try a Doc, PDF, or text file."
                    : `Saved ${count} file${count === 1 ? "" : "s"}. You can ask about them now.`,
                );
                resolve();
              })
              .catch((err: unknown) => reject(err));
          })
          .build();
        picker.setVisible(true);
      });
    } catch (err) {
      onError(err instanceof Error && err.message !== "picker" ? err.message : "Couldn't open Google Drive. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const remove = async (id: string) => {
    const res = await fetch(`/api/drive/files/${id}`, { method: "DELETE" });
    if (!res.ok) {
      onError("Couldn't remove that file. Please try again.");
      return;
    }
    onRemoved();
    await loadFiles();
  };

  return (
    <div className="mt-4 border-t border-border-subtle pt-4">
      <button onClick={() => void choose()} disabled={busy} className="btn btn-plain w-full">
        {busy ? "Opening Drive…" : "Choose Drive files"}
      </button>
      {files.length > 0 && (
        <ul className="mt-3 space-y-2 text-sm">
          {files.map((file) => (
            <li key={file.id} className="flex items-center gap-2">
              <span className="min-w-0 flex-1 truncate" title={file.name}>
                {file.name}
              </span>
              <button
                onClick={() => void remove(file.id)}
                className="rounded px-1 text-fg-muted underline-offset-2 hover:text-danger hover:underline"
              >
                Remove
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
