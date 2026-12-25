import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import { ArrowLeftRight, Copy, Crosshair, RotateCcw, RotateCw, Spline, Trash2, Undo2 } from "lucide-react";
import {
  centerOf,
  formatCoordinates,
  formatPath,
  isLake,
  parseCoordinates,
  rotateBy,
  scaleBy,
  simplify,
  toDegrees,
  toUnits,
  translate,
} from "../geometry";
import type { Ring } from "../geometry";
import { shapeOf } from "../MapCanvas";
import type { MapData, MapLabel, Plate, Stage } from "../mapData";
import type { Atlas, Route, Site } from "../model";
import { findItem, isOutline, newId, putItem, removeItem } from "./draft";
import type { Change, Item, Selection } from "./draft";
import type { Tool, Vertex } from "./EditorCanvas";

const trim = (v: number) => String(Number(v.toFixed(3)));

function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="gem-field">
      <span>{label}</span>
      {children}
      {hint && <em>{hint}</em>}
    </label>
  );
}

/** Keeps half-typed numbers such as "-" to itself and reports the valid ones. */
function NumberField(props: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (value: number) => void;
}) {
  const { label, value, min, max, step = 0.1, onChange } = props;
  const [text, setText] = useState(trim(value));
  useEffect(() => {
    setText((current) => (Number(current) === Number(trim(value)) && current.trim() ? current : trim(value)));
  }, [value]);
  const number = Number(text);
  const valid = text.trim() !== "" && Number.isFinite(number) && number >= min && number <= max;
  return (
    <Field label={label}>
      <input
        type="number"
        value={text}
        min={min}
        max={max}
        step={step}
        aria-invalid={!valid}
        onChange={(e) => {
          setText(e.target.value);
          const next = Number(e.target.value);
          if (e.target.value.trim() && Number.isFinite(next) && next >= min && next <= max) onChange(next);
        }}
        onBlur={() => setText(trim(value))}
      />
    </Field>
  );
}

function TextField(props: {
  label: string;
  value: string;
  max: number;
  rows?: number;
  hint?: string;
  onChange: (value: string) => void;
}) {
  const { label, value, max, rows, hint, onChange } = props;
  return (
    <Field label={label} hint={hint}>
      {rows ? (
        <textarea value={value} rows={rows} maxLength={max} onChange={(e) => onChange(e.target.value)} />
      ) : (
        <input value={value} maxLength={max} onChange={(e) => onChange(e.target.value)} />
      )}
    </Field>
  );
}

function CoordinateEditor({ plate, onApply }: { plate: Plate; onApply: (rings: Ring[]) => void }) {
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    setText(formatCoordinates(shapeOf(plate).rings));
    setError("");
  }, [plate, open]);
  return (
    <details open={open} onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>Coordinates</summary>
      <Field label="Longitude, latitude" hint="One point per line, with an empty line between outlines. GeoJSON polygons work too.">
        <textarea
          className="gem-code"
          rows={9}
          spellCheck={false}
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setError("");
          }}
        />
      </Field>
      {error && (
        <p role="alert" className="gem-error">
          {error}
        </p>
      )}
      <button
        type="button"
        className="gem-action"
        onClick={() => {
          try {
            const rings = parseCoordinates(text);
            if (!formatPath(rings)) throw new Error("This outline is too small to draw.");
            onApply(rings);
          } catch (e) {
            setError(e instanceof Error ? e.message : "These coordinates can't be read.");
          }
        }}
      >
        Apply coordinates
      </button>
    </details>
  );
}

interface Props {
  atlas: Atlas;
  survey: MapData;
  map: MapData;
  selection: Selection;
  onSelect: (selection: Selection | null) => void;
  change: Change;
  tool: Tool;
  onTool: (tool: Tool) => void;
  vertex: Vertex | null;
  softness: number;
  onSoftness: (pixels: number) => void;
  onFocus: () => void;
}

export function Inspector(props: Props) {
  const { atlas, survey, map, selection, onSelect, change, tool, onTool, vertex, softness, onSoftness } = props;
  const { layer, id } = selection;
  const item = findItem(map, layer, id);
  if (!item) return null;
  const original = findItem(survey, layer, id);
  const put = (next: Item, tag?: string) => change(putItem(map, layer, next), tag);
  /** Typing in one field is one undo step. */
  const edit = (patch: object) => put({ ...item, ...patch } as Item, `edit-${id}-${Object.keys(patch).join()}`);

  const site = layer === "sites" ? (item as Site) : null;
  const label = layer === "labels" ? (item as MapLabel) : null;
  const route = layer === "routes" ? (item as Route) : null;
  const plate = isOutline(layer) ? (item as Plate) : null;
  const stage = layer === "bank" ? (item as Stage) : null;
  const lastSite = layer === "sites" && map.sites.length === 1;

  function duplicate() {
    const copy = { ...item, id: newId(layer) } as Item;
    if (plate) {
      const { rings, box } = shapeOf(plate);
      const shift = Math.max(200, (box[2] - box[0]) * 0.15);
      (copy as Plate).d = formatPath(translate(rings, shift, shift));
      if (stage) (copy as Stage).year = stage.year + 1;
    } else if (site || label) {
      const spot = copy as Site | MapLabel;
      spot.x = Math.min(180, spot.x + 1);
      spot.y = Math.max(-90, spot.y - 1);
      if (site) (spot as Site).name = `${site.name} copy`.slice(0, 80);
    }
    change(putItem(map, layer, copy));
    onSelect({ layer, id: copy.id });
  }

  return (
    <div className="gem-inspector" key={`${layer}-${id}`}>
      {site && (
        <>
          <TextField label="Name" value={site.name} max={80} onChange={(name) => edit({ name })} />
          <div className="gem-pair">
            <NumberField label="Longitude" value={site.x} min={-180} max={180} onChange={(x) => edit({ x })} />
            <NumberField label="Latitude" value={site.y} min={-90} max={90} onChange={(y) => edit({ y })} />
          </div>
          <div className="gem-pair">
            <Field label="Type">
              <select
                value={site.wild ? "wild" : "settlement"}
                onChange={(e) => {
                  const { wild: _wild, ...rest } = site;
                  put(e.target.value === "wild" ? { ...rest, wild: true } : rest);
                }}
              >
                <option value="settlement">Settlement</option>
                <option value="wild">Wild zone</option>
              </select>
            </Field>
            <Field label="Danger level">
              <select value={site.danger} onChange={(e) => edit({ danger: Number(e.target.value) })}>
                {[1, 2, 3, 4, 5].map((n) => (
                  <option key={n} value={n}>
                    DL-{n}
                  </option>
                ))}
              </select>
            </Field>
          </div>
          <TextField label="Biome" value={site.biome} max={80} onChange={(biome) => edit({ biome })} />
          <Field label="Climate zone">
            <select value={site.zone} onChange={(e) => edit({ zone: e.target.value })}>
              {atlas.zones.map((z) => (
                <option key={z.id} value={z.id}>
                  {z.name}
                </option>
              ))}
            </select>
          </Field>
          <TextField label="Description" value={site.desc} max={2000} rows={5} onChange={(desc) => edit({ desc })} />
          <TextField label="Origin of the name" value={site.root} max={500} rows={2} onChange={(root) => edit({ root })} />
          <TextField label="Council" value={site.council ?? ""} max={80} onChange={(council) => edit({ council: council || undefined })} />
          <TextField label="Trade goods" value={site.goods ?? ""} max={120} onChange={(goods) => edit({ goods: goods || undefined })} />
          <NumberField
            label="Local time offset (hours)"
            value={site.offset}
            min={-13}
            max={13}
            step={1}
            onChange={(offset) => edit({ offset })}
          />
          <p className="gem-note">
            {original
              ? "Residents, weather and prices come from the simulation and don't change here."
              : "The simulation doesn't know this location, so it has no live figures."}
          </p>
        </>
      )}
      {label && (
        <>
          <TextField label="Text" value={label.text} max={80} onChange={(text) => edit({ text })} />
          <div className="gem-pair">
            <NumberField label="Longitude" value={label.x} min={-180} max={180} onChange={(x) => edit({ x })} />
            <NumberField label="Latitude" value={label.y} min={-90} max={90} onChange={(y) => edit({ y })} />
          </div>
        </>
      )}
      {route && (
        <>
          {(["a", "b"] as const).map((side) => (
            <Field key={side} label={side === "a" ? "From" : "To"}>
              <select value={route[side]} onChange={(e) => edit({ [side]: e.target.value })}>
                {[...map.sites]
                  .sort((x, y) => x.name.localeCompare(y.name))
                  .map((s) => (
                    <option key={s.id} value={s.id} disabled={s.id === route[side === "a" ? "b" : "a"]}>
                      {s.name}
                    </option>
                  ))}
              </select>
            </Field>
          ))}
          <Field label="Type">
            <select value={route.mode} onChange={(e) => edit({ mode: e.target.value })}>
              {["sea", "land", "river", "relay"].map((mode) => (
                <option key={mode} value={mode}>
                  {mode[0].toUpperCase() + mode.slice(1)}
                </option>
              ))}
            </select>
          </Field>
        </>
      )}
      {stage ? (
        <>
          <NumberField label="From year (YAR)" value={stage.year} min={0} max={9999} step={1} onChange={(year) => edit({ year: Math.round(year) })} />
          <TextField label="Title" value={stage.title} max={120} onChange={(title) => edit({ title })} />
          <TextField label="Description" value={stage.description} max={2000} rows={4} onChange={(description) => edit({ description })} />
        </>
      ) : (
        plate && (
          <TextField
            label="Name"
            value={plate.name ?? ""}
            max={80}
            hint="Shown only in the editor. Add a label to name it on the map."
            onChange={(name) => edit({ name: name || undefined })}
          />
        )
      )}
      {plate && outlineFields(plate)}

      <div className="gem-actions">
        <button type="button" className="gem-action" onClick={props.onFocus}>
          <Crosshair /> Show
        </button>
        <button type="button" className="gem-action" onClick={duplicate} hidden={!!route}>
          <Copy /> Duplicate
        </button>
        {original && original !== item && (
          <button type="button" className="gem-action" onClick={() => put(original)}>
            <Undo2 /> Restore original
          </button>
        )}
        <button
          type="button"
          className="gem-action gem-danger"
          disabled={lastSite}
          onClick={() => {
            change(removeItem(map, selection));
            onSelect(null);
          }}
        >
          <Trash2 /> Delete
        </button>
      </div>
    </div>
  );

  // Not a component: a new one on every render would drop the focus while typing.
  function outlineFields(plate: Plate) {
    const { rings, box } = shapeOf(plate);
    const center = centerOf(box);
    const [lon, lat] = toDegrees(center);
    const width = (box[2] - box[0]) / 1000;
    const height = (box[3] - box[1]) / 1000;
    const points = rings.reduce((n, ring) => n + ring.length, 0);
    const reshape = (next: Ring[], tag?: string) => {
      const d = formatPath(next);
      if (d) put({ ...plate, d }, tag && `${tag}-${id}`);
    };
    const moveTo = (x: number, y: number) => {
      const [ux, uy] = toUnits(x, y);
      reshape(translate(rings, ux - center[0], uy - center[1]), "center");
    };
    const chosen = vertex && rings[vertex.ring]?.[vertex.index];
    const chosenAt = chosen && toDegrees(chosen);
    const moveVertex = (x: number, y: number) =>
      reshape(
        rings.map((ring, r) =>
          r === vertex!.ring ? ring.map((p, i) => (i === vertex!.index ? toUnits(x, y) : p)) : ring,
        ),
        "vertex",
      );
    const lakes = rings.flatMap((_, i) => (isLake(rings, i) ? [i] : []));
    return (
      <>
        <button
          type="button"
          className="gem-action gem-wide"
          aria-pressed={tool === "reshape"}
          onClick={() => onTool(tool === "reshape" ? "select" : "reshape")}
        >
          <Spline /> {tool === "reshape" ? "Finish reshaping" : "Reshape coastline"}
        </button>
        {tool === "reshape" && (
          <Field label={`Soft edit · ${softness ? `${softness} px` : "off"}`} hint="Pulls the nearby coast along with the point.">
            <input type="range" min={0} max={160} step={5} value={softness} onChange={(e) => onSoftness(Number(e.target.value))} />
          </Field>
        )}
        {tool === "reshape" && chosenAt && (
          <div className="gem-pair">
            <NumberField label="Point longitude" value={chosenAt[0]} min={-180} max={180} onChange={(x) => moveVertex(x, chosenAt[1])} />
            <NumberField label="Point latitude" value={chosenAt[1]} min={-90} max={90} onChange={(y) => moveVertex(chosenAt[0], y)} />
          </div>
        )}
        <div className="gem-pair">
          <NumberField label="Center longitude" value={lon} min={-180} max={180} onChange={(x) => moveTo(x, lat)} />
          <NumberField label="Center latitude" value={lat} min={-90} max={90} onChange={(y) => moveTo(lon, y)} />
          <NumberField label="Width (°)" value={width} min={0.003} max={360} onChange={(v) => reshape(scaleBy(rings, center, v / width, 1), "width")} />
          <NumberField label="Height (°)" value={height} min={0.003} max={180} onChange={(v) => reshape(scaleBy(rings, center, 1, v / height), "height")} />
        </div>
        <div className="gem-actions">
          <button type="button" className="gem-action" onClick={() => reshape(rotateBy(rings, center, -Math.PI / 12))}>
            <RotateCcw /> 15°
          </button>
          <button type="button" className="gem-action" onClick={() => reshape(rotateBy(rings, center, Math.PI / 12))}>
            <RotateCw /> 15°
          </button>
          <button
            type="button"
            className="gem-action"
            disabled={points < 8}
            title="Removes points that barely change the outline"
            onClick={() => reshape(rings.map((ring) => simplify(ring, Math.max(5, Math.max(width, height) * 2))))}
          >
            Simplify · {points}
          </button>
          {!stage && (
            <button
              type="button"
              className="gem-action"
              onClick={() => {
                const to = layer === "land" ? "lost" : "land";
                const moved = { ...plate, id: newId(to) };
                change(putItem(removeItem(map, selection), to, moved));
                onSelect({ layer: to, id: moved.id });
              }}
            >
              <ArrowLeftRight /> {layer === "land" ? "Mark as lost" : "Restore as land"}
            </button>
          )}
        </div>
        {lakes.length > 0 && (
          <Field label={`Lakes · ${lakes.length}`}>
            <span className="gem-actions">
              {lakes.map((index, n) => (
                <button key={index} type="button" className="gem-action" onClick={() => reshape(rings.filter((_, i) => i !== index))}>
                  <Trash2 /> Lake {n + 1}
                </button>
              ))}
            </span>
          </Field>
        )}
        <CoordinateEditor plate={plate} onApply={reshape} />
      </>
    );
  }
}
