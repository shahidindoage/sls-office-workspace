import { Select } from "@/components/ui/select";
import { ROLE_LABELS } from "@/lib/auth";
import { TEAM_LEAD_ROLES, useActiveStaff, type StaffMember, type StaffRole } from "@/modules/staff/api";

interface StaffPickerProps {
  id: string;
  /** Staff id, or "" for none. */
  value: string;
  onChange: (staffId: string) => void;
  /** Restrict the list to these roles. Defaults to team leads (Partner / Manager (TL)). */
  roles?: StaffRole[];
  excludeStaffId?: string;
  /** Shown as an extra option even though the person is not active — a team's TL who has since been deactivated. */
  inactiveOption?: { id: string; fullName: string };
  noneLabel?: string;
  required?: boolean;
  disabled?: boolean;
}

function optionLabel(member: StaffMember, withRole: boolean): string {
  const parts = [member.fullName];
  if (withRole) parts.push(ROLE_LABELS[member.role]);
  if (member.teamName) parts.push(member.teamName);
  return parts.join(" · ");
}

/**
 * Pick a staff member. Lists ACTIVE staff only, so an inactive staff member
 * can never be picked for new work.
 */
export function StaffPicker({
  id,
  value,
  onChange,
  roles = TEAM_LEAD_ROLES,
  excludeStaffId,
  inactiveOption,
  noneLabel = "None",
  required,
  disabled,
}: StaffPickerProps) {
  const staff = useActiveStaff();

  const options = (staff.data?.data ?? []).filter(
    (member) => roles.includes(member.role) && member.id !== excludeStaffId,
  );
  // Show the role when the list mixes roles, so same-name colleagues can be told apart.
  const withRole = roles.length > 1;

  return (
    <Select
      id={id}
      value={value}
      required={required}
      disabled={disabled || staff.isPending}
      onChange={(event) => onChange(event.target.value)}
    >
      {staff.isPending ? <option value="">Loading…</option> : null}
      {staff.isError ? <option value="">Could not load staff</option> : null}
      {staff.isSuccess ? (
        <>
          {required ? (
            <option value="" disabled>
              Select…
            </option>
          ) : (
            <option value="">{noneLabel}</option>
          )}
          {inactiveOption ? (
            <option value={inactiveOption.id}>{inactiveOption.fullName} (inactive)</option>
          ) : null}
          {options.map((member) => (
            <option key={member.id} value={member.id}>
              {optionLabel(member, withRole)}
            </option>
          ))}
        </>
      ) : null}
    </Select>
  );
}
