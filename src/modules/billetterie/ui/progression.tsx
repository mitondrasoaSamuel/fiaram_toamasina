/**
 * Barre de remplissage d'un événement : consommés, payés, réservés, puis le
 * reste libre. Une seule teinte, en trois intensités.
 */
export function Progression({
  total,
  attribues,
  payes,
  consommes,
  className,
}: {
  total: number;
  attribues: number;
  payes: number;
  consommes: number;
  className?: string;
}) {
  const pc = (n: number) => `${total > 0 ? (n / total) * 100 : 0}%`;
  return (
    <span className={`bg-card relative block h-2 overflow-hidden rounded-full ${className ?? ""}`} aria-hidden>
      <span className="bg-brand/25 absolute inset-y-0 left-0" style={{ width: pc(attribues) }} />
      <span className="bg-brand/60 absolute inset-y-0 left-0" style={{ width: pc(payes) }} />
      <span className="bg-brand absolute inset-y-0 left-0" style={{ width: pc(consommes) }} />
    </span>
  );
}
