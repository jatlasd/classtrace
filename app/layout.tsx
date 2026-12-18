import type { Metadata } from "next";
import "./globals.css";

const description =
  "Capture classroom observations and organize student evidence around the goals, skills and strategies you choose.";

export const metadata: Metadata = {
  title: "ClassTrace",
  description,
  openGraph: {
    type: "website",
    siteName: "ClassTrace",
    title: "ClassTrace",
    description,
    images: [{ url: "/demo/overview-poster.jpg", width: 1600, height: 900 }],
  },
  twitter: { card: "summary_large_image" },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="flex min-h-full flex-col bg-base font-sans text-fg">
        {children}
      </body>
    </html>
  );
}
