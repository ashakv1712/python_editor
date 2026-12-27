import type { Metadata } from "next";
import { LiveNew } from "@/components/python-studio/live";

export const metadata: Metadata = { title: "Live session", robots: { index: false } };
export default function Page() { return <LiveNew />; }
