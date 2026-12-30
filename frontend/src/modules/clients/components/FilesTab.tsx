import { FileList } from "@/modules/files/components/FileList";
import { FileUploader } from "@/modules/files/components/FileUploader";
import { useEntityFiles } from "@/modules/files/api";

interface FilesTabProps {
  clientId: string;
  canEdit: boolean;
}

export function FilesTab({ clientId, canEdit }: FilesTabProps) {
  const query = useEntityFiles("CLIENT", clientId);
  return (
    <div className="flex flex-col gap-4">
      {canEdit ? (
        <FileUploader entityId={clientId} onUploaded={() => query.refetch()} />
      ) : null}
      <div className="rounded-[14px] border border-black/10 bg-card p-4 sm:p-5">
          <FileList entityType="CLIENT" entityId={clientId} files={query.data ?? []} isLoading={query.isPending} />
      </div>
    </div>
  );
}
