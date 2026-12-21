export type ContentKind = "project" | "characters" | "places" | "tech" | "creatures" | "events" | "other" | "gallery" | "news";
type BlockBase = { id: string; wide: boolean };
export type Asset = { url: string; label: string };
export type Block = BlockBase & (
  | { type: "text" | "callout"; title: string; body: string }
  | ({ type: "image" | "video"; caption: string } & Asset)
  | { type: "carousel"; items: Asset[] }
  | ({ type: "button" } & Asset)
  | { type: "progress"; label: string; source: "manual" | "project"; value: number }
  | { type: "documents" | "metadata" }
);
export type LayoutSection = { id: string; columns: 1 | 2 | 3; blocks: Block[] };
export type Layout = { schemaVersion: 1; sections: LayoutSection[] };
export type LayoutDraft = { revision: number; draft: Layout; published: boolean; progress?: number | null };

export const statuses = {
  todo: "To do", in_progress: "In progress", review: "Review", finalizing: "Finalizing",
  blocked: "Blocked", done: "Done", canceled: "Canceled",
};
export type Status = keyof typeof statuses;
export type WorkItem = {
  id: string; title: string; kind: "task" | "milestone"; parentId: string | null;
  status: Status; priority: "low" | "normal" | "high" | "urgent"; assignee: string;
  start: string; due: string; blockers: string; notes: string; dependsOn: string[]; completedOn: string;
};

export type ExternalLinkProvider = "google-drive" | "onedrive" | "dropbox" | "mega" | "webdav" | "other";
export type ExternalLinkKind = "folder" | "file" | "video" | "doc" | "other";
export type ExternalLink = {
  id: string;
  label: string;
  url: string;
  provider: ExternalLinkProvider;
  kind: ExternalLinkKind;
};

export type Resource =
  | { kind: "content"; category: ContentKind; id: string }
  | { kind: "record"; projectId: string; databaseId: string; recordId: string }
  | { kind: "task"; projectId: string; recordId: string }
  | { kind: "page"; projectId: string; recordId: string }
  | { kind: "report"; projectId: string; recordId: string };

export type CatalogItem = {
  reference: Resource;
  title: string;
  group: string;
  category?: string;
  summary?: string;
  thumbnail?: string;
  status?: string;
  progress?: number;
  values?: Record<string, string | number | boolean>;
};
export type Catalog = { resources: CatalogItem[]; people: string[]; assignees: string[]; teams: Array<{ id: string; name: string }> };
export type FieldKind = "text" | "number" | "date" | "select" | "checkbox" | "relation" | "rollup" | "formula";
export type Calculation = "count" | "sum" | "average" | "percent" | "add" | "subtract" | "multiply" | "divide";
export type Field = { id: string; name: string; kind: FieldKind; options: string[]; source?: string; targetField?: string; multiple?: boolean; right?: string; calculation?: Calculation };
export type Cell = string | number | boolean | Resource[];
export type RecordRow = { id: string; title: string; cells: Record<string, Cell> };
export type ViewKind = "table" | "board" | "list" | "calendar" | "timeline" | "gallery";
export type View = {
  id: string; title: string; kind: ViewKind; groupBy?: string; dateField?: string; endDateField?: string;
  sortField?: string; direction: "asc" | "desc"; filterField?: string; filterValue: string;
};
export type Database = { id: string; title: string; fields: Field[]; records: RecordRow[]; views: View[] };

export type EdgeStyle = "solid" | "dashed" | "animated";
export type Edge = { id: string; from: string; to: string; label: string; style?: EdgeStyle; color?: string };
export type FlowNode = {
  id: string;
  label: string;
  x: number;
  y: number;
  shape: "start" | "step" | "decision";
  resource?: Resource;
  notes?: string;
  color?: string;
  status?: string;
  width?: number;
  height?: number;
  links?: ExternalLink[];
};
export type Flowchart = { id: string; title: string; kind: "flow"; nodes: FlowNode[]; edges: Edge[] };

export type StarStage = { id: string; name: string; color?: string; description?: string };
export type Shot = {
  id: string;
  name: string;
  notes: string;
  taskId?: string;
  statuses: Record<string, Status>;
  duration?: string;
  frames?: string;
  version?: string;
  mediaUrl?: string;
  refUrl?: string;
  links?: ExternalLink[];
  resource?: Resource;
};
export type Sequence = {
  id: string;
  name: string;
  shots: Shot[];
  summary?: string;
  links?: ExternalLink[];
  resource?: Resource;
};
export type StarChart = { id: string; title: string; kind: "star"; stages: StarStage[]; sequences: Sequence[] };

export type CustomRelationEdge = { id: string; from: string; to: string; label: string; style?: EdgeStyle };
export type ConnectionsDiagram = {
  id: string;
  title: string;
  kind: "connections";
  pinned?: Record<string, { x: number; y: number }>;
  customEdges?: CustomRelationEdge[];
  hiddenGroups?: string[];
};

export type BoardNode = {
  id: string;
  title: string;
  body?: string;
  cardKind: "entity" | "note" | "media" | "link";
  x: number;
  y: number;
  width: number;
  height: number;
  color?: string;
  status?: string;
  resource?: Resource;
  links?: ExternalLink[];
};
export type BoardFrame = {
  id: string;
  title: string;
  x: number;
  y: number;
  width: number;
  height: number;
  color?: string;
};
export type SpatialBoard = {
  id: string;
  title: string;
  kind: "board";
  nodes: BoardNode[];
  edges: Edge[];
  frames: BoardFrame[];
};

export type Diagram = Flowchart | StarChart | ConnectionsDiagram | SpatialBoard;
export type PublishedConnections = {
  kind: "publishedConnections";
  title: string;
  id: string;
  entries: Array<{ id: string; kind: Kind; title: string }>;
  edges?: Edge[];
  customEdges?: CustomRelationEdge[];
  pinned?: Record<string, { x: number; y: number }>;
};
export type Page = { id: string; title: string; layout: Layout };
export type Report = {
  id: string; title: string; from: string; to: string; note: string; done: string[]; blocked: string[];
  upcoming: Array<{ title: string; due: string }>; percent: number;
};
export type Data = { schemaVersion: 1; tasks: WorkItem[]; databases: Database[]; diagrams: Diagram[]; pages: Page[]; reports: Report[] };
export type Kind = "page" | "report" | "diagram";
export type Publication = { id: string; kind: Kind; title: string; publishedAt: string } & (
  | { kind: "page"; snapshot: Page }
  | { kind: "report"; snapshot: Report }
  | { kind: "diagram"; snapshot: Flowchart | StarChart | SpatialBoard | PublishedConnections }
);
export type MembershipRole = "editor" | "viewer";
export type Members = { people: Array<{ username: string; role: MembershipRole }>; teams: Array<{ id: string; role: MembershipRole }> };
export type Workspace = Members & {
  role: "owner" | MembershipRole; revision: number; data: Data;
  published: Array<{ id: string; kind: Kind; title: string; publishedAt: string }>;
};
export type ProjectDriveFolder = {
  folderId: string;
  folderName: string;
  url: string;
  provider?: "google-drive";
  linkedAt?: string;
};
export type WorkspaceResponse = {
  title: string;
  canActivate: boolean;
  driveFolder?: ProjectDriveFolder | null;
  driveAutoProvisionAvailable?: boolean;
  workspace: Workspace | null;
};
export type HistoryEntry = { revision: number; actor: string; action: string; createdAt: string };
export type Comment = { id: string; author: string; body: string; createdAt: string };

export const uid = () => crypto.randomUUID();
export const blankLayout = (): Layout => ({ schemaVersion: 1, sections: [] });
export function progress(tasks: WorkItem[]) {
  const active = tasks.filter((task) => task.status !== "canceled");
  const parents = new Set(active.map((task) => task.parentId));
  const leaves = active.filter((task) => !parents.has(task.id));
  return leaves.length ? Math.round(leaves.filter((task) => task.status === "done").length / leaves.length * 100) : 0;
}
export function resourceKey(ref: Resource) {
  return ref.kind === "content"
    ? [ref.kind, ref.category, ref.id].join(":")
    : [ref.kind, ref.projectId, ref.kind === "record" ? ref.databaseId : "", ref.recordId].join(":");
}
export function resourceUrl(ref: Resource) {
  if (ref.kind === "record") return `/projects/${ref.projectId}/workspace?view=databases&database=${ref.databaseId}&record=${ref.recordId}`;
  if (ref.kind === "task") return `/projects/${ref.projectId}/workspace?view=tasks&task=${ref.recordId}`;
  if (ref.kind === "page") return `/projects/${ref.projectId}/workspace?view=pages&page=${ref.recordId}`;
  if (ref.kind === "report") return `/projects/${ref.projectId}/workspace?view=reports&report=${ref.recordId}`;
  const directory = { project: "projects", gallery: "gallery", news: "news" }[ref.category as "project" | "gallery" | "news"];
  return directory ? `/${directory}/${ref.id}` : `/lore/${ref.category}/${ref.id}`;
}
