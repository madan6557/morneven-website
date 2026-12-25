import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { KeyboardEvent, ReactNode } from "react";
import {
  Droplets,
  History,
  Loader2,
  MapPin,
  Maximize2,
  Minimize2,
  MousePointer2,
  PenTool,
  Redo2,
  Route as RouteIcon,
  Spline,
  Type,
  Undo2,
  Upload,
} from "lucide-react";
import { ContentState } from "@/components/ContentState";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "@/hooks/use-toast";
import { ApiError } from "@/services/restClient";
import { getMapHistory, getMapRevision, getPublishedMap, publishMap } from "../api";
import { LAYERS, applyEdits, countEdits, findEdits, noEdits, surveyMap } from "../mapData";
import type { LayerName, MapData, MapEdits, MapRevision, PublishedMap } from "../mapData";
import { readFile } from "../model";
import type { Atlas } from "../model";
import { useDraft } from "./draft";
import type { Selection } from "./draft";
import { EditorCanvas } from "./EditorCanvas";
import type { Tool, Vertex } from "./EditorCanvas";
import { Inspector } from "./Inspector";
import { LayerList } from "./LayerList";
import "../atlas.css";
import "./editor.css";

const DRAFT_KEY = "morneven:map-draft";
interface SavedDraft {
  revision: number;
  edits: MapEdits;
}
function readDraft(): SavedDraft | null {
  try {
    const draft = JSON.parse(localStorage.getItem(DRAFT_KEY) ?? "null") as SavedDraft | null;
    return draft && typeof draft.revision === "number" && LAYERS.every((l) => Array.isArray(draft.edits?.[l]?.set) && Array.isArray(draft.edits[l].del))
      ? draft
      : null;
  } catch {
    return null;
  }
}
function saveDraft(draft: SavedDraft | null) {
  try {
    if (draft) localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
    else localStorage.removeItem(DRAFT_KEY);
  } catch {
    // The draft stays in memory when the browser has no room for it.
  }
}

const TOOLS: [Tool, string, string, typeof Spline][] = [
  ["select", "Select and move", "V", MousePointer2],
  ["reshape", "Reshape coastline", "N", Spline],
  ["island", "Draw island", "P", PenTool],
  ["lake", "Cut a lake", "L", Droplets],
  ["site", "Add location", "M", MapPin],
  ["route", "Connect a route", "R", RouteIcon],
  ["label", "Add label", "T", Type],
];
const LAYER_WORDS: Record<LayerName, [string, string]> = {
  sites: ["location", "locations"],
  routes: ["route", "routes"],
  labels: ["label", "labels"],
  land: ["island", "islands"],
  lost: ["lost coastline", "lost coastlines"],
  bank: ["western bank stage", "western bank stages"],
};
const describeEdits = (edits: MapEdits) =>
  LAYERS.flatMap((layer) => {
    const word = (n: number) => `${n} ${LAYER_WORDS[layer][n === 1 ? 0 : 1]}`;
    const { set, del } = edits[layer];
    return [...(set.length ? [`${word(set.length)} added or changed`] : []), ...(del.length ? [`${word(del.length)} removed`] : [])];
  });
const reason = (error: unknown) => (error instanceof Error ? error.message : "Check your connection and try again.");

export default function AtlasEditor() {
  const [source, setSource] = useState<{ atlas: Atlas; survey: MapData; published: PublishedMap }>();
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const ac = new AbortController();
    setError("");
    Promise.all([
      readFile<Atlas>("atlas", ac.signal),
      readFile<string[]>("land", ac.signal),
      // Never edit on top of a guess: without the published map, saving could undo earlier work.
      getPublishedMap(ac.signal),
    ])
      .then(([atlas, land, published]) => {
        if (!ac.signal.aborted) setSource({ atlas, survey: surveyMap(atlas, land), published });
      })
      .catch((e) => {
        if (!ac.signal.aborted) setError(reason(e));
      });
    return () => ac.abort();
  }, [attempt]);
  if (error)
    return (
      <ContentState
        kind="error"
        title="The map can't be edited right now"
        description={error}
        actionLabel="Retry"
        onAction={() => setAttempt((n) => n + 1)}
      />
    );
  if (!source) return <ContentState kind="loading" title="Opening the map" />;
  return <Workbench {...source} />;
}

function Workbench({ atlas, survey, published: initial }: { atlas: Atlas; survey: MapData; published: PublishedMap }) {
  const [published, setPublished] = useState(initial);
  const [recovered] = useState(readDraft);
  const live = useMemo(() => applyEdits(survey, published.edits), [survey, published]);
  const draft = useDraft(useMemo(() => applyEdits(survey, recovered?.edits ?? initial.edits), [survey, recovered, initial]));
  const { map, change, undo, redo } = draft;
  // A recovered draft still belongs to the revision it was started from.
  const [baseRevision, setBaseRevision] = useState(recovered?.revision ?? initial.revision);
  const [selection, setSelection] = useState<Selection | null>(null);
  const [tool, setTool] = useState<Tool>("select");
  const [vertex, setVertex] = useState<Vertex | null>(null);
  const [softness, setSoftness] = useState(0);
  const [focus, setFocus] = useState(0);
  const [hidden, setHidden] = useState<ReadonlySet<LayerName>>(() => new Set<LayerName>(["lost", "routes"]));
  const [full, setFull] = useState(false);
  const [dialog, setDialog] = useState<"publish" | "history" | null>(null);

  const edits = useMemo(() => findEdits(survey, map), [survey, map]);
  const pending = useMemo(() => findEdits(live, map), [live, map]);
  const changes = countEdits(pending);

  const firstSave = useRef(true);
  useEffect(() => {
    if (firstSave.current) {
      firstSave.current = false;
      return;
    }
    const id = window.setTimeout(() => saveDraft(changes ? { revision: baseRevision, edits } : null), 500);
    return () => window.clearTimeout(id);
  }, [edits, changes, baseRevision]);
  useEffect(() => {
    if (recovered) toast({ title: "Draft restored", description: "Your unpublished map changes are back." });
  }, [recovered]);
  useEffect(() => {
    if (!full) return;
    const { overflow } = document.body.style;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = overflow;
    };
  }, [full]);

  const pick = useCallback((next: Selection | null, show = false) => {
    setSelection(next);
    setVertex(null);
    if (next) setHidden((h) => (h.has(next.layer) ? new Set([...h].filter((l) => l !== next.layer)) : h));
    if (show) setFocus((n) => n + 1);
  }, []);
  const chooseTool = useCallback(
    (next: Tool) => {
      const needsOutline = next === "reshape" && !["land", "lost", "bank"].includes(selection?.layer ?? "");
      if (needsOutline) toast({ title: "Pick an island first", description: "Click an island, then drag its points." });
      setTool(next);
    },
    [selection],
  );
  const say = useCallback((message: string) => toast({ title: message }), []);

  function shortcuts(e: KeyboardEvent) {
    if ((e.target as Element).closest("input, textarea, select") || e.defaultPrevented) return;
    const letter = e.key.toLowerCase();
    if (e.ctrlKey || e.metaKey) {
      if (letter === "z" || letter === "y") {
        e.preventDefault();
        if (letter === "y" || e.shiftKey) redo();
        else undo();
      }
      return;
    }
    const next = TOOLS.find(([, , key]) => key.toLowerCase() === letter);
    if (next && !e.altKey) chooseTool(next[0]);
  }

  const bar = (label: string, onClick: () => void, icon: ReactNode, disabled = false) => (
    <button type="button" className="gem-action" title={label} aria-label={label} disabled={disabled} onClick={onClick}>
      {icon}
    </button>
  );

  return (
    <div className="gem gem-editor" data-full={full ? "" : undefined} onKeyDown={shortcuts}>
      <div className="gem-bar">
        <div role="group" aria-label="Tools" className="gem-toolset">
          {TOOLS.map(([id, label, shortcut, Icon]) => (
            <button
              key={id}
              type="button"
              className="gem-action"
              aria-pressed={tool === id}
              aria-label={label}
              title={`${label} (${shortcut})`}
              onClick={() => chooseTool(id)}
            >
              <Icon />
            </button>
          ))}
        </div>
        <div className="gem-toolset">
          {bar("Undo (Ctrl+Z)", undo, <Undo2 />, !draft.canUndo)}
          {bar("Redo (Ctrl+Shift+Z)", redo, <Redo2 />, !draft.canRedo)}
        </div>
        <small role="status">
          {changes ? `${changes} unpublished ${changes === 1 ? "change" : "changes"}` : "Everything is published"}
        </small>
        <div className="gem-toolset gem-end">
          {bar("Version history", () => setDialog("history"), <History />)}
          {bar(full ? "Exit full screen" : "Full screen", () => setFull(!full), full ? <Minimize2 /> : <Maximize2 />)}
          <button type="button" className="gem-action gem-publish" disabled={!changes} onClick={() => setDialog("publish")}>
            <Upload /> Publish
          </button>
        </div>
      </div>
      <div className="gem-bench">
        <LayerList
          map={map}
          edits={pending}
          selection={selection}
          onSelect={(s) => pick(s, true)}
          hidden={hidden}
          onToggle={(layer) =>
            setHidden((h) => (h.has(layer) ? new Set([...h].filter((l) => l !== layer)) : new Set([...h, layer])))
          }
        />
        <EditorCanvas
          map={map}
          selection={selection}
          onSelect={pick}
          tool={tool}
          onTool={setTool}
          change={change}
          onUndo={undo}
          onRedo={redo}
          hidden={hidden}
          vertex={vertex}
          onVertex={setVertex}
          softness={softness}
          focus={focus}
          onMessage={say}
        />
        <aside className="gem-side">
          {selection ? (
            <Inspector
              atlas={atlas}
              survey={survey}
              map={map}
              selection={selection}
              onSelect={pick}
              change={change}
              tool={tool}
              onTool={chooseTool}
              vertex={vertex}
              softness={softness}
              onSoftness={setSoftness}
              onFocus={() => setFocus((n) => n + 1)}
            />
          ) : (
            <div className="gem-empty">
              <h3>Nothing selected</h3>
              <p>Click a location, an island or a label on the map to edit it. Drag to move it.</p>
              <p>Pick a tool above to draw an island, cut a lake or add a location.</p>
            </div>
          )}
        </aside>
      </div>
      {dialog === "publish" && (
        <PublishDialog
          summary={describeEdits(pending)}
          onClose={() => setDialog(null)}
          publish={async (note, overwrite) => {
            const result = await publishMap(overwrite ?? baseRevision, edits, note);
            setPublished(result);
            setBaseRevision(result.revision);
            saveDraft(null);
            toast({ title: "Map published", description: `Version ${result.revision} is live.` });
          }}
          discard={(latest) => {
            setPublished(latest);
            setBaseRevision(latest.revision);
            change(applyEdits(survey, latest.edits));
            pick(null);
          }}
        />
      )}
      {dialog === "history" && (
        <HistoryDialog
          current={published.revision}
          onClose={() => setDialog(null)}
          onLoad={(loaded, name) => {
            change(applyEdits(survey, loaded));
            pick(null);
            setDialog(null);
            toast({ title: `${name} loaded`, description: "Publish to make it live, or undo to go back." });
          }}
        />
      )}
    </div>
  );
}

function PublishDialog(props: {
  summary: string[];
  onClose: () => void;
  publish: (note: string, overwrite?: number) => Promise<void>;
  discard: (latest: PublishedMap) => void;
}) {
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [newer, setNewer] = useState<PublishedMap | null>(null);
  const send = async () => {
    setBusy(true);
    setError("");
    try {
      await props.publish(note.trim(), newer?.revision);
      props.onClose();
    } catch (e) {
      if (e instanceof ApiError && e.status === 409) {
        const latest = await getPublishedMap().catch(() => null);
        setNewer(latest);
        if (!latest) setError("A newer version exists, but it can't be loaded. Try again.");
      } else setError(reason(e));
      setBusy(false);
    }
  };
  return (
    <Dialog open onOpenChange={(open) => !open && !busy && props.onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="font-display tracking-wider">
            {newer ? "A newer version is live" : "Publish the map"}
          </DialogTitle>
          <DialogDescription>
            {newer
              ? `Version ${newer.revision} was published after you started this draft. Publishing yours replaces it. Both stay in the history.`
              : "Everyone sees these changes on the Maps page right away."}
          </DialogDescription>
        </DialogHeader>
        {!newer && (
          <ul className="list-disc space-y-1 pl-5 text-sm">
            {props.summary.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        )}
        <label className="space-y-1 text-sm">
          <span>Note (optional)</span>
          <Input value={note} maxLength={200} placeholder="What changed?" onChange={(e) => setNote(e.target.value)} />
        </label>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <DialogFooter>
          {newer && (
            <Button
              variant="outline"
              disabled={busy}
              onClick={() => {
                props.discard(newer);
                props.onClose();
              }}
            >
              Discard my draft
            </Button>
          )}
          <Button isLoading={busy} onClick={() => void send()}>
            {newer ? "Replace with mine" : "Publish"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function HistoryDialog(props: {
  current: number;
  onClose: () => void;
  onLoad: (edits: MapEdits, name: string) => void;
}) {
  const [versions, setVersions] = useState<MapRevision[]>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(-1);
  useEffect(() => {
    getMapHistory().then(setVersions, (e) => setError(reason(e)));
  }, []);
  const load = async (revision: number) => {
    setBusy(revision);
    try {
      props.onLoad((await getMapRevision(revision)).edits, `Version ${revision}`);
    } catch (e) {
      setError(reason(e));
      setBusy(-1);
    }
  };
  return (
    <Dialog open onOpenChange={(open) => !open && props.onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="font-display tracking-wider">Version history</DialogTitle>
          <DialogDescription>Load a version to continue from it. Nothing changes for visitors until you publish.</DialogDescription>
        </DialogHeader>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        {!versions && !error && <Loader2 className="size-5 animate-spin" aria-label="Loading" />}
        <ul className="divide-y divide-border">
          {versions?.map((v) => (
            <li key={v.revision} className="flex items-center gap-3 py-2 text-sm">
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">
                  Version {v.revision}
                  {v.revision === props.current ? " · live" : ""}
                  {v.note ? ` · ${v.note}` : ""}
                </p>
                <p className="text-muted-foreground">
                  {v.authorName} · {new Date(v.createdAt).toLocaleString()}
                </p>
              </div>
              <Button size="sm" variant="outline" isLoading={busy === v.revision} onClick={() => void load(v.revision)}>
                Load
              </Button>
            </li>
          ))}
          <li className="flex items-center gap-3 py-2 text-sm">
            <p className="flex-1 font-medium">Original survey</p>
            <Button size="sm" variant="outline" onClick={() => props.onLoad(noEdits(), "Original survey")}>
              Load
            </Button>
          </li>
        </ul>
      </DialogContent>
    </Dialog>
  );
}
