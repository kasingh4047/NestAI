import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { FolderKanban, MoreHorizontal, Pencil, Plus, Search, Trash2, Eye } from "lucide-react";
import { Button } from "../../components/ui/Button";
import { ConfirmDialog } from "../../components/ui/Modal";
import { EmptyState, ErrorState, PageHeader, Skeleton } from "../../components/ui/Feedback";
import { ProjectCard } from "../../components/project/ProjectCard";
import { useToast } from "../../context/ToastContext";
import { useAsync } from "../../hooks/useAsync";
import { projectService } from "../../services";
import { PROJECT_STATUSES } from "../../utils/constants";

function CardMenu({ project, onDelete }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const navigate = useNavigate();
  useEffect(() => {
    if (!open) return;
    const close = (e) => !ref.current?.contains(e.target) && setOpen(false);
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);
  const items = [
    { label: "View details", icon: Eye, onClick: () => navigate(`/projects/${project.id}`) },
    { label: "Edit project", icon: Pencil, onClick: () => navigate(`/projects/${project.id}/edit`) },
    { label: "Delete", icon: Trash2, onClick: () => onDelete(project), danger: true },
  ];
  return (
    <div ref={ref} className="relative">
      <button onClick={() => setOpen((o) => !o)} className="rounded-lg p-1.5 text-muted hover:bg-beige hover:text-forest" aria-label={`Actions for ${project.name}`} aria-expanded={open}>
        <MoreHorizontal className="size-5" />
      </button>
      {open && (
        <div className="absolute right-0 z-10 mt-1 w-44 animate-slide-up rounded-2xl border border-line bg-white p-1.5 shadow-lift">
          {items.map(({ label, icon: Icon, onClick, danger }) => (
            <button
              key={label}
              onClick={() => (setOpen(false), onClick())}
              className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-sm ${danger ? "text-danger hover:bg-danger-light" : "hover:bg-beige"}`}
            >
              <Icon className="size-4" /> {label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export default function ProjectsPage() {
  const [query, setQuery] = useState("");
  const [debounced, setDebounced] = useState("");
  const [status, setStatus] = useState("");
  const [toDelete, setToDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const toast = useToast();

  useEffect(() => {
    const t = setTimeout(() => setDebounced(query), 250);
    return () => clearTimeout(t);
  }, [query]);

  const { data, loading, error, reload } = useAsync(() => projectService.list({ q: debounced, status }), [debounced, status]);

  const confirmDelete = async () => {
    setDeleting(true);
    try {
      await projectService.remove(toDelete.id);
      toast.success(`“${toDelete.name}” was deleted.`);
      setToDelete(null);
      reload();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setDeleting(false);
    }
  };

  const filtersActive = debounced || status;

  return (
    <>
      <PageHeader
        eyebrow="Workspace"
        title="My Projects"
        subtitle="Scan status, reopen work and start a new room design."
        actions={
          <Button to="/projects/new" icon={Plus}>
            New project
          </Button>
        }
      />

      <div className="mb-6 flex flex-col gap-4 rounded-3xl border border-line/80 bg-white p-3 shadow-soft lg:flex-row lg:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search projects by name or location…"
            className="h-11 w-full rounded-xl bg-beige/60 pl-10 pr-3 text-sm placeholder:text-muted/80 focus:bg-white focus:outline-none focus:ring-4 focus:ring-sage/25"
            aria-label="Search projects"
          />
        </div>
        <div className="flex gap-1.5 overflow-x-auto pb-1 lg:pb-0" role="tablist" aria-label="Filter by status">
          {["", ...PROJECT_STATUSES].map((s) => (
            <button
              key={s || "all"}
              role="tab"
              aria-selected={status === s}
              onClick={() => setStatus(s)}
              className={`whitespace-nowrap rounded-full px-3.5 py-2 text-xs font-semibold transition ${status === s ? "bg-forest text-white" : "text-charcoal/70 hover:bg-beige"}`}
            >
              {s || "All"}
            </button>
          ))}
        </div>
      </div>

      {error ? (
        <ErrorState error={error} onRetry={reload} />
      ) : loading && !data ? (
        <div className="grid gap-6 sm:grid-cols-2 xl:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-[360px]" />
          ))}
        </div>
      ) : data.length === 0 ? (
        filtersActive ? (
          <EmptyState icon={Search} title="No matching projects" message="Try a different search term or status filter." action={<Button variant="secondary" onClick={() => (setQuery(""), setStatus(""))}>Clear filters</Button>} />
        ) : (
          <EmptyState icon={FolderKanban} title="Start your first project" message="A project groups the rooms, designs, materials and budget for one property." action={<Button to="/projects/new" icon={Plus}>Create project</Button>} />
        )
      ) : (
        <div className={`grid gap-6 sm:grid-cols-2 xl:grid-cols-3 ${loading ? "opacity-60" : ""}`}>
          {data.map((p, i) => (
            <ProjectCard key={p.id} project={p} index={i} actions={<CardMenu project={p} onDelete={setToDelete} />} />
          ))}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(toDelete)}
        onClose={() => setToDelete(null)}
        onConfirm={confirmDelete}
        loading={deleting}
        title="Delete project?"
        confirmLabel="Delete project"
        message={`“${toDelete?.name}” and its rooms, designs and budget will be permanently removed. This cannot be undone.`}
      />
    </>
  );
}
