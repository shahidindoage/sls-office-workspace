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
    <form className="flex flex-col gap-3.5 rounded-[14px] border border-border bg-card p-4 sm:p-5" onSubmit={submit}>
      <div>
        <p className="font-serif text-[17px] font-semibold">Add a document</p>
        <p className="mt-1 text-[13px] text-muted-foreground">PDF, images, Office files, CSV or ZIP up to the configured limit.</p>
      </div>
      <div
        className="rounded-[10px] border border-dashed border-border bg-secondary/50 px-4 py-5 text-center"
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
        <Button type="button" variant="outline" onClick={() => inputRef.current?.click()} className="h-9 rounded-[10px] px-4 text-[13px]">
          Choose file
        </Button>
        <p className="mt-2 truncate text-[13px] text-muted-foreground">{file?.name ?? "or drag and drop one here"}</p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Title" htmlFor="file-title">
          <Input id="file-title" value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Defaults to file name" className="h-10 rounded-[10px] border-border bg-secondary/60 px-[13px] text-[13.5px] shadow-none focus-visible:bg-card" />
        </Field>
        <Field label="Category" htmlFor="file-category">
          <select id="file-category" className="h-10 w-full rounded-[10px] border border-border bg-card px-3 text-[13.5px] shadow-none" value={category} onChange={(event) => setCategory(event.target.value as FileCategory)}>
            {CATEGORIES.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
          </select>
        </Field>
      </div>
      <Field label="Note (optional)" htmlFor="file-note">
        <Textarea id="file-note" value={note} onChange={(event) => setNote(event.target.value)} maxLength={500} rows={2} className="rounded-[10px] border-border bg-secondary/60 px-[13px] py-2 text-[13.5px] shadow-none focus-visible:bg-card" />
      </Field>
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      <div className="flex justify-end border-t border-border pt-3.5">
        <Button type="submit" disabled={!file || mutation.isPending} className="h-9 rounded-[10px] px-5 text-[13.5px]">{mutation.isPending ? "Uploading…" : "Upload"}</Button>
      </div>
    </form>
  );
}
