import { useEffect, useId, useRef, useState, type DragEvent } from "react";
import { ArrowDown, ArrowUp, Copy, GripVertical, Plus, Trash2 } from "lucide-react";
import { apiUpload } from "@/services/restClient";
import { Button } from "@/components/ui/button";
import { LayoutRenderer, input, label, surface, type LayoutContext } from "./LayoutRenderer";
import { uid, type Asset, type Block, type Layout, type LayoutSection } from "./types";

const types = {
  text: "Text", callout: "Callout", image: "Image", video: "Video", carousel: "Carousel",
  button: "Button", progress: "Progress bar", documents: "Documentation", metadata: "Metadata",
};
const previews = { Auto: 0, Phone: 360, Tablet: 820, Desktop: 1152 };
type MediaFolder = "projects" | "lore" | "gallery" | "news";
type LinkChoice = { title: string; url: string };
type Preset = keyof typeof previews;

function newBlock(type: Block["type"]): Block {
  const base = { id: uid(), wide: false };
  switch (type) {
    case "text":
    case "callout": return { ...base, type, title: "", body: "" };
    case "image":
    case "video": return { ...base, type, url: "", label: "", caption: "" };
    case "carousel": return { ...base, type, items: [] };
    case "button": return { ...base, type, url: "", label: "" };
    case "progress": return { ...base, type, label: "Progress", value: 0, source: "manual" };
    case "documents":
    case "metadata": return { ...base, type };
  }
}

function AssetInputs({ asset, onChange, upload }: { asset: Asset; onChange: (value: Asset) => void; upload?: { folder: MediaFolder; accept: string } }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const current = useRef(onChange);
  current.current = onChange;
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);
  return <fieldset disabled={busy} className="grid gap-2 sm:grid-cols-2">
    <label className={label}>URL <input className={input} value={asset.url} onChange={(event) => onChange({ ...asset, url: event.target.value })} maxLength={3000} /></label>
    <label className={label}>Label <input className={input} value={asset.label} onChange={(event) => onChange({ ...asset, label: event.target.value })} maxLength={200} /></label>
    {upload && <label className={label + " sm:col-span-2"}>{busy ? "Uploading…" : "Upload media"}
      <input type="file" accept={upload.accept} className={input} onChange={async (event) => {
        const field = event.currentTarget;
        const file = field.files?.[0];
        if (!file) return;
        setBusy(true);
        setError("");
        try {
          const response = await apiUpload<{ url: string }>(`/files/upload?folder=${upload.folder}`, file);
          if (!response.url) throw new Error("The upload did not return a file URL.");
          if (mounted.current) current.current({ url: response.url, label: asset.label || file.name });
        } catch (reason) {
          if (mounted.current) setError(reason instanceof Error ? reason.message : "Couldn’t upload media.");
        } finally {
          if (mounted.current) setBusy(false);
          field.value = "";
        }
      }} />
    </label>}
    {error && <p role="alert" className="text-sm text-destructive sm:col-span-2">{error}</p>}
  </fieldset>;
}

function BlockFields({ block, onChange, allowProgress, mediaFolder, linkChoices }: { block: Block; onChange: (value: Block) => void; allowProgress: boolean; mediaFolder?: MediaFolder; linkChoices?: LinkChoice[] }) {
  switch (block.type) {
    case "text":
    case "callout": return <>
      <label className={label}>Heading <input className={input} value={block.title} onChange={(event) => onChange({ ...block, title: event.target.value })} maxLength={150} /></label>
      <label className={label}>Text <textarea className={input} rows={4} value={block.body} onChange={(event) => onChange({ ...block, body: event.target.value })} maxLength={12000} /></label>
    </>;
    case "image":
    case "video": return <>
      <AssetInputs asset={block} upload={mediaFolder ? { folder: mediaFolder, accept: block.type + "/*" } : undefined} onChange={(value) => onChange({ ...block, ...value })} />
      <label className={label}>Caption <input className={input} value={block.caption} onChange={(event) => onChange({ ...block, caption: event.target.value })} maxLength={300} /></label>
    </>;
    case "button": return <>
      {!!linkChoices?.length && <label className={label}>Project destination <select className={input} value="" onChange={(e) => {
        const entry = linkChoices.find((choice) => choice.url === e.target.value);
        if (entry) onChange({ ...block, url: entry.url, label: entry.title });
      }}><option value="">Choose page or diagram</option>{linkChoices.map((entry) => <option key={entry.url} value={entry.url}>{entry.title}</option>)}</select></label>}
      <AssetInputs asset={block} onChange={(value) => onChange({ ...block, ...value })} />
    </>;
    case "carousel": return <>
      {block.items.map((item, index) => <div key={index} className="space-y-2 rounded-md border p-3">
        <p className="text-sm font-medium">Slide {index + 1}</p>
        <AssetInputs asset={item} upload={mediaFolder ? { folder: mediaFolder, accept: "image/*" } : undefined} onChange={(value) => onChange({ ...block, items: block.items.map((previous, i) => i === index ? value : previous) })} />
        <Button type="button" size="sm" variant="ghost" onClick={() => onChange({ ...block, items: block.items.filter((_, i) => i !== index) })}>Remove slide</Button>
      </div>)}
      <Button type="button" size="sm" variant="outline" disabled={block.items.length >= 24} onClick={() => onChange({ ...block, items: [...block.items, { url: "", label: "" }] })}><Plus /> Add slide</Button>
    </>;
    case "progress": return <>
      <label className={label}>Label <input className={input} maxLength={150} value={block.label} onChange={(event) => onChange({ ...block, label: event.target.value })} /></label>
      {allowProgress && <label className={label}>Source <select className={input} value={block.source} onChange={(event) => onChange({ ...block, source: event.target.value as "manual" | "project" })}><option value="manual">Manual</option><option value="project">Project tasks</option></select></label>}
      {block.source === "manual" && <label className={label}>Percentage <input className={input} type="number" min={0} max={100} value={block.value} onChange={(event) => onChange({ ...block, value: Math.max(0, Math.min(100, Math.trunc(Number(event.target.value) || 0))) })} /></label>}
    </>;
    case "documents": return <p className="text-sm text-muted-foreground">Uses the documents saved with this entry.</p>;
    case "metadata": return <p className="text-sm text-muted-foreground">Uses the production credits saved with this entry.</p>;
  }
}

type Props = {
  document: Layout; onChange: (value: Layout) => void; context?: LayoutContext;
  allowProgress?: boolean; mediaFolder?: MediaFolder; linkChoices?: LinkChoice[]; entries?: Array<"documents" | "metadata">;
};
export function LayoutEditor({ document, onChange, context, allowProgress = false, mediaFolder, linkChoices, entries = [] }: Props) {
  const [preset, setPreset] = useState<Preset>("Auto");
  const [preview, setPreview] = useState(false);
  const [selected, setSelected] = useState("");
  const [type, setType] = useState<Block["type"]>("text");
  const dragKey = useId();
  const updateSection = (id: string, update: (section: LayoutSection) => LayoutSection) =>
    onChange({ ...document, sections: document.sections.map((section) => section.id === id ? update(section) : section) });
  function move(from: string, blockId: string, to: string, beforeId?: string) {
    const block = document.sections.find((section) => section.id === from)?.blocks.find((item) => item.id === blockId);
    const destination = document.sections.find((section) => section.id === to);
    if (!block || !destination || blockId === beforeId || (from !== to && destination.blocks.length >= 60)) return;
    onChange({ ...document, sections: document.sections.map((section) => {
      if (section.id !== from && section.id !== to) return section;
      const remaining = section.blocks.filter((item) => item.id !== blockId);
      if (section.id === to) {
        const before = remaining.findIndex((item) => item.id === beforeId);
        remaining.splice(before < 0 ? remaining.length : before, 0, block);
      }
      return { ...section, blocks: remaining };
    }) });
  }
  function handleDrop(event: DragEvent, to: string, before?: string) {
    event.preventDefault();
    event.stopPropagation();
    const [owner, from, block] = event.dataTransfer.getData("text/plain").split("|");
    if (owner === dragKey) move(from, block, to, before);
  }
  function sectionOrder(index: number, offset: number) {
    const next = [...document.sections];
    [next[index], next[index + offset]] = [next[index + offset], next[index]];
    onChange({ ...document, sections: next });
  }
  return <div className="space-y-4">
    <div className="flex flex-wrap items-center gap-2">
      <Button type="button" size="sm" variant={preview ? "outline" : "default"} onClick={() => setPreview(false)}>Edit layout</Button>
      <Button type="button" size="sm" variant={preview ? "default" : "outline"} onClick={() => setPreview(true)}>Preview</Button>
      {preview && <label className="flex flex-wrap items-center gap-2 text-sm">Preview width
        <select aria-label="Preview width" className={input + " w-auto"} value={preset} onChange={(event) => setPreset(event.target.value as Preset)}>
          {Object.entries(previews).map(([key, width]) => <option value={key} key={key}>{width ? `${key} · ${width}px` : "Fit available space"}</option>)}
        </select>
      </label>}
    </div>
    {preview ? (
      <div className="overflow-x-auto rounded-lg border bg-muted/50 p-3">
        <div className="mx-auto min-h-48 bg-background p-2" style={{ width: previews[preset] || "100%" }}>
          <LayoutRenderer document={document} context={context} />
          {!document.sections.some((section) => section.blocks.length) && <p className="p-4 text-sm text-muted-foreground">Add a block to preview it.</p>}
        </div>
      </div>
    ) : <>
      {document.sections.map((section, index) => <section key={section.id} className={surface + " space-y-3"} onDragOver={(event) => event.preventDefault()} onDrop={(event) => handleDrop(event, section.id)}>
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="mr-auto text-base font-semibold">Section {index + 1}</h3>
          <label className="flex items-center gap-2 text-sm">Columns
            <select className={input + " w-auto"} value={section.columns} onChange={(event) => updateSection(section.id, (value) => ({ ...value, columns: Number(event.target.value) as 1 | 2 | 3 }))}>
              <option value={1}>1</option><option value={2}>2</option><option value={3}>3</option>
            </select>
          </label>
          <Button type="button" size="icon" variant="ghost" aria-label="Move section up" disabled={index === 0} onClick={() => sectionOrder(index, -1)}><ArrowUp /></Button>
          <Button type="button" size="icon" variant="ghost" aria-label="Move section down" disabled={index === document.sections.length - 1} onClick={() => sectionOrder(index, 1)}><ArrowDown /></Button>
          <Button type="button" size="icon" variant="ghost" aria-label="Remove section" onClick={() => onChange({ ...document, sections: document.sections.filter((value) => value.id !== section.id) })}><Trash2 /></Button>
        </div>
        {section.blocks.map((block, position) => <div className="min-w-0 rounded-md border bg-background" key={block.id}
          onDragOver={(event) => event.preventDefault()} onDrop={(event) => handleDrop(event, section.id, block.id)}>
          <div className="flex flex-wrap items-center gap-1 p-2">
            <span draggable onDragStart={(event) => event.dataTransfer.setData("text/plain", [dragKey, section.id, block.id].join("|"))} className="hidden cursor-grab p-1 text-muted-foreground sm:block" aria-hidden><GripVertical className="size-4" /></span>
            <button type="button" aria-expanded={selected === block.id} className="min-h-10 min-w-0 flex-1 break-words px-1 text-left text-sm font-medium" onClick={() => setSelected(selected === block.id ? "" : block.id)}>{types[block.type]}{"title" in block && block.title ? " · " + block.title : ""}</button>
            <Button type="button" size="icon" variant="ghost" aria-label="Move block up" disabled={position === 0} onClick={() => move(section.id, block.id, section.id, section.blocks[position - 1]?.id)}><ArrowUp /></Button>
            <Button type="button" size="icon" variant="ghost" aria-label="Move block down" disabled={position === section.blocks.length - 1} onClick={() => move(section.id, block.id, section.id, section.blocks[position + 2]?.id)}><ArrowDown /></Button>
            <Button type="button" size="icon" variant="ghost" aria-label="Duplicate block" disabled={section.blocks.length >= 60} onClick={() => updateSection(section.id, (value) => ({ ...value, blocks: [...value.blocks.slice(0, position + 1), { ...block, id: uid() }, ...value.blocks.slice(position + 1)] }))}><Copy /></Button>
            <Button type="button" size="icon" variant="ghost" aria-label="Remove block" onClick={() => updateSection(section.id, (value) => ({ ...value, blocks: value.blocks.filter((item) => item.id !== block.id) }))}><Trash2 /></Button>
          </div>
          {selected === block.id && <div className="space-y-3 border-t p-3">
            <BlockFields block={block} allowProgress={allowProgress} mediaFolder={mediaFolder} linkChoices={linkChoices} onChange={(next) => updateSection(section.id, (value) => ({ ...value, blocks: value.blocks.map((item) => item.id === block.id ? next : item) }))} />
            <div className="flex flex-wrap items-center gap-3">
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={block.wide} onChange={(event) => updateSection(section.id, (value) => ({ ...value, blocks: value.blocks.map((item) => item.id === block.id ? { ...block, wide: event.target.checked } : item) }))} /> Full row</label>
              {document.sections.length > 1 && <label className="flex flex-wrap items-center gap-2 text-sm">Move to
                <select className={input + " w-auto"} value={section.id} onChange={(event) => move(section.id, block.id, event.target.value)}>
                  {document.sections.map((item, i) => <option key={item.id} value={item.id} disabled={item.id !== section.id && item.blocks.length >= 60}>Section {i + 1}</option>)}
                </select>
              </label>}
            </div>
          </div>}
        </div>)}
        <div className="flex flex-wrap items-end gap-2">
          <label className={label}>Block type <select aria-label="Block type" className={input} value={type} onChange={(event) => setType(event.target.value as Block["type"])}>
            {Object.entries(types).filter(([kind]) => !["documents", "metadata"].includes(kind) || entries.includes(kind as "documents" | "metadata")).map(([kind, title]) => <option key={kind} value={kind}>{title}</option>)}
          </select></label>
          <Button type="button" variant="outline" disabled={section.blocks.length >= 60} onClick={() => {
            const block = newBlock(type);
            setSelected(block.id);
            updateSection(section.id, (value) => ({ ...value, blocks: [...value.blocks, block] }));
          }}><Plus /> Add block</Button>
        </div>
      </section>)}
      <Button type="button" variant="outline" disabled={document.sections.length >= 32} onClick={() => onChange({ ...document, sections: [...document.sections, { id: uid(), columns: 1, blocks: [] }] })}><Plus /> Add section</Button>
    </>}
  </div>;
}
