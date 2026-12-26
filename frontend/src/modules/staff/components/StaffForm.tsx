import { useState, type FormEvent } from "react";
import { StaffPicker } from "@/components/StaffPicker";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { ROLE_LABELS } from "@/lib/auth";
import { useTeams } from "@/modules/teams/api";
import {
  STAFF_ROLES,
  type CreateStaffInput,
  type StaffInput,
  type StaffMember,
  type StaffRole,
  type StaffStatus,
  type UpdateStaffInput,
} from "../api";

export interface StaffFormValues {
  fullName: string;
  email: string;
  employeeCode: string;
  phone: string;
  role: StaffRole;
  teamId: string;
  tlStaffId: string;
  /** Comma separated in the form, sent as an array. */
  skills: string;
  joinedOn: string;
  status: StaffStatus;
  createLogin: boolean;
  loginId: string;
  password: string;
}

export const emptyStaffForm: StaffFormValues = {
  fullName: "",
  email: "",
  employeeCode: "",
  phone: "",
  role: "TEAM_MEMBER",
  teamId: "",
  tlStaffId: "",
  skills: "",
  joinedOn: "",
  status: "ACTIVE",
  createLogin: false,
  loginId: "",
  password: "",
};

export function staffToForm(member: StaffMember): StaffFormValues {
  return {
    fullName: member.fullName,
    email: member.email ?? "",
    employeeCode: member.employeeCode ?? "",
    phone: member.phone ?? "",
    role: member.role,
    teamId: member.teamId ?? "",
    tlStaffId: member.tlStaffId ?? "",
    skills: (member.skills ?? []).join(", "),
    joinedOn: member.joinedOn ?? "",
    status: member.status,
    createLogin: false,
    loginId: "",
    password: "",
  };
}

function splitSkills(skills: string): string[] {
  return skills
    .split(",")
    .map((skill) => skill.trim())
    .filter(Boolean);
}

function optional(value: string): string | undefined {
  const trimmed = value.trim();
  return trimmed ? trimmed : undefined;
}

function baseInput(values: StaffFormValues): StaffInput {
  return {
    fullName: values.fullName.trim(),
    email: values.email.trim(),
    role: values.role,
    skills: splitSkills(values.skills),
  };
}

/** Create: blank optional fields are left out. */
export function staffFormToCreate(values: StaffFormValues): CreateStaffInput {
  return {
    ...baseInput(values),
    employeeCode: optional(values.employeeCode),
    phone: optional(values.phone),
    teamId: values.teamId || undefined,
    tlStaffId: values.tlStaffId || undefined,
    joinedOn: optional(values.joinedOn),
    createLogin: values.createLogin,
    loginId: values.createLogin ? values.loginId.trim() : undefined,
    password: values.createLogin ? values.password : undefined,
  };
}

/** Update: blank optional fields are cleared (null). */
export function staffFormToUpdate(values: StaffFormValues): UpdateStaffInput {
  return {
    ...baseInput(values),
    employeeCode: optional(values.employeeCode) ?? null,
    phone: optional(values.phone) ?? null,
    teamId: values.teamId || null,
    tlStaffId: values.tlStaffId || null,
    joinedOn: optional(values.joinedOn) ?? null,
    status: values.status,
  };
}

interface StaffFormProps {
  mode: "create" | "edit";
  initial: StaffFormValues;
  /** The staff member's own id — they cannot be their own TL. */
  staffId?: string;
  /** Login details of the staff member being edited. */
  login?: { loginId: string | null; loginActive: boolean | null };
  submitting: boolean;
  error: string | null;
  onSubmit: (values: StaffFormValues) => void;
  onCancel: () => void;
}

export function StaffForm({
  mode,
  initial,
  staffId,
  login,
  submitting,
  error,
  onSubmit,
  onCancel,
}: StaffFormProps) {
  const [values, setValues] = useState<StaffFormValues>(initial);
  const teams = useTeams();

  const set = <K extends keyof StaffFormValues>(key: K, value: StaffFormValues[K]) =>
    setValues((current) => ({ ...current, [key]: value }));

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    onSubmit(values);
  };

  return (
    <form className="flex flex-col gap-4" onSubmit={handleSubmit}>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field label="Full name" htmlFor="fullName">
          <Input
            id="fullName"
            value={values.fullName}
            onChange={(event) => set("fullName", event.target.value)}
            maxLength={120}
            required
          />
        </Field>
        <Field label="Work email" htmlFor="email">
          <Input
            id="email"
            type="email"
            value={values.email}
            onChange={(event) => set("email", event.target.value)}
            maxLength={200}
            required
          />
        </Field>
        <Field label="Employee code" htmlFor="employeeCode">
          <Input
            id="employeeCode"
            value={values.employeeCode}
            onChange={(event) => set("employeeCode", event.target.value)}
            maxLength={40}
          />
        </Field>
        <Field label="Phone" htmlFor="phone">
          <Input
            id="phone"
            value={values.phone}
            onChange={(event) => set("phone", event.target.value)}
            maxLength={20}
          />
        </Field>
        <Field label="Role" htmlFor="role">
          <Select
            id="role"
            value={values.role}
            onChange={(event) => set("role", event.target.value as StaffRole)}
          >
            {STAFF_ROLES.map((role) => (
              <option key={role} value={role}>
                {ROLE_LABELS[role]}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Team" htmlFor="teamId">
          <Select id="teamId" value={values.teamId} onChange={(event) => set("teamId", event.target.value)}>
            <option value="">No team</option>
            {teams.data?.data.map((team) => (
              <option key={team.id} value={team.id}>
                {team.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Reports to (TL)" htmlFor="tlStaffId">
          <StaffPicker
            id="tlStaffId"
            value={values.tlStaffId}
            onChange={(staffIdValue) => set("tlStaffId", staffIdValue)}
            excludeStaffId={staffId}
          />
        </Field>
        <Field label="Joined on" htmlFor="joinedOn">
          <Input
            id="joinedOn"
            type="date"
            value={values.joinedOn}
            onChange={(event) => set("joinedOn", event.target.value)}
          />
        </Field>
        <Field label="Skills" htmlFor="skills" hint="Comma separated, e.g. GST, TDS" className="sm:col-span-2">
          <Input
            id="skills"
            value={values.skills}
            onChange={(event) => set("skills", event.target.value)}
            maxLength={500}
          />
        </Field>
        {mode === "edit" ? (
          <Field label="Status" htmlFor="status">
            <Select
              id="status"
              value={values.status}
              onChange={(event) => set("status", event.target.value as StaffStatus)}
            >
              <option value="ACTIVE">Active</option>
              <option value="INACTIVE">Inactive — keeps history, cannot be assigned new work</option>
            </Select>
          </Field>
        ) : null}
      </div>

      {mode === "create" ? (
        <fieldset className="flex flex-col gap-3 rounded-lg border p-4">
          <legend className="px-1 text-sm font-semibold">Login access</legend>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={values.createLogin}
              onChange={(event) => set("createLogin", event.target.checked)}
            />
            Create a login account for this staff member
          </label>
          {values.createLogin ? (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field label="Login ID" htmlFor="loginId">
                <Input
                  id="loginId"
                  value={values.loginId}
                  onChange={(event) => set("loginId", event.target.value)}
                  minLength={3}
                  maxLength={60}
                  autoComplete="off"
                  required
                />
              </Field>
              <Field label="Temporary password" htmlFor="password" hint="They must change it at first sign-in.">
                <Input
                  id="password"
                  type="password"
                  value={values.password}
                  onChange={(event) => set("password", event.target.value)}
                  minLength={8}
                  maxLength={128}
                  autoComplete="new-password"
                  required
                />
              </Field>
            </div>
          ) : null}
        </fieldset>
      ) : (
        <p className="rounded-md border bg-muted/40 px-3 py-2 text-sm text-muted-foreground">
          {login?.loginId ? (
            <>
              Login: <span className="font-medium text-foreground">{login.loginId}</span>
              {login.loginActive === false ? " (inactive)" : ""}
            </>
          ) : (
            "No login account is linked to this staff member."
          )}
        </p>
      )}

      {error ? (
        <p className="rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">
          {error}
        </p>
      ) : null}

      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={submitting}>
          {submitting ? "Saving…" : mode === "create" ? "Add staff member" : "Save changes"}
        </Button>
        <Button type="button" variant="outline" onClick={onCancel} disabled={submitting}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
