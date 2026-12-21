import { apiRequest } from "@/services/restClient";
import type { Catalog, Comment, ContentKind, Data, HistoryEntry, Kind, Layout, LayoutDraft, Members, ProjectDriveFolder, Publication, Report, WorkspaceResponse } from "./types";

const projectPath = (id: string) => `/workspaces/projects/${encodeURIComponent(id)}`;
const layoutPath = (kind: ContentKind, id: string) => `/workspaces/layouts/${kind}/${encodeURIComponent(id)}`;
export const publishedLayout = (kind: ContentKind, id: string) => apiRequest<Layout | null>(layoutPath(kind, id));
export const readLayout = (kind: ContentKind, id: string) => apiRequest<LayoutDraft>(layoutPath(kind, id) + "/draft");
export const writeLayout = (kind: ContentKind, id: string, revision: number, draft: Layout, action: "save" | "publish" | "unpublish") =>
  apiRequest<LayoutDraft>(layoutPath(kind, id) + "/draft", { method: "PUT", body: { revision, draft, action } });
export const readWorkspace = (id: string) => apiRequest<WorkspaceResponse>(projectPath(id));
export const activateWorkspace = (id: string) => apiRequest(projectPath(id), { method: "POST" });
export const saveWorkspace = (id: string, revision: number, data: Data) =>
  apiRequest<{ revision: number; data: Data }>(projectPath(id), { method: "PUT", body: { revision, data } });
export const readCatalog = (id: string) => apiRequest<Catalog>(projectPath(id) + "/catalog");
export const readPublications = (id: string) => apiRequest<Publication[]>(projectPath(id) + "/published");
export const writePublication = (id: string, revision: number, kind: Kind, sourceId: string, publish: boolean) =>
  apiRequest(projectPath(id) + "/publications", { method: "POST", body: { revision, kind, id: sourceId, publish } });
export const writeMembers = (id: string, revision: number, members: Members) =>
  apiRequest(projectPath(id) + "/members", { method: "PUT", body: { revision, ...members } });
export const createReport = (id: string, revision: number, input: Pick<Report, "from" | "to" | "title" | "note">) =>
  apiRequest<{ revision: number; report: Report }>(projectPath(id) + "/reports", { method: "POST", body: { revision, ...input } });
export const readHistory = (id: string) => apiRequest<HistoryEntry[]>(projectPath(id) + "/history");
export const readRevision = (id: string, revision: number) => apiRequest<Data>(projectPath(id) + "/history/" + revision);
export const readComments = (id: string) => apiRequest<Comment[]>(projectPath(id) + "/comments");
export const addComment = (id: string, body: string) => apiRequest<Comment>(projectPath(id) + "/comments", { method: "POST", body: { body } });
export const previewPublication = (id: string, kind: Kind, sourceId: string) =>
  apiRequest<Publication>(projectPath(id) + "/preview/" + kind + "/" + sourceId);
export const provisionProjectDriveFolder = (id: string) =>
  apiRequest<{ driveFolder: ProjectDriveFolder; created: boolean }>(projectPath(id) + "/drive-folder", { method: "POST" });
