import { useQuery } from "@tanstack/react-query";
import { Activity, Database } from "lucide-react";
import { EmptyState } from "@/components/EmptyState";
import { LoadingState } from "@/components/LoadingState";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { apiFetch } from "@/lib/api";
import { formatIst } from "@/lib/date";

interface HealthResult {
  status: "ok" | "degraded";
  service: string;
  database: "ok" | "unreachable";
  time: string;
  uptimeSeconds: number;
}

export function HomePage() {
  const health = useQuery({
    queryKey: ["health"],
    queryFn: () => apiFetch<HealthResult>("/health"),
    retry: false,
  });

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6">
      <div>
        <h1 className="text-xl font-semibold sm:text-2xl">My Day</h1>
        <p className="text-sm text-muted-foreground">
          Phase 0 foundation is running. Your week plan, tasks and attention queue arrive with the
          Phase 1 modules.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Activity className="size-4" /> System status
          </CardTitle>
          <CardDescription>Live check against the backend and the Neon database.</CardDescription>
        </CardHeader>
        <CardContent>
          {health.isPending ? <LoadingState label="Checking backend…" /> : null}

          {health.isError ? (
            <EmptyState
              icon={Database}
              title="Backend is not reachable"
              description={`Could not call ${import.meta.env.VITE_API_URL ?? "the API"}. Is the backend running on port 4000?`}
            />
          ) : null}

          {health.data ? (
            <dl className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
              <div className="flex items-center justify-between gap-2 rounded-md border p-3">
                <dt className="text-muted-foreground">Backend</dt>
                <dd>
                  <Badge variant="success">ok</Badge>
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2 rounded-md border p-3">
                <dt className="text-muted-foreground">Database</dt>
                <dd>
                  <Badge variant={health.data.database === "ok" ? "success" : "destructive"}>
                    {health.data.database}
                  </Badge>
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2 rounded-md border p-3">
                <dt className="text-muted-foreground">Server time (IST)</dt>
                <dd>{formatIst(health.data.time)}</dd>
              </div>
              <div className="flex items-center justify-between gap-2 rounded-md border p-3">
                <dt className="text-muted-foreground">Uptime</dt>
                <dd>{health.data.uptimeSeconds}s</dd>
              </div>
            </dl>
          ) : null}
        </CardContent>
      </Card>
    </div>
  );
}
