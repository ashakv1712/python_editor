import type { Metadata } from "next";
import { LiveRoom } from "@/components/python-studio/live";

export const metadata: Metadata = { title: "Live session", robots: { index: false }, referrer: "no-referrer" };
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  return <LiveRoom id={(await params).id} />;
}
