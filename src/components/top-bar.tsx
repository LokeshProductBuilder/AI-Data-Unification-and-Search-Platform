import Link from "next/link";
import { UserButton } from "@clerk/nextjs";
import { Brand } from "@/components/brand";

export function TopBar({ activity = false }: { activity?: boolean }) {
  return (
    <header className="on-blue bg-accent">
      <div className="shell flex h-16 items-center justify-between">
        <Brand />
        <div className="flex items-center gap-4">
          {activity && (
            <Link href="/stats" className="rounded font-medium text-white hover:underline">
              Activity
            </Link>
          )}
          <UserButton appearance={{ elements: { avatarBox: "h-9 w-9" } }} />
        </div>
      </div>
    </header>
  );
}
