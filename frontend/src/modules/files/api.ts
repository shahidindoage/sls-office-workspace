import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "@/lib/api";

export type FileCategory = "CLIENT_DOCUMENT" | "WORKING_PAPER" | "DELIVERABLE" | "EVIDENCE" | "OTHER";

export interface FileVersion {
  id: string;
  versionNo: number;
  originalName: string;
  mime: string;
  size: number;
  checksum: string;
  note: string | null;
  uploadedBy: { id: string; name: string };
  createdAt: string;
}

export interface FileRecord {
  id: string;
  title: string;
  category: FileCategory;
  clientId: string | null;
  owner: { id: string; name: string };
  currentVersion: FileVersion | null;
  versions: FileVersion[];
  links: { entityType: string; entityId: string }[];
  previewable: boolean;
  canDelete: boolean;
  createdAt: string;
  updatedAt: string;
}

export const fileKeys = {
  all: ["files"] as const,
  entity: (type: string, id: string) => ["files", type, id] as const,
  detail: (id: string) => ["file", id] as const,
};

export async function uploadFile(input: {
  file: File;
  title: string;
  category: FileCategory;
  entityType: "CLIENT";
  entityId: string;
  note?: string;
}): Promise<FileRecord> {
  const body = new FormData();
  body.append("file", input.file);
  body.append("title", input.title);
  body.append("category", input.category);
  body.append("entityType", input.entityType);
  body.append("entityId", input.entityId);
  if (input.note?.trim()) body.append("note", input.note.trim());
  return apiFetch<FileRecord>("/files", { method: "POST", body });
}

export async function uploadVersion(fileId: string, file: File, note?: string): Promise<FileRecord> {
  const body = new FormData();
  body.append("file", file);
  if (note?.trim()) body.append("note", note.trim());
  return apiFetch<FileRecord>(`/files/${fileId}/versions`, { method: "POST", body });
}

export async function deleteFile(fileId: string): Promise<void> {
  await apiFetch<undefined>(`/files/${fileId}`, { method: "DELETE" });
}

export function useEntityFiles(entityType: "CLIENT", entityId: string) {
  return useQuery({
    queryKey: fileKeys.entity(entityType, entityId),
    queryFn: () => apiFetch<FileRecord[]>(`/entities/${entityType}/${entityId}/files`),
    enabled: Boolean(entityId),
  });
}

export function useFileUpload(entityType: "CLIENT", entityId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: Omit<Parameters<typeof uploadFile>[0], "entityType" | "entityId">) =>
      uploadFile({ ...input, entityType, entityId }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: fileKeys.entity(entityType, entityId) }),
  });
}

export function formatFileSize(size: number): string {
  if (size < 1024) return `${size} B`;
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`;
  return `${(size / (1024 * 1024)).toFixed(1)} MB`;
}
