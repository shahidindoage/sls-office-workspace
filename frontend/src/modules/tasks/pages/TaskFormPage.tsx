import { useState } from "react";
import { Link, useNavigate } from "react-router";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { apiErrorText } from "@/lib/api";
import { createTask } from "../api";

export function TaskFormPage() {
  const navigate = useNavigate();
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [priority, setPriority] = useState("MEDIUM");
  const [targetDate, setTargetDate] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const task = await createTask({
        title,
        description: description || undefined,
        priority,
        source: "INTERNAL",
        targetDate: targetDate || undefined,
        needsPartnerApproval: false,
      });
      navigate(`/tasks/${task.id}`);
    } catch (err) {
      setError(apiErrorText(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mx-auto max-w-7xl">
      <Link
        to="/tasks"
        className="text-sm font-medium text-black hover:text-black/70 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sls-lime"
      >
        ← Back to tasks
      </Link>
      <div className="mt-4">
        <span aria-hidden="true" className="mb-3.5 block h-[3px] w-[42px] bg-sls-lime" />
        <h1 className="text-[31px] font-semibold leading-tight tracking-[-0.012em]">New task</h1>
        <p className="mt-[7px] text-[14.5px] text-muted-foreground">Create an internal assignment for your team.</p>
      </div>

      <form
        className="mt-5 flex flex-col gap-4 rounded-[14px] border border-black/10 bg-card p-5"
        onSubmit={submit}
      >
        <Field label="Title" htmlFor="task-title">
          <Input id="task-title" className="rounded-full focus-visible:ring-sls-lime" value={title} onChange={(e) => setTitle(e.target.value)} required />
        </Field>
        <Field label="Description" htmlFor="task-description">
          <Textarea id="task-description" className="rounded-[12px] focus-visible:ring-sls-lime" value={description} onChange={(e) => setDescription(e.target.value)} rows={5} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Priority" htmlFor="task-priority">
            <select
              id="task-priority"
              className="h-9 w-full rounded-full border border-black/15 bg-white px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sls-lime"
              value={priority}
              onChange={(e) => setPriority(e.target.value)}
            >
              <option>LOW</option>
              <option>MEDIUM</option>
              <option>HIGH</option>
              <option>URGENT</option>
            </select>
          </Field>
          <Field label="Target date" htmlFor="target-date">
            <Input id="target-date" className="rounded-full focus-visible:ring-sls-lime" type="date" value={targetDate} onChange={(e) => setTargetDate(e.target.value)} />
          </Field>
        </div>
        {error ? (
          <p className="rounded-[12px] border border-destructive/30 bg-destructive/5 px-4 py-2.5 text-sm text-destructive" role="alert">
            {error}
          </p>
        ) : null}
        <div className="flex flex-wrap justify-end gap-2.5">
          <Button
            type="button"
            variant="outline"
            onClick={() => navigate("/tasks")}
            className="rounded-full border-black/20 hover:border-sls-lime hover:bg-sls-lime/10 focus-visible:ring-sls-lime"
          >
            Cancel
          </Button>
          <Button type="submit" disabled={saving} className="rounded-full bg-black text-sls-lime hover:bg-neutral-800 focus-visible:ring-sls-lime">
            {saving ? "Creating…" : "Create task"}
          </Button>
        </div>
      </form>
    </div>
  );
}