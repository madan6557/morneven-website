import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { apiRequest, getApiBaseUrl } from "@/services/restClient";

type Scope = "read" | "manage";
type Token = { id: string; name: string; scope: Scope; expiresAt: string; lastUsedAt: string | null };
const scopeLabels = { read: "Baca konten", manage: "Baca dan kelola konten" };
const date = (value: string) => new Date(value).toLocaleString();

export function BotContentApiTokens({ ownerKey, botId, allowContent }: { ownerKey: string; botId: string; allowContent: boolean }) {
  const path = `/bot-manager/owned/${botId}/api-tokens`;
  const tokens = useQuery({
    queryKey: ["owned-bots", ownerKey, botId, "api-tokens"],
    queryFn: ({ signal }) => apiRequest<Token[]>(path, { signal }),
    gcTime: 0,
  });
  const [name, setName] = useState("");
  const [scope, setScope] = useState<Scope>("read");
  const [expiresInDays, setExpiresInDays] = useState(30);
  const [issued, setIssued] = useState<{ id: string; token: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState("");
  const endpoint = new URL("/v1/bot-api/content", new URL(getApiBaseUrl(), window.location.origin)).href;

  const createToken = async () => {
    setBusy(true);
    setIssued(null);
    setFeedback("");
    try {
      const result = await apiRequest<Token & { token: string }>(path, {
        method: "POST", body: { name: name.trim(), scope, expiresInDays },
      });
      setIssued({ id: result.id, token: result.token });
      setName("");
      await tokens.refetch();
    } catch (error) {
      setFeedback(error instanceof Error ? error.message : "Token gagal dibuat.");
    } finally { setBusy(false); }
  };

  const revokeToken = async (id: string) => {
    setBusy(true);
    setFeedback("");
    try {
      await apiRequest(`${path}/${id}`, { method: "DELETE" });
      setIssued(current => current?.id === id ? null : current);
      await tokens.refetch();
      setFeedback("Token dicabut.");
    } catch (error) {
      setFeedback(error instanceof Error ? error.message : "Token gagal dicabut.");
    } finally { setBusy(false); }
  };

  return <section className="space-y-3 border-t pt-4">
    <h3 className="font-medium">Token API konten</h3>
    <p className="break-all font-mono text-xs text-muted-foreground">{endpoint}</p>
    <p className="text-sm text-muted-foreground">Kirim token sebagai <code>Authorization: Bearer</code>. Sertakan <code>Idempotency-Key</code> untuk perubahan konten.</p>
    {!allowContent && <p className="text-sm text-muted-foreground">Aktifkan izin pengelolaan konten pada bot dan simpan pengaturannya untuk membuat token.</p>}
    {allowContent && <form className="flex flex-wrap items-end gap-2" onSubmit={event => {
      event.preventDefault();
      if (name.trim()) void createToken();
    }}>
      <label className="block space-y-1 text-sm">Nama token
        <Input value={name} maxLength={80} required onChange={event => setName(event.target.value)} />
      </label>
      <label className="block space-y-1 text-sm">Izin token
        <select className="block h-10 rounded-md border bg-background px-2" value={scope}
          onChange={event => setScope(event.target.value === "manage" ? "manage" : "read")}>
          <option value="read">{scopeLabels.read}</option>
          <option value="manage">{scopeLabels.manage}</option>
        </select>
      </label>
      <label className="block space-y-1 text-sm">Masa berlaku
        <select className="block h-10 rounded-md border bg-background px-2" value={expiresInDays}
          onChange={event => setExpiresInDays(Number(event.target.value))}>
          {[7, 30, 90].map(days => <option key={days} value={days}>{days} hari</option>)}
        </select>
      </label>
      <Button type="submit" variant="outline" disabled={busy || !name.trim()}>Buat token</Button>
    </form>}
    {issued && <div className="space-y-2 rounded border p-3 text-sm">
      <label className="block space-y-1">Salin token ini sekarang. Token hanya ditampilkan sekali.
        <Input aria-label="Token API baru" value={issued.token} readOnly onFocus={event => event.target.select()} className="font-mono" />
      </label>
      <Button type="button" variant="ghost" onClick={() => setIssued(null)}>Tutup</Button>
    </div>}
    {tokens.isError && <p role="status" className="text-sm text-destructive">Daftar token gagal dimuat. <Button variant="link" size="sm" onClick={() => void tokens.refetch()}>Coba lagi</Button></p>}
    {(tokens.data?.length ?? 0) > 0 && <ul className="divide-y">
      {tokens.data?.map(token => <li key={token.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
        <div className="min-w-0 break-words">
          <p>{token.name} · {scopeLabels[token.scope]}</p>
          <p className="text-xs text-muted-foreground">Kedaluwarsa {date(token.expiresAt)}
            {token.lastUsedAt && ` · Terakhir dipakai ${date(token.lastUsedAt)}`}</p>
        </div>
        <Button type="button" size="sm" variant="outline" disabled={busy}
          aria-label={`Cabut token ${token.name}`} onClick={() => void revokeToken(token.id)}>Cabut</Button>
      </li>)}
    </ul>}
    {feedback && <p role="status" className="text-sm text-muted-foreground">{feedback}</p>}
  </section>;
}
