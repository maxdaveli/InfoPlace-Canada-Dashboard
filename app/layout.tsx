import type { Metadata } from "next";
import { Montserrat, Playfair_Display } from "next/font/google";
import "./globals.css";
import { LimitationsSyncProvider } from "@/components/LimitationsSyncProvider";
import { AppHeader } from "@/components/AppHeader";
import { getCurrentUser } from "@/lib/auth/session";

// Brand type, same as the InfoPlace Studio tools: Montserrat for everything,
// Playfair Display italic for the one-line taglines.
const montserrat = Montserrat({
  variable: "--font-montserrat",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800", "900"],
});

const playfair = Playfair_Display({
  variable: "--font-playfair",
  subsets: ["latin"],
  style: ["italic"],
  weight: ["400"],
});

export const metadata: Metadata = {
  title: "InfoPlace Canada Dashboard",
  description: "Case load dashboard for the InfoPlace Canada team",
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  // One header for every signed-in page, drawn here so no page can differ.
  // Signed-out pages (the login screen) have no one to show, so no header.
  const user = await getCurrentUser();

  return (
    <html
      lang="en"
      data-scroll-behavior="smooth"
      className={`${montserrat.variable} ${playfair.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        {user && <AppHeader email={user.email} role={user.role} />}
        <LimitationsSyncProvider>{children}</LimitationsSyncProvider>
      </body>
    </html>
  );
}
