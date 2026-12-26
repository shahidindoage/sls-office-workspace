import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { formatIst } from "@/lib/date";
import type { Client } from "../api";
import { Detail } from "./ClientForm";
import { TeamFields, type TeamFormValues } from "./TeamFields";

interface TeamTabProps {
  client: Client;
  canEdit: boolean;
  saving: boolean;
  onSave: (values: TeamFormValues) => void;
}

/** Who the client is assigned to: Partner, Manager (TL) and the default Team Member. */
export function TeamTab({ client, canEdit, saving, onSave }: TeamTabProps) {
  const [team, setTeam] = useState<TeamFormValues>({
    partnerStaffId: client.partnerStaffId ?? "",
    tlStaffId: client.tlStaffId ?? "",
    defaultTmStaffId: client.defaultTmStaffId ?? "",
  });

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    onSave(team);
  };

  return (
    <div className="flex flex-col gap-4">
      {canEdit ? (
        <form className="flex flex-col gap-4" onSubmit={handleSubmit}>
          <TeamFields idPrefix="team-" value={team} onChange={setTeam} current={client} disabled={saving} />
          <div>
            <Button type="submit" size="sm" disabled={saving}>
              {saving ? "Saving…" : "Save team"}
            </Button>
          </div>
        </form>
      ) : (
        <dl className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <Detail label="Partner" value={client.partnerName} />
          <Detail label="Manager (TL)" value={client.tlName} />
          <Detail label="Default Team Member" value={client.defaultTmName} />
        </dl>
      )}

      <dl className="grid grid-cols-1 gap-3 border-t pt-4 sm:grid-cols-3">
        <Detail label="Client since" value={formatIst(client.createdAt, false)} />
        {client.archivedAt ? <Detail label="Archived on" value={formatIst(client.archivedAt, false)} /> : null}
      </dl>
    </div>
  );
}
