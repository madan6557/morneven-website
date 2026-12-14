import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { ArrowLeft, ArrowUpRight, Check, ChevronLeft, ChevronRight, Inbox, Loader2, RefreshCw, Search, X } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { authorshipApiPath, type AuthorshipTarget, type AuthorshipType } from "@/components/ContentAuthorship";
import { ApiError, apiRequest, buildQuery } from "@/services/restClient";
import { subscribeRealtimeEvents } from "@/services/realtime";
import { cn } from "@/lib/utils";

const queuePath = "/content-authorship/queue";
const contentTypes = {
  project: { label: "Proyek", path: "/projects" },
  gallery: { label: "Galeri", path: "/gallery" },
  news: { label: "Berita", path: "/news" },
  character: { label: "Lore · Karakter", path: "/lore/characters" },
  place: { label: "Lore · Tempat", path: "/lore/places" },
  technology: { label: "Lore · Teknologi", path: "/lore/tech" },
  creature: { label: "Lore · Makhluk", path: "/lore/creatures" },
  event: { label: "Lore · Peristiwa", path: "/lore/events" },
  other: { label: "Lore · Lainnya", path: "/lore/other" },
} satisfies Record<AuthorshipType, { label: string; path: string }>;

type QueueItem = AuthorshipTarget & { title: string; opUsername: string; submittedAt: string };
type QueuePage = { items: QueueItem[]; nextCursor: string | null };
type Review = QueueItem & { evidence: string; revision: string; submissionVersion: string };
type Filters = { q: string; entityType: string; cursors: string[] };
type QueueEvent = Partial<AuthorshipTarget> & { notification?: { link?: string } };

const dateFormat = new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeStyle: "short" });
const enter = "motion-safe:animate-in motion-safe:fade-in-0 motion-safe:slide-in-from-bottom-1 motion-safe:duration-200";
const interaction = "motion-safe:transition-colors motion-safe:duration-150";
const targetId = ({ entityType, entityId }: AuthorshipTarget) => entityType + "~" + entityId;
const readTarget = (value: string | null): AuthorshipTarget | null => {
  if (!value) return null;
  const [entityType, entityId, extra] = value.split("~");
  if (extra !== undefined || !Object.prototype.hasOwnProperty.call(contentTypes, entityType)
    || !/^[\w.-]{1,180}$/.test(entityId ?? "")) return null;
  return { entityType: entityType as AuthorshipType, entityId };
};

function retryRead(attempt: number, error: Error) {
  return !(error instanceof ApiError && error.status < 500) && attempt < 1;
}

export default function AuthorshipReviewQueue({ viewerKey }: { viewerKey: string }) {
  const [params, setParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const selectedId = params.get("review");
  const selected = readTarget(selectedId);
  const [search, setSearch] = useState("");
  const [filters, setFilters] = useState<Filters>({ q: "", entityType: "", cursors: [] });
  const [notice, setNotice] = useState<{ text: string; conflict?: boolean }>();
  const queueHeading = useRef<HTMLHeadingElement>(null);
  const detailHeading = useRef<HTMLHeadingElement>(null);
  const previousSelection = useRef<string | null>(null);
  const client = useQueryClient();
  const { q, entityType, cursors } = filters;
  const cursor = cursors[cursors.length - 1];
  const waitingForSearch = search.trim() !== q;

  useEffect(() => {
    const value = search.trim();
    const timer = window.setTimeout(() => setFilters(current =>
      current.q === value ? current : { ...current, q: value, cursors: [] }
    ), 250);
    return () => window.clearTimeout(timer);
  }, [search]);

  const queue = useQuery({
    queryKey: ["authorship-queue", viewerKey, "list", q, entityType, cursor],
    queryFn: ({ signal }) => apiRequest<QueuePage>(queuePath + buildQuery({ q, entityType, cursor }), { signal }),
    staleTime: 15_000,
    retry: retryRead,
  });
  const detail = useQuery({
    queryKey: ["authorship-queue", viewerKey, "detail", selectedId],
    queryFn: ({ signal }) => apiRequest<Review>(queuePath + "/" + selected!.entityType + "/" + encodeURIComponent(selected!.entityId), { signal }),
    enabled: Boolean(selected),
    gcTime: 0,
    retry: retryRead,
  });

  useEffect(() => subscribeRealtimeEvents<QueueEvent>(
    ["authorship.queue.updated", "notification.created", "socket.ready"],
    (payload, { event }) => {
      if (event === "notification.created" && !payload?.notification?.link?.startsWith("/management?tab=authorship&")) return;
      void client.invalidateQueries({ queryKey: ["authorship-queue", viewerKey, "list"] });
      if (!selectedId || client.isMutating({ mutationKey: ["authorship-decision", viewerKey, selectedId] })) return;
      const affected = event === "authorship.queue.updated" && payload?.entityType && payload.entityId
        ? targetId({ entityType: payload.entityType, entityId: payload.entityId })
        : event === "notification.created" && payload?.notification?.link
          ? new URLSearchParams(payload.notification.link.split("?")[1]).get("review")
          : selectedId;
      if (affected === selectedId) void client.invalidateQueries({
        queryKey: ["authorship-queue", viewerKey, "detail", selectedId],
      });
    },
  ), [client, selectedId, viewerKey]);

  useEffect(() => {
    const heading = selectedId ? detailHeading.current : previousSelection.current ? queueHeading.current : null;
    previousSelection.current = selectedId;
    heading?.focus({ preventScroll: true });
    heading?.scrollIntoView({ block: "nearest" });
  }, [location.key, selectedId]);

  function select(id: string) {
    if (id === selectedId) return;
    setNotice(undefined);
    const next = new URLSearchParams(params);
    next.set("review", id);
    setParams(next, {
      replace: Boolean(selectedId),
      state: { fromAuthorshipQueue: !selectedId || location.state?.fromAuthorshipQueue === true },
    });
  }

  function backToQueue() {
    if (location.state?.fromAuthorshipQueue === true) {
      navigate(-1);
      return;
    }
    const next = new URLSearchParams(params);
    next.delete("review");
    setParams(next, { replace: true });
  }

  function decisionSaved(approved: boolean) {
    setNotice({ text: approved ? "Karya OP disetujui. Interaksi kini aktif." : "Pengajuan ditolak. Catatan tersedia untuk OP." });
    backToQueue();
  }

  function reviewConflict() {
    setNotice({ text: "Pengajuan berubah saat diperiksa. Lihat bukti dan status terbaru.", conflict: true });
    void client.invalidateQueries({ queryKey: ["authorship-queue", viewerKey] });
  }

  function movePage(next?: string) {
    setFilters(current => ({ ...current, cursors: next ? [...current.cursors, next] : current.cursors.slice(0, -1) }));
    queueHeading.current?.focus();
    queueHeading.current?.scrollIntoView({ block: "nearest" });
  }

  const items = queue.data?.items ?? [];
  const evidence = detail.isError ? undefined : detail.data;
  const unavailable = !selected || (detail.error instanceof ApiError && [403, 404].includes(detail.error.status));
  const isFiltering = Boolean(q || entityType);
  const hasMore = Boolean(queue.data?.nextCursor);
  const footerSummary = items.length
    ? items.length + (cursor || hasMore ? " pengajuan di halaman ini" : " pengajuan") + " · Terlama dulu"
    : undefined;

  return (
    <div className={cn("mx-auto min-w-0 px-4 py-4 sm:px-6 sm:py-7 xl:px-8", selectedId ? "max-w-7xl" : "max-w-5xl")}>
      <nav aria-label="Navigasi verifikasi" className={cn("mb-4", selectedId && "hidden xl:block")}>
        <Link to="/management" className={buttonVariants({ variant: "ghost", size: "sm",
          className: cn("-ml-2 min-h-11 text-muted-foreground", interaction) })}>
          <ArrowLeft aria-hidden="true" /> Management
        </Link>
      </nav>
      <h1 className="sr-only">Verifikasi OP</h1>
      <section aria-label="Antrean verifikasi karya OP" className="min-w-0 space-y-4">
        <div role="status" aria-live="polite" className={notice ? "" : "sr-only"}>
          {notice && <p className={cn(enter, "rounded-lg border px-4 py-3 text-sm", notice.conflict ? "bg-muted/50" : "border-primary/25 bg-primary/5")}>
            {notice.text}
          </p>}
        </div>
        <div className={cn("grid min-w-0 items-start gap-6", selectedId && "xl:grid-cols-[minmax(19rem,0.95fr)_minmax(0,1.65fr)] xl:gap-7")}>
          <section aria-labelledby="authorship-queue-title" className={cn("min-w-0 rounded-xl border bg-card", selectedId && "hidden xl:block")}>
            <div className="space-y-5 px-4 pb-4 pt-5 sm:px-6 sm:pt-6">
              <div className="flex items-start justify-between gap-3">
                <h2 ref={queueHeading} id="authorship-queue-title" tabIndex={-1}
                  className="scroll-mt-20 font-display text-xl font-semibold leading-tight focus:outline-none">Antrean verifikasi OP</h2>
                <Button size="icon" variant="ghost" className={cn("-mr-1 -mt-2 size-11 shrink-0 text-muted-foreground", interaction)}
                  aria-label="Muat ulang antrean" title="Muat ulang antrean"
                  disabled={queue.isFetching || waitingForSearch} onClick={() => void queue.refetch()}>
                  <RefreshCw aria-hidden="true" className={cn(queue.isFetching && "motion-safe:animate-spin")} />
                </Button>
              </div>
              <div className={cn("grid gap-2.5", !selectedId && "sm:grid-cols-[minmax(0,1fr)_minmax(10rem,14rem)]")}>
                <div className="relative">
                  <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                  <Input aria-label="Cari judul atau username OP" placeholder="Cari judul atau username OP"
                    className={cn("h-11 pl-9", interaction)} type="search" maxLength={120} value={search}
                    onChange={event => setSearch(event.target.value)} />
                </div>
                <select aria-label="Jenis konten" value={entityType}
                  onChange={event => setFilters({ q: search.trim(), entityType: event.target.value, cursors: [] })}
                  className={cn("h-11 min-w-0 rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring", interaction)}>
                  <option value="">Semua jenis konten</option>
                  {Object.entries(contentTypes).map(([type, value]) => <option key={type} value={type}>{value.label}</option>)}
                </select>
              </div>
              <div role="status" className="min-h-4 text-xs text-muted-foreground">
                {waitingForSearch || (queue.isPending && isFiltering) ? "Mencari pengajuan…" : footerSummary}
              </div>
            </div>

            <div aria-busy={queue.isPending || waitingForSearch} className="border-t">
              {queue.isPending && <p role="status" className="flex items-center gap-2 px-6 py-7 text-sm text-muted-foreground">
                <Loader2 aria-hidden="true" className="size-4 motion-safe:animate-spin" /> Memuat antrean…
              </p>}
              {queue.isError && <div className={cn(enter, "space-y-3 px-6 py-7")}>
                <p role="alert" className="text-sm">{queue.error instanceof ApiError && queue.error.status === 403
                  ? "Akses antrean memerlukan moderator PL6 atau PL7." : "Antrean gagal dimuat."}</p>
                <Button size="sm" variant="outline" className="min-h-11" onClick={() => void queue.refetch()}>Coba lagi</Button>
              </div>}
              {queue.isSuccess && !waitingForSearch && !items.length && (
                <div className={cn(enter, "space-y-3 px-6 py-10 text-center text-muted-foreground")}>
                  <Inbox aria-hidden="true" className="mx-auto size-6" />
                  <p role="status" className="text-sm">{hasMore ? "Lanjutkan ke halaman berikutnya untuk melihat pengajuan lain."
                    : cursor ? "Tidak ada pengajuan di halaman ini."
                    : isFiltering ? "Tidak ada pengajuan yang cocok." : "Belum ada pengajuan menunggu verifikasi."}</p>
                  {isFiltering && !hasMore && <Button type="button" size="sm" variant="ghost" className="min-h-11"
                    onClick={() => { setSearch(""); setFilters({ q: "", entityType: "", cursors: [] }); }}>
                    Hapus filter
                  </Button>}
                </div>
              )}
              {items.length > 0 && <ul className="divide-y divide-border">
                {items.map(item => {
                  const id = targetId(item);
                  const active = id === selectedId;
                  return <li key={id}>
                    <button type="button" aria-current={active || undefined} onClick={() => select(id)}
                      className={cn("group flex w-full min-w-0 items-center gap-4 px-4 py-4 text-left hover:bg-muted/65 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring sm:px-6",
                        interaction, active && "bg-primary/5 shadow-[inset_3px_0_0_hsl(var(--primary))]")}>
                      <span className={cn("min-w-0 flex-1", !selectedId && "sm:flex sm:items-center sm:justify-between sm:gap-4")}>
                        <span className="block min-w-0 space-y-1">
                          <span className="block text-xs text-muted-foreground">{contentTypes[item.entityType].label}</span>
                          <span className="line-clamp-2 break-words text-sm font-semibold [overflow-wrap:anywhere]">{item.title}</span>
                        </span>
                        <span className={cn("mt-1.5 flex min-w-0 flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground",
                          !selectedId && "sm:mt-0 sm:flex-col sm:items-end")}>
                          <span className="break-words [overflow-wrap:anywhere]">@{item.opUsername}</span>
                          <time className="whitespace-nowrap" dateTime={item.submittedAt}>{dateFormat.format(new Date(item.submittedAt))}</time>
                        </span>
                      </span>
                      <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-muted-foreground motion-safe:transition-transform motion-safe:group-hover:translate-x-0.5" />
                    </button>
                  </li>;
                })}
              </ul>}
            </div>
            {(cursor || hasMore) && <nav aria-label="Halaman antrean" className="flex items-center justify-between gap-1 border-t px-3 py-2 sm:px-5">
              <Button size="sm" variant="ghost" className="min-h-11" disabled={!cursor || queue.isFetching || waitingForSearch}
                onClick={() => movePage()}>
                <ChevronLeft aria-hidden="true" /> Sebelumnya
              </Button>
              <Button size="sm" variant="ghost" className="min-h-11" disabled={!hasMore || queue.isFetching || waitingForSearch}
                onClick={() => movePage(queue.data?.nextCursor ?? undefined)}>
                Berikutnya <ChevronRight aria-hidden="true" />
              </Button>
            </nav>}
          </section>

          {selectedId && (
            <section aria-labelledby="authorship-detail-title" className={cn(enter, "min-w-0 rounded-xl border bg-card")}>
              <div className="px-4 pb-4 pt-3 sm:px-7 sm:pb-6 sm:pt-4">
                <Button size="sm" variant="ghost" className={cn("-ml-2 mb-2 min-h-11 text-muted-foreground", interaction)} onClick={backToQueue}>
                  <ArrowLeft aria-hidden="true" /> Kembali ke antrean
                </Button>
                <h2 ref={detailHeading} tabIndex={-1} id="authorship-detail-title"
                  className="scroll-mt-20 break-words font-display text-xl font-semibold leading-snug focus:outline-none sm:text-2xl">
                  {evidence?.title || "Detail pengajuan"}
                </h2>
                {unavailable && <p role="status" className="mt-3 max-w-prose text-sm leading-relaxed text-muted-foreground">
                  {detail.error?.message || "Tautan pengajuan tidak valid."}
                </p>}
                {!unavailable && detail.isError && <div className="mt-3 space-y-2">
                  <p role="alert" className="text-sm">Bukti gagal dimuat.</p>
                  <Button size="sm" variant="outline" className="min-h-11" onClick={() => void detail.refetch()}>Coba lagi</Button>
                </div>}
                {!unavailable && detail.isPending && <p role="status" className="mt-3 flex items-center gap-2 text-sm text-muted-foreground">
                  <Loader2 aria-hidden="true" className="size-4 motion-safe:animate-spin" /> Memuat bukti pengajuan…
                </p>}
              </div>
              {evidence && <ReviewForm key={evidence.submissionVersion} item={evidence} viewerKey={viewerKey}
                onSaved={decisionSaved} onConflict={reviewConflict} />}
            </section>
          )}
        </div>
      </section>
    </div>
  );
}

function ReviewForm({ item, viewerKey, onSaved, onConflict }: {
  item: Review;
  viewerKey: string;
  onSaved: (approved: boolean) => void;
  onConflict: () => void;
}) {
  const [note, setNote] = useState("");
  const noteRef = useRef<HTMLTextAreaElement>(null);
  const remaining = Math.max(10 - note.trim().length, 0);
  const type = contentTypes[item.entityType];
  const id = targetId(item);
  const client = useQueryClient();
  const decision = useMutation({
    mutationKey: ["authorship-decision", viewerKey, id],
    mutationFn: (approved: boolean) => apiRequest(authorshipApiPath(item) + "/review", {
      method: "POST", body: { approved, revision: item.revision, submissionVersion: item.submissionVersion, note: note.trim() },
    }),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ["content-authorship", item.entityType, item.entityId] });
      void client.invalidateQueries({ queryKey: ["authorship-queue", viewerKey, "list"] });
      void client.invalidateQueries({ queryKey: ["authorship-queue", viewerKey, "detail", id], refetchType: "none" });
    },
  });

  function decide(approved: boolean) {
    if (remaining || decision.isPending) return;
    decision.mutate(approved, {
      onSuccess: () => onSaved(approved),
      onError: error => { if (error instanceof ApiError && error.status === 409) onConflict(); },
    });
  }

  return (
    <div className={cn(enter, "space-y-6 px-4 pb-5 sm:space-y-7 sm:px-7 sm:pb-7")}>
      <header className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
        <div className="min-w-0 space-y-1 text-sm text-muted-foreground">
          <p className="break-words [overflow-wrap:anywhere]"><span className="font-medium text-foreground">@{item.opUsername}</span> · {type.label}</p>
          <p>Menunggu verifikasi sejak <time dateTime={item.submittedAt}>{dateFormat.format(new Date(item.submittedAt))}</time></p>
        </div>
        <Link to={type.path + "/" + encodeURIComponent(item.entityId)} target="_blank" rel="noopener noreferrer"
          className={buttonVariants({ variant: "outline", size: "sm", className: cn("group min-h-11", interaction) })}>
          Buka konten <ArrowUpRight aria-hidden="true" className="motion-safe:transition-transform motion-safe:group-hover:-translate-y-0.5 motion-safe:group-hover:translate-x-0.5" />
        </Link>
      </header>
      <section aria-labelledby="authorship-evidence-title" className="space-y-3 rounded-lg border bg-muted/30 p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-1">
          <h3 id="authorship-evidence-title" className="text-sm font-semibold">Bukti dari OP</h3>
          {item.evidence.length > 650 && <Button type="button" size="sm" variant="ghost" className="min-h-11"
            onClick={() => noteRef.current?.focus()}>Ke keputusan</Button>}
        </div>
        <p className="max-w-prose whitespace-pre-wrap text-sm leading-7 [overflow-wrap:anywhere]">
          {item.evidence.split(/(https?:\/\/[^\s<>"']+)/gi).map((part, index) => index % 2 === 0 ? part :
            <a key={index} href={part} target="_blank" rel="noopener noreferrer"
              className={cn("rounded-sm underline decoration-primary/65 underline-offset-4 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring", interaction)}>
              {part}
            </a>)}
        </p>
      </section>
      <div className="space-y-2.5">
        <label htmlFor="authorship-review-note" className="block text-sm font-semibold">Catatan keputusan</label>
        <Textarea ref={noteRef} id="authorship-review-note" aria-describedby="authorship-review-note-hint" required
          minLength={10} maxLength={3000} value={note} rows={3} disabled={decision.isPending}
          className={cn("scroll-mt-20", interaction)} placeholder="Bukti yang diperiksa atau alasan penolakan"
          onChange={event => setNote(event.target.value)} />
        <div id="authorship-review-note-hint" className="flex flex-wrap justify-between gap-1 text-xs text-muted-foreground">
          <span>OP dapat membaca catatan ini.</span>
          {remaining > 0 && <span>{note.trim() ? remaining + " karakter lagi" : "Minimal 10 karakter"}</span>}
        </div>
      </div>
      {decision.error && <p role="alert" className={cn(enter, "text-sm text-destructive")}>{decision.error.message}</p>}
      <div className="flex flex-wrap items-center justify-end gap-2 border-t pt-4">
        {decision.isPending && <p role="status" className="mr-auto text-sm text-muted-foreground">Menyimpan keputusan…</p>}
        <Button type="button" variant="outline" className={cn("min-h-11", interaction)} disabled={decision.isPending || remaining > 0}
          isLoading={decision.isPending && decision.variables === false} onClick={() => decide(false)}>
          Tolak {!decision.isPending && <X aria-hidden="true" />}
        </Button>
        <Button type="button" className={cn("min-h-11", interaction)} disabled={decision.isPending || remaining > 0}
          isLoading={decision.isPending && decision.variables === true} onClick={() => decide(true)}>
          Setujui {!decision.isPending && <Check aria-hidden="true" />}
        </Button>
      </div>
    </div>
  );
}
