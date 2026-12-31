import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Brand } from "@/components/brand";

export const metadata: Metadata = {
  title: "How Unify handles your email",
  description: "What Unify reads, what it saves, who else sees it, and how to delete it.",
};

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="grid gap-3 border-t border-border py-8 md:grid-cols-[4fr_7fr] md:gap-12">
      <h2 className="text-xl font-bold tracking-tight">{title}</h2>
      <div className="space-y-4 text-fg-muted">{children}</div>
    </section>
  );
}

function Out({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a href={href} className="font-medium text-accent underline underline-offset-2">
      {children}
    </a>
  );
}

export default function PrivacyPage() {
  return (
    <>
      <header className="on-blue bg-accent text-white">
        <div className="shell flex h-16 items-center">
          <Brand />
        </div>
      </header>
      <main className="shell max-w-5xl py-10 sm:py-16">
        <h1 className="text-4xl font-bold leading-tight tracking-tight sm:text-5xl">
          How Unify handles your email
        </h1>
        <p className="mb-10 mt-4 max-w-2xl text-lg text-fg-muted">
          Unify is a personal project built and run by one person, Lokesh Mallagi.
          This page is its privacy policy. Last updated December 30, 2026.
        </p>

        <Section title="What it can do in your mailbox">
          <p>
            Read only. Google and Microsoft show you the exact permission before you
            agree to it. Unify can&apos;t send, change or delete your email, and it
            never sees your password.
          </p>
          <p>
            For Google Drive, access covers only the files you pick. Google words that
            permission as “see, edit, create and delete”, because it has no read-only
            version for picked files. Unify only ever reads them.
          </p>
        </Section>

        <Section title="What it saves">
          <p>
            Up to 500 of your most recent emails when you connect a mailbox, plus newer
            ones when you check for new mail. It doesn&apos;t save attachments.
          </p>
          <p>
            It saves the text of files you upload, not the original file. From Google
            Drive it does the same for the files you pick, and it cannot see the rest of
            your Drive. You can have up to 30 files, and about the first 70 pages of each
            are saved.
          </p>
          <p>
            If you connect Google Calendar, it saves up to 500 events from your main
            calendar, from about three months back to six months ahead: the title, time,
            place, guests and notes. They are encrypted like your emails. It can&apos;t
            add, change or delete events.
          </p>
          <p>
            The sender, recipients, subject and text are encrypted before they are
            saved (AES-256-GCM). So are file names and file text, and the keys
            that let Unify read your mailbox or the files you picked.
          </p>
          <p>
            Some things are saved without that extra encryption: dates, read status and
            labels, the address of the mailbox, the questions you ask, and a list of
            numbers for each email that lets Unify search by meaning. Those numbers
            aren&apos;t readable text, but they do reflect what an email is about.
          </p>
          <p>
            To sign you in, it also keeps your name, email address and profile picture.
          </p>
          <p>
            Opening the website or the demo is counted. For each open it saves the page,
            the website the link came from, and the city and country. It doesn&apos;t save
            your name or your IP address for that. Your name is only attached once you
            make an account.
          </p>
        </Section>

        <Section title="Who else handles it">
          <p>
            <strong className="text-fg">OpenAI</strong> receives the subject and text of
            each saved email, the name and text of each file, your calendar events, and your questions, to make them searchable. It
            doesn&apos;t train on this by default and may keep it for up to 30 days (
            <Out href="https://platform.openai.com/docs/guides/your-data">
              OpenAI&apos;s policy
            </Out>
            ).
          </p>
          <p>
            <strong className="text-fg">Anthropic</strong> receives your question and up
            to 20 matching emails, files and events, so Claude can write the answer. For questions about
            your schedule, that also includes events from the past week and next month. It doesn&apos;t train
            on this by default (
            <Out href="https://privacy.claude.com/en/articles/7996868-is-my-data-used-for-model-training">
              Anthropic&apos;s policy
            </Out>
            ).
          </p>
          <p>
            Vercel runs the app, Neon stores the database, Clerk handles sign-in, and
            Inngest starts the background updates. Inngest isn&apos;t sent any email.
          </p>
          <p>Your email is never sold, shared for ads or used to train an AI model.</p>
        </Section>

        <Section title="Who can see it">
          <p>
            Other people who use Unify can&apos;t. Every email belongs to one login, and
            the app only loads what belongs to yours.
          </p>
          <p>
            Unify has to be able to open your saved emails to answer you, so the person
            who runs it could technically get to them. He won&apos;t read them unless you
            ask him to, for example to fix a problem, or the law requires it.
          </p>
          <p>
            He can see who signed up, when they last signed in, the city and country of
            that sign-in, whether they connected Gmail, Outlook, Google Drive or Google Calendar, how many files
            they uploaded, and how many questions
            they asked. That page doesn&apos;t show the questions or the emails.
          </p>
        </Section>

        <Section title="How to delete it">
          <p>
            <strong className="text-fg">One file:</strong> press Remove next to it.
          </p>
          <p>
            <strong className="text-fg">One mailbox:</strong> press Disconnect next to it.
            Unify deletes its copy of those emails, events or picked files, and tells Google to
            end its access. If Gmail, Drive and Calendar use the same Google account, that
            happens when you disconnect the last one.
          </p>
          <p>
            <strong className="text-fg">Everything:</strong> press Delete my account at the
            bottom of your inbox. That removes your emails, questions and login.
          </p>
          <p>
            You can also remove Unify yourself, at any time, from your{" "}
            <Out href="https://myaccount.google.com/connections">Google account</Out> or{" "}
            <Out href="https://account.live.com/consent/Manage">Microsoft account</Out>.
            Database backups may hold deleted data for a short time before they expire.
          </p>
        </Section>

        <Section title="What to know before you connect">
          <p>
            Unify hasn&apos;t been reviewed by Google or audited by a security company.
            Google will show you a warning that says so. The{" "}
            <Out href="https://github.com/LokeshProductBuilder/AI-Data-Unification-and-Search-Platform">
              code is public
            </Out>
            , so anyone can check what it does.
          </p>
          <p>
            Please don&apos;t connect a work mailbox without your employer&apos;s
            permission. If you&apos;d rather not use your main inbox, a spare one works
            just as well.
          </p>
        </Section>

        <Section title="Google user data">
          <p>
            Unify&apos;s use and transfer of information received from Google APIs will
            adhere to the{" "}
            <Out href="https://developers.google.com/terms/api-services-user-data-policy">
              Google API Services User Data Policy
            </Out>
            , including the Limited Use requirements.
          </p>
        </Section>

        <Section title="Questions">
          <p>
            Message{" "}
            <Out href="https://www.linkedin.com/in/lokeshmallagi">Lokesh on LinkedIn</Out>.
            Please don&apos;t send passwords or the contents of your email.
          </p>
        </Section>
      </main>
    </>
  );
}
