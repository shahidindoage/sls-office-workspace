import { ShieldX } from "lucide-react";
import { Link } from "react-router";

export function ForbiddenPage() {
  return (
    <div className="mx-auto flex min-h-[50vh] w-full max-w-md items-center justify-center">
      <section className="w-full rounded-[14px] border border-border bg-card p-5 sm:p-6">
        <span aria-hidden="true" className="mb-4 block h-[3px] w-[42px] bg-sls-brass" />
        <span aria-hidden="true" className="mb-4 grid size-11 place-items-center rounded-full border border-destructive/25 bg-destructive/5 text-destructive">
          <ShieldX className="size-5" />
        </span>
        <h1 className="font-serif text-[23px] font-semibold leading-tight">Access denied</h1>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
          You do not have permission to view this page.
        </p>
        <Link
          to="/"
          className="mt-5 inline-flex h-11 items-center justify-center rounded-[10px] bg-foreground px-5 text-[14.5px] font-semibold text-sls-cream transition-colors hover:bg-sls-green-deep"
        >
          Go to My Day
        </Link>
      </section>
    </div>
  );
}