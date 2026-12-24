import QrPoster from "@/components/QrPoster";
export default async function QrPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <QrPoster id={id} />;
}
