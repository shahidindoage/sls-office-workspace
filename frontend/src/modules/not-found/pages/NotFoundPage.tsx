import { EmptyState } from "@/components/EmptyState";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
export function NotFoundPage() {
  return (
    <div className="mx-auto max-w-xl">
      <Card>
        <CardHeader>
          <CardTitle>Page not found</CardTitle>
          <CardDescription>The page you asked for does not exist.</CardDescription>
        </CardHeader>
        <CardContent>
          <EmptyState title="404" description="Check the address or go back to My Day." />
        </CardContent>
      </Card>
    </div>
  );
}
