import { Analytics } from "@vercel/analytics/next";
import "~/styles/globals.css";
import localFont from "next/font/local";

const dmSans = localFont({
  src: "../../public/dm-sans.woff2",
  weight: "200 900",
  display: "swap",
});

const url = "https://popcorntonight.com/";
const title = "Popcorn Tonight - Find Movies and TV Shows to Watch";
const description =
  "Find something to watch tonight with daily movie and TV picks. Browse trending titles, filter by genre, search by actor and save favorites to your watchlist.";

export const metadata = {
  title,
  description,
  alternates: { canonical: url },
  openGraph: {
    type: "website",
    siteName: "Popcorn Tonight",
    url,
    title,
    description,
  },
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
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              "@context": "https://schema.org",
              "@type": "WebSite",
              name: "Popcorn Tonight",
              url,
              description,
              inLanguage: "en",
            }),
          }}
        />
        {children}
        <Analytics />
      </body>
    </html>
  );
}
