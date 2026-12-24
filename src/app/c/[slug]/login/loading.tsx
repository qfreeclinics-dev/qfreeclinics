import { Skeleton } from "@/components/ui";

export default function Loading() {
  return (
    <main className="wrap">
      <Skeleton rows={2} />
    </main>
  );
}
