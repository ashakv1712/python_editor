import type { Metadata } from "next";

export const metadata: Metadata = { title: "Python Editor", description: "Write and run Python with p5 and turtle, on your own or together." };
export default function Layout({ children }: { children: React.ReactNode }) {
  return <html lang="en"><body style={{ margin: 0 }}>{children}</body></html>;
}
