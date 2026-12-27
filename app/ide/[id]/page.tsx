import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PythonStudio } from "@/components/python-studio";
import { getSharedProject } from "@/lib/shared-project";

type Props = { params: Promise<{ id: string }> };
export const dynamic = "force-dynamic";
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const p = await getSharedProject((await params).id);
  return p ? { title: p.title, description: "Read, run and change the Python code.", openGraph: { title: p.title } } : {};
}
export default async function Page({ params }: Props) {
  const p = await getSharedProject((await params).id);
  if (!p) notFound();
  return <PythonStudio title={p.title} code={p.code} files={p.files} draftKey={"project/" + p.id} liveShare share={{ id: p.id }} />;
}
