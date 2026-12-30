import { useState, type FormEvent, type ReactNode } from "react";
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

const inputClass = "h-10 rounded-full border-black/15 bg-secondary/60 px-[13px] text-[13.5px] shadow-none focus-visible:bg-white focus-visible:ring-sls-lime";
const selectClass = "h-10 rounded-full border-black/15 bg-white text-[13.5px] shadow-none focus-visible:ring-sls-lime";

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <fieldset className="flex flex-col gap-3.5 rounded-[14px] border border-black/10 bg-card p-4 sm:p-5">
      <legend className="px-1 text-[15px] font-semibold">{title}</legend>
      {children}
    </fieldset>
  );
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
      <Section title="Personal details">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Full name" htmlFor="fullName">
            <Input id="fullName" value={values.fullName} onChange={(e) => set("fullName", e.target.value)} maxLength={120} required className={inputClass} placeholder="e.g. Meera Iyer" />
          </Field>
          <Field label="Work email" htmlFor="email">
            <Input id="email" type="email" value={values.email} onChange={(e) => set("email", e.target.value)} maxLength={200} required className={inputClass} placeholder="name@sls.local" autoComplete="email" />
          </Field>
          <Field label="Employee code" htmlFor="employeeCode">
            <Input id="employeeCode" value={values.employeeCode} onChange={(e) => set("employeeCode", e.target.value)} maxLength={40} className={inputClass} placeholder="Optional" />
          </Field>
          <Field label="Phone" htmlFor="phone">
            <Input id="phone" value={values.phone} onChange={(e) => set("phone", e.target.value)} maxLength={20} className={inputClass} placeholder="Optional" autoComplete="tel" />
          </Field>
        </div>
      </Section>

      <Section title="Employment">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Role" htmlFor="role">
            <Select id="role" value={values.role} onChange={(e) => set("role", e.target.value as StaffRole)} className={selectClass}>
              {STAFF_ROLES.map((role) => (<option key={role} value={role}>{ROLE_LABELS[role]}</option>))}
            </Select>
          </Field>
          <Field label="Team" htmlFor="teamId">
            <Select id="teamId" value={values.teamId} onChange={(e) => set("teamId", e.target.value)} className={selectClass}>
              <option value="">No team</option>
              {teams.data?.data.map((team) => (<option key={team.id} value={team.id}>{team.name}</option>))}
            </Select>
          </Field>
          <Field label="Reports to (TL)" htmlFor="tlStaffId">
            <StaffPicker id="tlStaffId" value={values.tlStaffId} onChange={(v) => set("tlStaffId", v)} excludeStaffId={staffId} />
          </Field>
          <Field label="Joined on" htmlFor="joinedOn">
            <Input id="joinedOn" type="date" value={values.joinedOn} onChange={(e) => set("joinedOn", e.target.value)} className={inputClass} />
          </Field>
          <Field label="Skills" htmlFor="skills" hint="Comma separated, e.g. GST, TDS" className="sm:col-span-2">
            <Input id="skills" value={values.skills} onChange={(e) => set("skills", e.target.value)} maxLength={500} className={inputClass} placeholder="GST, TDS, ROC" />
          </Field>
          {mode === "edit" ? (
            <Field label="Status" htmlFor="status" hint="Inactive staff keep their history but cannot be assigned new work." className="sm:col-span-2">
              <Select id="status" value={values.status} onChange={(e) => set("status", e.target.value as StaffStatus)} className={selectClass}>
                <option value="ACTIVE">Active</option>
                <option value="INACTIVE">Inactive</option>
              </Select>
            </Field>
          ) : null}
        </div>
      </Section>

      {mode === "create" ? (
        <Section title="Login access">
          <label className="flex items-center gap-2.5 text-[13.5px] font-medium">
            <input type="checkbox" checked={values.createLogin} onChange={(e) => set("createLogin", e.target.checked)} className="size-4 accent-black" />
            Create a login account for this staff member
          </label>
          {values.createLogin ? (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field label="Login ID" htmlFor="loginId">
                <Input id="loginId" value={values.loginId} onChange={(e) => set("loginId", e.target.value)} minLength={3} maxLength={60} autoComplete="off" required className={inputClass} placeholder="e.g. meera" />
              </Field>
              <Field label="Temporary password" htmlFor="password" hint="They must change it at first sign-in.">
                <Input id="password" type="password" value={values.password} onChange={(e) => set("password", e.target.value)} minLength={8} maxLength={128} autoComplete="new-password" required className={inputClass} />
              </Field>
            </div>
          ) : null}
        </Section>
      ) : (
        <div className="rounded-[14px] border border-dashed border-black/15 bg-secondary/60 px-4 py-3 text-[13px] text-muted-foreground">
          {login?.loginId ? (
            <>Login: <span className="font-semibold text-foreground">{login.loginId}</span>{login.loginActive === false ? <span className="font-medium text-foreground"> (inactive)</span> : null}</>
          ) : (
            "No login account is linked to this staff member."
          )}
        </div>
      )}

      {error ? (
        <p role="alert" className="rounded-[12px] border border-destructive/40 bg-destructive/10 px-3.5 py-2.5 text-[13.5px] text-destructive">{error}</p>
      ) : null}

      <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-black/10 pt-4">
        <Button type="button" variant="outline" onClick={onCancel} disabled={submitting} className="h-10 rounded-full border-black/20 px-4 text-[13.5px] hover:border-sls-lime hover:bg-sls-lime/10 focus-visible:ring-sls-lime">Cancel</Button>
        <Button type="submit" disabled={submitting} className="h-10 rounded-full bg-black px-5 text-[13.5px] text-sls-lime hover:bg-neutral-800 focus-visible:ring-sls-lime">
          {submitting ? "Saving…" : mode === "create" ? "Add staff member" : "Save changes"}
        </Button>
      </div>
    </form>
);
}
