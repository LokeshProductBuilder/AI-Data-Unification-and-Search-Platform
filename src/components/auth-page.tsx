import { Brand } from "@/components/brand";

export function AuthPage({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col bg-accent">
      <header className="on-blue shell flex h-20 items-center">
        <Brand />
      </header>
      <main className="flex flex-1 items-center justify-center px-4 pb-20 pt-4">
        {children}
      </main>
    </div>
  );
}
