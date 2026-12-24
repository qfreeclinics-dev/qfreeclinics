import TokenPage from "@/components/TokenPage";
export default async function TokenRoute({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  return <TokenPage code={code} />;
}
