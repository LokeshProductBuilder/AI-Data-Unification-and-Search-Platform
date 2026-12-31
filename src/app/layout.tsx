import type { Metadata } from "next";
import { ClerkProvider } from "@clerk/nextjs";
import { Schibsted_Grotesk } from "next/font/google";
import "./globals.css";

const sans = Schibsted_Grotesk({
  subsets: ["latin"],
  variable: "--font-sans",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Unify: ask your inbox anything",
  description:
    "Search Gmail, Outlook, Google Drive, and Google Calendar together, with every answer linked to where it came from.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={sans.variable}>
      <body className="min-h-screen font-sans">
        <ClerkProvider
          afterSignOutUrl="/"
          appearance={{
            variables: {
              colorPrimary: "#1b5bd7",
              colorForeground: "#0c1424",
              colorMutedForeground: "#475269",
              fontFamily: "var(--font-sans), system-ui, sans-serif",
              borderRadius: "0.625rem",
            },
          }}
        >
          {children}
        </ClerkProvider>
      </body>
    </html>
  );
}
