import { Link } from "react-router-dom";
import {
  ArrowRight,
  Calculator,
  Check,
  ChevronRight,
  FileText,
  FolderKanban,
  FolderPlus,
  IndianRupee,
  Lightbulb,
  ShoppingBag,
  Sparkles,
  Wand2,
} from "lucide-react";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { Badge, StatusBadge } from "../../components/ui/Badge";
import { ErrorState, Skeleton } from "../../components/ui/Feedback";
import { projectCover } from "../../components/project/ProjectCard";
import { DesignVisual } from "../../components/design/DesignCard";
import { RoomIllustration, variantForRoom } from "../../components/illustrations/RoomIllustration";
import { useAuth } from "../../context/AuthContext";
import { useAsync } from "../../hooks/useAsync";
import { dashboardService } from "../../services";
import { COLOUR_PALETTES } from "../../utils/constants";
import { formatCurrency, timeAgo } from "../../utils/format";
import { WORKFLOW_STEPS, projectProgress } from "../../utils/projectProgress";

const QUICK_ACTIONS = [
  { to: "/projects/new", icon: FolderPlus, title: "New project", text: "Add a home or room" },
  { to: "/design-studio", icon: Wand2, title: "AI design", text: "Ideas from a photo" },
  { to: "/marketplace", icon: ShoppingBag, title: "Materials", text: "Browse & compare" },
  { to: "/budget", icon: Calculator, title: "Budget", text: "See your costs" },
];

const STYLES = [
  { style: "Scandinavian", palette: "earthy-greens", variant: "living" },
  { style: "Luxury", palette: "bold-contrast", variant: "dining" },
  { style: "Minimalist", palette: "monochrome", variant: "kitchen" },
  { style: "Traditional", palette: "terracotta", variant: "bedroom" },
];

const ACTIVITY_ICONS = { design: Sparkles, budget: Calculator, quotation: FileText, project: FolderKanban };

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}

/** Workflow indicator: Rooms → Design → Materials. */
function Stepper({ completed, compact = false }) {
  return (
    <ol className="flex items-center gap-1.5" aria-label={`${completed} of ${WORKFLOW_STEPS.length} steps complete`}>
      {WORKFLOW_STEPS.map((step, i) => {
        const done = i < completed;
        const current = i === completed;
        return (
          <li key={step} className="flex flex-1 flex-col gap-1.5">
            <span className={`h-1.5 rounded-full ${done ? "bg-forest" : current ? "bg-gold" : "bg-beige-dark"}`} />
            {!compact && (
              <span className={`flex items-center gap-1 text-[11px] font-semibold ${done ? "text-forest" : current ? "text-[#8a6a33]" : "text-muted"}`}>
                {done && <Check className="size-3" />}
                {step}
              </span>
            )}
          </li>
        );
      })}
    </ol>
  );
}

/** The single most important card: pick up the most recent unfinished project. */
function ContinueCard({ project }) {
  const { completed, next } = projectProgress(project);
  const cover = projectCover(project);
  const usage = project.budget ? Math.round((project.estimatedTotal / project.budget) * 100) : null;
  return (
    <Card className="flex flex-col overflow-hidden sm:flex-row">
      <Link to={`/projects/${project.id}`} className="h-40 shrink-0 sm:h-auto sm:w-56" aria-label={`Open ${project.name}`}>
        <RoomIllustration {...cover} label={`${project.name} cover`} />
      </Link>
      <div className="flex min-w-0 flex-1 flex-col p-6">
        <p className="text-xs font-bold uppercase tracking-[0.14em] text-gold">Continue where you left off</p>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <Link to={`/projects/${project.id}`} className="text-xl font-bold text-forest hover:underline">
            {project.name}
          </Link>
          <StatusBadge status={project.status} />
        </div>
        <p className="mt-1 text-sm text-muted">
          {project.roomCount} room{project.roomCount === 1 ? "" : "s"} · updated {timeAgo(project.updatedAt)}
          {usage != null && project.estimatedTotal > 0 && ` · ${usage}% of budget estimated`}
        </p>
        <div className="mt-5">
          <Stepper completed={completed} />
        </div>
        <div className="mt-auto flex flex-wrap items-center justify-between gap-3 pt-6">
          <p className="text-sm text-charcoal/75">
            <span className="font-semibold text-forest">Next:</span> {next.hint}
          </p>
          <Button to={next.to} iconRight={ArrowRight}>
            {next.label}
          </Button>
        </div>
      </div>
    </Card>
  );
}

/** Shown to new customers with no projects yet. */
function GettingStarted() {
  const steps = [
    { icon: FolderPlus, title: "Create a project", text: "Name your home and set a budget.", to: "/projects/new" },
    { icon: Wand2, title: "Get AI design ideas", text: "Upload a room photo or enter its size.", to: "/design-studio" },
    { icon: ShoppingBag, title: "Pick materials", text: "Compare supplier prices side by side.", to: "/marketplace" },
    { icon: FileText, title: "Review your budget", text: "See the full cost with labour, delivery and GST.", to: "/budget" },
  ];
  return (
    <Card className="p-6 sm:p-8">
      <h2 className="text-xl font-bold">Let's design your first space</h2>
      <p className="mt-1 text-sm text-muted">Four simple steps from idea to a full budget. Start with step 1.</p>
      <ol className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {steps.map(({ icon: Icon, title, text, to }, i) => (
          <li key={title}>
            <Link to={to} className={`flex h-full flex-col rounded-2xl border p-4 transition hover:shadow-soft ${i === 0 ? "border-forest bg-sage-lighter" : "border-line hover:border-sage"}`}>
              <span className="flex items-center gap-2 text-xs font-bold text-muted">
                <span className={`grid size-6 place-items-center rounded-full ${i === 0 ? "bg-forest text-white" : "bg-beige-dark text-forest"}`}>{i + 1}</span>
                Step {i + 1}
              </span>
              <Icon className="mt-4 size-6 text-forest" />
              <span className="mt-2 font-semibold text-forest">{title}</span>
              <span className="mt-0.5 text-sm text-muted">{text}</span>
            </Link>
          </li>
        ))}
      </ol>
      <Button to="/projects/new" icon={FolderPlus} size="lg" className="mt-6">
        Create my first project
      </Button>
    </Card>
  );
}

function SectionTitle({ title, to, linkLabel }) {
  return (
    <div className="mb-3 flex items-center justify-between">
      <h2 className="text-lg font-bold">{title}</h2>
      {to && (
        <Link to={to} className="inline-flex items-center gap-0.5 text-sm font-semibold text-forest hover:text-gold">
          {linkLabel} <ChevronRight className="size-4" />
        </Link>
      )}
    </div>
  );
}

export default function DashboardPage() {
  const { user } = useAuth();
  const { data, loading, error, reload } = useAsync(() => dashboardService.get(), []);
  const firstName = user?.fullName?.split(" ")[0];
  const today = new Date().toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long" });

  const projects = data?.recentProjects || [];
  const current = projects.find((p) => p.status !== "Completed") || projects[0];
  const isNew = data && data.stats.totalProjects === 0;

  return (
    <div className="space-y-8">
      {/* Welcome */}
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm text-muted">{today}</p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight sm:text-3xl">
            {greeting()}, {firstName}
          </h1>
          <p className="mt-1 text-sm text-muted">{isNew ? "Welcome to NestAI. Let's get your first project started." : "Here's how your projects are coming along."}</p>
        </div>
        <Button to="/projects/new" icon={FolderPlus}>
          New project
        </Button>
      </header>

      {error ? (
        <ErrorState error={error} onRetry={reload} />
      ) : loading ? (
        <div className="space-y-6">
          <div className="grid gap-6 lg:grid-cols-[1.6fr_1fr]">
            <Skeleton className="h-60" />
            <Skeleton className="h-60" />
          </div>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-24" />
            ))}
          </div>
        </div>
      ) : isNew ? (
        <GettingStarted />
      ) : (
        <>
          {/* Continue + quick actions */}
          <div className="grid gap-6 lg:grid-cols-[1.6fr_1fr]">
            {current && <ContinueCard project={current} />}
            <section aria-label="Quick actions">
              <p className="mb-3 text-sm font-semibold text-muted">What would you like to do?</p>
              <div className="grid grid-cols-2 gap-3">
                {QUICK_ACTIONS.map(({ to, icon: Icon, title, text }) => (
                  <Link key={to} to={to} className="group flex flex-col rounded-2xl border border-line/80 bg-white p-4 shadow-soft transition hover:border-sage hover:shadow-lift">
                    <span className="grid size-10 place-items-center rounded-xl bg-sage-light text-forest transition group-hover:bg-forest group-hover:text-gold">
                      <Icon className="size-5" />
                    </span>
                    <span className="mt-3 text-sm font-semibold text-forest">{title}</span>
                    <span className="text-xs text-muted">{text}</span>
                  </Link>
                ))}
              </div>
            </section>
          </div>

          {/* At a glance — every tile links to its page */}
          <section className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-3" aria-label="At a glance">
            {[
              { label: "Projects", value: data.stats.totalProjects, sub: `${data.stats.activeProjects} in progress`, icon: FolderKanban, to: "/projects" },
              { label: "AI designs", value: data.stats.designsGenerated, sub: "Concepts created", icon: Sparkles, to: "/design-studio" },
              { label: "Estimated spend", value: formatCurrency(data.stats.totalEstimatedBudget), sub: "Across all projects", icon: IndianRupee, to: "/budget" },
            ].map(({ label, value, sub, icon: Icon, to }) => (
              <Link key={label} to={to} className="group flex items-center gap-4 rounded-2xl border border-line/80 bg-white p-4 shadow-soft transition hover:border-sage hover:shadow-lift sm:rounded-3xl sm:p-5">
                <span className="hidden size-12 shrink-0 place-items-center rounded-2xl bg-beige text-forest sm:grid">
                  <Icon className="size-5" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm text-muted">{label}</span>
                  <span className="block truncate text-xl font-bold tracking-tight text-forest sm:text-2xl">{value}</span>
                  <span className="block truncate text-xs text-muted">{sub}</span>
                </span>
                <ChevronRight className="hidden size-4 text-muted transition group-hover:translate-x-0.5 group-hover:text-forest sm:block" />
              </Link>
            ))}
          </section>

          <div className="grid gap-6 xl:grid-cols-[1fr_340px]">
            {/* Projects with their next step */}
            <section>
              <SectionTitle title="Your projects" to="/projects" linkLabel="All projects" />
              <Card className="divide-y divide-line overflow-hidden">
                {projects.map((p) => {
                  const { completed, next } = projectProgress(p);
                  const cover = projectCover(p);
                  return (
                    <div key={p.id} className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center">
                      <Link to={`/projects/${p.id}`} className="flex min-w-0 flex-1 items-center gap-4">
                        <span className="h-14 w-20 shrink-0 overflow-hidden rounded-xl">
                          <RoomIllustration {...cover} />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="flex flex-wrap items-center gap-2">
                            <span className="truncate font-semibold text-forest">{p.name}</span>
                            <StatusBadge status={p.status} />
                          </span>
                          <span className="mt-2 block max-w-xs">
                            <Stepper completed={completed} compact />
                          </span>
                          <span className="mt-1 block text-xs text-muted">
                            Step {Math.min(completed + 1, WORKFLOW_STEPS.length)} of {WORKFLOW_STEPS.length} · {p.budget ? `Budget ${formatCurrency(p.budget)}` : "No budget set"}
                          </span>
                        </span>
                      </Link>
                      <Button to={next.to} variant="secondary" size="sm" iconRight={ArrowRight} className="shrink-0 self-start sm:self-center">
                        {next.label}
                      </Button>
                    </div>
                  );
                })}
              </Card>
            </section>

            {/* Activity */}
            <section>
              <SectionTitle title="Recent activity" />
              <Card className="p-5">
                {data.activity.length ? (
                  <ol className="space-y-4">
                    {data.activity.slice(0, 5).map((a) => {
                      const Icon = ACTIVITY_ICONS[a.type] || FolderKanban;
                      return (
                        <li key={a.id}>
                          <Link to={a.projectId ? `/projects/${a.projectId}` : "/dashboard"} className="flex gap-3 rounded-xl hover:bg-beige/60">
                            <span className="grid size-8 shrink-0 place-items-center rounded-xl bg-beige text-forest">
                              <Icon className="size-4" />
                            </span>
                            <span className="min-w-0">
                              <span className="block text-sm text-charcoal/85">{a.text}</span>
                              <span className="text-xs text-muted">{timeAgo(a.at)}</span>
                            </span>
                          </Link>
                        </li>
                      );
                    })}
                  </ol>
                ) : (
                  <p className="text-sm text-muted">Your recent actions will show up here.</p>
                )}
              </Card>
            </section>
          </div>

          {/* Recent designs */}
          {data.recentDesigns.length > 0 && (
            <section>
              <SectionTitle title="Recent AI designs" to="/design-studio" linkLabel="Open studio" />
              <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
                {data.recentDesigns.map((d) => (
                  <Link key={d.id} to={`/design-studio?project=${d.projectId}&room=${d.roomId}`} className="group overflow-hidden rounded-2xl border border-line bg-white shadow-soft transition hover:shadow-lift">
                    <div className="relative aspect-[4/3]">
                      <DesignVisual design={d} roomType={d.room?.type} className="h-full w-full" showLabel={false} />
                      {d.selected && (
                        <Badge tone="forest" className="absolute left-2 top-2">
                          Chosen
                        </Badge>
                      )}
                    </div>
                    <div className="p-3">
                      <p className="truncate text-sm font-semibold text-forest">{d.title}</p>
                      <p className="truncate text-xs text-muted">
                        {d.room?.name} · {d.projectName}
                      </p>
                    </div>
                  </Link>
                ))}
              </div>
            </section>
          )}
        </>
      )}

      {/* Start from a style — compact */}
      <section>
        <div className="mb-3 flex items-center gap-2">
          <Lightbulb className="size-5 text-gold" />
          <h2 className="text-lg font-bold">Need ideas? Start from a style</h2>
        </div>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {STYLES.map((item) => {
            const palette = COLOUR_PALETTES.find((p) => p.id === item.palette);
            return (
              <Link key={item.style} to={`/design-studio?style=${item.style}&palette=${item.palette}`} className="group flex items-center gap-3 rounded-2xl border border-line/80 bg-white p-2.5 shadow-soft transition hover:border-sage hover:shadow-lift">
                <span className="h-12 w-12 shrink-0 overflow-hidden rounded-xl sm:h-14 sm:w-20">
                  <RoomIllustration variant={item.variant} palette={palette.colors} label={`${item.style} style`} />
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-sm font-semibold text-forest sm:text-base">{item.style}</span>
                  <span className="mt-1 flex gap-1">
                    {palette.colors.map((c) => (
                      <span key={c} className="size-3 rounded-full ring-1 ring-black/5" style={{ background: c }} />
                    ))}
                  </span>
                </span>
              </Link>
            );
          })}
        </div>
      </section>
    </div>
  );
}
