import { cn } from "@/lib/utils";

/** Carte blanche centrée des pages publiques. */
export function AuthCard({
  title,
  description,
  children,
  className,
}: {
  title: string;
  description?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section
      className={cn(
        "bg-card shadow-float rounded-2xl p-6 sm:p-8",
        className,
      )}
    >
      <h1 className="text-foreground text-lg font-semibold tracking-tight">{title}</h1>
      {description ? <p className="text-muted-foreground mt-1.5 text-sm leading-relaxed">{description}</p> : null}
      <div className="mt-6">{children}</div>
    </section>
  );
}
