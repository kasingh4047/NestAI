import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { AlertTriangle, Camera, CheckCircle2, Clock3, GitCompare, Info, Loader2, Plus, RefreshCw, Ruler, Sparkles, Trash2, Wand2, XCircle } from "lucide-react";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { Badge } from "../../components/ui/Badge";
import { ConfirmDialog, Modal } from "../../components/ui/Modal";
import { EmptyState, ErrorState, PageHeader, Skeleton, Spinner } from "../../components/ui/Feedback";
import { ChipGroup, Input, Select, Textarea } from "../../components/ui/FormControls";
import { ImageUpload } from "../../components/ui/ImageUpload";
import { DesignCard, DesignVisual, MaterialsUsed, paletteOf } from "../../components/design/DesignCard";
import { useToast } from "../../context/ToastContext";
import { useAsync } from "../../hooks/useAsync";
import { aiService, designService, projectService } from "../../services";
import { prepareImageForUpload } from "../../utils/imagePrep";
import { LiveGenerationGrid } from "../../components/design/LiveGenerationGrid";
import { MaterialPlan } from "../../components/design/MaterialPlan";
import { COLOUR_PALETTES, INTERIOR_STYLES, MATERIAL_PREFERENCES, MEASUREMENT_UNITS, ROOM_TYPES } from "../../utils/constants";
import { floorArea, formatCurrency, formatDate } from "../../utils/format";

const NEW_ROOM = "__new__";

const STEPS = [
  { key: "QUEUED", label: "Queued", icon: Clock3 },
  { key: "PROCESSING", label: "Generating", icon: Loader2 },
  { key: "COMPLETED", label: "Completed", icon: CheckCircle2 },
];

function GenerationStatus({ job, onRetry }) {
  if (!job) return null;
  const failed = job.status === "FAILED";
  const activeIndex = failed ? 1 : STEPS.findIndex((s) => s.key === job.status);
  return (
    <Card className={`p-5 ${failed ? "border-danger/30" : ""}`} aria-live="polite">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
        {STEPS.map((step, i) => {
          const Icon = failed && i === 1 ? XCircle : step.icon;
          const done = i < activeIndex || job.status === "COMPLETED";
          const active = i === activeIndex && !failed && job.status !== "COMPLETED";
          return (
            <div key={step.key} className="flex items-center gap-2">
              <span
                className={`grid size-8 place-items-center rounded-full ${
                  failed && i === 1 ? "bg-danger-light text-danger" : done ? "bg-forest text-white" : active ? "bg-gold-light text-[#7d5f2c]" : "bg-beige text-muted"
                }`}
              >
                <Icon className={`size-4 ${active && step.key === "PROCESSING" ? "animate-spin" : ""}`} />
              </span>
              <span className={`text-sm font-semibold ${done || active ? "text-forest" : "text-muted"}`}>{failed && i === 1 ? "Failed" : step.label}</span>
            </div>
          );
        })}
        {!failed && job.status !== "COMPLETED" && <span className="ml-auto text-sm font-bold text-forest">{job.progress ?? 0}%</span>}
      </div>
      {!failed && job.status !== "COMPLETED" && (
        <>
          <div className="mt-4 h-2 overflow-hidden rounded-full bg-beige-dark" role="progressbar" aria-valuenow={job.progress ?? 0} aria-valuemin={0} aria-valuemax={100}>
            <div className="h-full rounded-full bg-gradient-to-r from-sage to-forest transition-all duration-500" style={{ width: `${job.progress ?? 0}%` }} />
          </div>
          {job.live && <p className="mt-2 text-xs text-muted">The AI is creating 3 concepts. This usually takes 30–90 seconds — you can keep this page open.</p>}
        </>
      )}
      {job.status === "COMPLETED" && job.warning && <p className="mt-3 rounded-xl bg-warning-light px-3 py-2 text-sm text-[#6b5126]">{job.warning}</p>}
      {failed && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-danger-light px-4 py-3">
          <p className="text-sm text-danger">{job.error}</p>
          <Button size="sm" variant="secondary" icon={RefreshCw} onClick={onRetry}>
            Try again
          </Button>
        </div>
      )}
    </Card>
  );
}

export default function DesignStudioPage() {
  const [params, setParams] = useSearchParams();
  const toast = useToast();
  const { data: projects, loading: loadingProjects, error: projectsError, reload: reloadProjects } = useAsync(() => projectService.list(), []);

  const [mode, setMode] = useState("photo");
  const [projectId, setProjectId] = useState(params.get("project") || "");
  const [roomId, setRoomId] = useState(params.get("room") || "");
  const [photos, setPhotos] = useState([]);
  const [style, setStyle] = useState(INTERIOR_STYLES.includes(params.get("style")) ? params.get("style") : "Modern");
  const [palette, setPalette] = useState(COLOUR_PALETTES.some((p) => p.id === params.get("palette")) ? params.get("palette") : "warm-neutrals");
  const [instructions, setInstructions] = useState("");
  const [dims, setDims] = useState({ length: "", width: "", height: "", unit: "ft" });
  const [budget, setBudget] = useState("");
  const [materials, setMaterials] = useState(["Wood finishes"]);
  const [errors, setErrors] = useState({});

  const [job, setJob] = useState(null);
  const [lastRequest, setLastRequest] = useState(null);
  const poller = useRef(null); // unsubscribe function for the running job's live updates
  const [compare, setCompare] = useState([]);
  const [preview, setPreview] = useState(null);
  const [compareOpen, setCompareOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  // Whether real AI generation is available (backend running + OpenAI key configured).
  const { data: aiStatus, loading: checkingAi, reload: recheckAi } = useAsync(() => aiService.status(), []);

  // A room typed straight into the studio (used when the project has none, or "+ New room" is chosen).
  const [newRoom, setNewRoom] = useState({ name: "", type: "Living Room" });
  const justCreatedRoom = useRef(null);

  // Default to the first project/room once projects load.
  useEffect(() => {
    if (!projects?.length) return;
    const project = projects.find((p) => p.id === projectId) || projects.find((p) => p.rooms.length) || projects[0];
    if (project.id !== projectId) setProjectId(project.id);
    if (roomId !== NEW_ROOM && !project.rooms.some((r) => r.id === roomId)) setRoomId(project.rooms[0]?.id || NEW_ROOM);
  }, [projects]); // eslint-disable-line react-hooks/exhaustive-deps

  const project = projects?.find((p) => p.id === projectId);
  const room = project?.rooms.find((r) => r.id === roomId);
  const isNewRoom = Boolean(project) && !room;

  // Prefill dimensions & preferences from the chosen room.
  useEffect(() => {
    if (!room) return;
    if (justCreatedRoom.current === room.id) {
      // The room was just created from this form and a job is already running for it: keep everything.
      justCreatedRoom.current = null;
      return;
    }
    setDims({ length: room.length ?? "", width: room.width ?? "", height: room.height ?? "", unit: room.unit || "ft" });
    setBudget(room.budget ?? "");
    if (!params.get("style") && room.style && INTERIOR_STYLES.includes(room.style)) setStyle(room.style);
    if (!params.get("palette") && room.colour) setPalette(room.colour);
    setCompare([]);
    setJob(null);
    setParams((p) => {
      const next = new URLSearchParams(p);
      next.set("project", projectId);
      next.set("room", room.id);
      return next;
    }, { replace: true });
  }, [room?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const { data: designs, loading: loadingDesigns, reload: reloadDesigns, setData: setDesigns } = useAsync(
    () => (roomId && roomId !== NEW_ROOM ? designService.list({ roomId }) : Promise.resolve([])),
    [roomId],
  );

  // ---- Materials & automatic budget for one concept (preferred design by default)
  const [planDesignId, setPlanDesignId] = useState(null);
  const [confirmApply, setConfirmApply] = useState(false);
  const [applying, setApplying] = useState(false);
  const materialsRef = useRef(null);
  const planDesign = designs?.find((d) => d.id === planDesignId) || designs?.find((d) => d.selected) || designs?.[0] || null;
  const {
    data: plan,
    loading: loadingPlan,
    error: planError,
    reload: reloadPlan,
  } = useAsync(() => (planDesign ? designService.materials(planDesign.id) : Promise.resolve(null)), [planDesign?.id]);

  const showMaterials = (design) => {
    setPlanDesignId(design.id);
    requestAnimationFrame(() => materialsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
  };

  const applyMaterials = async () => {
    setApplying(true);
    try {
      const res = await designService.applyMaterials(planDesign.id);
      setConfirmApply(false);
      toast.success(
        `${res.added} materials added for ${room?.name}${res.replaced ? ` (replaced ${res.replaced} earlier items)` : ""}. Open the Budget Estimator to adjust quantities or suppliers.`,
        "Budget updated",
      );
    } catch (err) {
      toast.error(err.message);
    } finally {
      setApplying(false);
    }
  };

  // The poller outlives renders (and a room may be created mid-flow), so it must call the latest reload.
  const reloadDesignsRef = useRef(reloadDesigns);
  reloadDesignsRef.current = reloadDesigns;

  useEffect(() => () => poller.current?.(), []); // stop live updates when leaving the page

  const generating = job && ["QUEUED", "PROCESSING"].includes(job.status);

  // When generation starts, bring the progress bar and live previews into view so they can be watched.
  const statusRef = useRef(null);
  useEffect(() => {
    if (generating) statusRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [generating]);

  /** Returns the first problem (shown in a toast) or null; field errors are highlighted inline. */
  const validateRequest = () => {
    const e = {};
    if (!projectId) e.project = "Select a project";
    if (isNewRoom) {
      if (!newRoom.name.trim()) e.roomName = "Give the room a name";
    } else if (!roomId) e.room = "Select a room";
    if (mode === "photo" && photos.length === 0) e.photo = "Upload at least one room photograph";
    if (mode === "photo" && photos.some((p) => p.status !== "done")) e.photo = "Wait for the photo upload to finish";
    if (mode === "dimension" || isNewRoom) {
      if (!(Number(dims.length) > 0)) e.length = "Enter the length";
      if (!(Number(dims.width) > 0)) e.width = "Enter the width";
    }
    setErrors(e);
    return Object.values(e)[0] || null;
  };

  /** Creates the room typed into the studio, so designs have somewhere to be saved. */
  const createRoomFromForm = async () => {
    const created = await projectService.addRoom(projectId, {
      name: newRoom.name.trim(),
      type: newRoom.type,
      length: Number(dims.length),
      width: Number(dims.width),
      height: dims.height ? Number(dims.height) : null,
      unit: dims.unit,
      style,
      colour: palette,
      budget: budget ? Number(budget) : null,
    });
    justCreatedRoom.current = created.id;
    setRoomId(created.id);
    setNewRoom({ name: "", type: "Living Room" });
    reloadProjects();
    toast.success(`${created.name} was added to ${project.name}.`);
    return created;
  };

  const startJob = async (request) => {
    poller.current?.();
    setJob({ status: "QUEUED", progress: 0, live: aiStatus?.available });
    try {
      const started = await designService.generate(request);
      const live = Boolean(started.live ?? aiStatus?.available);
      setJob((j) => ({ ...j, live }));
      let finished = false;
      // Real-time updates: each partial preview is pushed as soon as the AI draws it.
      poller.current = designService.subscribe(
        started.jobId,
        (state) => {
          if (finished) return;
          setJob({ ...state, live });
          if (state.status === "COMPLETED") {
            finished = true;
            toast.success(
              live ? `${state.designs.length} AI-generated concepts are ready to review.` : `${state.designs.length} sample concepts are ready (demo mode).`,
              live ? "AI designs ready" : "Designs generated",
            );
            reloadDesignsRef.current();
            reloadProjects();
          } else if (state.status === "FAILED") {
            finished = true;
          }
        },
        (err) => {
          if (!finished) setJob({ status: "FAILED", error: err.message, live });
          finished = true;
        },
      );
    } catch (err) {
      setJob({ status: "FAILED", error: err.message });
    }
  };

  const generate = async () => {
    const problem = validateRequest();
    if (problem) {
      toast.error(problem);
      return;
    }
    let photo = null;
    if (mode === "photo") {
      try {
        photo = await prepareImageForUpload(photos[0].file);
      } catch {
        toast.error("This photo could not be processed. Try saving it as JPG or PNG.");
        return;
      }
    }
    let targetRoomId = roomId;
    if (isNewRoom) {
      try {
        targetRoomId = (await createRoomFromForm()).id;
      } catch (err) {
        toast.error(err.message);
        return;
      }
    }
    const request = {
      projectId,
      roomId: targetRoomId,
      mode,
      style,
      palette,
      instructions: instructions.trim(),
      ...(mode === "photo"
        ? { photo, photoCount: photos.length }
        : { dimensions: { ...dims, length: Number(dims.length), width: Number(dims.width), height: dims.height ? Number(dims.height) : null }, budget: budget ? Number(budget) : null, materials }),
    };
    setLastRequest(request);
    startJob(request);
  };

  const updateDesign = (updated) => setDesigns((list) => list.map((d) => (d.id === updated.id ? { ...d, ...updated } : updated.selected && d.roomId === updated.roomId ? { ...d, selected: false } : d)));

  const favourite = async (design) => {
    try {
      const updated = await designService.toggleFavourite(design.id);
      updateDesign(updated);
      toast.success(updated.favourite ? "Saved to favourites." : "Removed from favourites.");
    } catch (err) {
      toast.error(err.message);
    }
  };

  const select = async (design) => {
    setBusy(true);
    try {
      const updated = await designService.select(design.id);
      updateDesign({ ...updated, selected: true });
      toast.success(`“${design.title}” is now the preferred design for ${room.name}.`);
      setPreview(null);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };

  // Delete one concept ({ design }) or every concept for this room ({ all: true }).
  const [toDelete, setToDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const confirmDelete = async () => {
    setDeleting(true);
    try {
      const { deleted } = await designService.remove(toDelete.all ? { roomId: room.id } : { id: toDelete.design.id });
      const gone = new Set(deleted);
      setDesigns((list) => (list || []).filter((d) => !gone.has(d.id)));
      setCompare((ids) => ids.filter((i) => !gone.has(i)));
      setPreview((p) => (p && gone.has(p.id) ? null : p));
      if (gone.has(planDesignId)) setPlanDesignId(null);
      if (gone.size > 1 || compare.filter((i) => !gone.has(i)).length < 2) setCompareOpen(false);
      toast.success(toDelete.all ? `Deleted ${gone.size} concepts for ${room.name}.` : `Deleted “${toDelete.design.title}”.`, "Design deleted");
      setToDelete(null);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setDeleting(false);
    }
  };

  const toggleCompare = (design) =>
    setCompare((ids) => (ids.includes(design.id) ? ids.filter((i) => i !== design.id) : ids.length >= 3 ? (toast.info("You can compare up to 3 designs at a time."), ids) : [...ids, design.id]));

  const latestIds = useMemo(() => new Set(job?.status === "COMPLETED" ? job.designs.map((d) => d.id) : []), [job]);
  const compared = (designs || []).filter((d) => compare.includes(d.id));
  const unit = MEASUREMENT_UNITS.find((u) => u.id === dims.unit);

  if (loadingProjects) return <Spinner label="Loading your projects…" />;
  if (projectsError) return <ErrorState error={projectsError} onRetry={reloadProjects} />;

  if (!projects.length) {
    return (
      <>
        <PageHeader eyebrow="Create" title="AI Design Studio" />
        <EmptyState icon={Sparkles} title="Create a project first" message="Designs belong to a room inside a project. Create a project and add a room to get started." action={<Button to="/projects/new" icon={Plus}>Create project</Button>} />
      </>
    );
  }

  return (
    <>
      <PageHeader
        eyebrow="Create"
        title="AI Design Studio"
        subtitle="Upload a room photo or enter its dimensions, set your preferences and review generated concepts."
        actions={
          checkingAi ? (
            <Badge tone="neutral" icon={Loader2}>Checking AI service…</Badge>
          ) : aiStatus?.available ? (
            <Badge tone="success" icon={Sparkles}>Live AI · {aiStatus.provider} · {String(aiStatus.model || "").split("/").pop()}</Badge>
          ) : (
            <Badge tone="warning" icon={Info}>Demo mode</Badge>
          )
        }
      />

      {!checkingAi && !aiStatus?.available && (
        <div className="mb-6 flex flex-wrap items-start gap-3 rounded-2xl border border-gold/30 bg-gold-light/60 p-4 text-sm text-[#6b5126]">
          <AlertTriangle className="mt-0.5 size-5 shrink-0" />
          <p className="min-w-0 flex-1">
            <strong>Demo mode — real AI images are not available:</strong> {aiStatus?.reason || "The AI service is unavailable."} Until it is, “generated” concepts are sample illustrations
            coloured by your chosen style and palette, not AI output. Tip: type “fail” in the instructions to preview the failed state.
          </p>
          <Button size="sm" variant="secondary" icon={RefreshCw} onClick={recheckAi}>
            Check again
          </Button>
        </div>
      )}
      {aiStatus?.available && (
        <div className="mb-6 flex gap-3 rounded-2xl border border-sage/60 bg-sage-lighter p-4 text-sm text-forest">
          <Sparkles className="mt-0.5 size-5 shrink-0 text-gold" />
          {aiStatus.photoSupported === false ? (
            <p>
              <strong>Free AI image generation is on</strong> ({aiStatus.provider}). Designs are drawn from your room's type, size, style and colour palette. The free service can't redesign an
              uploaded photo, so photos are kept with the brief but don't change the image. There is a daily free limit that resets at 5:30 AM IST. Images are conceptual visualisations, not
              construction-accurate plans.
            </p>
          ) : (
            <p>
              <strong>AI image generation is on.</strong> Photo-based designs keep your room's walls, windows and viewpoint and restyle the interior; dimension-based designs are created from your
              brief. Images are conceptual visualisations, not construction-accurate plans.
            </p>
          )}
        </div>
      )}

      {/* Mode switch */}
      <div className="mb-6 inline-flex rounded-2xl border border-line bg-white p-1 shadow-soft" role="tablist">
        {[
          { id: "photo", label: "Photo-based design", icon: Camera },
          { id: "dimension", label: "Dimension-based design", icon: Ruler },
        ].map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            role="tab"
            aria-selected={mode === id}
            onClick={() => (setMode(id), setErrors({}))}
            className={`flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition ${mode === id ? "bg-forest text-white" : "text-charcoal/70 hover:bg-beige"}`}
          >
            <Icon className="size-4" />
            <span className="hidden sm:inline">{label}</span>
            <span className="sm:hidden">{id === "photo" ? "Photo" : "Dimensions"}</span>
          </button>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.25fr_1fr]">
        {/* Left: room + input */}
        <Card className="bg-beige/50 p-6">
          <div className="grid gap-4 sm:grid-cols-2">
            <Select
              label="Project"
              value={projectId}
              error={errors.project}
              onChange={(e) => {
                const p = projects.find((x) => x.id === e.target.value);
                setProjectId(p.id);
                setRoomId(p.rooms[0]?.id || NEW_ROOM);
                setErrors({});
              }}
              options={projects.map((p) => ({ value: p.id, label: p.name }))}
            />
            <Select
              label="Room"
              value={isNewRoom ? NEW_ROOM : roomId}
              error={errors.room}
              onChange={(e) => {
                setRoomId(e.target.value);
                setErrors({});
                // A new room starts with empty measurements rather than the previous room's.
                if (e.target.value === NEW_ROOM) setDims((d) => ({ length: "", width: "", height: "", unit: d.unit }));
              }}
              options={[...(project?.rooms || []).map((r) => ({ value: r.id, label: `${r.name} · ${r.type}` })), { value: NEW_ROOM, label: "+ New room…" }]}
            />
          </div>

          {isNewRoom && (
            <div className="mt-4 rounded-2xl border border-sage/70 bg-white p-4">
              <p className="text-sm font-semibold text-forest">{project.rooms.length ? "New room" : "This project has no rooms yet — add one here"}</p>
              <p className="mb-3 text-xs text-muted">It's saved to {project.name} when you generate designs.</p>
              <div className="grid gap-3 sm:grid-cols-2">
                <Input
                  label="Room name"
                  placeholder="e.g. Living Room"
                  value={newRoom.name}
                  onChange={(e) => (setNewRoom((r) => ({ ...r, name: e.target.value })), setErrors((er) => ({ ...er, roomName: undefined })))}
                  error={errors.roomName}
                  required
                  maxLength={80}
                />
                <Select label="Room type" value={newRoom.type} onChange={(e) => setNewRoom((r) => ({ ...r, type: e.target.value }))} options={ROOM_TYPES} required />
              </div>
              {mode === "photo" && (
                <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <Input label="Length" type="number" min="0" value={dims.length} onChange={(e) => setDims({ ...dims, length: e.target.value })} error={errors.length} suffix={dims.unit} required />
                  <Input label="Width" type="number" min="0" value={dims.width} onChange={(e) => setDims({ ...dims, width: e.target.value })} error={errors.width} suffix={dims.unit} required />
                  <Input label="Height" type="number" min="0" value={dims.height} onChange={(e) => setDims({ ...dims, height: e.target.value })} suffix={dims.unit} />
                  <Select label="Unit" value={dims.unit} onChange={(e) => setDims({ ...dims, unit: e.target.value })} options={MEASUREMENT_UNITS.map((u) => ({ value: u.id, label: u.id }))} />
                </div>
              )}
            </div>
          )}

          <div className="mt-6">
            {mode === "photo" ? (
              <>
                <h2 className="text-base font-bold">Upload a room photo</h2>
                <p className="mb-3 text-sm text-muted">A clear, well-lit photo taken from a corner works best.</p>
                <ImageUpload value={photos} onChange={setPhotos} maxFiles={8} maxSizeMB={25} onError={(m) => toast.error(m, "Some files were not added")} />
                {aiStatus?.available && aiStatus.photoSupported === false && (
                  <p className="mt-2 flex items-start gap-1.5 text-xs text-muted">
                    <Info className="mt-0.5 size-3.5 shrink-0 text-gold" /> The free AI draws a new room from your details and style; it doesn't edit this photo.
                  </p>
                )}
                {errors.photo && <p className="mt-2 text-xs font-medium text-danger">{errors.photo}</p>}
                {photos.length > 0 && room && (
                  <p className="mt-3 text-xs text-muted">
                    Linked to <strong className="text-forest">{room.name}</strong> in {project.name} · {room.length} × {room.width} {room.unit}
                  </p>
                )}
              </>
            ) : (
              <>
                <h2 className="text-base font-bold">Room dimensions</h2>
                <p className="mb-3 text-sm text-muted">Pre-filled from the room — adjust if needed.</p>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <Input label="Length" type="number" min="0" value={dims.length} onChange={(e) => setDims({ ...dims, length: e.target.value })} error={errors.length} suffix={dims.unit} />
                  <Input label="Width" type="number" min="0" value={dims.width} onChange={(e) => setDims({ ...dims, width: e.target.value })} error={errors.width} suffix={dims.unit} />
                  <Input label="Height" type="number" min="0" value={dims.height} onChange={(e) => setDims({ ...dims, height: e.target.value })} suffix={dims.unit} />
                  <Select label="Unit" value={dims.unit} onChange={(e) => setDims({ ...dims, unit: e.target.value })} options={MEASUREMENT_UNITS.map((u) => ({ value: u.id, label: u.id }))} />
                </div>
                <p className="mt-3 text-sm text-charcoal/80">
                  Floor area: <strong className="text-forest">{floorArea(dims) || "—"} {unit?.areaLabel}</strong>
                </p>
                <Input className="mt-4" label="Budget for this room" type="number" min="0" step="1000" suffix="INR" value={budget} onChange={(e) => setBudget(e.target.value)} hint={budget > 0 ? formatCurrency(Number(budget)) : "Optional"} />
                <p className="mb-2 mt-4 text-sm font-semibold">Material preferences</p>
                <ChipGroup options={MATERIAL_PREFERENCES} value={materials} onChange={setMaterials} multiple />
              </>
            )}
          </div>
        </Card>

        {/* Right: preferences */}
        <Card className="flex flex-col p-6">
          <h2 className="text-base font-bold">Design preferences</h2>
          <p className="mb-2 mt-4 text-sm font-semibold">Interior style</p>
          <ChipGroup options={INTERIOR_STYLES} value={style} onChange={setStyle} />
          <p className="mb-2 mt-5 text-sm font-semibold">Colour palette</p>
          <div className="grid grid-cols-2 gap-2">
            {COLOUR_PALETTES.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setPalette(p.id)}
                aria-pressed={palette === p.id}
                className={`flex items-center gap-2.5 rounded-xl border px-3 py-2 text-left text-sm transition ${palette === p.id ? "border-forest bg-sage-lighter ring-2 ring-forest/10" : "border-line hover:border-sage"}`}
              >
                <span className="flex -space-x-1">
                  {p.colors.map((c) => (
                    <span key={c} className="size-4 rounded-full ring-2 ring-white" style={{ background: c }} />
                  ))}
                </span>
                <span className="truncate font-medium">{p.name}</span>
              </button>
            ))}
          </div>
          <Textarea
            className="mt-5"
            label="Additional instructions"
            rows={3}
            maxLength={500}
            placeholder="e.g. Keep the existing wooden flooring, add a reading corner by the window."
            value={instructions}
            onChange={(e) => setInstructions(e.target.value)}
            hint={`${instructions.length}/500`}
          />
          <div className="mt-auto pt-6">
            <Button size="lg" className="w-full" icon={generating ? undefined : Wand2} loading={generating} onClick={generate}>
              {generating ? "Generating designs…" : "Generate designs"}
            </Button>
            <p className="mt-2 text-center text-xs text-muted">Concepts are conceptual visualisations, not construction-accurate plans.</p>
          </div>
        </Card>
      </div>

      {/* Status */}
      {job && (
        <div className="mt-6 scroll-mt-24" ref={statusRef}>
          <GenerationStatus job={job} onRetry={() => lastRequest && startJob(lastRequest)} />
        </div>
      )}

      {/* Gallery */}
      <section className="mt-10">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold">Generated concepts {room && <span className="font-normal text-muted">· {room.name}</span>}</h2>
            <p className="text-sm text-muted">Preview, save favourites, compare and choose a preferred design.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            {lastRequest && job?.status === "COMPLETED" && (
              <Button variant="secondary" size="sm" icon={RefreshCw} onClick={() => startJob(lastRequest)}>
                Regenerate
              </Button>
            )}
            <Button variant={compare.length >= 2 ? "gold" : "secondary"} size="sm" icon={GitCompare} disabled={compare.length < 2} onClick={() => setCompareOpen(true)}>
              Compare{compare.length ? ` (${compare.length})` : ""}
            </Button>
            {designs?.length > 0 && !generating && (
              <Button variant="danger-ghost" size="sm" icon={Trash2} onClick={() => setToDelete({ all: true })}>
                Delete all
              </Button>
            )}
          </div>
        </div>

        {generating && job.variants?.length ? (
          <LiveGenerationGrid variants={job.variants} roomType={room?.type || newRoom.type} live={job.live} />
        ) : generating ? (
          <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
            {[0, 1, 2].map((i) => (
              <div key={i} className="overflow-hidden rounded-3xl border border-line bg-white">
                <Skeleton className="aspect-[4/3] rounded-none" />
                <div className="space-y-2 p-4">
                  <Skeleton className="h-4 w-2/3" />
                  <Skeleton className="h-3 w-1/3" />
                </div>
              </div>
            ))}
          </div>
        ) : loadingDesigns && !designs ? (
          <Spinner />
        ) : !designs?.length ? (
          <EmptyState icon={Sparkles} title="No concepts for this room yet" message="Set your preferences above and select Generate designs." />
        ) : (
          <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
            {designs.map((d, i) => (
              <div key={d.id} className={latestIds.has(d.id) ? "animate-slide-up" : ""}>
                <DesignCard
                  design={d}
                  roomType={room?.type}
                  index={i}
                  comparing={compare.includes(d.id)}
                  onToggleCompare={toggleCompare}
                  onPreview={setPreview}
                  onFavourite={favourite}
                  onSelect={select}
                  onMaterials={showMaterials}
                  onDelete={generating ? undefined : (design) => setToDelete({ design })}
                  active={planDesign?.id === d.id}
                  busy={busy}
                />
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Materials & automatic budget for a concept */}
      {!generating && planDesign && (
        <section ref={materialsRef} className="mt-10 scroll-mt-24" aria-label="Materials and budget">
          <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold">Materials & budget</h2>
              <p className="text-sm text-muted">What it takes to build this look in {room?.name}, priced from the catalogue.</p>
            </div>
            <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Choose a concept">
              {designs.map((d) => (
                <button
                  key={d.id}
                  role="tab"
                  aria-selected={planDesign.id === d.id}
                  onClick={() => setPlanDesignId(d.id)}
                  className={`rounded-full px-3 py-1.5 text-xs font-semibold transition ${planDesign.id === d.id ? "bg-forest text-white" : "bg-white text-charcoal/75 ring-1 ring-line hover:bg-sage-lighter"}`}
                >
                  {d.title}
                  {d.selected ? " ★" : ""}
                </button>
              ))}
            </div>
          </div>
          {loadingPlan && !plan ? (
            <Skeleton className="h-96" />
          ) : planError ? (
            <ErrorState error={planError} onRetry={reloadPlan} />
          ) : plan ? (
            <div className={loadingPlan ? "opacity-60" : ""}>
              <div className="mb-4 flex items-center gap-4 rounded-2xl border border-line bg-white p-3">
                <div className="h-16 w-24 shrink-0 overflow-hidden rounded-xl">
                  <DesignVisual design={planDesign} roomType={room?.type} className="h-full w-full" showLabel={false} />
                </div>
                <div className="min-w-0">
                  <p className="truncate font-bold text-forest">{planDesign.title}</p>
                  <p className="text-xs text-muted">
                    {planDesign.style} · {paletteOf(planDesign.palette)?.name}
                    {planDesign.selected && " · your preferred design"}
                  </p>
                </div>
              </div>
              <MaterialPlan plan={plan} title={planDesign.title} onApply={() => setConfirmApply(true)} applying={applying} />
            </div>
          ) : null}
        </section>
      )}

      <ConfirmDialog
        open={confirmApply}
        onClose={() => setConfirmApply(false)}
        onConfirm={applyMaterials}
        loading={applying}
        tone="primary"
        title="Add these materials to your budget?"
        confirmLabel="Add to budget"
        message={`${plan?.lines.length ?? 0} items from “${planDesign?.title}” will be added to ${project?.name}'s budget for ${room?.name}. Any materials already in the budget for this room will be replaced. You can still change quantities and suppliers in the Budget Estimator.`}
      />

      <ConfirmDialog
        open={Boolean(toDelete)}
        onClose={() => !deleting && setToDelete(null)}
        onConfirm={confirmDelete}
        loading={deleting}
        title={toDelete?.all ? `Delete all concepts for ${room?.name}?` : "Delete this design?"}
        confirmLabel={toDelete?.all ? `Delete ${designs?.length ?? ""} concepts` : "Delete design"}
        message={
          toDelete?.all
            ? `All ${designs?.length ?? 0} generated concepts for ${room?.name} will be permanently deleted, including favourites and your preferred design. Materials already added to your budget stay there.`
            : `“${toDelete?.design?.title}”${toDelete?.design?.selected ? " is your preferred design and" : ""} will be permanently deleted. Materials already added to your budget stay there.`
        }
      />

      {/* Preview */}
      <Modal
        open={Boolean(preview)}
        onClose={() => setPreview(null)}
        size="lg"
        title={preview?.title}
        subtitle={preview && `${preview.style} · ${paletteOf(preview.palette)?.name} · ${formatDate(preview.createdAt)}`}
        footer={
          preview && (
            <>
              <Button variant="danger-ghost" icon={Trash2} className="mr-auto" onClick={() => (setToDelete({ design: preview }), setPreview(null))}>
                Delete
              </Button>
              <Button variant="secondary" onClick={() => favourite(preview).then(() => setPreview((p) => p && { ...p, favourite: !p.favourite }))}>
                {preview.favourite ? "Remove favourite" : "Save to favourites"}
              </Button>
              <Button onClick={() => select(preview)} disabled={preview.selected} loading={busy}>
                {preview.selected ? "Preferred design" : "Select as preferred"}
              </Button>
            </>
          )
        }
      >
        {preview && (
          <div className="space-y-4">
            <DesignVisual design={preview} roomType={room?.type} className="aspect-[16/10] rounded-2xl" />
            <p className="text-sm text-charcoal/80">{preview.summary}</p>
            <div className="flex flex-wrap gap-2">
              {paletteOf(preview.palette)?.colors.map((c) => (
                <span key={c} className="flex items-center gap-2 rounded-full border border-line px-2.5 py-1 text-xs">
                  <span className="size-3.5 rounded-full" style={{ background: c }} /> {c}
                </span>
              ))}
            </div>
            <MaterialsUsed materials={preview.materials} detailed />
            <p className="rounded-xl bg-beige px-3 py-2 text-xs text-muted">Conceptual visualisation only — verify measurements and structural details with a professional before construction.</p>
          </div>
        )}
      </Modal>

      {/* Compare */}
      <Modal open={compareOpen} onClose={() => setCompareOpen(false)} size="xl" title="Compare designs" subtitle={room && `${room.name} · ${compared.length} concepts`}>
        <div className={`grid gap-5 ${compared.length === 3 ? "md:grid-cols-3" : "md:grid-cols-2"}`}>
          {compared.map((d) => (
            <div key={d.id} className="flex flex-col rounded-2xl border border-line">
              <DesignVisual design={d} roomType={room?.type} className="aspect-[4/3] rounded-t-2xl" />
              <div className="flex flex-1 flex-col p-4">
                <p className="font-bold text-forest">{d.title}</p>
                <dl className="mt-3 space-y-2 text-sm">
                  {[
                    ["Style", d.style],
                    ["Palette", paletteOf(d.palette)?.name],
                    ["Input", d.mode === "photo" ? "Room photo" : "Dimensions"],
                    ["Estimated cost", d.estimatedTotal != null ? formatCurrency(d.estimatedTotal) : "—"],
                    ["Materials", d.materialCount ? `${d.materialCount} items` : "—"],
                    ["Generated", formatDate(d.createdAt)],
                    ["Favourite", d.favourite ? "Yes" : "No"],
                  ].map(([k, v]) => (
                    <div key={k} className="flex justify-between gap-3 border-b border-line/70 pb-2">
                      <dt className="text-muted">{k}</dt>
                      <dd className="font-medium">{v}</dd>
                    </div>
                  ))}
                </dl>
                <p className="mt-3 text-sm text-charcoal/75">{d.summary}</p>
                <div className="mt-3 flex-1">
                  <MaterialsUsed materials={d.materials} />
                </div>
                <Button className="mt-4 w-full" variant={d.selected ? "soft" : "primary"} disabled={d.selected} loading={busy} onClick={() => select(d).then(() => setCompareOpen(false))}>
                  {d.selected ? "Preferred design" : "Choose this design"}
                </Button>
              </div>
            </div>
          ))}
        </div>
      </Modal>
    </>
  );
}
