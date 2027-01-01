import { Skeleton } from "@/components/ui/skeleton";

export default function Chargement() {
  return (
    <div className="grid gap-4 p-3 sm:p-5" aria-busy="true" aria-live="polite">
      <Skeleton className="h-8 w-44 rounded-md" />
      <Skeleton className="h-24 rounded-xl" />
      <Skeleton className="h-40 rounded-xl" />
    </div>
  );
}
