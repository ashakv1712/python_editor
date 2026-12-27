import type { Metadata } from "next";
import { MyProjects } from "@/components/python-studio/share/MyProjects";

export const metadata: Metadata = { title: "My projects", robots: { index: false } };
export default function Page() { return <MyProjects />; }
