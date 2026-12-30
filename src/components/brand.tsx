import Link from "next/link";

export function Brand() {
  return (
    <Link href="/" className="flex items-center gap-2.5 rounded text-xl font-bold tracking-tight text-white">
      <svg width="26" height="26" viewBox="0 0 32 32" aria-hidden="true">
        <rect width="32" height="32" rx="8" fill="#fff" />
        <rect x="7" y="9" width="18" height="4" rx="1" fill="#1b5bd7" />
        <rect x="7" y="18" width="12" height="5" rx="1" fill="#ffe14d" />
      </svg>
      Unify
    </Link>
  );
}
