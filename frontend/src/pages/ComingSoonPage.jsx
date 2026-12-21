import { ArrowRight, Hammer } from "lucide-react";
import { Button } from "../components/ui/Button";
import { Card } from "../components/ui/Card";
import { PageHeader } from "../components/ui/Feedback";

/** Navigable placeholder for modules scheduled in later phases, with links to what works today. */
export default function ComingSoonPage({ title, phase, description, features = [], links = [] }) {
  return (
    <>
      <PageHeader eyebrow={phase} title={title} subtitle={description} />
      <Card className="overflow-hidden">
        <div className="grid md:grid-cols-[1fr_1.2fr]">
          <div className="flex flex-col justify-center bg-sage-lighter p-8">
            <span className="grid size-14 place-items-center rounded-2xl bg-white text-forest shadow-sm">
              <Hammer className="size-6" />
            </span>
            <h2 className="mt-5 text-xl font-bold">Scheduled for {phase}</h2>
            <p className="mt-2 text-sm text-charcoal/70">This screen is part of the planned build sequence and will be implemented after this milestone is approved.</p>
          </div>
          <div className="p-8">
            <p className="text-sm font-bold uppercase tracking-wider text-muted">What it will include</p>
            <ul className="mt-4 space-y-2.5">
              {features.map((f) => (
                <li key={f} className="flex gap-2.5 text-sm text-charcoal/80">
                  <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-gold" /> {f}
                </li>
              ))}
            </ul>
            {links.length > 0 && (
              <div className="mt-7 flex flex-wrap gap-3">
                {links.map(({ to, label }, i) => (
                  <Button key={to} to={to} variant={i === 0 ? "primary" : "secondary"} iconRight={ArrowRight} size="sm">
                    {label}
                  </Button>
                ))}
              </div>
            )}
          </div>
        </div>
      </Card>
    </>
  );
}
