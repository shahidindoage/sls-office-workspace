import { useEffect, useRef } from "react";
import lottie, { type AnimationItem } from "lottie-web";
import loadingAnimation from "@/assets/loading.json";

/**
 * Plays the Lottie loading animation bundled from src/assets/loading.json
 * (a copy of public/loading.json, so it paints immediately with no fetch —
 * important on the fast auth session check, where a network fetch would
 * finish after the screen has already moved on).
 * Size is controlled by the wrapper class (defaults to 120px, centered).
 *
 * No border/ring is drawn around the animation — the Lottie JSON only.
 */
export function LottieLoader({ className = "size-[120px]" }: { className?: string }) {
  const hostRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    const animation: AnimationItem = lottie.loadAnimation({
      container: host,
      renderer: "svg",
      loop: true,
      autoplay: true,
      animationData: loadingAnimation as never,
      rendererSettings: { preserveAspectRatio: "xMidYMid meet" },
    });

    return () => {
      animation.destroy();
    };
  }, []);

  return (
    <div className={`relative ${className}`} aria-hidden="true">
      <div
        ref={hostRef}
        className="absolute inset-0 border-0 outline-none [&>svg]:block [&>svg]:h-full [&>svg]:w-full"
      />
    </div>
  );
}