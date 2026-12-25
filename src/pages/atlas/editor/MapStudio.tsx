import { useState } from "react";
import type { ComponentProps } from "react";
import { Link } from "react-router-dom";
import { ArrowUpRight } from "lucide-react";
import AtlasEditor from "./AtlasEditor";
import FieldMapEditor from "./FieldMapEditor";

type Props = ComponentProps<typeof FieldMapEditor> & { canEditAtlas: boolean };

export default function MapStudio({ canEditAtlas, ...field }: Props) {
  const [view, setView] = useState<"atlas" | "field">(canEditAtlas ? "atlas" : "field");
  const shown = canEditAtlas ? view : "field";
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        {([["atlas", "World atlas"], ["field", "Field map"]] as const).map(([id, label]) => (
          <button
            key={id}
            type="button"
            aria-pressed={shown === id}
            disabled={id === "atlas" && !canEditAtlas}
            title={id === "atlas" && !canEditAtlas ? "Only a PL-7 author can edit the atlas" : undefined}
            onClick={() => setView(id)}
            className={`min-h-10 rounded-md border px-3 text-sm disabled:cursor-not-allowed disabled:opacity-40 ${
              shown === id ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card hover:border-primary/50"
            }`}
          >
            {label}
          </button>
        ))}
        <Link to="/maps" className="ml-auto flex items-center gap-1 text-sm text-primary hover:underline">
          Open Maps <ArrowUpRight className="size-4" />
        </Link>
      </div>
      {shown === "atlas" ? <AtlasEditor /> : <FieldMapEditor {...field} />}
    </div>
  );
}
