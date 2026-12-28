import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { apiErrorText } from "@/lib/api";
import { useFileUpload, type FileCategory } from "../api";

const CATEGORIES: { value: FileCategory; label: string }[] = [
  { value: "CLIENT_DOCUMENT", label: "Client document" },
  { value: "WORKING_PAPER", label: "Working paper" },
  { value: "DELIVERABLE", label: "Deliverable" },
  { value: "EVIDENCE", label: "Evidence" },
  { value: "OTHER", label: "Other" },
];

interface FileUploaderProps {
  entityType?: "CLIENT";
  entityId: string;
  onUploaded?: () => void;
}

export function FileUploader({ entityType = "CLIENT", entityId, onUploaded }: FileUploaderProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState<FileCategory>("CLIENT_DOCUMENT");
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const mutation = useFileUpload(entityType, entityId);

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!file) {
      setError("Choose a file first.");
      return;
    }
    setError(null);
    try {
      await mutation.mutateAsync({ file, title: title.trim() || file.name, category, note });
      setFile(null);
      setTitle("");
      setNote("");
      if (inputRef.current) inputRef.current.value = "";
      onUploaded?.();
    } catch (err) {
      setError(apiErrorText(err));
    }
  };

  return (
    <form className="flex flex-col gap-3 rounded-lg border p-4" onSubmit={submit}>
      <div>
        <p className="font-medium">Add a document</p>
        <p className="text-sm text-muted-foreground">PDF, images, Office files, CSV or ZIP up to the configured limit.</p>
      </div>
      <div
        className="rounded-md border border-dashed p-4 text-center"
        onDragOver={(event) => event.preventDefault()}
        onDrop={(event) => {
          event.preventDefault();
          setFile(event.dataTransfer.files[0] ?? null);
        }}
      >
        <input
          ref={inputRef}
          className="sr-only"
          type="file"
          accept=".pdf,.png,.jpg,.jpeg,.webp,.doc,.docx,.xls,.xlsx,.csv,.txt,.zip"
          onChange={(event) => setFile(event.target.files?.[0] ?? null)}
        />
        <Button type="button" variant="outline" onClick={() => inputRef.current?.click()}>
          Choose file
        </Button>
        <p className="mt-2 truncate text-sm text-muted-foreground">{file?.name ?? "or drag and drop one here"}</p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Title" htmlFor="file-title">
          <Input id="file-title" value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Defaults to file name" />
        </Field>
        <Field label="Category" htmlFor="file-category">
          <select id="file-category" className="h-9 w-full rounded-md border bg-background px-3 text-sm" value={category} onChange={(event) => setCategory(event.target.value as FileCategory)}>
            {CATEGORIES.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
          </select>
        </Field>
      </div>
      <Field label="Note (optional)" htmlFor="file-note">
        <Textarea id="file-note" value={note} onChange={(event) => setNote(event.target.value)} maxLength={500} rows={2} />
      </Field>
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      <div className="flex justify-end">
        <Button type="submit" disabled={!file || mutation.isPending}>{mutation.isPending ? "Uploading…" : "Upload"}</Button>
      </div>
    </form>
  );
}
