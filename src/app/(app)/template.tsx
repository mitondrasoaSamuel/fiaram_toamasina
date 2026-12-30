/** Ré-instancié à chaque navigation : le contenu entre en fondu, sans à-coup. */
export default function Template({ children }: { children: React.ReactNode }) {
  return <div className="animate-entree min-w-0">{children}</div>;
}
