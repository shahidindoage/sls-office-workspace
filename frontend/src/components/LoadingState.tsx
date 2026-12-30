import { Skeleton } from "@/components/ui/skeleton";
import { LottieLoader } from "@/components/LottieLoader";

/**
 * Shared loading state.
 * - `fullScreen` (initial page load / session check, before the page
 *   appears): Lottie animation only, centered on the screen.
 * - default (inside a page, while its data loads): skeleton lines only,
 *   no Lottie — the page chrome is already on screen.
 */
export function LoadingState({
  label = "Loading…",
  fullScreen = false,
  skeletonOnly = false,
  showLabel = false,
}: {
  label?: string;
  /** Initial whole-page load: show the Lottie animation only. */
  fullScreen?: boolean;
  /** Kept for compatibility — inside-page loading is always skeleton-only. */
  skeletonOnly?: boolean;
  /** Show the label visibly below the animation (e.g. "Signing in…"). */
  showLabel?: boolean;
}) {
  void skeletonOnly;

  if (fullScreen) {
    return (
      <div
        className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-background p-6"
        role="status"
        aria-live="polite"
      >
        <LottieLoader className="size-[160px]" />
        {showLabel ? (
          <p className="text-sm font-medium text-muted-foreground">{label}</p>
        ) : (
          <span className="sr-only">{label}</span>
        )}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3 p-4" role="status" aria-live="polite">
      <span className="text-sm text-muted-foreground">{label}</span>
      <Skeleton className="h-4 w-2/3" />
      <Skeleton className="h-4 w-1/2" />
      <Skeleton className="h-24 w-full" />
    </div>
  );
}
