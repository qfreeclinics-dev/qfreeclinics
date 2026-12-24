import Schedule from "@/components/Schedule";
export default async function SchedulePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <Schedule id={id} />;
}
