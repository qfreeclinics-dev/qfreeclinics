import Leave from "@/components/Leave";
export default async function LeavePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <Leave id={id} />;
}
