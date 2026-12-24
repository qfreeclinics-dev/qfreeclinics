import { Suspense } from "react";
import AdminClinic from "@/components/AdminClinic";
export default async function AdminClinicPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <Suspense>
      <AdminClinic id={id} />
    </Suspense>
  );
}
