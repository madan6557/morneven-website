import { useEffect, useId, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/contexts/AuthContext";
import { isDesktopApp } from "@/services/desktop/runtime";
import { ApiError, apiRequest } from "@/services/restClient";

export type AuthorshipType = "project" | "gallery" | "character" | "place" | "technology" | "creature" | "event" | "other" | "news";
export type AuthorshipTarget = { entityType: AuthorshipType; entityId: string };
type ReviewStatus = "unverified" | "ai-placeholder" | "pending-review" | "verified" | "rejected";
type Authorship = { status: ReviewStatus; interactionsEnabled: boolean; revision: string; submissionVersion?: string; hasRecordedOp: boolean;
  canSubmit: boolean; canReview: boolean; canAttribute: boolean; evidence?: string; reviewNote?: string };

const labels: Record<ReviewStatus, string> = {
  "unverified": "Belum terverifikasi", "ai-placeholder": "Placeholder AI", "pending-review": "Menunggu verifikasi",
  "verified": "Karya OP terverifikasi", "rejected": "Verifikasi ditolak"
};

export const authorshipApiPath = ({ entityType, entityId }: AuthorshipTarget) => `/content-authorship/${entityType}/${encodeURIComponent(entityId)}`;

export function useContentAuthorship(target?: AuthorshipTarget) {
  const { userId } = useAuth();
  return useQuery({
    queryKey: ["content-authorship", target?.entityType, target?.entityId, userId],
    queryFn: ({ signal }) => apiRequest<Authorship>(authorshipApiPath(target!), { signal }),
    enabled: Boolean(target?.entityId) && !isDesktopApp, staleTime: 5_000
  });
}

export function ContentAuthorshipBadge({ target }: { target: AuthorshipTarget }) {
  const { data } = useContentAuthorship(target);
  if (!data) return null;
  return <Badge key={data.status} className="motion-safe:animate-in motion-safe:fade-in-0 motion-safe:duration-150"
    variant={data.status === "ai-placeholder" ? "secondary" : "outline"}>{labels[data.status]}</Badge>;
}

export function ContentAuthorshipPanel({ target, showVerified = false }: { target: AuthorshipTarget; showVerified?: boolean }) {
  const { data, isError, refetch } = useContentAuthorship(target);
  const [action, setAction] = useState<"submit" | "review" | "attribute" | null>(null);
  const [note, setNote] = useState("");
  const [username, setUsername] = useState("");
  const [feedback, setFeedback] = useState("");
  const [busy, setBusy] = useState(false);
  const [openedSubmission, setOpenedSubmission] = useState<string>();
  const formId = useId();
  const noteRef = useRef<HTMLTextAreaElement>(null);
  const attributionRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (action === "attribute") attributionRef.current?.focus();
    else if (action === "submit") noteRef.current?.focus();
  }, [action]);
  if (isDesktopApp) return <p className="text-sm text-muted-foreground">Interaksi memerlukan verifikasi karya OP di Morneven.</p>;
  if (isError) return <div className="flex items-center gap-2 text-sm"><p role="status">Status verifikasi gagal dimuat.</p>
    <Button size="sm" variant="ghost" onClick={() => void refetch()}>Coba lagi</Button></div>;
  if (!data) return <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
    <Loader2 aria-hidden="true" className="size-4 motion-safe:animate-spin" /> Memeriksa verifikasi karya OP…
  </p>;
  if (data.interactionsEnabled && !showVerified) return null;

  async function apply(endpoint: string, body?: unknown) {
    setBusy(true);
    setFeedback("");
    try {
      await apiRequest(`${authorshipApiPath(target)}/${endpoint}`, { method: "POST", body });
      setAction(null);
      setNote("");
      setUsername("");
      await refetch();
    } catch (error) {
      setFeedback(error instanceof Error ? error.message : "Verifikasi gagal diproses.");
      if (endpoint === "review" && error instanceof ApiError && error.status === 409) {
        setAction(null);
        setNote("");
      }
      void refetch();
    } finally {
      setBusy(false);
    }
  }

  const { revision, submissionVersion } = data;
  const staleProof = action === "review" && openedSubmission !== submissionVersion;
  const open = (next: typeof action) => {
    setAction(next);
    setOpenedSubmission(next === "review" ? submissionVersion : undefined);
    setNote("");
    setFeedback("");
  };
  const actionClass = "min-h-11 motion-safe:transition-colors";
  return <section aria-label="Verifikasi karya OP" className="space-y-3 rounded-lg border bg-card/60 p-4 sm:p-5">
    <Badge variant={data.status === "ai-placeholder" ? "secondary" : "outline"}>{labels[data.status]}</Badge>
    {!data.interactionsEnabled && <p className="text-sm text-muted-foreground">
      {data.status === "ai-placeholder" ? "Ganti placeholder dengan karya asli OP sebelum mengajukan verifikasi." : "Komentar dan reaksi terbuka setelah karya asli OP terverifikasi."}
    </p>}
    {!data.hasRecordedOp && <p className="text-sm text-muted-foreground">OP belum tercatat untuk konten ini.</p>}
    {data.reviewNote && <p className="whitespace-pre-wrap text-sm leading-relaxed [overflow-wrap:anywhere]">{data.reviewNote}</p>}
    {(data.canSubmit || data.canAttribute || (data.canReview && data.status === "pending-review")) && <div className="flex flex-wrap gap-2">
      {data.canSubmit && (data.status === "unverified" || data.status === "rejected") && <Button size="sm" variant="outline" className={actionClass}
        aria-expanded={action === "submit"} aria-controls={action === "submit" ? formId : undefined} disabled={busy} onClick={() => open("submit")}>Ajukan verifikasi</Button>}
      {data.canSubmit && data.status !== "ai-placeholder" && <Button size="sm" variant="ghost" className={actionClass} disabled={busy} onClick={() => void apply("placeholder")}>Tandai placeholder AI</Button>}
      {data.canReview && data.status === "pending-review" && <Button size="sm" variant="outline" className={actionClass}
        aria-expanded={action === "review"} aria-controls={action === "review" ? formId : undefined} disabled={busy} onClick={() => open("review")}>Periksa bukti OP</Button>}
      {data.canAttribute && <Button size="sm" variant="outline" className={actionClass}
        aria-expanded={action === "attribute"} aria-controls={action === "attribute" ? formId : undefined} disabled={busy} onClick={() => open("attribute")}>Catat OP</Button>}
    </div>}
    {action && <form id={formId} className="space-y-3 border-t pt-4 motion-safe:animate-in motion-safe:fade-in-0 motion-safe:slide-in-from-bottom-1 motion-safe:duration-200" onSubmit={event => {
      event.preventDefault();
      if (busy) return;
      if (action === "submit") void apply("submit", { revision, evidence: note });
      if (action === "attribute") void apply("attribute", { username, note });
    }}>
      {action === "attribute" && <label className="block text-sm">Username OP
        <Input ref={attributionRef} className="mt-1 h-11" required value={username} onChange={event => setUsername(event.target.value)} />
      </label>}
      {action === "review" && <p className="whitespace-pre-wrap rounded-md bg-muted/50 p-3 text-sm leading-relaxed [overflow-wrap:anywhere]">{data.evidence}</p>}
      {staleProof && <p role="status" className="text-sm text-muted-foreground">Pengajuan berubah. Buka ulang pemeriksaan bukti sebelum memberi keputusan.</p>}
      <label className="block space-y-1 text-sm">{action === "submit" ? "Bukti karya asli OP" : "Catatan pemeriksaan bukti"}
        <Textarea ref={noteRef} required minLength={10} maxLength={3000} value={note} onChange={event => setNote(event.target.value)}
          placeholder={action === "submit" ? "Contoh: tautan riwayat revisi, file sumber, atau dokumentasi proses pembuatan." : undefined} />
      </label>
      <div className="flex flex-wrap gap-2">
        {action === "review" ? <>
          <Button type="button" size="sm" className={actionClass} disabled={busy || staleProof || !submissionVersion || note.trim().length < 10} onClick={() => void apply("review", { revision, submissionVersion, approved: true, note })}>Verifikasi karya OP</Button>
          <Button type="button" size="sm" variant="outline" className={actionClass} disabled={busy || staleProof || !submissionVersion || note.trim().length < 10} onClick={() => void apply("review", { revision, submissionVersion, approved: false, note })}>Tolak</Button>
        </> : <Button disabled={busy} size="sm" type="submit" className={actionClass}>{action === "attribute" ? "Simpan OP" : "Kirim bukti"}</Button>}
        <Button type="button" size="sm" variant="ghost" className={actionClass} disabled={busy} onClick={() => open(null)}>Batal</Button>
      </div>
    </form>}
    {busy && <p role="status" className="text-sm text-muted-foreground">Menyimpan…</p>}
    {feedback && <p role="alert" className="text-sm text-destructive motion-safe:animate-in motion-safe:fade-in-0">{feedback}</p>}
  </section>;
}
