import type { Metadata, Viewport } from "next";

// Pete's admin: its own black-and-white look, none of the marketing site's
// header, footer or trackers (AnalyticsGate skips /admin).
export const metadata: Metadata = {
  title: { absolute: "Haka Admin", template: "%s · Haka Admin" },
  robots: { index: false, follow: false },
  // "Add to Home Screen" opens it full-screen like an app.
  appleWebApp: { capable: true, title: "Haka Admin", statusBarStyle: "black" },
};

export const viewport: Viewport = { themeColor: "#000000" };

export default function AdminRoot({ children }: { children: React.ReactNode }) {
  return <div className="flex min-h-dvh flex-1 flex-col bg-white text-black">{children}</div>;
}
