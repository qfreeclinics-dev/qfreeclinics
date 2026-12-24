import Nurses from "@/components/Nurses";
export default async function NursesPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <Nurses id={id} />;
}
