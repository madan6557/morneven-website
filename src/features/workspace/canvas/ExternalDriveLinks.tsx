import { useState } from "react";
import { Cloud, ExternalLink as ExternalLinkIcon, FileText, Film, Folder, Link2, Plus, Trash2 } from "lucide-react";
import { uid, type ExternalLink, type ExternalLinkKind, type ExternalLinkProvider } from "../types";
import { DRIVE_PROVIDER_META, detectDriveProvider, detectLinkKind, safeExternalHref } from "./externalDrive";

function KindIcon({ kind }: { kind: ExternalLinkKind }) {
  if (kind === "folder") return <Folder className="size-3.5 shrink-0" />;
  if (kind === "video") return <Film className="size-3.5 shrink-0" />;
  if (kind === "doc") return <FileText className="size-3.5 shrink-0" />;
  if (kind === "file") return <Cloud className="size-3.5 shrink-0" />;
  return <Link2 className="size-3.5 shrink-0" />;
}

export function ExternalDriveLinks({
  links = [],
  onChange,
  compact = false,
}: {
  links?: ExternalLink[];
  onChange?: (next: ExternalLink[]) => void;
  compact?: boolean;
}) {
  const [adding, setAdding] = useState(false);
  const [label, setLabel] = useState("");
  const [url, setUrl] = useState("");
  const [provider, setProvider] = useState<ExternalLinkProvider | "auto">("auto");
  const [error, setError] = useState("");

  function submit() {
    const safe = safeExternalHref(url);
    if (!safe) {
      setError("Enter a valid https:// or http:// URL.");
      return;
    }
    const detected = provider === "auto" ? detectDriveProvider(safe) : provider;
    const entry: ExternalLink = {
      id: uid(),
      label: label.trim() || DRIVE_PROVIDER_META[detected].label,
      url: safe,
      provider: detected,
      kind: detectLinkKind(safe),
    };
    onChange?.([...links, entry]);
    setLabel("");
    setUrl("");
    setProvider("auto");
    setError("");
    setAdding(false);
  }

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
          External Drives & Links ({links.length})
        </span>
        {onChange && !adding && (
          <button
            type="button"
            onClick={() => setAdding(true)}
            className="inline-flex items-center gap-1 rounded-md border border-slate-700/80 bg-slate-900/70 px-2 py-1 text-[11px] font-medium text-cyan-300 transition hover:border-cyan-500/60 hover:bg-slate-800"
          >
            <Plus className="size-3" /> Add link
          </button>
        )}
      </div>

      {links.length > 0 && (
        <div className={compact ? "flex flex-wrap gap-1.5" : "space-y-1.5"}>
          {links.map((item) => {
            const meta = DRIVE_PROVIDER_META[item.provider] ?? DRIVE_PROVIDER_META.other;
            const href = safeExternalHref(item.url);
            if (!href) return null;
            return compact ? (
              <a
                key={item.id}
                href={href}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-slate-700/70 px-2 py-0.5 text-[11px] font-medium transition hover:brightness-110"
                style={{ background: meta.bg, color: meta.color }}
                onClick={(event) => event.stopPropagation()}
              >
                <KindIcon kind={item.kind} />
                <span className="truncate">{item.label}</span>
                <ExternalLinkIcon className="size-3 shrink-0 opacity-80" />
              </a>
            ) : (
              <div
                key={item.id}
                className="flex items-center gap-2 rounded-lg border border-slate-800 bg-slate-950/70 px-2.5 py-2"
              >
                <span
                  className="inline-flex size-7 shrink-0 items-center justify-center rounded-md"
                  style={{ background: meta.bg, color: meta.color }}
                  title={meta.label}
                >
                  <KindIcon kind={item.kind} />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-medium text-slate-100">{item.label}</p>
                  <p className="truncate text-[11px] text-slate-400">{meta.label}</p>
                </div>
                <a
                  href={href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex h-7 items-center gap-1 rounded-md border border-slate-700/80 px-2 text-[11px] font-medium leading-none text-slate-200 transition hover:border-cyan-400/60 hover:text-cyan-200"
                  title="Open in Drive"
                >
                  Open <ExternalLinkIcon className="size-3" />
                </a>
                {onChange && (
                  <button
                    type="button"
                    aria-label={`Remove ${item.label}`}
                    onClick={() => onChange(links.filter((entry) => entry.id !== item.id))}
                    className="inline-flex size-7 items-center justify-center rounded-md text-slate-500 transition hover:bg-rose-950/60 hover:text-rose-300"
                  >
                    <Trash2 className="size-3.5" />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}

      {links.length === 0 && !adding && (
        <p className="text-[11px] text-slate-500">No Google Drive, OneDrive, or external links attached.</p>
      )}

      {adding && onChange && (
        <div className="space-y-2 rounded-lg border border-cyan-500/30 bg-slate-950/90 p-2.5">
          <input
            type="url"
            value={url}
            onChange={(e) => { setUrl(e.target.value); setError(""); }}
            placeholder="https://drive.google.com/... or OneDrive URL"
            className="w-full rounded-md border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
          />
          <input
            type="text"
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            maxLength={120}
            placeholder="Label (e.g. Render Masters)"
            className="w-full rounded-md border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
          />
          <div className="flex items-center gap-2">
            <select
              aria-label="Drive provider"
              value={provider}
              onChange={(e) => setProvider(e.target.value as ExternalLinkProvider | "auto")}
              className="h-7 flex-1 rounded-md border border-slate-700 bg-slate-900 px-2 text-xs text-slate-200 focus:border-cyan-400 focus:outline-none"
            >
              <option value="auto">Auto ({DRIVE_PROVIDER_META[detectDriveProvider(url)].short})</option>
              <option value="google-drive">Google Drive</option>
              <option value="onedrive">OneDrive</option>
              <option value="dropbox">Dropbox</option>
              <option value="mega">Mega</option>
              <option value="webdav">WebDAV</option>
              <option value="other">Other HTTPS</option>
            </select>
            <button
              type="button"
              onClick={() => { setAdding(false); setError(""); }}
              className="inline-flex h-7 items-center rounded-md px-2 text-xs text-slate-400 hover:text-slate-200"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={submit}
              className="inline-flex h-7 items-center rounded-md bg-cyan-500 px-2.5 text-xs font-medium text-slate-950 hover:bg-cyan-400"
            >
              Attach
            </button>
          </div>
          {error && <p className="text-[11px] text-rose-400">{error}</p>}
        </div>
      )}
    </div>
  );
}
