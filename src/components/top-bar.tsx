import { UserButton } from "@clerk/nextjs";
import { Brand } from "@/components/brand";

export function TopBar() {
  return (
    <header className="on-blue bg-accent">
      <div className="shell flex h-16 items-center justify-between">
        <Brand />
        <UserButton appearance={{ elements: { avatarBox: "h-9 w-9" } }} />
      </div>
    </header>
  );
}
