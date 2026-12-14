import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Tasks MCP",
  description: "Shared company task dashboard with role-based visibility and MCP server",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-slate-50 text-slate-900 antialiased">
        {children}
      </body>
    </html>
  );
}
