import { ArchiveLayout } from "@/features/workspace/ArchiveLayout";
import { useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import {
  getEvent,
  addEventDiscussionComment,
  addEventDiscussionReply,
  editEventDiscussionComment,
  deleteEventDiscussionComment,
  editEventDiscussionReply,
  deleteEventDiscussionReply,
} from "@/services/api";
import type { LoreEvent, DiscussionComment, DiscussionMention } from "@/types";
import { ArrowLeft, Calendar, Globe2, Activity, Tag, ArrowUpRight, FileText, Info, NotebookPen } from "lucide-react";
import DiscussionSection from "@/components/DiscussionSection";
import { SkillList } from "@/components/SkillCard";
import RedactedBlock from "@/components/RedactedBlock";
import LoreMetaPanel from "@/components/LoreMetaPanel";
import LoreNotes, { hasLoreNotes } from "@/components/LoreNotes";
import { AuthenticatedImage } from "@/components/AuthenticatedImage";
import { useResolvedImageUrl } from "@/hooks/useResolvedImageUrl";
import DocumentationViewer from "@/components/DocumentationViewer";
import { LoreEngagementBar } from "@/components/LoreEngagementBar";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { DetailAdaptiveSection } from "@/components/DetailAdaptiveSection";
import { RegionLinkBadges } from "@/components/RegionMiniAtlas";

export default function EventDetail() {
  const { id } = useParams<{ id: string }>();
  const [item, setItem] = useState<LoreEvent | null>(null);
  const [loading, setLoading] = useState(true);
  const [discussion, setDiscussion] = useState<DiscussionComment[]>([]);

  useEffect(() => {
    let active = true;
    setLoading(true);

    if (!id) {
      setItem(null);
      setDiscussion([]);
      setLoading(false);
      return () => {
        active = false;
      };
    }

    getEvent(id)
      .then((e) => {
        if (!active) return;
        setItem(e ?? null);
        setDiscussion(e?.discussions ?? []);
        setLoading(false);
      })
      .catch(() => {
        if (!active) return;
        setItem(null);
        setDiscussion([]);
        setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [id]);

  const resolvedHeaderImage = useResolvedImageUrl(item?.headerImage || item?.thumbnail || "");

  if (loading) return <div className="p-8 text-muted-foreground font-body">Loading...</div>;

  if (!item) {
    return (
      <div className="p-8 space-y-3">
        <Link to="/lore/events" className="inline-flex items-center gap-1 text-xs font-heading text-muted-foreground hover:text-foreground transition-colors">
          <ArrowLeft className="h-3 w-3" /> BACK TO EVENTS
        </Link>
        <p className="text-sm text-muted-foreground font-body">Event not found.</p>
      </div>
    );
  }

  const headerImage = item.headerImage || item.thumbnail;

  const handleAddComment = async (author: string, text: string, mentions: DiscussionMention[] = []) => {
    const updated = await addEventDiscussionComment(item.id, author, text, mentions);
    if (!updated) return;
    setItem(updated);
    setDiscussion(updated.discussions ?? []);
  };
  const handleAddReply = async (commentId: string, author: string, text: string, mentions: DiscussionMention[] = []) => {
    const updated = await addEventDiscussionReply(item.id, commentId, author, text, mentions);
    if (!updated) return;
    setItem(updated);
    setDiscussion(updated.discussions ?? []);
  };
  const handleEditComment = async (commentId: string, text: string, mentions: DiscussionMention[] = []) => {
    const updated = await editEventDiscussionComment(item.id, commentId, text, mentions);
    if (!updated) return;
    setItem(updated);
    setDiscussion(updated.discussions ?? []);
  };
  const handleDeleteComment = async (commentId: string) => {
    const updated = await deleteEventDiscussionComment(item.id, commentId);
    if (!updated) return;
    setItem(updated);
    setDiscussion(updated.discussions ?? []);
  };
  const handleEditReply = async (commentId: string, replyId: string, text: string, mentions: DiscussionMention[] = []) => {
    const updated = await editEventDiscussionReply(item.id, commentId, replyId, text, mentions);
    if (!updated) return;
    setItem(updated);
    setDiscussion(updated.discussions ?? []);
  };
  const handleDeleteReply = async (commentId: string, replyId: string) => {
    const updated = await deleteEventDiscussionReply(item.id, commentId, replyId);
    if (!updated) return;
    setItem(updated);
    setDiscussion(updated.discussions ?? []);
  };

  return (
    <div className="space-y-0">
      <div
        className="relative min-h-48 md:min-h-64 overflow-hidden flex items-end"
        style={resolvedHeaderImage ? { backgroundImage: `url(${resolvedHeaderImage})`, backgroundSize: "cover", backgroundPosition: "center" } : { backgroundColor: "var(--color-muted)" }}
      >
        <div className="absolute inset-0 bg-gradient-to-t from-background via-background/60 to-transparent z-10" />
        <div className="relative z-20 min-w-0 [overflow-wrap:anywhere] p-4 sm:p-6 md:p-8 w-full">
          <Link to="/lore/events" className="inline-flex items-center gap-1 text-xs font-heading text-muted-foreground hover:text-foreground transition-colors mb-3">
            <ArrowLeft className="h-3 w-3" /> BACK TO EVENTS
          </Link>
          <h1 className="font-display text-2xl md:text-3xl tracking-[0.1em] text-primary">{item.title.toUpperCase()}</h1>
          <p className="text-xs font-display tracking-wider text-accent-orange uppercase mt-1">{item.category}</p>
          <div className="mt-3">
            <LoreEngagementBar
              category="events"
              id={item.id}
              views={item.views}
              stars={item.stars}
              viewerStarred={item.viewerStarred}
              onChange={(metrics) => setItem((current) => current ? { ...current, ...metrics } : current)}
            />
          </div>
        </div>
      </div>

      <div className="mx-auto w-full max-w-7xl p-4 sm:p-6 md:p-8 space-y-8">
        <div className="mecha-line" />

        <RegionLinkBadges
          regionId={item.regionId}
          regionIds={item.regionIds}
          compactId={item.compactId}
        />

        {/* Metadata strip */}
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {item.era && (
            <MetaTile icon={<Tag className="h-3.5 w-3.5" />} label="Era" value={item.era} />
          )}
          {item.dateLabel && (
            <MetaTile icon={<Calendar className="h-3.5 w-3.5" />} label="Date" value={item.dateLabel} />
          )}
          {item.scope && (
            <MetaTile icon={<Globe2 className="h-3.5 w-3.5" />} label="Scope" value={item.scope} />
          )}
          {item.impactLevel && (
            <MetaTile icon={<Activity className="h-3.5 w-3.5" />} label="Impact" value={item.impactLevel} />
          )}
        </div>

        <ArchiveLayout kind="events" id={item.id} entry={item} />
        <Tabs defaultValue="overview" className="w-full">
          <TabsList>
            <TabsTrigger value="overview" className="text-[11px] font-heading tracking-wider uppercase">
              <FileText className="h-3 w-3 mr-1.5" /> Overview
            </TabsTrigger>
            {hasLoreNotes(item) && (
              <TabsTrigger value="notes" className="text-[11px] font-heading tracking-wider uppercase">
                <NotebookPen className="h-3 w-3 mr-1.5" /> Notes
              </TabsTrigger>
            )}
            <TabsTrigger value="metadata" className="text-[11px] font-heading tracking-wider uppercase">
              <Info className="h-3 w-3 mr-1.5" /> Metadata
            </TabsTrigger>
          </TabsList>
          <TabsContent value="overview" className="mt-6">
            <DetailAdaptiveSection
              aside={
                item.features.length > 0 ? (
                  <SkillList items={item.features} variant="feature" gridClassName="lg:grid-cols-1" />
                ) : null
              }
            >
              <RedactedBlock fullDesc={item.fullDesc} />
            </DetailAdaptiveSection>
          </TabsContent>
          <TabsContent value="notes" className="mt-6">
            <LoreNotes item={item} />
          </TabsContent>
          <TabsContent value="metadata" className="mt-6">
            <LoreMetaPanel meta={item.meta} fallbackCreator={item.contributor} />
          </TabsContent>
        </Tabs>

        {item.consequences && item.consequences.length > 0 && (
          <div className="space-y-3">
            <h2 className="font-heading text-lg tracking-wider text-foreground uppercase">Consequences & Downstream Doctrine</h2>
            <ul className="space-y-1.5">
              {item.consequences.map((c, i) => (
                <li key={i} className="flex items-start gap-2 text-sm font-body text-foreground/90">
                  <span className="mt-1.5 h-1.5 w-1.5 rounded-sm bg-primary flex-shrink-0" />
                  <span>{c}</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {item.relatedLinks && item.relatedLinks.length > 0 && (
          <div className="space-y-3">
            <h2 className="font-heading text-lg tracking-wider text-foreground uppercase">Cross-References</h2>
            <div className="flex flex-wrap gap-2">
              {item.relatedLinks.map((l, i) => (
                <Link
                  key={i}
                  to={l.url}
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-display tracking-wider border border-border rounded-sm text-foreground hover:bg-muted hover:border-primary transition-colors"
                >
                  {l.label}
                  <ArrowUpRight className="h-3 w-3" />
                </Link>
              ))}
            </div>
          </div>
        )}

        <DocumentationViewer docs={item.docs} itemLabel={item.title} />

        <div className="mecha-line" />
        <DiscussionSection
          authorshipTarget={{ entityType: "event", entityId: item.id }}
          comments={discussion}
          onAddComment={handleAddComment}
          onAddReply={handleAddReply}
          onEditComment={handleEditComment}
          onDeleteComment={handleDeleteComment}
          onEditReply={handleEditReply}
          onDeleteReply={handleDeleteReply}
        />
      </div>
    </div>
  );
}

function MetaTile({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div className="hud-border-sm bg-card p-3 space-y-1">
      <div className="flex items-center gap-1.5 text-muted-foreground">
        {icon}
        <span className="text-[10px] font-display tracking-wider uppercase">{label}</span>
      </div>
      <p className="text-sm font-heading text-foreground">{value}</p>
    </div>
  );
}

