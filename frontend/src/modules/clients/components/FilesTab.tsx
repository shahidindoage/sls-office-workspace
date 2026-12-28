import { Card, CardContent } from "@/components/ui/card";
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
      <Card>
        <CardContent className="p-4 sm:p-6">
          <FileList entityType="CLIENT" entityId={clientId} files={query.data ?? []} isLoading={query.isPending} />
        </CardContent>
      </Card>
    </div>
  );
}
