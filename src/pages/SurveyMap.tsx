import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { getMapMarkers, getMapImageRemote } from "@/services/api";
import type { MapMarker, MapZoneStatus } from "@/types";
import { MapPin, ExternalLink } from "lucide-react";
import { ContentState } from "@/components/ContentState";
import { FieldSheet, StageControls, ZONE_LIST, ZONES, ZonePin, useStage } from "./atlas/FieldStage";

export default function MapPage() {
  const [markers, setMarkers] = useState<MapMarker[]>([]);
  const [mapImage, setMapImage] = useState<string>("");
  const [activeMarker, setActiveMarker] = useState<MapMarker | null>(null);
  const [filter, setFilter] = useState<MapZoneStatus | "all">("all");
  const [mapStatus, setMapStatus] = useState<"loading" | "ready" | "error">("loading");
  const [mapError, setMapError] = useState("");
  const stage = useStage();

  const refresh = async () => {
    setMapStatus("loading");
    setMapError("");

    try {
      const [nextMarkers, nextMapImage] = await Promise.all([
        getMapMarkers(),
        getMapImageRemote(),
      ]);
      setMarkers(nextMarkers);
      setMapImage(nextMapImage);
      setMapStatus("ready");
    } catch (error) {
      setMarkers([]);
      setMapImage("");
      setMapStatus("error");
      setMapError(
        error instanceof Error
          ? error.message === "Failed to fetch"
            ? "Network request failed."
            : error.message
          : "The live map dataset could not be loaded.",
      );
    }
  };

  useEffect(() => {
    void refresh();
    const handleRefresh = () => { void refresh(); };
    window.addEventListener("morneven:map-changed", handleRefresh);
    return () => window.removeEventListener("morneven:map-changed", handleRefresh);
  }, []);

  const visible = filter === "all" ? markers : markers.filter((m) => m.status === filter);

  return (
    <div className="mx-auto max-w-7xl p-4 sm:p-6 md:p-8 space-y-4">
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div>
          <h1 className="font-display text-xl sm:text-2xl tracking-[0.1em] text-primary">Gemora map</h1>
          <div className="mecha-line w-32 mt-2" />
          <p className="text-sm font-body text-muted-foreground mt-2">Drag to pan. Select a marker for details.</p>
        </div>
      </div>

      {mapStatus === "error" && (
        <ContentState
          kind="error"
          title="Live map data unavailable"
          description={`Showing the base map. ${mapError}`}
          actionLabel="Retry"
          onAction={() => { void refresh(); }}
          className="bg-card/65"
        />
      )}

      {/* Filter */}
      <div className="flex flex-wrap gap-2">
        <button aria-pressed={filter === "all"} onClick={() => setFilter("all")} className={`px-3 py-2 text-xs font-display tracking-wider uppercase border rounded-sm transition-colors ${filter === "all" ? "bg-primary text-primary-foreground border-primary" : "border-border text-foreground/80 hover:bg-muted"}`}>All</button>
        {ZONE_LIST.map((s) => (
          <button key={s} aria-pressed={filter === s} onClick={() => setFilter(s)} className={`flex items-center gap-1.5 px-3 py-2 text-xs font-display tracking-wider uppercase border rounded-sm transition-colors ${filter === s ? "bg-primary text-primary-foreground border-primary" : "border-border text-foreground/80 hover:bg-muted"}`}>
            <span className={`h-2 w-2 rounded-full ${ZONES[s].color}`} />
            {ZONES[s].label}
          </button>
        ))}
      </div>

      {/* Map viewport */}
      <div className="relative hud-border bg-card overflow-hidden h-[60vh] sm:h-[70vh]">
        <StageControls stage={stage} />
        <div
          ref={stage.viewport}
          className="absolute inset-0 cursor-grab touch-none select-none active:cursor-grabbing"
          {...stage.handlers}
        >
          <FieldSheet stage={stage} image={mapImage}>
            {visible.map((m) => (
              <button
                key={m.id}
                data-map-control="true"
                onClick={() => setActiveMarker(m)}
                className="absolute h-0 w-0"
                style={{ left: `${m.x * 100}%`, top: `${m.y * 100}%` }}
                aria-label={m.name}
              >
                <ZonePin name={m.name} status={m.status} scale={stage.view.scale} selected={activeMarker?.id === m.id} />
              </button>
            ))}
          </FieldSheet>
        </div>

        {/* Active marker info card */}
        {activeMarker && (
          <div data-map-control="true" className="absolute bottom-3 left-3 right-3 sm:right-auto sm:max-w-sm z-30 hud-border bg-background/95 backdrop-blur p-4 space-y-2">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <MapPin className="h-4 w-4 text-primary flex-shrink-0" />
                <h3 className="font-heading text-sm tracking-wider text-foreground truncate">{activeMarker.name}</h3>
              </div>
              <button data-map-control="true" onClick={() => setActiveMarker(null)} className="text-muted-foreground hover:text-foreground text-xs">✕</button>
            </div>
            <div className="flex items-center gap-2">
              <span className={`h-2 w-2 rounded-full ${ZONES[activeMarker.status].color}`} />
              <span className="text-[10px] font-display tracking-wider uppercase text-muted-foreground">{ZONES[activeMarker.status].label} Zone</span>
            </div>
            <p className="text-xs font-body text-foreground/80">{activeMarker.description}</p>
            {activeMarker.loreLink && (
              <Link data-map-control="true" to={activeMarker.loreLink} className="inline-flex items-center gap-1 text-xs font-heading text-primary hover:underline">
                Open Wiki Entry <ExternalLink className="h-3 w-3" />
              </Link>
            )}
          </div>
        )}

        {mapStatus === "loading" && !mapImage && markers.length === 0 && (
          <div className="absolute inset-x-3 bottom-3 z-30 sm:inset-x-auto sm:right-3 sm:max-w-sm">
            <ContentState
              kind="loading"
              title="Loading map"
              compact
              className="bg-background/95 backdrop-blur"
            />
          </div>
        )}

        {mapStatus === "ready" && visible.length === 0 && (
          <div className="absolute inset-x-3 bottom-3 z-30 sm:inset-x-auto sm:right-3 sm:max-w-sm">
            <ContentState
              kind="empty"
              title={filter === "all" ? "No map markers yet" : "No markers match this filter"}
              actionLabel={filter === "all" ? undefined : "Show all zones"}
              onAction={() => setFilter("all")}
              compact
              className="bg-background/95 backdrop-blur"
            />
          </div>
        )}
      </div>
    </div>
  );
}
