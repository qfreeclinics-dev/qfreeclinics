"use client";
import { usePathname } from "next/navigation";
import { Skeleton, type SkeletonKind } from "@/components/ui";

// the first match wins
const SHAPES: [RegExp, SkeletonKind][] = [
  [/^\/admin$/, "admin"],
  [/^\/admin\//, "form"],
  [/^\/t\//, "token"],
  [/\/stats$/, "stats"],
  [/\/leave$/, "calendar"],
  [/\/qr$/, "poster"],
  [/\/settings$|\/doctors\/\d+$|^\/login$/, "form"],
  [/^\/clinic\/\d+$|^\/display\//, "queue"],
];

/** Shown by Next while a page is being fetched: the placeholder has the shape of that page. */
export default function Loading() {
  const path = usePathname();
  return (
    <main className="wrap">
      <Skeleton rows={4} kind={SHAPES.find(([re]) => re.test(path))?.[1] ?? "list"} />
    </main>
  );
}
