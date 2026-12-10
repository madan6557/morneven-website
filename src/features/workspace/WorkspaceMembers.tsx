import { useState } from "react";
import { Button } from "@/components/ui/button";
import { input, label, surface } from "./LayoutRenderer";
import type { Catalog, Members, MembershipRole } from "./types";

export function WorkspaceMembers({ initial, catalog, save }: { initial: Members; catalog: Catalog; save: (members: Members) => void }) {
  const [members, setMembers] = useState(initial);
  const [username, setUsername] = useState("");
  const [team, setTeam] = useState("");
  const [role, setRole] = useState<MembershipRole>("editor");
  function replacePerson(name: string, next?: MembershipRole) {
    setMembers({ ...members, people: [...members.people.filter((entry) => entry.username !== name), ...(next ? [{ username: name, role: next }] : [])] });
  }
  function replaceTeam(id: string, next?: MembershipRole) {
    setMembers({ ...members, teams: [...members.teams.filter((entry) => entry.id !== id), ...(next ? [{ id, role: next }] : [])] });
  }
  return <div className={surface + " space-y-4"}>
    <h2 className="font-semibold">Project access</h2>
    <div className="grid gap-3 sm:grid-cols-2">
      <label className={label}>Person <select aria-label="Person" className={input} value={username} onChange={(e) => setUsername(e.target.value)}><option value="">Choose personnel</option>{catalog.people.map((name) => <option key={name}>{name}</option>)}</select></label>
      <label className={label}>Team <select aria-label="Team" className={input} value={team} onChange={(e) => setTeam(e.target.value)}><option value="">Choose team</option>{catalog.teams.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
      <label className={label}>Role <select aria-label="Role" className={input} value={role} onChange={(e) => setRole(e.target.value as MembershipRole)}><option value="editor">Editor</option><option value="viewer">Reader</option></select></label>
      <div className="flex flex-wrap items-end gap-2">
        <Button type="button" variant="outline" disabled={!username} onClick={() => { replacePerson(username, role); setUsername(""); }}>Add person</Button>
        <Button type="button" variant="outline" disabled={!team} onClick={() => { replaceTeam(team, role); setTeam(""); }}>Add team</Button>
      </div>
    </div>
    <ul className="divide-y divide-border">{members.people.map((item) => <li className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm" key={item.username}><span className="min-w-0 break-words">{item.username} · {item.role}</span><Button type="button" variant="ghost" size="sm" onClick={() => replacePerson(item.username)}>Remove</Button></li>)}
      {members.teams.map((item) => <li className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm" key={item.id}><span className="min-w-0 break-words">{catalog.teams.find((team) => team.id === item.id)?.name ?? "Team"} · {item.role}</span><Button type="button" variant="ghost" size="sm" onClick={() => replaceTeam(item.id)}>Remove</Button></li>)}</ul>
    <Button type="button" disabled={JSON.stringify(initial.people) === JSON.stringify(members.people) && JSON.stringify(initial.teams) === JSON.stringify(members.teams)} onClick={() => save(members)}>Save access</Button>
  </div>;
}
