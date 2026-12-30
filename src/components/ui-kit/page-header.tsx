import { cn } from "@/lib/utils";

export function PageHeader({
  title,
  badge,
  description,
  actions,
  className,
}: {
  title: string;
  /** Petit libellé à côté du titre (ex. « Clôturé »). */
  badge?: string;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-wrap items-start justify-between gap-4 px-5 pt-6 pb-4 sm:px-7", className)}>
      <div className="min-w-0">
        <h1 className="text-foreground flex flex-wrap items-center gap-2 text-xl font-semibold tracking-tight">
          {title}
          {badge ? <span className="bg-muted text-muted-foreground rounded-md px-2 py-0.5 text-xs font-medium">{badge}</span> : null}
        </h1>
        {description ? <p className="text-muted-foreground mt-1 text-sm">{description}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}
