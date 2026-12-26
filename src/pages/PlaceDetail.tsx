import { ArchiveLayout } from "@/features/workspace/ArchiveLayout";
import { useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import {
  getPlace,
  addPlaceDiscussionComment,
  addPlaceDiscussionReply,
  editPlaceDiscussionComment,
  deletePlaceDiscussionComment,
  editPlaceDiscussionReply,
  deletePlaceDiscussionReply,
} from "@/services/api";
import type { Place, DiscussionComment, DiscussionMention } from "@/types";
import { ArrowLeft, Map, FileText, Info, NotebookPen } from "lucide-react";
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
import { RegionLinkBadges, RegionMiniAtlas } from "@/components/RegionMiniAtlas";

const PLACE_TO_REGION: Record<string, string> = {
  "place-001": "iron",
  "place-002": "wastes",
  "place-003": "hollows",
  "place-004": "sector",
  "place-005": "lira",
  "place-006": "lira",
  "place-007": "lira",
  "place-008": "lira",
  "place-009": "lumen",
  "place-010": "briar",
  "place-011": "nine",
  "place-012": "meratus",
  "place-013": "kaia",
  "place-014": "mara",
  "place-015": "quetzal",
  "place-016": "alto",
  "place-017": "sambas",
  "place-018": "isle",
  "place-019": "opal",
  "place-020": "reed",
  "place-021": "volga",
  "place-022": "kuro",
  "place-023": "bayan",
  "place-024": "weft",
  "place-025": "rime",
  "place-026": "sable",
  "place-027": "aurora",
  "place-028": "south",
  "place-029": "dune",
  "place-030": "rose",
  "place-031": "pampa",
  "place-032": "tideglass",
  "place-033": "nacre",
  "place-034": "serein",
  "place-035": "hush",
  "place-036": "lantern",
  "place-037": "rift",
  "place-038": "ice",
};

export default function PlaceDetail() {
  const { id } = useParams<{ id: string }>();
  const [place, setPlace] = useState<Place | null>(null);
  const [loading, setLoading] = useState(true);
  const [showMap, setShowMap] = useState(true);
  const [discussion, setDiscussion] = useState<DiscussionComment[]>([]);

  useEffect(() => {
    let active = true;
    setLoading(true);

    if (!id) {
      setPlace(null);
      setDiscussion([]);
      setLoading(false);
      return () => {
        active = false;
      };
    }

    getPlace(id)
      .then((p) => {
        if (!active) return;
        setPlace(p ?? null);
        setDiscussion(p?.discussions ?? []);
        setLoading(false);
      })
      .catch(() => {
        if (!active) return;
        setPlace(null);
        setDiscussion([]);
        setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [id]);

  const resolvedHeaderImage = useResolvedImageUrl(place?.headerImage || place?.thumbnail || "");

  if (loading) return <div className="p-8 text-muted-foreground font-body">Loading...</div>;

  if (!place) {
    return (
      <div className="p-8 space-y-3">
        <Link to="/lore/places" className="inline-flex items-center gap-1 text-xs font-heading text-muted-foreground hover:text-foreground transition-colors">
          <ArrowLeft className="h-3 w-3" /> BACK TO PLACES
        </Link>
        <p className="text-sm text-muted-foreground font-body">Place not found.</p>
      </div>
    );
  }

  const headerImage = place.headerImage || place.thumbnail;

  const handleAddComment = async (author: string, text: string, mentions: DiscussionMention[] = []) => {
    if (!place) return;
    const updated = await addPlaceDiscussionComment(place.id, author, text, mentions);
    if (!updated) return;
    setPlace(updated);
    setDiscussion(updated.discussions ?? []);
  };

  const handleAddReply = async (
    commentId: string,
    author: string,
    text: string,
    mentions: DiscussionMention[] = [],
  ) => {
    if (!place) return;
    const updated = await addPlaceDiscussionReply(place.id, commentId, author, text, mentions);
    if (!updated) return;
    setPlace(updated);
    setDiscussion(updated.discussions ?? []);
  };

  const handleEditComment = async (commentId: string, text: string, mentions: DiscussionMention[] = []) => {
    if (!place) return;
    const updated = await editPlaceDiscussionComment(place.id, commentId, text, mentions);
    if (!updated) return;
    setPlace(updated);
    setDiscussion(updated.discussions ?? []);
  };

  const handleDeleteComment = async (commentId: string) => {
    if (!place) return;
    const updated = await deletePlaceDiscussionComment(place.id, commentId);
    if (!updated) return;
    setPlace(updated);
    setDiscussion(updated.discussions ?? []);
  };

  const handleEditReply = async (
    commentId: string,
    replyId: string,
    text: string,
    mentions: DiscussionMention[] = [],
  ) => {
    if (!place) return;
    const updated = await editPlaceDiscussionReply(place.id, commentId, replyId, text, mentions);
    if (!updated) return;
    setPlace(updated);
    setDiscussion(updated.discussions ?? []);
  };

  const handleDeleteReply = async (commentId: string, replyId: string) => {
    if (!place) return;
    const updated = await deletePlaceDiscussionReply(place.id, commentId, replyId);
    if (!updated) return;
    setPlace(updated);
    setDiscussion(updated.discussions ?? []);
  };

  return (
    <div className="space-y-0">
      <div className="relative min-h-64 md:min-h-80 overflow-hidden flex items-end" style={resolvedHeaderImage ? { backgroundImage: `url(${resolvedHeaderImage})`, backgroundSize: "cover", backgroundPosition: "center" } : { backgroundColor: "var(--color-muted)" }}>
        <div className="absolute inset-0 bg-gradient-to-t from-background via-background/60 to-transparent z-10" />
        {!resolvedHeaderImage && (
          <div className="absolute inset-0 flex items-center justify-center">
            <span className="font-display text-6xl text-muted-foreground/10 tracking-[0.3em]">GEMORA</span>
          </div>
        )}
        <div className="relative z-20 min-w-0 [overflow-wrap:anywhere] p-4 sm:p-6 md:p-8 w-full">
          <Link to="/lore" className="inline-flex items-center gap-1 text-xs font-heading text-muted-foreground hover:text-foreground transition-colors mb-3">
            <ArrowLeft className="h-3 w-3" /> BACK TO LORE
          </Link>
          <h1 className="font-display text-2xl md:text-3xl tracking-[0.1em] text-primary">{place.name.toUpperCase()}</h1>
          <p className="text-xs font-display tracking-wider text-accent-orange uppercase mt-1">{place.type}</p>
          <div className="mt-3">
            <LoreEngagementBar
              category="places"
              id={place.id}
              views={place.views}
              stars={place.stars}
              viewerStarred={place.viewerStarred}
              onChange={(metrics) => setPlace((current) => current ? { ...current, ...metrics } : current)}
            />
          </div>
        </div>
      </div>

      <div className="mx-auto w-full max-w-7xl p-4 sm:p-6 md:p-8 space-y-8">
        <div className="mecha-line" />

        {(() => {
          const primaryRegion = place.regionId || PLACE_TO_REGION[place.id];
          return (
            <>
              <RegionLinkBadges
                regionId={primaryRegion}
                regionIds={place.regionIds}
                compactId={place.compactId}
              />
              {primaryRegion && (
                <>
                  <button
                    type="button"
                    onClick={() => setShowMap(!showMap)}
                    className="flex items-center gap-2 px-4 py-2 border border-border rounded-sm text-xs font-display tracking-wider text-muted-foreground hover:bg-muted transition-colors"
                  >
                    <Map className="h-4 w-4" />
                    {showMap ? "HIDE INTERACTIVE ATLAS" : "SHOW INTERACTIVE ATLAS"}
                  </button>

                  {showMap && <RegionMiniAtlas regionId={primaryRegion} />}
                </>
              )}
            </>
          );
        })()}

        <ArchiveLayout kind="places" id={place.id} entry={place} />
        <Tabs defaultValue="overview" className="w-full">
          <TabsList>
            <TabsTrigger value="overview" className="text-[11px] font-heading tracking-wider uppercase">
              <FileText className="h-3 w-3 mr-1.5" /> Overview
            </TabsTrigger>
            {hasLoreNotes(place) && (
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
                place.features.length > 0 ? (
                  <SkillList items={place.features} variant="feature" gridClassName="lg:grid-cols-1" />
                ) : null
              }
            >
              <h2 className="font-heading text-lg tracking-wider text-foreground uppercase">Overview</h2>
              <RedactedBlock fullDesc={place.fullDesc} paragraphClass="text-sm font-body text-foreground/80 leading-relaxed hyphens-auto whitespace-pre-line" />
            </DetailAdaptiveSection>
          </TabsContent>
          <TabsContent value="notes" className="mt-6">
            <LoreNotes item={place} />
          </TabsContent>
          <TabsContent value="metadata" className="mt-6">
            <LoreMetaPanel meta={place.meta} fallbackCreator={place.contributor} />
          </TabsContent>
        </Tabs>

        <DocumentationViewer docs={place.docs} itemLabel={place.name} />

        <div className="mecha-line" />
        <DiscussionSection
          authorshipTarget={{ entityType: "place", entityId: place.id }}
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
