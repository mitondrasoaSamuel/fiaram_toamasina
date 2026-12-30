import { Skeleton } from "@/components/ui/skeleton";

export default function Chargement() {
  return (
    <div className="grid grid-cols-1 gap-6 p-3 sm:p-5" aria-busy="true" aria-live="polite">
      <Skeleton className="h-48 rounded-xl" />
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Skeleton className="h-56 rounded-xl" />
        <Skeleton className="h-56 rounded-xl" />
      </div>
    </div>
  );
}
