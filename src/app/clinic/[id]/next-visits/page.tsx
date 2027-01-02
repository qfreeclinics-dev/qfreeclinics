import NextVisitList from "@/components/NextVisitList";
export default async function NextVisitsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <NextVisitList id={id} />;
}
