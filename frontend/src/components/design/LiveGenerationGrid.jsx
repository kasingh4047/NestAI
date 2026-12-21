import { useEffect, useState } from "react";
import { AlertCircle, CheckCircle2, Loader2, Sparkles } from "lucide-react";
import { RoomIllustration, variantForRoom } from "../illustrations/RoomIllustration";
import { paletteOf } from "./DesignCard";

/** Shows the newest image only once it has loaded, so previews swap without flicker. */
function useLoadedImage(url) {
  const [shown, setShown] = useState(null);
  useEffect(() => {
    if (!url) return;
    let cancelled = false;
    const img = new Image();
    img.onload = () => !cancelled && setShown(url);
    img.src = url;
    return () => {
      cancelled = true;
    };
  }, [url]);
  return shown;
}

// Blur steps from first rough preview to the sharp final image.
const BLUR = ["blur-xl", "blur-md", "blur-[2px]", "blur-0"];

function statusLine(v) {
  if (v.status === "WAITING") return "Waiting to start…";
  if (v.status === "FAILED") return v.error || "This concept could not be generated.";
  if (v.status === "DONE") return "Ready";
  const previews = v.totalStages - 1;
  if (v.stage === 0) return "Starting to draw…";
  if (v.stage <= previews) return `Drawing · preview ${v.stage} of ${previews}`;
  return "Finishing…";
}

function LiveCard({ variant: v, roomType }) {
  const shown = useLoadedImage(v.previewUrl);
  const done = v.status === "DONE";
  const failed = v.status === "FAILED";
  const sharpness = done ? 3 : Math.min(v.stage, 2);
  const hasPicture = shown || (v.demo && v.stage > 0);

  return (
    <article className={`overflow-hidden rounded-3xl border bg-white shadow-soft transition ${done ? "border-forest/40" : failed ? "border-danger/30" : "border-line/80"}`} aria-live="polite">
      <div className="relative aspect-[4/3] overflow-hidden bg-beige">
        {hasPicture ? (
          shown ? (
            <img src={shown} alt={`${v.title} — ${done ? "final image" : "live preview"}`} className={`h-full w-full scale-105 object-cover transition-[filter] duration-700 ${BLUR[sharpness]}`} />
          ) : (
            <div className={`h-full w-full scale-105 transition-[filter] duration-700 ${BLUR[sharpness]}`}>
              <RoomIllustration variant={variantForRoom(roomType)} palette={paletteOf(v.palette)?.colors} label={`${v.title} preview`} />
            </div>
          )
        ) : failed ? (
          <div className="grid h-full place-items-center bg-danger-light/50 text-danger">
            <AlertCircle className="size-8" />
          </div>
        ) : (
          <div className="skeleton h-full w-full rounded-none" />
        )}

        <span className="absolute left-3 top-3 inline-flex items-center gap-1.5 rounded-full bg-white/90 px-2.5 py-1 text-[11px] font-semibold text-forest backdrop-blur">
          {done ? (
            <>
              <CheckCircle2 className="size-3.5 text-success" /> Ready
            </>
          ) : failed ? (
            <>
              <AlertCircle className="size-3.5 text-danger" /> Failed
            </>
          ) : (
            <>
              <span className="relative flex size-2">
                <span className="absolute inline-flex size-full animate-ping rounded-full bg-gold opacity-75" />
                <span className="relative inline-flex size-2 rounded-full bg-gold" />
              </span>
              Live
            </>
          )}
        </span>
        {!done && !failed && v.status !== "WAITING" && (
          <span className="absolute bottom-3 right-3 inline-flex items-center gap-1 rounded-full bg-forest/85 px-2.5 py-1 text-[11px] font-semibold text-white">
            <Loader2 className="size-3 animate-spin" /> {v.demo ? "Sample preview" : "AI drawing"}
          </span>
        )}
      </div>
      <div className="p-4">
        <p className="truncate font-bold text-forest">{v.title}</p>
        <p className={`mt-0.5 text-sm ${failed ? "text-danger" : "text-muted"}`}>{statusLine(v)}</p>
        <div className="mt-3 flex gap-1" aria-hidden="true">
          {Array.from({ length: v.totalStages }).map((_, i) => (
            <span key={i} className={`h-1 flex-1 rounded-full transition-colors duration-500 ${failed ? "bg-danger/30" : i < v.stage ? "bg-forest" : "bg-beige-dark"}`} />
          ))}
        </div>
      </div>
    </article>
  );
}

/** Three concepts being drawn in parallel, each updating as soon as a new preview arrives. */
export function LiveGenerationGrid({ variants, roomType, live }) {
  return (
    <section aria-label="Designs being generated">
      <p className="mb-3 flex items-center gap-2 text-sm font-semibold text-forest">
        <Sparkles className="size-4 text-gold" />
        {live ? "Watch your designs appear — previews sharpen as the AI draws them." : "Demo mode — sample previews show how live generation will look."}
      </p>
      <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
        {variants.map((v) => (
          <LiveCard key={v.key} variant={v} roomType={roomType} />
        ))}
      </div>
    </section>
  );
}
