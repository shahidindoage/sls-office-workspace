import { StaffPicker } from "@/components/StaffPicker";
import { Field } from "@/components/ui/field";
import { STAFF_ROLES, TEAM_LEAD_ROLES, useActiveStaff } from "@/modules/staff/api";
import type { ClientTeamInput } from "../api";

export interface TeamFormValues {
  /** Staff ids, "" for none. */
  partnerStaffId: string;
  tlStaffId: string;
  defaultTmStaffId: string;
}

export const emptyTeamForm: TeamFormValues = {
  partnerStaffId: "",
  tlStaffId: "",
  defaultTmStaffId: "",
};

/** Create: an unassigned role is left out, so the server applies its defaults. */
export function teamFormToCreate(values: TeamFormValues): ClientTeamInput {
  return {
    partnerStaffId: values.partnerStaffId || undefined,
    tlStaffId: values.tlStaffId || undefined,
    defaultTmStaffId: values.defaultTmStaffId || undefined,
  };
}

/** Update: an unassigned role is cleared (null). */
export function teamFormToUpdate(values: TeamFormValues): ClientTeamInput {
  return {
    partnerStaffId: values.partnerStaffId || null,
    tlStaffId: values.tlStaffId || null,
    defaultTmStaffId: values.defaultTmStaffId || null,
  };
}

interface TeamFieldsProps {
  /** Tells the three pickers' ids apart when more than one set is on a page. */
  idPrefix: string;
  value: TeamFormValues;
  onChange: (value: TeamFormValues) => void;
  disabled?: boolean;
  /** The client being edited, so someone assigned who has since left stays selectable. */
  current?: {
    partnerStaffId: string | null;
    partnerName: string | null;
    tlStaffId: string | null;
    tlName: string | null;
    defaultTmStaffId: string | null;
    defaultTmName: string | null;
  };
}

/** Who the client is assigned to: the Partner who owns it, the Manager (TL) who handles it and the Team Member who gets new work by default. */
export function TeamFields({ idPrefix, value, onChange, disabled, current }: TeamFieldsProps) {
  const active = useActiveStaff();
  const set = (key: keyof TeamFormValues, staffId: string) => onChange({ ...value, [key]: staffId });

  // Keep an assigned person selectable, shown as inactive, if they are no longer in the active list.
  const optionFor = (id: string | null | undefined, name: string | null | undefined) =>
    id && name && active.isSuccess && !active.data.data.some((member) => member.id === id)
      ? { id, fullName: name }
      : undefined;

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
      <Field label="Partner" htmlFor={`${idPrefix}partnerStaffId`} hint="Owns the relationship.">
        <StaffPicker
          id={`${idPrefix}partnerStaffId`}
          roles={["PARTNER"]}
          value={value.partnerStaffId}
          onChange={(staffId) => set("partnerStaffId", staffId)}
          disabled={disabled}
          inactiveOption={optionFor(current?.partnerStaffId, current?.partnerName)}
        />
      </Field>
      <Field label="Manager (TL)" htmlFor={`${idPrefix}tlStaffId`} hint="Handles the work and reviews it.">
        <StaffPicker
          id={`${idPrefix}tlStaffId`}
          roles={TEAM_LEAD_ROLES}
          value={value.tlStaffId}
          onChange={(staffId) => set("tlStaffId", staffId)}
          disabled={disabled}
          inactiveOption={optionFor(current?.tlStaffId, current?.tlName)}
        />
      </Field>
      <Field
        label="Default Team Member"
        htmlFor={`${idPrefix}defaultTmStaffId`}
        hint="New work is assigned here first."
      >
        <StaffPicker
          id={`${idPrefix}defaultTmStaffId`}
          roles={STAFF_ROLES}
          value={value.defaultTmStaffId}
          onChange={(staffId) => set("defaultTmStaffId", staffId)}
          disabled={disabled}
          inactiveOption={optionFor(current?.defaultTmStaffId, current?.defaultTmName)}
        />
      </Field>
    </div>
  );
}
