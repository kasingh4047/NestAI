import { useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, Calculator, CalendarDays, Camera, Home, ImageOff, Loader2, MapPin, Pencil, Plus, Ruler, Sparkles, Trash2, Wallet } from "lucide-react";
import { Button } from "../../components/ui/Button";
import { Card, CardHeader } from "../../components/ui/Card";
import { Badge, StatusBadge } from "../../components/ui/Badge";
import { ConfirmDialog } from "../../components/ui/Modal";
import { EmptyState, ErrorState, Spinner } from "../../components/ui/Feedback";
import { RoomFormModal } from "../../components/project/RoomFormModal";
import { RoomIllustration, variantForRoom } from "../../components/illustrations/RoomIllustration";
import { ProjectCoverImage, projectCover } from "../../components/project/ProjectCard";
import { prepareImageForUpload } from "../../utils/imagePrep";
import { DesignVisual } from "../../components/design/DesignCard";
import { useToast } from "../../context/ToastContext";
import { useAsync } from "../../hooks/useAsync";
import { projectService } from "../../services";
import { COLOUR_PALETTES, MEASUREMENT_UNITS } from "../../utils/constants";
import { floorArea, formatCurrency, formatDate, timeAgo } from "../../utils/format";

/** Room photos are shrunk to this many pixels (about 35 KB) before upload, so a few dozen fit in browser storage. */
const ROOM_PHOTO_SIDE = 480;

/** A room's picture: its photo (uploaded or sample) or an illustration, with buttons to upload, change or remove it. */
function RoomPicture({ projectId, room, palette, onChanged }) {
  const toast = useToast();
  const input = useRef(null);
  const [saving, setSaving] = useState(false);

  const save = async (file) => {
    setSaving(true);
    try {
      await projectService.setRoomPhoto(projectId, room.id, file);
      toast.success(file ? `Photo added to ${room.name}.` : `Photo removed from ${room.name}.`);
      onChanged();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  const choose = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = ""; // allow choosing the same file again
    if (!file) return;
    if (!["image/jpeg", "image/png"].includes(file.type)) {
      toast.error("Please choose a JPG or PNG photo.");
      return;
    }
    let small;
    try {
      small = await prepareImageForUpload(file, ROOM_PHOTO_SIDE);
    } catch {
      toast.error("This photo could not be read. Try another one.");
      return;
    }
    await save(small);
  };

  return (
    <div className="group/photo relative h-full min-h-[112px]">
      {room.photo ? (
        <img src={room.photo} alt={`${room.name} photo`} loading="lazy" className="absolute inset-0 h-full w-full object-cover" />
      ) : (
        <RoomIllustration variant={variantForRoom(room.type)} palette={palette?.colors} label={room.name} />
      )}
      <input ref={input} type="file" accept="image/jpeg,image/png" className="hidden" onChange={choose} />
      <div className="absolute bottom-1.5 left-1.5 flex gap-1">
        <button
          onClick={() => input.current?.click()}
          disabled={saving}
          className="rounded-lg bg-white/90 p-1.5 text-forest shadow-soft hover:bg-white disabled:opacity-60"
          aria-label={room.photo ? `Change photo of ${room.name}` : `Upload a photo of ${room.name}`}
          title={room.photo ? "Change photo" : "Upload photo"}
        >
          {saving ? <Loader2 className="size-3.5 animate-spin" /> : <Camera className="size-3.5" />}
        </button>
        {room.photo && (
          <button
            onClick={() => save(null)}
            disabled={saving}
            className="rounded-lg bg-white/90 p-1.5 text-muted shadow-soft hover:bg-white hover:text-danger disabled:opacity-60"
            aria-label={`Remove photo of ${room.name}`}
            title="Remove photo"
          >
            <ImageOff className="size-3.5" />
          </button>
        )}
      </div>
    </div>
  );
}

export default function ProjectDetailsPage() {
  const { id } = useParams();
  const { data: project, loading, error, reload } = useAsync(() => projectService.get(id), [id]);
  const [roomModal, setRoomModal] = useState({ open: false, room: null });
  const [confirm, setConfirm] = useState(null); // { kind: "room" | "project", item }
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const navigate = useNavigate();

  if (loading && !project) return <Spinner label="Loading project…" />;
  if (error) return <ErrorState error={error} onRetry={reload} />;

  const saveRoom = async (room) => {
    try {
      if (roomModal.room) {
        await projectService.updateRoom(id, roomModal.room.id, room);
        toast.success(`${room.name} updated.`);
      } else {
        await projectService.addRoom(id, room);
        toast.success(`${room.name} added to the project.`);
      }
      setRoomModal({ open: false, room: null });
      reload();
    } catch (err) {
      toast.error(err.message);
    }
  };

  const doDelete = async () => {
    setBusy(true);
    try {
      if (confirm.kind === "room") {
        await projectService.deleteRoom(id, confirm.item.id);
        toast.success(`${confirm.item.name} removed.`);
        setConfirm(null);
        reload();
      } else {
        await projectService.remove(id);
        toast.success(`“${project.name}” was deleted.`);
        navigate("/projects", { replace: true });
      }
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };

  const totalArea = project.rooms.reduce((sum, r) => sum + (r.unit === "m" ? floorArea(r) * 10.7639 : floorArea(r)), 0);
  const cover = projectCover(project);

  return (
    <>
      <Link to="/projects" className="mb-5 inline-flex items-center gap-2 text-sm font-semibold text-muted hover:text-forest">
        <ArrowLeft className="size-4" /> My Projects
      </Link>

      <section className="overflow-hidden rounded-[28px] border border-line/80 bg-white shadow-soft">
        <div className="grid md:grid-cols-[1.4fr_1fr]">
          <div className="p-6 sm:p-8">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge status={project.status} />
              <Badge tone="neutral" icon={Home}>
                {project.propertyType}
              </Badge>
            </div>
            <h1 className="mt-3 text-3xl font-bold tracking-tight">{project.name}</h1>
            <p className="mt-2 max-w-xl text-sm text-charcoal/70">{project.description || "No description yet."}</p>
            <dl className="mt-6 grid grid-cols-2 gap-4 text-sm sm:grid-cols-4">
              {[
                { icon: MapPin, label: "Location", value: project.location || "—" },
                { icon: CalendarDays, label: "Start date", value: formatDate(project.startDate) },
                { icon: Wallet, label: "Budget", value: project.budget ? formatCurrency(project.budget) : "Not set" },
                { icon: Ruler, label: "Total area", value: totalArea ? `${Math.round(totalArea).toLocaleString("en-IN")} sq.ft` : "—" },
              ].map(({ icon: Icon, label, value }) => (
                <div key={label}>
                  <dt className="flex items-center gap-1.5 text-xs text-muted">
                    <Icon className="size-3.5" /> {label}
                  </dt>
                  <dd className="mt-1 font-semibold text-forest">{value}</dd>
                </div>
              ))}
            </dl>
            <div className="mt-7 flex flex-wrap gap-3">
              <Button to={`/design-studio?project=${project.id}`} icon={Sparkles}>
                Generate design
              </Button>
              <Button to={`/budget?project=${project.id}`} variant="secondary" icon={Calculator}>
                Budget
              </Button>
              {Number.isFinite(project.locationLat) ? (
                <Button to={`/nearby?project=${project.id}`} variant="secondary" icon={MapPin}>
                  Find materials near this site
                </Button>
              ) : (
                <Button to={`/projects/${project.id}/edit`} variant="secondary" icon={MapPin} title="Pin the project location to find nearby stores">
                  Pin location to find nearby stores
                </Button>
              )}
              <Button to={`/projects/${project.id}/edit`} variant="ghost" icon={Pencil}>
                Edit
              </Button>
              <Button variant="danger-ghost" icon={Trash2} onClick={() => setConfirm({ kind: "project", item: project })}>
                Delete
              </Button>
            </div>
          </div>
          <div className="min-h-[220px]">
            <ProjectCoverImage cover={cover} label={`${project.name} cover`} />
          </div>
        </div>
      </section>

      <div className="mt-8 grid gap-6 xl:grid-cols-[1fr_340px]">
        <section>
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-lg font-bold">Rooms</h2>
              <p className="text-sm text-muted">Dimensions drive material quantities and design layouts.</p>
            </div>
            <Button size="sm" icon={Plus} onClick={() => setRoomModal({ open: true, room: null })}>
              Add room
            </Button>
          </div>
          {project.rooms.length === 0 ? (
            <EmptyState icon={Ruler} title="No rooms yet" message="Add the rooms you want to design, with their dimensions." action={<Button icon={Plus} onClick={() => setRoomModal({ open: true, room: null })}>Add first room</Button>} />
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {project.rooms.map((room) => {
                const palette = COLOUR_PALETTES.find((p) => p.id === room.colour);
                const roomDesigns = project.designs.filter((d) => d.roomId === room.id);
                const selected = roomDesigns.find((d) => d.selected);
                const unit = MEASUREMENT_UNITS.find((u) => u.id === room.unit);
                return (
                  <Card key={room.id} className="overflow-hidden">
                    <div className="flex">
                      <div className="w-28 shrink-0 sm:w-36">
                        <RoomPicture projectId={project.id} room={room} palette={palette} onChanged={reload} />
                      </div>
                      <div className="min-w-0 flex-1 p-4">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="truncate font-bold text-forest">{room.name}</p>
                            <p className="text-xs text-muted">
                              {room.type} · {room.style}
                            </p>
                          </div>
                          <div className="flex shrink-0">
                            <button onClick={() => setRoomModal({ open: true, room })} className="rounded-lg p-1.5 text-muted hover:bg-beige hover:text-forest" aria-label={`Edit ${room.name}`}>
                              <Pencil className="size-4" />
                            </button>
                            <button onClick={() => setConfirm({ kind: "room", item: room })} className="rounded-lg p-1.5 text-muted hover:bg-danger-light hover:text-danger" aria-label={`Delete ${room.name}`}>
                              <Trash2 className="size-4" />
                            </button>
                          </div>
                        </div>
                        <p className="mt-2 text-sm font-semibold text-charcoal">
                          {room.length} × {room.width}
                          {room.height ? ` × ${room.height}` : ""} {room.unit}
                          <span className="ml-2 font-normal text-muted">
                            {floorArea(room)} {unit?.areaLabel}
                          </span>
                        </p>
                        <div className="mt-3 flex items-center justify-between gap-2">
                          {selected ? <Badge tone="gold">{selected.title}</Badge> : <span className="text-xs text-muted">{roomDesigns.length ? `${roomDesigns.length} concepts` : "No designs yet"}</span>}
                          <Link to={`/design-studio?project=${project.id}&room=${room.id}`} className="inline-flex items-center gap-1 text-xs font-semibold text-forest hover:text-gold">
                            <Sparkles className="size-3.5" /> Design
                          </Link>
                        </div>
                      </div>
                    </div>
                  </Card>
                );
              })}
            </div>
          )}
        </section>

        <aside className="space-y-6">
          <Card className="p-6">
            <CardHeader title="Budget snapshot" />
            <p className="mt-4 text-xs text-muted">Current estimate</p>
            <p className="text-2xl font-bold text-forest">{project.estimatedTotal ? formatCurrency(project.estimatedTotal) : "—"}</p>
            {project.budget ? (
              <>
                <div className="mt-3 h-2 overflow-hidden rounded-full bg-beige-dark">
                  <div className={`h-full rounded-full ${project.estimatedTotal > project.budget ? "bg-danger" : "bg-sage"}`} style={{ width: `${Math.min(100, (project.estimatedTotal / project.budget) * 100)}%` }} />
                </div>
                <p className="mt-2 text-xs text-muted">
                  {Math.round((project.estimatedTotal / project.budget) * 100)}% of {formatCurrency(project.budget)} budget
                </p>
              </>
            ) : null}
            <Button to={`/budget?project=${project.id}`} variant="soft" size="sm" className="mt-5 w-full">
              Open budget estimator
            </Button>
          </Card>
          <Card className="p-6">
            <CardHeader title="Designs" subtitle={`${project.designs.length} concept${project.designs.length === 1 ? "" : "s"} generated`} />
            <ul className="mt-4 space-y-3">
              {project.designs.slice(0, 4).map((d) => (
                <li key={d.id} className="flex items-center gap-3">
                  <div className="size-12 shrink-0 overflow-hidden rounded-xl">
                    <DesignVisual design={d} roomType={project.rooms.find((r) => r.id === d.roomId)?.type} className="h-full w-full" showLabel={false} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-forest">{d.title}</p>
                    <p className="text-xs text-muted">{timeAgo(d.createdAt)}</p>
                  </div>
                  {d.selected && <Badge tone="forest">Selected</Badge>}
                </li>
              ))}
              {project.designs.length === 0 && <li className="text-sm text-muted">No designs generated yet.</li>}
            </ul>
          </Card>
        </aside>
      </div>

      <RoomFormModal open={roomModal.open} room={roomModal.room} onClose={() => setRoomModal({ open: false, room: null })} onSave={saveRoom} />
      <ConfirmDialog
        open={Boolean(confirm)}
        onClose={() => setConfirm(null)}
        onConfirm={doDelete}
        loading={busy}
        title={confirm?.kind === "room" ? "Remove room?" : "Delete project?"}
        confirmLabel={confirm?.kind === "room" ? "Remove room" : "Delete project"}
        message={
          confirm?.kind === "room"
            ? `${confirm.item.name}, its designs and its budget lines will be removed.`
            : `“${project.name}” and everything in it will be permanently removed.`
        }
      />
    </>
  );
}
