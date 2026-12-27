import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ViewProject } from "@/components/python-studio/share/ViewProject";
import { getSharedProject } from "@/lib/shared-project";

type Props = { params: Promise<{ id: string }> };
export const dynamic = "force-dynamic";
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const p = await getSharedProject((await params).id);
  return p ? { title: p.title, description: "A Python project. Open the link to play it.", openGraph: { title: p.title } } : {};
}
export default async function Page({ params }: Props) {
  const p = await getSharedProject((await params).id);
  if (!p) notFound();
  return <ViewProject title={p.title} code={p.code} files={p.files} />;
}
