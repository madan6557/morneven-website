import { useMemo } from "react";
import * as Lucide from "lucide-react";
import type { LucideIcon, LucideProps } from "lucide-react";

// Stored skill names can include aliases from older versions of the editor.
// Keep the whole catalog available behind the picker/custom-icon boundary.
function lookup(name: string): LucideIcon | undefined {
  if (!Object.prototype.hasOwnProperty.call(Lucide, name)) return undefined;
  const value: unknown = Lucide[name as keyof typeof Lucide];
  return value && typeof value === "object" && "$$typeof" in value && value.$$typeof === Symbol.for("react.forward_ref")
    ? value as unknown as LucideIcon : undefined;
}

export function NamedSkillIcon({ name, ...props }: LucideProps & { name: string }) {
  const Icon = lookup(name) ?? Lucide.Zap;
  return <Icon {...props} />;
}

let catalogNames: string[] | undefined;
export function SkillIconOptions({ query, onPick }: { query: string; onPick: (name: string) => void }) {
  const names = useMemo(() => {
    catalogNames ??= Object.keys(Lucide).filter(name => /^[A-Z]/.test(name) && !name.endsWith("Icon") && lookup(name))
      .sort((a, b) => a.localeCompare(b));
    const term = query.trim().toLowerCase();
    return (term ? catalogNames.filter(name => name.toLowerCase().includes(term)) : catalogNames).slice(0, 180);
  }, [query]);
  if (!names.length) return <p className="py-6 text-center text-xs text-muted-foreground">No Lucide icon matched this search.</p>;
  return <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
    {names.map(name => (
      <button key={name} type="button" onClick={() => onPick(name)}
        className="flex items-center gap-2 rounded-sm border border-border bg-card px-3 py-2 text-left text-xs font-body text-foreground hover:border-primary hover:bg-primary/10 transition-colors">
        <NamedSkillIcon name={name} className="h-4 w-4 text-primary flex-shrink-0" />
        <span className="truncate">{name}</span>
      </button>
    ))}
  </div>;
}
