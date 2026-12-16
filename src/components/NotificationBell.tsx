import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { Bell, Check, Trash2, AlertTriangle, Info, Settings as SettingsIcon, AtSign, ClipboardList, Loader2 } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import {
  listNotificationsRemote,
  unreadCountRemote,
  markRead,
  markAllRead,
  clearAll,
  subscribeNotifications,
} from "@/services/notificationsApi";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

const KIND_ICON = {
  warning: AlertTriangle,
  info: Info,
  system: SettingsIcon,
  mention: AtSign,
  request: ClipboardList,
} as const;

const KIND_COLOR = {
  warning: "text-destructive",
  info: "text-primary",
  system: "text-muted-foreground",
  mention: "text-accent-yellow",
  request: "text-accent-orange",
} as const;

export default function NotificationBell() {
  const { userId, username, isAuthenticated } = useAuth();
  if (!isAuthenticated) return null;
  return <AccountNotifications key={userId ?? username} viewerKey={userId ?? username} username={username} />;
}

function AccountNotifications({ viewerKey, username }: { viewerKey: string; username: string }) {
  const [open, setOpen] = useState(false);
  const [actionError, setActionError] = useState("");
  const followedReview = useRef(false);
  const client = useQueryClient();
  const countKey = ["notification-bell", viewerKey, "count"];
  const countQuery = useQuery({ queryKey: countKey, queryFn: () => unreadCountRemote(username), staleTime: 15_000, retry: false });
  const list = useQuery({
    queryKey: ["notification-bell", viewerKey, "list"],
    queryFn: () => listNotificationsRemote(username, 30),
    enabled: open,
    staleTime: 15_000,
    retry: false,
  });

  useEffect(() => {
    let timer: number | undefined;
    let hintedCount: number | undefined;
    const unsubscribe = subscribeNotifications(detail => {
      hintedCount = detail?.unreadTotal;
      if (timer !== undefined) return;
      timer = window.setTimeout(() => {
        timer = undefined;
        const key = ["notification-bell", viewerKey, "count"];
        if (hintedCount === undefined) void client.invalidateQueries({ queryKey: key });
        else client.setQueryData(key, hintedCount);
        hintedCount = undefined;
        void client.invalidateQueries({ queryKey: ["notification-bell", viewerKey, "list"] });
      }, 100);
    });
    return () => {
      unsubscribe();
      window.clearTimeout(timer);
    };
  }, [client, viewerKey]);

  function runAction(action: () => Promise<void>) {
    setActionError("");
    void action().catch(() => setActionError("Notification could not be updated. Try again."));
  }

  const count = countQuery.data ?? 0;
  const items = list.data ?? [];
  const rowClass = "flex w-full items-start gap-3 px-4 py-3 text-left hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring motion-safe:transition-colors";
  const actionClass = "grid size-11 place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-safe:transition-colors";

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button type="button"
          className="group relative flex size-10 items-center justify-center rounded-md border bg-card hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-safe:transition-colors"
          aria-label={count ? "Notifications, " + count + " unread" : "Notifications"}>
          <Bell aria-hidden="true" className="size-4 motion-safe:transition-transform motion-safe:group-hover:-rotate-6 motion-safe:group-data-[state=open]:rotate-0" />
          {count > 0 && (
            <span aria-hidden="true" key={count} className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-destructive px-1 font-display text-[10px] text-destructive-foreground motion-safe:animate-in motion-safe:fade-in-0 motion-safe:zoom-in-90 motion-safe:duration-150">
              {count > 9 ? "9+" : count}
            </span>
          )}
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" collisionPadding={8} onCloseAutoFocus={event => {
        if (followedReview.current) event.preventDefault();
        followedReview.current = false;
      }} className="flex max-h-[min(29rem,var(--radix-popover-content-available-height))] w-[22rem] max-w-[calc(100vw-1rem)] flex-col overflow-hidden rounded-lg p-0 motion-reduce:!animate-none">
        <div className="flex items-center justify-between gap-2 border-b px-4 py-1.5">
          <p className="text-sm font-semibold">Notifications</p>
          <div className="flex gap-1">
            <button type="button" onClick={() => runAction(() => markAllRead(username))} className={actionClass}
              aria-label="Mark all read" title="Mark all read">
              <Check aria-hidden="true" className="size-4" />
            </button>
            <button type="button" onClick={() => runAction(() => clearAll(username))} className={cn(actionClass, "hover:text-destructive")}
              aria-label="Clear all" title="Clear all">
              <Trash2 aria-hidden="true" className="size-4" />
            </button>
          </div>
        </div>
        {actionError && <p role="alert" className="border-b px-4 py-2 text-sm text-destructive">{actionError}</p>}
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
          {list.isPending ? (
            <p role="status" className="flex items-center justify-center gap-2 p-6 text-sm text-muted-foreground">
              <Loader2 aria-hidden="true" className="size-4 motion-safe:animate-spin" /> Loading notifications…
            </p>
          ) : list.isError && !items.length ? (
            <div className="space-y-2 p-5 text-center text-sm">
              <p role="status">Notifications could not be loaded.</p>
              <button type="button" className="min-h-11 rounded-md px-3 underline hover:bg-muted" onClick={() => void list.refetch()}>Try again</button>
            </div>
          ) : !items.length ? (
            <p className="p-6 text-center text-sm text-muted-foreground">No notifications.</p>
          ) : (
            <ul className="divide-y divide-border">
              {items.slice(0, 30).map(notification => {
                const { id, kind, read, title, body, createdAt, sender, link } = notification;
                const Icon = KIND_ICON[kind] ?? Info;
                const inner = <>
                  <Icon aria-hidden="true" className={cn("mt-0.5 size-4 shrink-0", KIND_COLOR[kind])} />
                  <span className="min-w-0 flex-1 space-y-1">
                    <span className={cn("block break-words text-sm leading-snug", !read && "font-semibold")}>{title}</span>
                    {body && <span className="line-clamp-2 break-words text-xs leading-relaxed text-muted-foreground">{body}</span>}
                    <span className="block break-words text-xs text-muted-foreground">
                      <time dateTime={createdAt}>{new Date(createdAt).toLocaleString()}</time> · {sender ?? "system"}
                    </span>
                  </span>
                  {!read && <><span className="sr-only">Unread</span><span aria-hidden="true" className="mt-1.5 size-2 shrink-0 rounded-full bg-primary" /></>}
                </>;
                const className = cn(rowClass, !read && "bg-primary/5");
                return <li key={id}>
                  {link ? <Link to={link} className={className} onClick={() => {
                    if (!read) runAction(() => markRead(id));
                    followedReview.current = link.startsWith("/management?tab=authorship&");
                    setOpen(false);
                  }}>{inner}</Link> : read ? <div className="flex items-start gap-3 px-4 py-3">{inner}</div> :
                    <button type="button" className={className} onClick={() => runAction(() => markRead(id))}>{inner}</button>}
                </li>;
              })}
            </ul>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
