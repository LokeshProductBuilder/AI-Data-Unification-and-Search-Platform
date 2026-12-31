"use client";

import { useState } from "react";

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
  onError,
}: {
  onSaved: (message: string) => void;
  onError: (message: string) => void;
}) {
  const [busy, setBusy] = useState(false);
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
                const count = result.saved ?? 0;
                onSaved(
                  count === 0
                    ? "Those files had no text Unify can read. Try a Doc, PDF, Word or text file."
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

  return (
    <button onClick={() => void choose()} disabled={busy} className="btn btn-plain w-full">
      {busy ? "Opening Drive…" : "Choose Drive files"}
    </button>
  );
}
