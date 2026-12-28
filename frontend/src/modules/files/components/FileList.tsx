import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Download, Eye, Trash2 } from "lucide-react";
import { useState } from "react";
import { EmptyState } from "@/components/EmptyState";
import { Button } from "@/components/ui/button";
import { apiErrorText, API_URL } from "@/lib/api";
import { formatIst } from "@/lib/date";
import { useAuth } from "@/lib/auth";
import { deleteFile, fileKeys, formatFileSize, type FileRecord } from "../api";

interface FileListProps {
  entityType: "CLIENT";
  entityId: string;
  files: FileRecord[];
  isLoading?: boolean;
}

function fileUrl(fileId: string, action: "download" | "preview") {
  return `${API_URL}/files/${fileId}/${action}`;
}

export function FileList({ entityType, entityId, files, isLoading = false }: FileListProps) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [error, setError] = useState<string | null>(null);
  const deleteMutation = useMutation({
    mutationFn: deleteFile,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: fileKeys.entity(entityType, entityId) }),
  });

  if (isLoading) return <p className="text-sm text-muted-foreground">Loading files…</p>;
  if (files.length === 0) return <EmptyState title="No files yet" description="Uploaded documents linked to this record will appear here." />;

  const remove = async (file: FileRecord) => {
    if (!window.confirm(`Delete ${file.title}? The file history will be retained for audit.`)) return;
    setError(null);
    try {
      await deleteMutation.mutateAsync(file.id);
    } catch (err) {
      setError(apiErrorText(err));
    }
  };

  return (
    <div className="flex flex-col gap-3">
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      {files.map((file) => {
        const version = file.currentVersion;
        return (
          <div key={file.id} className="flex flex-col gap-3 border-b border-secondary py-[13px] last:border-b-0 last:pb-0 first:pt-0 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <p className="truncate text-[14.5px] font-semibold leading-snug">{file.title}</p>
                <p className="mt-0.5 text-[13px] leading-relaxed text-muted-foreground">
                  {version ? `${version.originalName} · ${formatFileSize(version.size)} · v${version.versionNo}` : "No current version"}
                </p>
                <p className="mt-0.5 text-[12px] text-muted-foreground">
                  {file.owner.name} · {formatIst(file.updatedAt)} · {file.versions.length} version{file.versions.length === 1 ? "" : "s"}
                </p>
              </div>
              <div className="flex shrink-0 flex-wrap gap-2">
                {file.previewable ? (
                  <a className="inline-flex h-8 items-center justify-center gap-1.5 rounded-lg border border-border bg-card px-2.5 text-xs font-medium text-secondary-foreground hover:bg-secondary" href={fileUrl(file.id, "preview")} target="_blank" rel="noreferrer"><Eye className="size-4" />Preview</a>
                ) : null}
                <a className="inline-flex h-8 items-center justify-center gap-2 rounded-md border px-3 text-xs font-medium hover:bg-accent" href={fileUrl(file.id, "download")}><Download className="size-4" />Download</a>
                {file.canDelete && user ? (
                  <Button variant="ghost" size="icon" aria-label={`Delete ${file.title}`} onClick={() => remove(file)} disabled={deleteMutation.isPending}>
                    <Trash2 className="size-4 text-destructive" />
                  </Button>
                ) : null}
              </div>
            </div>
        );
      })}
    </div>
  );
}
