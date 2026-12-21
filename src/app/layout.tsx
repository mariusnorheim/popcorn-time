import { Analytics } from "@vercel/analytics/next";
import "~/styles/globals.css";
import localFont from "next/font/local";

const dmSans = localFont({
  src: "../../public/dm-sans.woff2",
  weight: "200 900",
  display: "swap",
});

export const metadata = {
  title: "Popcorn Tonight",
  description: "Discover movies and series and save your next watch.",
  icons: { icon: "/popcorn.svg" },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className={dmSans.className}>
        {children}
        <Analytics />
      </body>
    </html>
  );
}
