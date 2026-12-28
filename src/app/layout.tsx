import type { Metadata } from "next";
import { Urbanist } from "next/font/google";
import type { ReactNode } from "react";
import { savedTheme } from "@/lib/theme";
import "./globals.css";

const urbanist = Urbanist({ subsets: ["latin"], variable: "--font-urbanist" });

export const metadata: Metadata = {
  title: { default: "TriageDesk", template: "%s · TriageDesk" },
  description: "Report IT problems and track them until they are fixed.",
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  const theme = await savedTheme();
  return (
    <html lang="en" className={urbanist.variable} data-theme={theme === "system" ? undefined : theme}>
      <body>
        <div className="mesh" aria-hidden="true"><i /><i /><i /></div>
        {children}
      </body>
    </html>
  );
}
