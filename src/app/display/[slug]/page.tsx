import Display from "@/components/Display";
export default async function DisplayPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return <Display slug={slug} />;
}
