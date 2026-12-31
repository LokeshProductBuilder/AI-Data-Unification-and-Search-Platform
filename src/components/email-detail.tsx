"use client";

import { useEffect, useRef, useState } from "react";
import type { EmailDetailItem } from "@/types";
import { CloseIcon } from "@/components/icons";
import { ProviderBadge } from "@/components/provider-badge";
import { MessageSkeleton } from "@/components/skeleton";
import { formatFullDate, displaySender } from "@/lib/format";

/** Mount with `key={emailId}` so each email starts from a fresh loading state. */
export function EmailDetail({
  emailId,
  onClose,
}: {
  emailId: string;
  onClose: () => void;
}) {
  const [email, setEmail] = useState<EmailDetailItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const dialog = useRef<HTMLDialogElement | null>(null);

  useEffect(() => {
    let cancelled = false;

    fetch(`/api/emails/${emailId}`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error("not ok"))))
      .then((data: { email: EmailDetailItem }) => {
        if (!cancelled) setEmail(data.email);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [emailId]);

  // A modal dialog closes on Escape and keeps keyboard focus inside by itself.
  useEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal();
  }, []);

  return (
    <dialog
      ref={dialog}
      aria-label="Email"
      onClose={onClose}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="m-0 ml-auto h-dvh max-h-none w-full max-w-2xl animate-slide-in overscroll-contain bg-bg-raised text-fg"
    >
      <div className="min-h-full">
        <header className="sticky top-0 flex justify-end border-b border-border-subtle bg-bg-raised px-4 py-2.5">
          <button onClick={onClose} className="btn px-3 py-1.5 hover:bg-bg">
            <CloseIcon />
            Close
          </button>
        </header>

        {loading && <MessageSkeleton />}
        {failed && (
          <p role="alert" className="px-5 py-16 text-center text-danger">
            Couldn&apos;t load this email. Close it and try again.
          </p>
        )}

        {email && (
          <article className="px-5 py-6 sm:px-8">
            <h2 className="text-2xl font-bold leading-snug tracking-tight">
              {email.subject || "(no subject)"}
            </h2>
            <div className="mt-4 flex items-start justify-between gap-4 border-b border-border-subtle pb-5">
              <div className="min-w-0 break-words">
                <p>
                  <span className="font-bold">
                    {displaySender(email.fromName, email.fromEmail)}
                  </span>
                  {email.fromName && email.fromEmail && (
                    <span className="text-fg-muted"> {email.fromEmail}</span>
                  )}
                </p>
                {email.toEmails.length > 0 && (
                  <p className="text-fg-muted">To {email.toEmails.join(", ")}</p>
                )}
                {/* An event says when it is in its own text. */}
                {email.provider !== "CALENDAR" && (
                  <p className="text-fg-muted">{formatFullDate(email.receivedAt)}</p>
                )}
              </div>
              <ProviderBadge provider={email.provider} />
            </div>
            <div className="mt-6 whitespace-pre-wrap break-words leading-relaxed">
              {email.bodyText?.trim() || email.snippet || "(no content)"}
            </div>
          </article>
        )}
      </div>
    </dialog>
  );
}
