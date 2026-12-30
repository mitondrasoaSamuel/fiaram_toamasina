import { cn } from "@/lib/utils";

/** Bloc à bordure fine avec titre, pour les sections d'un tableau de bord. */
export function Panel({
  title,
  actions,
  children,
  className,
}: {
  title: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={cn("bg-muted/60 rounded-2xl", className)}>
      <header className="flex items-center justify-between gap-2 px-5 pt-4 pb-2">
        <h2 className="text-[15px] font-semibold">{title}</h2>
        {actions}
      </header>
      {children}
    </section>
  );
}
