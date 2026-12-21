import { Link } from "react-router-dom";
import { CalendarClock, MapPin, Ruler } from "lucide-react";
import { COVER_TINTS, RoomIllustration, variantForRoom } from "../illustrations/RoomIllustration";
import { StatusBadge } from "../ui/Badge";
import { formatCurrency, timeAgo } from "../../utils/format";
import { COLOUR_PALETTES } from "../../utils/constants";

export function projectCover(project, index = 0) {
  const room = project.rooms?.[0];
  const palette = project.selectedDesign ? COLOUR_PALETTES.find((p) => p.id === project.selectedDesign.palette)?.colors : null;
  const photo = project.rooms?.find((r) => r.photo)?.photo;
  return { variant: variantForRoom(room?.type), tint: palette ? undefined : COVER_TINTS[index % COVER_TINTS.length], palette, photo };
}

/** The project's cover: its first room photo when there is one, otherwise a room illustration. */
export function ProjectCoverImage({ cover, label, className = "" }) {
  const { photo, ...illustration } = cover;
  return photo ? <img src={photo} alt={label} loading="lazy" className={`h-full w-full object-cover ${className}`} /> : <RoomIllustration {...illustration} className={className} label={label} />;
}

export function ProjectCard({ project, index = 0, actions, compact = false }) {
  const cover = projectCover(project, index);
  return (
    <article className="group relative overflow-hidden rounded-3xl border border-line/80 bg-white shadow-soft transition hover:-translate-y-0.5 hover:shadow-lift">
      <Link to={`/projects/${project.id}`} className="block" aria-label={`Open ${project.name}`}>
        <div className={`${compact ? "aspect-[16/8]" : "aspect-[16/9]"} overflow-hidden`}>
          <ProjectCoverImage cover={cover} className="transition duration-500 group-hover:scale-[1.03]" label={`${project.name} cover`} />
        </div>
      </Link>
      <div className="p-5">
        <div className="flex items-start justify-between gap-3">
          <Link to={`/projects/${project.id}`} className="min-w-0">
            <h3 className="truncate font-bold text-forest hover:text-forest-soft">{project.name}</h3>
          </Link>
          {actions}
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <StatusBadge status={project.status} />
          {!compact && project.roomCount > 0 && (
            <span className="inline-flex items-center gap-1 text-xs text-muted">
              <Ruler className="size-3.5" /> {project.roomCount} room{project.roomCount > 1 ? "s" : ""}
            </span>
          )}
        </div>
        {!compact && (
          <div className="mt-4 space-y-1.5 text-xs text-muted">
            {project.location && (
              <p className="flex items-center gap-1.5">
                <MapPin className="size-3.5" /> {project.location}
              </p>
            )}
            <p className="flex items-center gap-1.5">
              <CalendarClock className="size-3.5" /> Updated {timeAgo(project.updatedAt)}
            </p>
          </div>
        )}
        <div className="mt-4 flex items-end justify-between border-t border-line pt-4 text-xs">
          <div>
            <p className="text-muted">Budget</p>
            <p className="mt-0.5 text-sm font-bold text-forest">{project.budget ? formatCurrency(project.budget) : "Not set"}</p>
          </div>
          <div className="text-right">
            <p className="text-muted">Estimate</p>
            <p className="mt-0.5 text-sm font-bold text-forest">{project.estimatedTotal ? formatCurrency(project.estimatedTotal) : "—"}</p>
          </div>
        </div>
      </div>
    </article>
  );
}
