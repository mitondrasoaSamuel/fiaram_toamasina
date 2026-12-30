import type { LucideIcon } from "lucide-react";

/** Page pleine (accès refusé, introuvable…) sur fond gris clair. */
export function MessagePage({
  icon: Icon,
  title,
  text,
  children,
}: {
  icon: LucideIcon;
  title: string;
  text: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="bg-canvas flex min-h-dvh items-center justify-center px-4">
      <div className="bg-card shadow-float w-full max-w-md rounded-2xl p-8 text-center">
        <span className="bg-muted text-muted-foreground mx-auto mb-4 grid size-12 place-items-center rounded-full">
          <Icon className="size-5" />
        </span>
        <h1 className="text-lg font-semibold">{title}</h1>
        <p className="text-muted-foreground mt-1.5 text-sm">{text}</p>
        {children ? <div className="mt-6 flex justify-center gap-2">{children}</div> : null}
      </div>
    </div>
  );
}
