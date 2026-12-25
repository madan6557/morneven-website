import { useDeferredValue, useMemo, useState } from "react";
import { ChevronRight, Eye, EyeOff, Search } from "lucide-react";
import type { LayerName, MapData, MapEdits, Plate } from "../mapData";
import { areaOf, itemName } from "./draft";
import type { Item, Selection } from "./draft";

const NAMES: [LayerName, string][] = [
  ["sites", "Locations"],
  ["land", "Islands"],
  ["bank", "Western bank"],
  ["lost", "Lost coastlines"],
  ["labels", "Labels"],
  ["routes", "Routes"],
];
const SHOWN = 60;

interface Props {
  map: MapData;
  edits: MapEdits;
  selection: Selection | null;
  onSelect: (selection: Selection) => void;
  hidden: ReadonlySet<LayerName>;
  onToggle: (layer: LayerName) => void;
}

export function LayerList({ map, edits, selection, onSelect, hidden, onToggle }: Props) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState<LayerName | "">("sites");
  const wanted = useDeferredValue(query.trim().toLowerCase());
  const layers = useMemo(
    () =>
      NAMES.map(([layer, title]) => {
        let items = (map[layer] as Item[]).map((item) => ({ item, name: itemName(map, layer, item) }));
        if (wanted) items = items.filter(({ name }) => name.toLowerCase().includes(wanted));
        if (layer === "land" || layer === "lost")
          items.sort((a, b) => areaOf(b.item as Plate) - areaOf(a.item as Plate));
        else items.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
        return { layer, title, items, changed: new Set(edits[layer].set.map((item) => item.id)) };
      }),
    [map, wanted, edits],
  );
  return (
    <div className="gem-layers">
      <div className="gem-search">
        <Search />
        <input
          aria-label="Find on the map"
          placeholder="Find on the map"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>
      {layers.map(({ layer, title, items, changed }) => {
        const expanded = wanted ? items.length > 0 : open === layer;
        const off = hidden.has(layer);
        return (
          <section key={layer}>
            <header>
              <button
                type="button"
                aria-expanded={expanded}
                onClick={() => setOpen(open === layer ? "" : layer)}
              >
                <ChevronRight />
                {title}
                <small>{items.length}</small>
              </button>
              <button
                type="button"
                aria-label={`${off ? "Show" : "Hide"} ${title.toLowerCase()} in the editor`}
                title={off ? "Show in the editor" : "Hide in the editor"}
                onClick={() => onToggle(layer)}
              >
                {off ? <EyeOff /> : <Eye />}
              </button>
            </header>
            {expanded && (
              <ul>
                {items.slice(0, SHOWN).map(({ item, name }) => (
                  <li key={item.id}>
                    <button
                      type="button"
                      aria-pressed={selection?.layer === layer && selection.id === item.id}
                      onClick={() => onSelect({ layer, id: item.id })}
                    >
                      <span>{name}</span>
                      {changed.has(item.id) && <i title="Changed" />}
                    </button>
                  </li>
                ))}
                {items.length > SHOWN && <li className="gem-more">{items.length - SHOWN} more. Search or click them on the map.</li>}
                {!items.length && <li className="gem-more">Nothing here yet.</li>}
              </ul>
            )}
          </section>
        );
      })}
    </div>
  );
}
