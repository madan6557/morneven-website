import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Bot, Link2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { BotContentApiTokens } from "@/components/BotContentApiTokens";
import { useAuth } from "@/contexts/AuthContext";
import { canAccessOwnedBotManager } from "@/lib/pl";
import { apiRequest } from "@/services/restClient";

const api = "/bot-manager/owned";
const runtimes = { openclaw: "OpenClaw", zeroclaw: "ZeroClaw", nanobot: "Nanobot" } as const;
type RuntimeKind = keyof typeof runtimes;
type Config = { files: { path: string; text: string }[]; schedules: { name: string; schedule: string; prompt: string }[] };
type BotSettings = { name: string; description: string; loreCharacterId: string | null; telegramOwnerUserId: string | null;
  allowMemberChat: boolean; allowContent: boolean; config: Config };
type MemberBot = BotSettings & { id: string; runtime: RuntimeKind | null; active: boolean; paired: boolean; online: boolean; lastSeenAt: string | null };
type BotOverview = { bots: MemberBot[]; limit: number | null };
type Activity = { id: string; action: string; createdAt: string; metadata?: { command?: string; method?: string; target?: string; status?: number; ownerUsername?: string; requesterUsername?: string } };
const emptySettings: BotSettings = { name: "", description: "", loreCharacterId: null, telegramOwnerUserId: null, allowMemberChat: false, allowContent: false, config: { files: [], schedules: [] } };

const toSettings = ({ name, description, loreCharacterId, telegramOwnerUserId, allowMemberChat, allowContent, config }: MemberBot): BotSettings =>
  ({ name, description, loreCharacterId, telegramOwnerUserId, allowMemberChat, allowContent, config });

export default function OwnedBotManagerPage() {
  const { isAuthenticated, personnelLevel, role, userId, username } = useAuth();
  if (!isAuthenticated || !canAccessOwnedBotManager(personnelLevel, role)) {
    return <section className="mx-auto max-w-6xl space-y-2 p-4 md:p-6">
      <h1 className="font-display text-xl text-primary">Bot Manager</h1>
      <p className="text-sm text-muted-foreground">Bot Manager tersedia untuk member aktif mulai PL3.</p>
    </section>;
  }
  const ownerKey = userId ?? username;
  return <OwnedBotManager key={ownerKey} ownerKey={ownerKey} />;
}

function OwnedBotManager({ ownerKey }: { ownerKey: string }) {
  const overviewQuery = useQuery({
    queryKey: ["owned-bots", ownerKey, "overview"],
    queryFn: ({ signal }) => apiRequest<BotOverview>(`${api}/overview`, { signal }),
    refetchInterval: 8000, gcTime: 0,
  });
  const overview = overviewQuery.data;
  const { data: characters = [] } = useQuery({
    queryKey: ["owned-bots", ownerKey, "lore-characters"],
    queryFn: ({ signal }) => apiRequest<{ id: string; name: string }[]>(`${api}/lore-characters`, { signal }),
    staleTime: 30_000,
  });
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [settings, setSettings] = useState<BotSettings>(emptySettings);
  const [configText, setConfigText] = useState("");
  const [pairing, setPairing] = useState<{ code: string; expiresAt: string } | null>(null);
  const [runtime, setRuntime] = useState<RuntimeKind>("zeroclaw");
  const activityQuery = useQuery({
    queryKey: ["owned-bots", ownerKey, "activity", selectedId],
    queryFn: ({ signal }) => apiRequest<Activity[]>(`${api}/${selectedId}/activity`, { signal }),
    enabled: Boolean(selectedId), refetchInterval: 10_000, gcTime: 0,
  });
  const [feedback, setFeedback] = useState<string | null>(null);
  const activity = activityQuery.data ?? [];
  const [busy, setBusy] = useState(false);
  const bots = overview?.bots ?? [];
  const selected = bots.find(bot => bot.id === selectedId);
  const canPair = Boolean(overview && (overview.limit === null || bots.length < overview.limit));

  const choose = (bot?: MemberBot) => {
    setSelectedId(bot?.id ?? null);
    const values = bot ? toSettings(bot) : emptySettings;
    setSettings(values);
    setConfigText(JSON.stringify(values.config, null, 2));
    setPairing(null);
    setFeedback(null);
  };
  const update = <K extends keyof BotSettings>(key: K, value: BotSettings[K]) => setSettings(previous => ({ ...previous, [key]: value }));
  const perform = async (fn: () => Promise<unknown>, success: string) => {
    setBusy(true);
    try { await fn(); await overviewQuery.refetch(); setFeedback(success); }
    catch (error) {
      setFeedback(error instanceof Error ? error.message : "Permintaan gagal.");
      void overviewQuery.refetch();
    }
    finally { setBusy(false); }
  };
  const save = () => perform(async () => {
    if (!selected) return;
    const config = configText ? JSON.parse(configText) as Config : emptySettings.config;
    const bot = await apiRequest<MemberBot>(`${api}/${selected.id}`, { method: "PATCH", body: { ...settings, config } });
    choose(bot);
  }, "Pengaturan tersimpan.");

  const pairingCode = pairing && <div className="space-y-2 rounded border p-3 text-sm">
    <p>Masukkan kode ini ke konektor runtime. Berlaku sampai {new Date(pairing.expiresAt).toLocaleTimeString()}.</p>
    <Input aria-label="Kode pairing" value={pairing.code} readOnly onFocus={event => event.target.select()} className="font-mono" />
    {!selected && <Button variant="outline" type="button" disabled={busy} onClick={() => void overviewQuery.refetch()}>Perbarui status</Button>}
  </div>;

  return <section aria-labelledby="bot-manager-title" className="mx-auto max-w-6xl space-y-6 p-4 sm:p-6 lg:p-8">
    <header className="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h1 id="bot-manager-title" className="flex items-center gap-2 font-display text-xl text-primary"><Bot className="h-5 w-5" /> Bot Manager</h1>
        {overview && <p className="mt-1 text-sm text-muted-foreground">
          {overview.limit === null ? `${bots.length} bot terdaftar · Tanpa batas` : `${bots.length} dari ${overview.limit} bot terdaftar`}
        </p>}
      </div>
      {selected && <Button variant="outline" disabled={busy || !canPair} onClick={() => choose()}><Link2 className="mr-2 h-4 w-4" /> Pair runtime</Button>}
    </header>
    <div className="grid items-start gap-4 md:grid-cols-[minmax(11rem,14rem)_minmax(0,1fr)] lg:gap-6">
      <nav aria-label="Bot milikku" className="min-w-0 space-y-1 rounded-lg border bg-card p-2">
        {bots.length === 0 && <p role="status" className="p-2 text-sm text-muted-foreground">{overviewQuery.isPending ? "Memuat bot…" : overviewQuery.isError ? "Bot gagal dimuat." : "Belum ada runtime yang dipasangkan."}</p>}
        {overviewQuery.isError && !overview && <Button variant="ghost" onClick={() => void overviewQuery.refetch()}>Coba lagi</Button>}
        {bots.map(bot => <Button key={bot.id} disabled={busy} onClick={() => choose(bot)} aria-current={selectedId === bot.id ? "true" : undefined}
          variant={selectedId === bot.id ? "secondary" : "ghost"} className="h-11 w-full justify-between gap-2">
          <span className="truncate">{bot.name}</span><span className="text-xs text-muted-foreground">{!bot.active ? "Nonaktif" : bot.online ? "Online" : "Offline"}</span>
        </Button>)}
      </nav>
      <section className="min-w-0 space-y-5 rounded-lg border bg-card p-4 sm:p-6">
        <div className="flex flex-wrap items-center gap-2"><h2 className="font-medium">{selected?.name ?? "Pair runtime"}</h2>
          {selected && <Badge variant="outline">{selected.paired ? selected.online ? "Runtime online" : "Runtime offline" : "Belum dipasangkan"}</Badge>}
        </div>
        {overview && !selected && !canPair && <p className="text-sm text-muted-foreground">Kuota sudah penuh. Pilih bot yang terdaftar untuk mengubah pengaturannya.</p>}
        {!selected && (canPair || pairing) && <section className="space-y-3">
          <p className="text-sm text-muted-foreground">Pilih runtime yang sudah berjalan dan pasangkan dengan konektor Morneven. Setelah terhubung, pilih runtime dari daftar untuk mengelola botnya.</p>
          <label className="block max-w-xs space-y-1 text-sm">Jenis runtime
            <select className="block w-full rounded border bg-background p-2" value={runtime} disabled={busy}
              onChange={event => { setRuntime(event.target.value as RuntimeKind); setPairing(null); }}>
              {Object.entries(runtimes).map(([kind, name]) => <option key={kind} value={kind}>{name}</option>)}
            </select>
          </label>
          <Button type="button" disabled={busy || !canPair} onClick={() => void perform(async () => {
            setPairing(await apiRequest(`${api}/runtime-pairing`, { method: "POST", body: { runtime } }));
          }, "Kode pairing siap digunakan.")}><Link2 className="mr-2 h-4 w-4" /> Buat kode pairing</Button>
          {pairingCode}
        </section>}
        {selected && <form className="space-y-4" onSubmit={event => { event.preventDefault(); void save(); }}>
          <label className="block space-y-1 text-sm">Nama<Input required minLength={2} maxLength={80} value={settings.name} onChange={event => update("name", event.target.value)} /></label>
          <label className="block space-y-1 text-sm">Deskripsi<Textarea maxLength={1200} value={settings.description} onChange={event => update("description", event.target.value)} /></label>
          <label className="block space-y-1 text-sm">Karakter Lore buatanmu
            <select className="block w-full rounded border bg-background p-2" value={settings.loreCharacterId ?? ""} onChange={event => update("loreCharacterId", event.target.value || null)}>
              <option value="">Personality baru</option>{characters.map(character => <option key={character.id} value={character.id}>{character.name}</option>)}
            </select>
          </label>
          <label className="block space-y-1 text-sm">Owner Telegram User ID<Input inputMode="numeric" pattern="[1-9][0-9]{0,15}" value={settings.telegramOwnerUserId ?? ""} onChange={event => update("telegramOwnerUserId", event.target.value || null)} /></label>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={settings.allowMemberChat} onChange={event => update("allowMemberChat", event.target.checked)} /> Izinkan member mengajak bot bicara</label>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={settings.allowContent} onChange={event => update("allowContent", event.target.checked)} /> Izinkan pengelolaan konten lewat bot</label>
          <details className="text-sm"><summary className="cursor-pointer">File personality dan jadwal runtime</summary>
            <Textarea aria-label="Konfigurasi runtime JSON" className="mt-2 min-h-36 font-mono text-xs" value={configText} placeholder={JSON.stringify(emptySettings.config, null, 2)} onChange={event => setConfigText(event.target.value)} />
          </details>
          <Button disabled={busy} type="submit">Simpan</Button>
        </form>}
        {selected && <section className="space-y-3 border-t pt-4">
          <h3 className="font-medium">{selected.runtime ? runtimes[selected.runtime] : "Runtime"}</h3>
          {selected.lastSeenAt && <p className="text-xs text-muted-foreground">Terakhir terhubung {new Date(selected.lastSeenAt).toLocaleString()}</p>}
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" disabled={busy} onClick={() => void perform(() => apiRequest(`${api}/${selected.id}/active`, { method: "PUT", body: { active: !selected.active } }), selected.active ? "Bot dinonaktifkan." : "Bot aktif.")}>{selected.active ? "Nonaktifkan" : "Aktifkan"}</Button>
            <Button variant="outline" disabled={busy} onClick={() => void perform(async () => setPairing(await apiRequest(`${api}/${selected.id}/pairing`, { method: "POST" })), "Kode pairing dibuat.") }><Link2 className="mr-2 h-4 w-4" /> {selected.paired ? "Pasangkan ulang" : "Buat kode pairing"}</Button>
            {selected.paired && <Button variant="ghost" disabled={busy} onClick={() => void perform(async () => { await apiRequest(`${api}/${selected.id}/connection`, { method: "DELETE" }); setPairing(null); }, "Koneksi dicabut.")}>Cabut koneksi</Button>}
            <Button variant="ghost" disabled={busy} onClick={() => void perform(async () => {
              const archive = await apiRequest(`${api}/${selected.id}/backup`);
              const url = URL.createObjectURL(new Blob([JSON.stringify(archive, null, 2)], { type: "application/json" }));
              const link = document.createElement("a"); link.href = url; link.download = `morneven-bot-${selected.id}.json`; link.click();
              window.setTimeout(() => URL.revokeObjectURL(url), 1000);
            }, "Cadangan diunduh.")}>Unduh cadangan</Button>
          </div>
          {pairingCode}
        </section>}
        {selected && <BotContentApiTokens key={selected.id} ownerKey={ownerKey} botId={selected.id} allowContent={selected.allowContent} />}
        {selected && <label className="block border-t pt-3 text-sm">Muat pengaturan cadangan
          <Input type="file" accept="application/json,.json" onChange={event => {
            const file = event.target.files?.[0];
            if (!file) return;
            if (file.size > 512_000) { setFeedback("Ukuran cadangan melebihi batas 512 KB."); return; }
            void file.text().then(text => {
              const backup = JSON.parse(text);
              if (backup.version !== 1 || typeof backup.name !== "string" || !backup.config) throw new Error("Cadangan tidak valid.");
              setSettings(settings => ({ ...settings, name: backup.name, description: backup.description ?? "", loreCharacterId: backup.loreCharacterId ?? null,
                telegramOwnerUserId: backup.telegramOwnerUserId ?? null }));
              setConfigText(JSON.stringify(backup.config, null, 2));
              setFeedback("Periksa pengaturan cadangan, lalu simpan.");
            }).catch(() => setFeedback("Cadangan tidak valid."));
          }} />
        </label>}
        <p role="status" className="text-sm text-muted-foreground empty:sr-only">{feedback}</p>
        {selected && <section className="border-t pt-4"><h3 className="font-medium">Aktivitas bot</h3>
          {activity.length === 0 && <p role="status" className="mt-2 text-sm text-muted-foreground">{activityQuery.isPending ? "Memuat aktivitas…" : activityQuery.isError ? "Aktivitas gagal dimuat." : "Belum ada aktivitas."}</p>}
          {activityQuery.isError && !activity.length && <Button variant="ghost" onClick={() => void activityQuery.refetch()}>Muat ulang aktivitas</Button>}
          <ul className="divide-y">{activity.map(entry => <li key={entry.id} className="space-y-0.5 py-2 text-sm">
            <p>{entry.action} {entry.metadata?.status} <span className="text-xs text-muted-foreground">{new Date(entry.createdAt).toLocaleString()}</span></p>
            {entry.metadata?.ownerUsername && <p className="text-xs text-muted-foreground">Owner {entry.metadata.ownerUsername} · Pengirim {entry.metadata.requesterUsername}</p>}
            {entry.metadata?.target && <p className="break-words text-xs">{entry.metadata.method} {entry.metadata.target}</p>}
            {entry.metadata?.command && <p className="break-words text-xs text-muted-foreground">{entry.metadata.command}</p>}
          </li>)}</ul>
        </section>}
      </section>
    </div>
  </section>;
}
