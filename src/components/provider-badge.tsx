import type { Provider } from "@prisma/client";

const CONFIG: Record<Provider, { label: string; color: string }> = {
  GMAIL: { label: "Gmail", color: "bg-[#fde8e6] text-[#a3231b]" },
  OUTLOOK: { label: "Outlook", color: "bg-[#dfeafd] text-[#12479f]" },
  DRIVE: { label: "Drive", color: "bg-[#e5f4ea] text-[#0d652d]" },
  CALENDAR: { label: "Calendar", color: "bg-[#efe6fd] text-[#5b2a9d]" },
  UPLOAD: { label: "File", color: "bg-[#fdf0d0] text-[#7a4b00]" },
};

/** Fixed width, so whatever follows it lines up from row to row. */
export function ProviderBadge({
  provider,
  className = "",
}: {
  provider: Provider;
  className?: string;
}) {
  const { label, color } = CONFIG[provider];
  return (
    <span
      className={`inline-block w-16 shrink-0 rounded-md py-0.5 text-center text-xs font-medium ${color} ${className}`}
    >
      {label}
    </span>
  );
}
