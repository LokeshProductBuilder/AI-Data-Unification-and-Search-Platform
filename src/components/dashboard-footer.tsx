"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useClerk } from "@clerk/nextjs";

export function DashboardFooter() {
  const { signOut } = useClerk();
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement | null>(null);
  const [state, setState] = useState<"idle" | "deleting" | "failed">("idle");

  const deleteAccount = async () => {
    setState("deleting");
    try {
      const res = await fetch("/api/me", { method: "DELETE" });
      if (!res.ok) throw new Error("Delete failed");
    } catch {
      setState("failed");
      return;
    }
    // The login is already gone, so signing out only clears it from this browser.
    await signOut({ redirectUrl: "/" }).catch(() => router.push("/"));
  };

  return (
    <footer className="shell mt-auto flex flex-wrap items-center gap-x-6 gap-y-2 py-6 text-fg-muted">
      <Link href="/privacy" className="rounded underline-offset-2 hover:underline">
        How Unify handles your email
      </Link>
      <button
        onClick={() => {
          setState("idle");
          dialog.current?.showModal();
        }}
        className="rounded underline-offset-2 hover:text-danger hover:underline"
      >
        Delete my account
      </button>

      <dialog
        ref={dialog}
        aria-labelledby="delete-title"
        onCancel={(e) => state === "deleting" && e.preventDefault()}
        className="m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl p-6 text-fg"
      >
        <h2 id="delete-title" className="text-xl font-bold tracking-tight">
          Delete your account?
        </h2>
        <p className="mt-2 text-fg-muted">
          This removes your login, your questions and every email Unify has saved. It
          can&apos;t be undone. The emails in your mailbox aren&apos;t touched.
        </p>
        {state === "failed" && (
          <p role="alert" className="mt-3 font-medium text-danger">
            Couldn&apos;t delete everything. Please try again.
          </p>
        )}
        <div className="mt-6 flex justify-end gap-3">
          <button
            onClick={() => dialog.current?.close()}
            disabled={state === "deleting"}
            className="btn btn-plain"
          >
            Keep it
          </button>
          <button
            onClick={deleteAccount}
            disabled={state === "deleting"}
            className="btn bg-danger text-white hover:bg-[#8f1d17]"
          >
            {state === "deleting" ? "Deleting…" : "Delete everything"}
          </button>
        </div>
      </dialog>
    </footer>
  );
}
