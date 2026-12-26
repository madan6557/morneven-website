import { ArchiveLayout } from "@/features/workspace/ArchiveLayout";
import { ProjectPublications } from "@/features/workspace/Publications";
import { useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { motion } from "framer-motion";
import {
  getProject,
  addProjectDiscussionComment,
  addProjectDiscussionReply,
  editProjectDiscussionComment,
  deleteProjectDiscussionComment,
  editProjectDiscussionReply,
  deleteProjectDiscussionReply,
} from "@/services/api";
import type { DiscussionComment, DiscussionMention, Project } from "@/types";
import { ArrowLeft, Calendar, Tag, FileText, GitBranch, Image as ImageIcon, Info } from "lucide-react";
import RedactedBlock from "@/components/RedactedBlock";
import LoreMetaPanel from "@/components/LoreMetaPanel";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { SkillList } from "@/components/SkillCard";
import DiscussionSection from "@/components/DiscussionSection";
import { ContentAuthorshipBadge } from "@/components/ContentAuthorship";
import { AuthenticatedImage } from "@/components/AuthenticatedImage";
import { useResolvedImageUrl } from "@/hooks/useResolvedImageUrl";
import DocumentationViewer from "@/components/DocumentationViewer";
import { DetailAdaptiveSection } from "@/components/DetailAdaptiveSection";
import { RegionLinkBadges } from "@/components/RegionMiniAtlas";

export default function ProjectDetail() {
  const { id } = useParams<{ id: string }>();
  const [project, setProject] = useState<Project | null>(null);
  const [loading, setLoading] = useState(true);
  const [discussion, setDiscussion] = useState<DiscussionComment[]>([]);

  useEffect(() => {
    let active = true;
    setLoading(true);

    if (!id) {
      setProject(null);
      setLoading(false);
      return () => {
        active = false;
      };
    }

    getProject(id)
      .then((p) => {
        if (!active) return;
        setProject(p ?? null);
        setDiscussion(p?.discussions ?? []);
        setLoading(false);
      })
      .catch(() => {
        if (!active) return;
        setProject(null);
        setDiscussion([]);
        setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [id]);

  const resolvedHeaderImage = useResolvedImageUrl(project?.headerImage || project?.thumbnail || "");

  if (loading) {
    return (
      <div className="p-8 text-muted-foreground font-body">Loading project...</div>
    );
  }

  if (!project) {
    return (
      <div className="p-8 space-y-3">
        <Link to="/projects" className="inline-flex items-center gap-1 text-xs font-heading text-muted-foreground hover:text-foreground transition-colors">
          <ArrowLeft className="h-3 w-3" /> BACK TO PROJECTS
        </Link>
        <p className="text-sm text-muted-foreground font-body">Project not found.</p>
      </div>
    );
  }

  const headerImage = project.headerImage || project.thumbnail;

  const handleAddComment = async (author: string, text: string, mentions: DiscussionMention[] = []) => {
    const updated = await addProjectDiscussionComment(project.id, author, text, mentions);
    if (!updated) return;
    setProject(updated);
    setDiscussion(updated.discussions ?? []);
  };

  const handleAddReply = async (commentId: string, author: string, text: string, mentions: DiscussionMention[] = []) => {
    const updated = await addProjectDiscussionReply(project.id, commentId, author, text, mentions);
    if (!updated) return;
    setProject(updated);
    setDiscussion(updated.discussions ?? []);
  };

  const handleEditComment = async (commentId: string, text: string, mentions: DiscussionMention[] = []) => {
    const updated = await editProjectDiscussionComment(project.id, commentId, text, mentions);
    if (!updated) return;
    setProject(updated);
    setDiscussion(updated.discussions ?? []);
  };

  const handleDeleteComment = async (commentId: string) => {
    const updated = await deleteProjectDiscussionComment(project.id, commentId);
    if (!updated) return;
    setProject(updated);
    setDiscussion(updated.discussions ?? []);
  };

  const handleEditReply = async (commentId: string, replyId: string, text: string, mentions: DiscussionMention[] = []) => {
    const updated = await editProjectDiscussionReply(project.id, commentId, replyId, text, mentions);
    if (!updated) return;
    setProject(updated);
    setDiscussion(updated.discussions ?? []);
  };

  const handleDeleteReply = async (commentId: string, replyId: string) => {
    const updated = await deleteProjectDiscussionReply(project.id, commentId, replyId);
    if (!updated) return;
    setProject(updated);
    setDiscussion(updated.discussions ?? []);
  };

  return (
    <div className="space-y-0">
      {/* Parallax-style header */}
      <div className="relative min-h-64 md:min-h-80 overflow-hidden flex items-end" style={resolvedHeaderImage ? { backgroundImage: `url(${resolvedHeaderImage})`, backgroundSize: "cover", backgroundPosition: "center" } : { backgroundColor: "var(--color-muted)" }}>
        <div className="absolute inset-0 bg-gradient-to-t from-background via-background/50 to-transparent z-10" />
        {!resolvedHeaderImage && (
          <div className="absolute inset-0 flex items-center justify-center">
            <span className="font-display text-6xl text-muted-foreground/10 tracking-[0.3em]">MORNEVEN</span>
          </div>
        )}
        <div className="relative z-20 min-w-0 [overflow-wrap:anywhere] p-4 sm:p-6 md:p-8 w-full">
          <Link to="/projects" className="inline-flex items-center gap-1 text-xs font-heading text-muted-foreground hover:text-foreground transition-colors mb-3">
            <ArrowLeft className="h-3 w-3" /> BACK TO PROJECTS
          </Link>
          <h1 className="font-display text-2xl md:text-3xl tracking-[0.1em] text-primary">{project.title.toUpperCase()}</h1>
          <ContentAuthorshipBadge target={{ entityType: "project", entityId: project.id }} />
          <div className="flex items-center gap-3 mt-2">
            <span className={`text-xs font-display tracking-wider uppercase ${project.status === "On Progress" ? "text-accent-yellow" :
                project.status === "Planning" ? "text-primary" :
                  project.status === "On Hold" ? "text-accent-orange" :
                    project.status === "Completed" ? "text-success" :
                      "text-destructive"
              }`}>{project.status}</span>
          </div>
        </div>
      </div>

      <div className="mx-auto w-full max-w-7xl p-4 sm:p-6 md:p-8 space-y-8">
        <div className="mecha-line" />

        {(() => {
          const rawMeta = (project.meta ?? {}) as Record<string, unknown>;
          const regionId = project.regionId ?? (typeof rawMeta.regionId === "string" ? rawMeta.regionId : undefined);
          const regionIds =
            project.regionIds ??
            (Array.isArray(rawMeta.regionIds) ? rawMeta.regionIds.filter((v): v is string => typeof v === "string") : undefined);
          const compactId = project.compactId ?? (typeof rawMeta.compactId === "string" ? rawMeta.compactId : undefined);
          return <RegionLinkBadges regionId={regionId} regionIds={regionIds} compactId={compactId} />;
        })()}

        <ProjectPublications project={project} />
        <Tabs defaultValue="overview" className="w-full">
          <TabsList className="grid h-auto w-full grid-cols-2 gap-1 rounded-sm p-1.5 sm:inline-flex sm:h-auto sm:w-auto sm:grid-cols-4">
            <TabsTrigger value="overview" className="text-[11px] font-heading tracking-wider uppercase">
              <FileText className="h-3 w-3 mr-1.5" /> Overview
            </TabsTrigger>
            <TabsTrigger value="patches" className="text-[11px] font-heading tracking-wider uppercase">
              <GitBranch className="h-3 w-3 mr-1.5" /> Patches
            </TabsTrigger>
            <TabsTrigger value="docs" className="text-[11px] font-heading tracking-wider uppercase">
              <ImageIcon className="h-3 w-3 mr-1.5" /> Docs
            </TabsTrigger>
            <TabsTrigger value="metadata" className="text-[11px] font-heading tracking-wider uppercase">
              <Info className="h-3 w-3 mr-1.5" /> Metadata
            </TabsTrigger>
          </TabsList>

          <TabsContent value="overview" className="mt-6 space-y-4">
            <ArchiveLayout kind="project" id={project.id} entry={project}>
              <DetailAdaptiveSection
                className="xl:grid-cols-[minmax(0,0.72fr)_minmax(320px,0.5fr)] 2xl:grid-cols-[minmax(0,0.68fr)_minmax(380px,0.52fr)]"
                aside={
                  project.features?.length > 0 ? (
                    <SkillList items={project.features} variant="feature" gridClassName="lg:grid-cols-1" />
                  ) : null
                }
              >
                <h2 className="font-heading text-lg tracking-wider text-foreground uppercase">Description</h2>
                <RedactedBlock fullDesc={project.fullDesc} />
              </DetailAdaptiveSection>
            </ArchiveLayout>
          </TabsContent>

          <TabsContent value="patches" className="mt-6 space-y-4">
            <h2 className="font-heading text-lg tracking-wider text-foreground uppercase">Patch Notes</h2>
            {!project.patches?.length ? (
              <div className="hud-border bg-card p-6 text-center">
                <p className="text-sm font-body text-muted-foreground italic">No patch notes recorded.</p>
              </div>
            ) : (
              <div className="space-y-3">
                {project.patches.map((patch) => (
                  <motion.div
                    key={patch.version}
                    initial={{ opacity: 0, x: -10 }}
                    animate={{ opacity: 1, x: 0 }}
                    className="hud-border-sm bg-card p-4 flex flex-col sm:flex-row sm:items-start gap-3"
                  >
                    <div className="flex items-center gap-2 flex-shrink-0">
                      <Tag className="h-3 w-3 text-accent-orange" />
                      <span className="font-display text-xs tracking-wider text-accent-orange">v{patch.version}</span>
                    </div>
                    <div className="flex-1">
                      <p className="text-sm font-body text-foreground/80">{patch.notes}</p>
                    </div>
                    <div className="flex items-center gap-1 text-xs text-muted-foreground font-heading flex-shrink-0">
                      <Calendar className="h-3 w-3" />
                      {patch.date}
                    </div>
                  </motion.div>
                ))}
              </div>
            )}
          </TabsContent>

          <TabsContent value="docs" className="mt-6">
            <DocumentationViewer docs={project.docs} itemLabel={project.title} showEmpty />
          </TabsContent>

          <TabsContent value="metadata" className="mt-6">
            <LoreMetaPanel meta={project.meta} fallbackCreator={project.contributor} />
          </TabsContent>
        </Tabs>

        <div className="space-y-4">
          <div className="mecha-line" />
          <DiscussionSection
            authorshipTarget={{ entityType: "project", entityId: project.id }}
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
    </div>
  );
}

