import type { Metadata } from "next";
import { Montserrat, Playfair_Display } from "next/font/google";
import "./globals.css";
import { LimitationsSyncProvider } from "@/components/LimitationsSyncProvider";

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

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      data-scroll-behavior="smooth"
      className={`${montserrat.variable} ${playfair.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <LimitationsSyncProvider>{children}</LimitationsSyncProvider>
      </body>
    </html>
  );
}
