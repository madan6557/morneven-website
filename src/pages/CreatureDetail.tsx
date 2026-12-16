import { ArchiveLayout } from "@/features/workspace/ArchiveLayout";
import { useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import {
  getCreature,
  addCreatureDiscussionComment,
  addCreatureDiscussionReply,
  editCreatureDiscussionComment,
  deleteCreatureDiscussionComment,
  editCreatureDiscussionReply,
  deleteCreatureDiscussionReply,
} from "@/services/api";
import type { Creature, DiscussionComment, DiscussionMention, LoreFieldNote } from "@/types";
import { ArrowLeft, ShieldAlert, FileText, MapPin, NotebookPen, ExternalLink, Info, HeartPulse, Siren, BookOpen } from "lucide-react";
import StatsRadar from "@/components/StatsRadar";
import DiscussionSection from "@/components/DiscussionSection";
import RedactedBlock from "@/components/RedactedBlock";
import LoreMetaPanel from "@/components/LoreMetaPanel";
import { AuthenticatedImage } from "@/components/AuthenticatedImage";
import { useResolvedImageUrl } from "@/hooks/useResolvedImageUrl";
import DocumentationViewer from "@/components/DocumentationViewer";
import { LoreEngagementBar } from "@/components/LoreEngagementBar";
import { gecChipClass, GEC_LORE_ID } from "@/lib/gec";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { SkillList } from "@/components/SkillCard";
import {
  averageScore,
  CREATURE_STAT_DETAIL_LABELS,
  getCreatureStatDetailAxes,
  STAT_AXIS_FULL_NAMES,
  toCreaturePrimaryStats,
  type CreatureStatCategoryKey,
} from "@/lib/statDetails";
import { accentBorder, accentMuted, accentSurface, accentText } from "@/lib/themeColor";

const dangerLabel: Record<number, string> = {
  1: "DL-1 - Negligible",
  2: "DL-2 - Cautionary",
  3: "DL-3 - Hostile",
  4: "DL-4 - Lethal",
  5: "DL-5 - Existential",
};

// GEC tier -> Morneven doctrine snippet shown as a linked chip on the detail page
const gecTierDoctrine: Record<string, { protocol: string; summary: string }> = {
  amorphous: {
    protocol: "Routine Survey",
    summary: "Stable / passive entity. Observation only unless expansion path is obstructed.",
  },
  crystalline: {
    protocol: "Tactical Analysis",
    summary: "Reactive / predatory. Identify Fracture Points from range before engagement.",
  },
  metamorphic: {
    protocol: "High-Intensity Suppression",
    summary: "Adaptive / hostile. Saturate before the entity completes its adaptive cycle.",
  },
  catalyst: {
    protocol: "Strategic Asset - CATALYST-7",
    summary: "Symbiotic resonance source. Secure and transport intact. Destruction prohibited.",
  },
  singularity: {
    protocol: "Immediate Neutralization",
    summary: "Existential threat. All assets authorized, including tactical ordnance.",
  },
  "zero-state": {
    protocol: "ZS-1 - Closed File",
    summary: "Neutralized residue. No response required; catalogued for historical record.",
  },
};

function getDoctrine(classification: string) {
  return gecTierDoctrine[classification.trim().toLowerCase()];
}

export default function CreatureDetail() {
  const { id } = useParams<{ id: string }>();
  const [creature, setCreature] = useState<Creature | null>(null);
  const [loading, setLoading] = useState(true);
  const [discussion, setDiscussion] = useState<DiscussionComment[]>([]);
  const [selectedStatDetail, setSelectedStatDetail] = useState<CreatureStatCategoryKey | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);

    if (!id) {
      setCreature(null);
      setDiscussion([]);
      setLoading(false);
      return () => {
        active = false;
      };
    }

    getCreature(id)
      .then((c) => {
        if (!active) return;
        setCreature(c ?? null);
        setDiscussion(c?.discussions ?? []);
        setLoading(false);
      })
      .catch(() => {
        if (!active) return;
        setCreature(null);
        setDiscussion([]);
        setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [id]);

  const resolvedHeaderImage = useResolvedImageUrl(creature?.headerImage || creature?.thumbnail || "");

  if (loading) return <div className="p-8 text-muted-foreground font-body">Loading...</div>;

  if (!creature) {
    return (
      <div className="p-8 space-y-3">
        <Link to="/lore/creatures" className="inline-flex items-center gap-1 text-xs font-heading text-muted-foreground hover:text-foreground transition-colors">
          <ArrowLeft className="h-3 w-3" /> BACK TO CREATURES
        </Link>
        <p className="text-sm text-muted-foreground font-body">Creature not found.</p>
      </div>
    );
  }

  const accent = creature.accentColor;
  const accentReadable = accentText(accent);
  const accentSoftBorder = accentBorder(accent);
  const accentSoftSurface = accentSurface(accent);
  const headerImage = creature.headerImage || creature.thumbnail;
  const doctrine = getDoctrine(creature.classification);
  const creatureStats = creature.stats;
  const creatureSkills = creature.skills;
  const creatureTraits = creature.traits ?? [];
  const creatureInstincts = creature.instincts ?? [];
  const creatureAversions = creature.aversions ?? [];

  const handleAddComment = async (author: string, text: string, mentions: DiscussionMention[] = []) => {
    if (!creature) return;
    const updated = await addCreatureDiscussionComment(creature.id, author, text, mentions);
    if (!updated) return;
    setCreature(updated);
    setDiscussion(updated.discussions ?? []);
  };

  const handleAddReply = async (
    commentId: string,
    author: string,
    text: string,
    mentions: DiscussionMention[] = [],
  ) => {
    if (!creature) return;
    const updated = await addCreatureDiscussionReply(creature.id, commentId, author, text, mentions);
    if (!updated) return;
    setCreature(updated);
    setDiscussion(updated.discussions ?? []);
  };

  const handleEditComment = async (commentId: string, text: string, mentions: DiscussionMention[] = []) => {
    if (!creature) return;
    const updated = await editCreatureDiscussionComment(creature.id, commentId, text, mentions);
    if (!updated) return;
    setCreature(updated);
    setDiscussion(updated.discussions ?? []);
  };

  const handleDeleteComment = async (commentId: string) => {
    if (!creature) return;
    const updated = await deleteCreatureDiscussionComment(creature.id, commentId);
    if (!updated) return;
    setCreature(updated);
    setDiscussion(updated.discussions ?? []);
  };

  const handleEditReply = async (
    commentId: string,
    replyId: string,
    text: string,
    mentions: DiscussionMention[] = [],
  ) => {
    if (!creature) return;
    const updated = await editCreatureDiscussionReply(creature.id, commentId, replyId, text, mentions);
    if (!updated) return;
    setCreature(updated);
    setDiscussion(updated.discussions ?? []);
  };

  const handleDeleteReply = async (commentId: string, replyId: string) => {
    if (!creature) return;
    const updated = await deleteCreatureDiscussionReply(creature.id, commentId, replyId);
    if (!updated) return;
    setCreature(updated);
    setDiscussion(updated.discussions ?? []);
  };

  return (
    <div className="space-y-0" style={{ "--creature-accent": accent } as React.CSSProperties}>
      <div className="relative min-h-72 md:min-h-96 overflow-hidden flex items-end" style={resolvedHeaderImage ? { backgroundImage: `url(${resolvedHeaderImage})`, backgroundSize: "cover", backgroundPosition: "center" } : { backgroundColor: "var(--color-muted)" }}>
        <div className="absolute inset-0" style={{ background: `linear-gradient(135deg, ${accentMuted(accent)} 0%, transparent 62%)` }} />
        <div className="absolute inset-0 bg-gradient-to-t from-background via-background/50 to-transparent z-10" />
        <div className="absolute top-0 left-0 right-0 h-1" style={{ backgroundColor: accent }} />
        {!resolvedHeaderImage && (
          <div className="absolute inset-0 flex items-center justify-center">
            <span className="font-display text-8xl opacity-5 tracking-[0.3em]" style={{ color: accentReadable }}>{creature.name.split(" ")[0].toUpperCase()}</span>
          </div>
        )}
        <div className="relative z-20 min-w-0 [overflow-wrap:anywhere] p-4 sm:p-6 md:p-8 w-full">
          <Link to="/lore" className="inline-flex items-center gap-1 text-xs font-heading text-muted-foreground hover:text-foreground transition-colors mb-3">
            <ArrowLeft className="h-3 w-3" /> BACK TO LORE
          </Link>
          <h1 className="font-display text-2xl md:text-3xl tracking-[0.1em]" style={{ color: accentReadable }}>{creature.name.toUpperCase()}</h1>
          <div className="mt-3">
            <LoreEngagementBar
              category="creatures"
              id={creature.id}
              views={creature.views}
              stars={creature.stars}
              viewerStarred={creature.viewerStarred}
              onChange={(metrics) => setCreature((current) => current ? { ...current, ...metrics } : current)}
            />
          </div>
        </div>
      </div>

      <div className="mx-auto w-full max-w-7xl p-4 sm:p-6 md:p-8 space-y-8">
        <ArchiveLayout kind="creatures" id={creature.id} entry={creature} />
        <div className="h-px w-full" style={{ background: `linear-gradient(to right, transparent, ${accentSoftBorder}, transparent)` }} />

        {/* Quick-read stat strip */}
        <div className="grid gap-4 md:grid-cols-3">
          <div className="hud-border bg-card p-4 space-y-2" style={{ borderColor: accentSoftBorder }}>
            <p className="text-[10px] font-display tracking-wider text-muted-foreground uppercase">Classification</p>
            <Link
              to={`/lore/other/${GEC_LORE_ID}`}
              className={`inline-flex items-center gap-1 text-xs font-display tracking-wider uppercase px-2 py-1 rounded-sm border ${gecChipClass(creature.classification)} hover:opacity-80 transition-opacity`}
              title="View GEC Mark II classification"
            >
              {creature.classification}
            </Link>
          </div>
          <div className="hud-border bg-card p-4 space-y-1" style={{ borderColor: accentSoftBorder }}>
            <p className="text-[10px] font-display tracking-wider text-muted-foreground uppercase">Danger Level</p>
            <p className="text-lg font-heading flex items-center gap-2 text-accent-orange"><ShieldAlert className="h-4 w-4" /> {dangerLabel[creature.dangerLevel]}</p>
          </div>
          <div className="hud-border bg-card p-4 space-y-1" style={{ borderColor: accentSoftBorder }}>
            <p className="text-[10px] font-display tracking-wider text-muted-foreground uppercase">Habitat</p>
            <p className="text-sm font-body text-foreground">{creature.habitat}</p>
          </div>
        </div>

        <div className="grid gap-8 lg:grid-cols-3">
          <div className="space-y-6">
            {/* Threat Stats */}
            {creatureStats && (
              <div className="hud-border bg-card p-5 space-y-4" style={{ borderColor: accentSoftBorder }}>
                {(() => {
                  const primaryStats = toCreaturePrimaryStats(creatureStats);
                  const overall = averageScore(Object.values(primaryStats));
                  return (
                    <>
                      <div className="flex items-baseline justify-between gap-2">
                        <h3 className="font-heading text-sm tracking-[0.15em] uppercase" style={{ color: accentReadable }}>Threat Profile</h3>
                        <div className="flex items-baseline gap-1.5">
                          <span className="text-[10px] font-display tracking-wider text-muted-foreground uppercase">Overall</span>
                          <span className="font-display text-lg leading-none" style={{ color: accentReadable }}>{overall}</span>
                        </div>
                      </div>
                      <div className="space-y-3">
                        {Object.entries(primaryStats).map(([key, value]) => (
                          <div key={key} className="space-y-1">
                            <div className="flex justify-between items-center gap-2 text-xs font-heading">
                              <span className="text-muted-foreground uppercase tracking-wider">{key}</span>
                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => setSelectedStatDetail(key as CreatureStatCategoryKey)}
                                  className="text-[10px] uppercase tracking-wider text-muted-foreground hover:text-foreground transition-colors"
                                >
                                  Stat Detail
                                </button>
                                <span className="text-foreground">{value}</span>
                              </div>
                            </div>
                            <div className="h-1.5 bg-muted rounded-full overflow-hidden">
                              <div className="h-full rounded-full transition-all duration-700" style={{ width: `${value}%`, backgroundColor: accentReadable }} />
                            </div>
                          </div>
                        ))}
                      </div>
                      {selectedStatDetail && (
                        <div className="pt-2 border-t border-border/70 space-y-2">
                          <div className="flex items-center justify-between">
                            <p className="text-[10px] font-display tracking-wider uppercase text-muted-foreground">
                              {CREATURE_STAT_DETAIL_LABELS[selectedStatDetail]} Breakdown
                            </p>
                            <button type="button" onClick={() => setSelectedStatDetail(null)} className="text-[10px] uppercase text-muted-foreground hover:text-foreground">Close</button>
                          </div>
                          <StatsRadar
                            stats={getCreatureStatDetailAxes(creatureStats, selectedStatDetail)}
                            color={accentReadable}
                            labels={STAT_AXIS_FULL_NAMES}
                          />
                        </div>
                      )}
                    </>
                  );
                })()}
              </div>
            )}

            {/* Traits */}
            <div className="hud-border bg-card p-5 space-y-3" style={{ borderColor: accentSoftBorder }}>
              <h3 className="font-heading text-sm tracking-[0.15em] uppercase" style={{ color: accentReadable }}>Traits</h3>
              {creatureTraits.length > 0 ? (
                <div className="flex flex-wrap gap-2">
                  {creatureTraits.map((trait) => (
                    <span key={trait} className="text-[10px] font-display tracking-wider px-2 py-1 rounded-sm border" style={{ color: accentReadable, borderColor: accentSoftBorder, backgroundColor: accentSoftSurface }}>
                      {trait.toUpperCase()}
                    </span>
                  ))}
                </div>
              ) : (
                <p className="text-sm font-body text-muted-foreground italic">No behavior tags catalogued.</p>
              )}
            </div>

            {/* Instincts/Aversions */}
            <div className="hud-border bg-card p-5 space-y-3" style={{ borderColor: accentSoftBorder }}>
              <div className="space-y-3">
                <div>
                  <h4 className="font-heading text-xs tracking-wider text-muted-foreground uppercase flex items-center gap-1 mb-2">
                    <HeartPulse className="h-3.5 w-3.5" style={{ color: accentReadable }} /> Instincts
                  </h4>
                  {creatureInstincts.length > 0 ? (
                    <div className="flex flex-wrap gap-1">
                      {creatureInstincts.map((item) => (
                        <span key={item} className="text-[10px] font-body text-foreground/70 bg-muted px-2 py-0.5 rounded-sm">{item}</span>
                      ))}
                    </div>
                  ) : (
                    <p className="text-sm font-body text-muted-foreground italic">No instinct profile recorded.</p>
                  )}
                </div>
                <div>
                  <h4 className="font-heading text-xs tracking-wider text-muted-foreground uppercase flex items-center gap-1 mb-2">
                    <Siren className="h-3.5 w-3.5 text-destructive" /> Aversions
                  </h4>
                  {creatureAversions.length > 0 ? (
                    <div className="flex flex-wrap gap-1">
                      {creatureAversions.map((item) => (
                        <span key={item} className="text-[10px] font-body text-foreground/70 bg-muted px-2 py-0.5 rounded-sm">{item}</span>
                      ))}
                    </div>
                  ) : (
                    <p className="text-sm font-body text-muted-foreground italic">No deterrent profile recorded.</p>
                  )}
                </div>
              </div>
            </div>

            {/* GEC Documentation */}
            <div className="hud-border bg-card p-5 space-y-3" style={{ borderColor: accentSoftBorder }}>
              <h3 className="font-heading text-sm tracking-[0.15em] uppercase" style={{ color: accentReadable }}>GEC Documentation</h3>
              <div className="flex flex-wrap gap-2">
                <Link
                  to={`/lore/other/${GEC_LORE_ID}`}
                  className={`inline-flex items-center gap-1.5 text-[11px] font-display tracking-wider uppercase px-2.5 py-1 rounded-sm border ${gecChipClass(creature.classification)} hover:opacity-80 transition-opacity`}
                >
                  <FileText className="h-3 w-3" /> GEC Mark II
                  <ExternalLink className="h-2.5 w-2.5 opacity-60" />
                </Link>
                <Link
                  to={`/lore/other/${GEC_LORE_ID}`}
                  className={`inline-flex items-center gap-1.5 text-[11px] font-display tracking-wider uppercase px-2.5 py-1 rounded-sm border ${gecChipClass(creature.classification)} hover:opacity-80 transition-opacity`}
                >
                  Tier / {creature.classification}
                  <ExternalLink className="h-2.5 w-2.5 opacity-60" />
                </Link>
                {doctrine && (
                  <Link
                    to={`/lore/other/${GEC_LORE_ID}`}
                    className="inline-flex items-center gap-1.5 text-[11px] font-display tracking-wider uppercase px-2.5 py-1 rounded-sm border border-border bg-card hover:bg-muted/50 transition-colors text-foreground"
                  >
                    Protocol / {doctrine.protocol}
                    <ExternalLink className="h-2.5 w-2.5 opacity-60" />
                  </Link>
                )}
                <Link
                  to={`/lore/other/${GEC_LORE_ID}`}
                  className="inline-flex items-center gap-1.5 text-[11px] font-display tracking-wider uppercase px-2.5 py-1 rounded-sm border border-accent-orange/40 bg-accent-orange/10 text-accent-orange hover:opacity-80 transition-opacity"
                >
                  {dangerLabel[creature.dangerLevel].split(" ")[0]} Doctrine
                  <ExternalLink className="h-2.5 w-2.5 opacity-60" />
                </Link>
              </div>
            </div>
          </div>

          {/* Right: Tabbed sections */}
          <div className="lg:col-span-2">
            <Tabs defaultValue="overview" className="w-full">
              <TabsList
                className="grid h-auto w-full grid-cols-2 gap-1 rounded-sm p-1.5 sm:inline-flex sm:h-auto sm:w-auto sm:grid-cols-5 [&>[data-state=active]]:text-[color:var(--creature-accent)] [&>[data-state=active]]:shadow-[inset_0_-2px_0_0_var(--creature-accent)]"
                style={{ borderColor: `${accent}30` }}
              >
                <TabsTrigger value="overview" className="text-[11px] font-heading tracking-wider uppercase">
                  <FileText className="h-3 w-3 mr-1.5" /> Overview
                </TabsTrigger>
                <TabsTrigger value="background" className="text-[11px] font-heading tracking-wider uppercase">
                  <BookOpen className="h-3 w-3 mr-1.5" /> Background
                </TabsTrigger>
                <TabsTrigger value="habitat" className="text-[11px] font-heading tracking-wider uppercase">
                  <MapPin className="h-3 w-3 mr-1.5" /> Habitat
                </TabsTrigger>
                <TabsTrigger value="notes" className="text-[11px] font-heading tracking-wider uppercase">
                  <NotebookPen className="h-3 w-3 mr-1.5" /> Notes
                </TabsTrigger>
                <TabsTrigger value="metadata" className="text-[11px] font-heading tracking-wider uppercase">
                  <Info className="h-3 w-3 mr-1.5" /> Metadata
                </TabsTrigger>
              </TabsList>

              {/* Overview */}
              <TabsContent value="overview" className="mt-6 space-y-4">
                <div className="space-y-4">
                  <h2 className="font-heading text-lg tracking-wider text-foreground uppercase border-b pb-2" style={{ borderColor: `${accent}30` }}>Field Brief</h2>
                  <p className="text-sm font-body text-foreground/90 hyphens-auto italic border-l-2 pl-4" style={{ borderColor: accentReadable }}>
                    {creature.shortDesc}
                  </p>
                </div>
              </TabsContent>

              {/* Background */}
              <TabsContent value="background" className="mt-6 space-y-6">
                <div className="space-y-4">
                  <h2 className="font-heading text-lg tracking-wider text-foreground uppercase border-b pb-2" style={{ borderColor: `${accent}30` }}>Background</h2>
                  <RedactedBlock fullDesc={creature.fullDesc} paragraphClass="text-sm font-body text-foreground/80 leading-relaxed hyphens-auto" />
                </div>
              </TabsContent>

              {/* Habitat */}
              <TabsContent value="habitat" className="mt-6 space-y-6">
                <div className="space-y-4">
                  <h2 className="font-heading text-lg tracking-wider text-foreground uppercase border-b pb-2" style={{ borderColor: `${accent}30` }}>Operational Environment</h2>
                  <div className="hud-border bg-card p-5 space-y-3" style={{ borderColor: accentSoftBorder }}>
                    <div className="flex items-start gap-3">
                      <MapPin className="h-4 w-4 mt-0.5" style={{ color: accentReadable }} />
                      <div className="space-y-1">
                        <p className="text-[10px] font-display tracking-wider text-muted-foreground uppercase">Primary Range</p>
                        <p className="text-sm font-body text-foreground">{creature.habitat}</p>
                      </div>
                    </div>
                  </div>
                  <p className="text-sm font-body text-foreground/70 leading-relaxed hyphens-auto">
                    Field teams operating within this range must observe <span className="text-foreground font-semibold">{dangerLabel[creature.dangerLevel]}</span> engagement doctrine.
                    {doctrine && <> Morneven standing protocol for {creature.classification}-class entities is <span className="text-foreground font-semibold">{doctrine.protocol}</span>.</>}
                  </p>
                  <Link
                    to="/maps"
                    className="inline-flex items-center gap-1.5 text-xs font-heading tracking-wider uppercase text-muted-foreground hover:text-foreground transition-colors"
                  >
                    View on Tactical Map <ExternalLink className="h-3 w-3" />
                  </Link>
                </div>
              </TabsContent>

              {/* Notes */}
              <TabsContent value="notes" className="mt-6 space-y-4">
                <div className="space-y-4">
                  <FieldNoteList title="Field Notes" items={creature.fieldNotes ?? []} accent={accent} />
                  <FieldNoteList title="Observations" items={creature.observations ?? []} accent={accent} />
                  {doctrine ? (
                    <div className="hud-border bg-card p-5 space-y-3" style={{ borderColor: `${accent}30` }}>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className={`inline-flex items-center text-[10px] font-display tracking-wider uppercase px-2 py-0.5 rounded-sm border ${gecChipClass(creature.classification)}`}>
                          {creature.classification}
                        </span>
                        <span className="text-[10px] font-display tracking-wider text-muted-foreground uppercase">Protocol / {doctrine.protocol}</span>
                      </div>
                      <p className="text-sm font-body text-foreground/80 leading-relaxed hyphens-auto">{doctrine.summary}</p>
                      <Link
                        to={`/lore/other/${GEC_LORE_ID}`}
                        className="inline-flex items-center gap-1.5 text-xs font-heading tracking-wider uppercase text-muted-foreground hover:text-foreground transition-colors pt-1"
                      >
                        Read full GEC Mark II entry <ExternalLink className="h-3 w-3" />
                      </Link>
                    </div>
                  ) : null}
                </div>
              </TabsContent>

              {/* Metadata */}
              <TabsContent value="metadata" className="mt-6">
                <LoreMetaPanel meta={creature.meta} fallbackCreator={creature.contributor} accentColor={accent} />
              </TabsContent>
            </Tabs>

            {/* Skills */}
            <div className="pt-6">
              <SkillList items={creatureSkills} accent={accent} variant="skill" />
            </div>

            <DocumentationViewer docs={creature.docs} itemLabel={creature.name} accentColor={accent} className="pt-6" />

            {/* Discussion */}
            <div className="space-y-4 pt-6">
              <DiscussionSection
                authorshipTarget={{ entityType: "creature", entityId: creature.id }}
                comments={discussion}
                onAddComment={handleAddComment}
                onAddReply={handleAddReply}
                onEditComment={handleEditComment}
                onDeleteComment={handleDeleteComment}
                onEditReply={handleEditReply}
                onDeleteReply={handleDeleteReply}
                accentColor={accent}
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function FieldNoteList({ title, items, accent }: { title: string; items: LoreFieldNote[]; accent: string }) {
  if (items.length === 0) {
    return (
      <div className="hud-border bg-card p-6 text-center" style={{ borderColor: `${accent}30` }}>
        <NotebookPen className="h-5 w-5 mx-auto mb-2" style={{ color: accent }} />
        <p className="text-xs font-heading tracking-wider text-muted-foreground uppercase">{title}</p>
        <p className="mt-2 text-sm font-body text-muted-foreground italic">No entries recorded.</p>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <p className="text-xs font-heading tracking-wider text-muted-foreground uppercase">{title}</p>
      {items.map((item) => (
        <div key={item.id} className="hud-border bg-card p-4 space-y-2" style={{ borderColor: `${accent}25` }}>
          <div className="flex flex-col gap-1 sm:flex-row sm:items-start sm:justify-between">
            <h3 className="font-heading text-sm tracking-wider text-foreground uppercase">{item.title}</h3>
            {item.date && <span className="text-[10px] font-display tracking-wider text-muted-foreground">{item.date}</span>}
          </div>
          <p className="text-sm font-body text-foreground/80 leading-relaxed hyphens-auto whitespace-pre-line">{item.body}</p>
        </div>
      ))}
    </div>
  );
}

