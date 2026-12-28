import { useState } from "react";
import { useNavigate } from "react-router";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { apiErrorText } from "@/lib/api";
import { createTask } from "../api";

export function TaskFormPage() {
  const navigate = useNavigate();
  const [title, setTitle] = useState(""); const [description, setDescription] = useState(""); const [priority, setPriority] = useState("MEDIUM"); const [targetDate, setTargetDate] = useState(""); const [error, setError] = useState<string | null>(null); const [saving, setSaving] = useState(false);
  async function submit(event: React.FormEvent) { event.preventDefault(); setSaving(true); setError(null); try { const task = await createTask({ title, description: description || undefined, priority, source: "INTERNAL", targetDate: targetDate || undefined, needsPartnerApproval: false }); navigate(`/tasks/${task.id}`); } catch (err) { setError(apiErrorText(err)); } finally { setSaving(false); } }
  return <div className="mx-auto max-w-2xl"><h1 className="text-2xl font-semibold">New task</h1><form className="mt-4 flex flex-col gap-4 rounded-lg border p-4" onSubmit={submit}><Field label="Title" htmlFor="task-title"><Input id="task-title" value={title} onChange={(e) => setTitle(e.target.value)} required /></Field><Field label="Description" htmlFor="task-description"><Textarea id="task-description" value={description} onChange={(e) => setDescription(e.target.value)} rows={5} /></Field><div className="grid gap-4 sm:grid-cols-2"><Field label="Priority" htmlFor="task-priority"><select id="task-priority" className="h-9 w-full rounded-md border bg-background px-3 text-sm" value={priority} onChange={(e) => setPriority(e.target.value)}><option>LOW</option><option>MEDIUM</option><option>HIGH</option><option>URGENT</option></select></Field><Field label="Target date" htmlFor="target-date"><Input id="target-date" type="date" value={targetDate} onChange={(e) => setTargetDate(e.target.value)} /></Field></div>{error ? <p className="text-sm text-destructive">{error}</p> : null}<div className="flex justify-end gap-2"><Button type="button" variant="outline" onClick={() => navigate("/tasks")}>Cancel</Button><Button type="submit" disabled={saving}>{saving ? "Creating…" : "Create task"}</Button></div></form></div>;
}
