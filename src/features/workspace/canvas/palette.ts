import type { Status } from "../types";

export const STAR_STATUS_META: Record<Status, {
  label: string;
  glyph: string;
  color: string;
  glow: string;
  bg: string;
  border: string;
  dashed: boolean;
  animated: boolean;
}> = {
  done: {
    label: "Completed",
    glyph: "★",
    color: "#eab308",
    glow: "0 0 18px rgba(234, 179, 8, 0.35)",
    bg: "rgba(234, 179, 8, 0.14)",
    border: "rgba(234, 179, 8, 0.55)",
    dashed: false,
    animated: false,
  },
  finalizing: {
    label: "Finalizing",
    glyph: "✦",
    color: "#34d399",
    glow: "0 0 16px rgba(52, 211, 153, 0.32)",
    bg: "rgba(52, 211, 153, 0.14)",
    border: "rgba(52, 211, 153, 0.52)",
    dashed: false,
    animated: false,
  },
  review: {
    label: "In Review",
    glyph: "◆",
    color: "#a78bfa",
    glow: "0 0 16px rgba(167, 139, 250, 0.3)",
    bg: "rgba(167, 139, 250, 0.14)",
    border: "rgba(167, 139, 250, 0.5)",
    dashed: false,
    animated: false,
  },
  in_progress: {
    label: "In Progress",
    glyph: "◐",
    color: "#22d3ee",
    glow: "0 0 16px rgba(34, 211, 238, 0.32)",
    bg: "rgba(34, 211, 238, 0.13)",
    border: "rgba(34, 211, 238, 0.5)",
    dashed: true,
    animated: true,
  },
  blocked: {
    label: "Blocked",
    glyph: "▲",
    color: "#fb7185",
    glow: "0 0 14px rgba(251, 113, 133, 0.28)",
    bg: "rgba(251, 113, 133, 0.14)",
    border: "rgba(251, 113, 133, 0.5)",
    dashed: true,
    animated: false,
  },
  todo: {
    label: "Not Started",
    glyph: "○",
    color: "#94a3b8",
    glow: "none",
    bg: "rgba(148, 163, 184, 0.08)",
    border: "rgba(148, 163, 184, 0.28)",
    dashed: true,
    animated: false,
  },
  canceled: {
    label: "Canceled",
    glyph: "×",
    color: "#64748b",
    glow: "none",
    bg: "rgba(100, 116, 139, 0.08)",
    border: "rgba(100, 116, 139, 0.25)",
    dashed: true,
    animated: false,
  },
};

export const CATEGORY_META: Record<string, { label: string; color: string; bg: string }> = {
  characters: { label: "Character", color: "#fb7185", bg: "rgba(251, 113, 133, 0.14)" },
  places: { label: "Place", color: "#34d399", bg: "rgba(52, 211, 153, 0.14)" },
  tech: { label: "Tech", color: "#22d3ee", bg: "rgba(34, 211, 238, 0.14)" },
  creatures: { label: "Creature", color: "#f59e0b", bg: "rgba(245, 158, 11, 0.14)" },
  events: { label: "Event", color: "#a78bfa", bg: "rgba(167, 139, 250, 0.14)" },
  project: { label: "Project", color: "#eab308", bg: "rgba(234, 179, 8, 0.14)" },
  gallery: { label: "Gallery", color: "#38bdf8", bg: "rgba(56, 189, 248, 0.14)" },
  news: { label: "News", color: "#c084fc", bg: "rgba(192, 132, 252, 0.14)" },
  page: { label: "Page", color: "#60a5fa", bg: "rgba(96, 165, 250, 0.14)" },
  report: { label: "Report", color: "#f472b6", bg: "rgba(244, 114, 182, 0.14)" },
  task: { label: "Task", color: "#2dd4bf", bg: "rgba(45, 212, 191, 0.14)" },
  record: { label: "Record", color: "#a3e635", bg: "rgba(163, 230, 53, 0.14)" },
  note: { label: "Note", color: "#cbd5e1", bg: "rgba(148, 163, 184, 0.14)" },
  media: { label: "Media", color: "#38bdf8", bg: "rgba(56, 189, 248, 0.14)" },
  link: { label: "Drive", color: "#34d399", bg: "rgba(52, 211, 153, 0.14)" },
  diagram: { label: "Diagram", color: "#a78bfa", bg: "rgba(167, 139, 250, 0.14)" },
};

export function categoryMeta(category?: string) {
  return (category && CATEGORY_META[category]) || { label: category || "Item", color: "#94a3b8", bg: "rgba(148, 163, 184, 0.14)" };
}

export const FRAME_COLORS = ["#22d3ee", "#eab308", "#a78bfa", "#34d399", "#fb7185", "#64748b"];
