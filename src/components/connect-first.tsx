import Link from "next/link";
import { UploadButton } from "@/components/upload-button";
import type { ComponentProps } from "react";

const SECONDARY =
  "btn border border-border-strong bg-bg-raised px-6 py-4 text-lg hover:bg-bg-subtle";

/** Shown instead of the inbox until something is added. What needs the least trust is first. */
export function ConnectFirst({
  onUploaded,
}: {
  onUploaded: ComponentProps<typeof UploadButton>["onDone"];
}) {
  return (
    <main className="shell grid gap-10 py-10 sm:py-16 lg:grid-cols-[7fr_5fr] lg:gap-16">
      <div>
        <h1 className="text-4xl font-bold leading-tight tracking-tight sm:text-5xl">
          What do you want to ask about?
        </h1>
        <p className="mt-4 max-w-xl text-lg text-fg-muted">
          Add one thing to start. You can add the others later.
        </p>

        <h2 className="mt-8 text-xl font-bold tracking-tight">Quickest: a file</h2>
        <p className="mb-4 mt-1 max-w-xl text-fg-muted">
          Unify only gets the files you choose. Uploads can be PDF, Word, text or CSV, up to 4 MB.
        </p>
        <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap">
          <UploadButton
            className="btn btn-primary px-6 py-4 text-lg"
            label="Upload a file"
            onDone={onUploaded}
          />
          <a href="/api/connect/drive" className={SECONDARY}>
            Choose from Google Drive
          </a>
        </div>

        <h2 className="mt-10 border-t border-border pt-8 text-xl font-bold tracking-tight">
          Your email and calendar
        </h2>
        <p className="mb-4 mt-1 max-w-xl text-fg-muted">
          Google shows a warning before you connect these. We&apos;ll explain it first.
        </p>
        <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap">
          <a href="/connect/gmail" className={SECONDARY}>
            Connect Gmail
          </a>
          <a href="/connect/calendar" className={SECONDARY}>
            Connect Google Calendar
          </a>
          <a href="/api/connect/outlook" className={SECONDARY}>
            Connect Outlook
          </a>
        </div>
      </div>

      <section className="rounded-2xl bg-bg-raised p-6 sm:p-8">
        <h2 className="text-xl font-bold tracking-tight">What happens to your data</h2>
        <ul className="mt-4 space-y-4 text-fg-muted">
          <li>Unify can read it. It can&apos;t send, change or delete anything.</li>
          <li>
            It saves a copy of what you add, up to 500 emails, so it can search it. The
            text is encrypted first.
          </li>
          <li>Remove or disconnect it whenever you like, and that copy is deleted.</li>
          <li>
            To search and answer, it sends text from your emails, events and files to two
            AI services: OpenAI and Anthropic&apos;s Claude.
          </li>
        </ul>
        <Link
          href="/privacy"
          className="mt-5 inline-block rounded font-medium text-accent hover:underline"
        >
          Read the details
        </Link>
      </section>
    </main>
  );
}
