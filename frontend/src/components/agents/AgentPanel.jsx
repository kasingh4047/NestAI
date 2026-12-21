import { Fragment, useEffect, useRef, useState } from "react";
import { Activity, BadgeIndianRupee, Bot, CalendarRange, Calculator, Check, CircleAlert, CircleSlash, Clock, ExternalLink, LifeBuoy, Loader2, Navigation, Pencil, Phone, Send, Sparkles, X } from "lucide-react";

const LINK_ICONS = { map: Navigation, phone: Phone, web: ExternalLink };
import { agentsFor } from "../../agents/agents";
import { runAssistantTurn } from "../../agents/runtime";
import { useAuth } from "../../context/AuthContext";
import { DesignVisual } from "../design/DesignCard";
import { ProductImage } from "../illustrations/ProductImage";
import { formatCurrency } from "../../utils/format";

const ICONS = { design: Sparkles, budget: Calculator, planner: CalendarRange, support: LifeBuoy, prices: BadgeIndianRupee, ops: Activity };

/** Minimal formatting for agent text: **bold**, *italic*, and line breaks. */
function Rich({ text }) {
  return text.split("\n").map((line, i) => (
    <Fragment key={i}>
      {i > 0 && <br />}
      {line.split(/(\*\*[^*]+\*\*|\*[^*]+\*)/g).map((part, j) =>
        part.startsWith("**") ? <strong key={j}>{part.slice(2, -2)}</strong> : part.startsWith("*") && part.length > 2 ? <em key={j}>{part.slice(1, -1)}</em> : <Fragment key={j}>{part}</Fragment>,
      )}
    </Fragment>
  ));
}

function StepLine({ step }) {
  const icon = {
    running: <Loader2 className="size-3.5 animate-spin text-sage" />,
    done: <Check className="size-3.5 text-success" />,
    waiting: <Clock className="size-3.5 text-gold" />,
    declined: <CircleSlash className="size-3.5 text-muted" />,
    error: <CircleAlert className="size-3.5 text-danger" />,
  }[step.status];
  return (
    <li className="flex items-start gap-2 text-xs text-muted">
      <span className="mt-0.5 shrink-0">{icon}</span>
      <span className={step.status === "declined" ? "line-through" : ""}>
        {step.label}
        {step.error ? `: ${step.error}` : ""}
      </span>
    </li>
  );
}

function AgentCard({ card, onAction }) {
  if (card.type === "designs") {
    return (
      <div>
        {card.title && <p className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-muted">{card.title}</p>}
      <div className="grid grid-cols-3 gap-1.5">
        {card.designs.map((d, i) => (
          <figure key={d.id} className={`overflow-hidden rounded-lg border border-line ${d.selected ? "ring-2 ring-gold" : ""}`}>
            <DesignVisual design={d} roomType={card.roomType} className="aspect-[3/2] w-full" showLabel={false} />
            <figcaption className="truncate px-1 py-0.5 text-[10px] font-semibold" title={d.title}>{d.title}</figcaption>
            {card.choose?.[i] && (
              // Sends 'Choose "<design>" for "<room>" …', which asks for confirmation before saving the choice.
              <button
                type="button"
                onClick={() => onAction?.(card.choose[i])}
                className="mb-1 ml-1 rounded-full bg-forest px-2 py-0.5 text-[10px] font-semibold text-white hover:bg-forest-soft"
              >
                Choose
              </button>
            )}
          </figure>
        ))}
      </div>
      </div>
    );
  }
  if (card.type === "rows") {
    return (
      <div className="rounded-xl border border-line">
        {card.title && <p className="border-b border-line px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted">{card.title}</p>}
        <dl className="divide-y divide-line text-xs">
          {card.rows.map(([a, b, note], i) => {
            const link = /^https?:\/\//.test(b);
            // A long value can't sit beside its label in a narrow panel: put it on its own line under the label.
            const stacked = !link && String(b ?? "").length > 28;
            return (
              <div key={i} className="px-3 py-1.5">
                <div className={stacked ? "" : "flex justify-between gap-3"}>
                  <dt className={stacked ? "break-words" : "min-w-0 break-words"}>{a}</dt>
                  <dd className={stacked ? "mt-0.5 break-words font-semibold" : "max-w-[60%] shrink-0 break-words text-right font-semibold"}>
                    {link ? (
                      <a href={b} target="_blank" rel="noreferrer" className="text-forest underline hover:text-gold">
                        {b.includes("google.com/maps") ? "Open in Google Maps" : "Open link"}
                      </a>
                    ) : (
                      b
                    )}
                  </dd>
                </div>
                {note && <p className="mt-0.5 break-words text-[11px] leading-snug text-muted">{note}</p>}
                {card.rowLinks?.[i]?.length > 0 && (
                  // Real links (Google Maps directions, call, the store's page): they open directly, nothing is changed.
                  <div className="mt-1 flex flex-wrap gap-1.5">
                    {card.rowLinks[i].map((l) => {
                      const Icon = LINK_ICONS[l.icon] || ExternalLink;
                      return (
                        <a
                          key={l.href}
                          href={l.href}
                          target={l.href.startsWith("tel:") ? undefined : "_blank"}
                          rel="noopener noreferrer"
                          className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${l.icon === "map" ? "bg-forest text-white hover:bg-forest/90" : "border border-line text-forest hover:bg-beige"}`}
                        >
                          <Icon className="size-3" /> {l.label}
                        </a>
                      );
                    })}
                  </div>
                )}
                {card.rowActions?.[i] && (
                  <button
                    type="button"
                    onClick={() => onAction?.(card.rowActions[i].send)}
                    className={`mt-1 rounded-full border border-line px-2 py-0.5 text-[11px] ${card.rowActions[i].tone === "go" ? "text-forest hover:bg-beige" : "text-red-700 hover:bg-red-50"}`}
                  >
                    {card.rowActions[i].label}
                  </button>
                )}
              </div>
            );
          })}
        </dl>
        {card.actions?.length > 0 && (
          // Buttons under the card ("+ Bedroom", "+ Bathroom"): each sends a message, so the usual approval still applies.
          <div className="flex flex-wrap gap-1.5 border-t border-line px-3 py-2">
            {card.actions.map((a) => (
              <button key={a.label} type="button" onClick={() => onAction?.(a.send)} className="rounded-full border border-line px-2.5 py-1 text-[11px] text-forest hover:bg-beige">
                {a.label}
              </button>
            ))}
          </div>
        )}
      </div>
    );
  }
  if (card.type === "photos") {
    // Real store photos from live Amazon / Flipkart listings.
    return (
      <div className="grid grid-cols-2 gap-2">
        {card.items.map((p) => (
          <a key={p.id} href={p.url} target="_blank" rel="noreferrer" className="block overflow-hidden rounded-xl border border-line hover:shadow-soft">
            <div className="grid aspect-square place-items-center bg-white p-2">
              <img src={p.imageUrl} alt={p.title} loading="lazy" referrerPolicy="no-referrer" className="max-h-full max-w-full object-contain" />
            </div>
            <div className="px-2 py-1.5 text-xs">
              <p className="line-clamp-2 font-semibold">{p.title}</p>
              <p className="text-muted">{p.platform}</p>
              {p.price != null && <p className="font-bold text-forest">{formatCurrency(p.price)}</p>}
              <p className="text-forest underline">View on {p.platform}</p>
            </div>
          </a>
        ))}
      </div>
    );
  }
  if (card.type === "products") {
    return (
      <div className="grid grid-cols-2 gap-2">
        {card.items.map((p) => (
          <figure key={p.id} className="overflow-hidden rounded-xl border border-line">
            <div className="aspect-[3/2]">
              <ProductImage category={p.category} label={`${p.name} (illustration)`} />
            </div>
            <figcaption className="px-2 py-1.5 text-xs">
              <p className="line-clamp-2 font-semibold">{p.name}</p>
              <p className="text-muted">{p.brand}</p>
              {p.price ? (
                <p className="font-bold text-forest">
                  from {formatCurrency(p.price)} / {p.unit}
                </p>
              ) : null}
            </figcaption>
          </figure>
        ))}
      </div>
    );
  }
  if (card.type === "checklist") {
    return (
      <ul className="space-y-1 rounded-xl border border-line p-2 text-xs">
        {card.items.map((it, i) => (
          <li key={i} className="flex items-start gap-2">
            <span className={`mt-0.5 grid size-3.5 shrink-0 place-items-center rounded border ${it.done ? "border-success bg-success text-white" : "border-line"}`}>{it.done && <Check className="size-2.5" />}</span>
            <span className={`flex-1 ${it.done ? "text-muted line-through" : ""}`}>{it.text}</span>
            <span className="shrink-0 text-muted">{it.when}</span>
          </li>
        ))}
      </ul>
    );
  }
  return null;
}

/**
 * Floating "Assistant" button and side panel: ONE assistant and one conversation for this audience (customer or admin).
 * Each question goes to the agent that fits it best (see runAssistantTurn); a small label on the answer says which.
 */
export function AgentPanel({ audience }) {
  const agents = agentsFor(audience);
  const { user } = useAuth() || {};
  const [open, setOpen] = useState(false);
  const activeId = "all";
  const [chats, setChats] = useState({}); // "all" -> messages
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(null); // { label, resolve }
  const [editing, setEditing] = useState(null); // { index, text }: a sent message being edited
  const memory = useRef({});
  const endRef = useRef(null);
  // The one assistant shown in the header: everything the separate assistants can do, in one place.
  const agent = agents.length
    ? {
        id: activeId,
        name: audience === "admin" ? "Admin assistant" : "NestAI Assistant",
        intro:
          audience === "admin"
            ? `I help you run NestAI: ${agents.map((a) => a.name.toLowerCase()).join(", ")}. Just ask.`
            : "Ask me anything about your home: **designs and styles**, **costs, estimates and where to buy**, **creating and changing projects** (name, budget, rooms) and **planning** them. " +
              'For example: *"Create a project "Farm House" with 2 bedrooms and kitchen in Hyderabad"*, *"Give me the estimation"* or *"Design my master bedroom"*.',
        suggestions: agents.map((a) => a.suggestions?.[0]).filter(Boolean).slice(0, 4),
      }
    : null;
  const messages = chats[activeId] || [];

  // Keep the newest message in view. Braces matter: newer browsers return a Promise from scrollIntoView,
  // and a value returned from useEffect is treated as a clean-up function (which crashed the panel).
  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages.length, confirm, busy, open, activeId]);

  if (!agent) return null;

  const update = (agentId, fn) => setChats((c) => ({ ...c, [agentId]: fn(c[agentId] || []) }));

  // replaceFrom: an edited message's place in the chat. It and everything after it are replaced by the new question.
  const send = async (text, replaceFrom = null) => {
    const msg = (typeof text === "string" ? text : input).trim();
    if (!msg || busy) return;
    if (replaceFrom == null) setInput("");
    setEditing(null);
    setBusy(true);
    const agentId = agent.id;
    // One memory for every assistant tab: the project (and room) you last worked on in any tab is the one they all use.
    memory.current.shared ||= {};
    update(agentId, (list) => [
      ...(replaceFrom == null ? list : list.slice(0, replaceFrom)),
      { role: "user", text: msg, edited: replaceFrom != null },
      { role: "agent", steps: [], pending: true },
    ]);
    const onStep = (step) =>
      update(agentId, (list) => {
        const copy = [...list];
        const last = { ...copy[copy.length - 1] };
        const steps = [...last.steps];
        const at = steps.findIndex((s) => s.id === step.id);
        if (at >= 0) steps[at] = step;
        else steps.push(step);
        last.steps = steps;
        copy[copy.length - 1] = last;
        return copy;
      });
    const onConfirm = (label) => new Promise((resolve) => setConfirm({ label, resolve }));
    const reply = await runAssistantTurn(audience, msg, { user, memory: memory.current.shared }, { onStep, onConfirm });
    update(agentId, (list) => {
      const copy = [...list];
      copy[copy.length - 1] = { ...copy[copy.length - 1], ...reply, pending: false };
      return copy;
    });
    setBusy(false);
  };

  const answer = (ok) => {
    confirm?.resolve(ok);
    setConfirm(null);
  };

  const lastSuggestions = [...messages].reverse().find((m) => m.role === "agent" && !m.pending)?.suggestions ?? agent.suggestions;
  const ActiveIcon = ICONS[agent.id] || Bot;

  return (
    <>
      {!open && (
        <button
          onClick={() => setOpen(true)}
          className="fixed bottom-5 right-5 z-40 inline-flex items-center gap-2 rounded-full bg-forest px-4 py-3 text-sm font-semibold text-white shadow-lift hover:bg-forest-soft"
          aria-label="Open the assistants"
        >
          <Bot className="size-5" /> Assistant
        </button>
      )}
      {open && (
        <aside className="fixed inset-y-0 right-0 z-50 flex w-full max-w-md flex-col border-l border-line bg-white shadow-lift" aria-label="Assistants">
          <header className="flex items-center justify-between gap-2 border-b border-line px-4 py-3">
            <div className="flex items-center gap-2">
              <span className="grid size-8 place-items-center rounded-xl bg-sage-light text-forest">
                <ActiveIcon className="size-4" />
              </span>
              <div>
                <p className="text-sm font-bold text-forest">{agent.name}</p>
                <p className="text-[11px] text-muted">Demo brain: rules, no AI key needed</p>
              </div>
            </div>
            <button onClick={() => setOpen(false)} className="rounded-lg p-1.5 text-muted hover:bg-beige" aria-label="Close the assistants">
              <X className="size-5" />
            </button>
          </header>


          <div className="flex-1 space-y-3 overflow-y-auto px-4 py-3">
            <div className="rounded-2xl bg-beige/60 px-3 py-2 text-sm">
              <Rich text={agent.intro} />
            </div>
            {messages.map((m, i) =>
              m.role === "user" ? (
                editing?.index === i ? (
                  // Editing a sent message: change it and ask again. The old answer (and what came after) is replaced.
                  <form
                    key={i}
                    className="ml-6 space-y-2 rounded-2xl border-2 border-forest p-2"
                    onSubmit={(e) => {
                      e.preventDefault();
                      send(editing.text, i);
                    }}
                  >
                    <textarea
                      autoFocus
                      rows={Math.min(6, Math.max(2, Math.ceil(editing.text.length / 40)))}
                      value={editing.text}
                      onChange={(e) => setEditing({ index: i, text: e.target.value })}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" && !e.shiftKey) {
                          e.preventDefault();
                          send(editing.text, i);
                        }
                        if (e.key === "Escape") setEditing(null);
                      }}
                      className="w-full resize-none rounded-xl border border-line px-2.5 py-2 text-sm focus:outline-none focus:ring-4 focus:ring-sage/25"
                      aria-label="Edit your message"
                    />
                    <p className="text-[11px] text-muted">The new answer replaces the old one below. Anything already done (a project created, rooms added) stays as it is.</p>
                    <div className="flex justify-end gap-2">
                      <button type="button" onClick={() => setEditing(null)} className="rounded-xl border border-line px-3 py-1.5 text-xs font-semibold hover:bg-beige">
                        Cancel
                      </button>
                      <button type="submit" disabled={!editing.text.trim()} className="rounded-xl bg-forest px-3 py-1.5 text-xs font-semibold text-white hover:bg-forest-soft disabled:opacity-50">
                        Send
                      </button>
                    </div>
                  </form>
                ) : (
                  <div key={i} className="group ml-10">
                    <div className="rounded-2xl bg-forest px-3 py-2 text-sm text-white">{m.text}</div>
                    <div className="mt-0.5 flex items-center justify-end gap-2 text-[11px] text-muted">
                      {m.edited && <span>Edited</span>}
                      {!busy && !confirm && (
                        <button type="button" onClick={() => setEditing({ index: i, text: m.text })} className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 hover:bg-beige hover:text-forest" aria-label="Edit this message">
                          <Pencil className="size-3" /> Edit
                        </button>
                      )}
                    </div>
                  </div>
                )
              ) : (
                <div key={i} className="mr-4 space-y-2">
                  {!m.pending && m.agentName && (() => {
                    // Which part of the assistant answered: a small label, not a separate tab.
                    const Icon = ICONS[m.agentId] || Bot;
                    return (
                      <p className="flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wide text-muted">
                        <Icon className="size-3" /> {m.agentName}
                      </p>
                    );
                  })()}
                  {m.steps.length > 0 && <ul className="space-y-1 rounded-xl border border-dashed border-line px-3 py-2">{m.steps.map((s) => <StepLine key={s.id} step={s} />)}</ul>}
                  {m.pending && !m.steps.some((s) => s.status === "waiting") && (
                    <p className="flex items-center gap-2 text-xs text-muted">
                      <Loader2 className="size-3.5 animate-spin" /> Working…
                    </p>
                  )}
                  {m.text && (
                    <div className="rounded-2xl bg-beige/60 px-3 py-2 text-sm">
                      <Rich text={m.text} />
                    </div>
                  )}
                  {m.cards?.map((c, j) => <AgentCard key={j} card={c} onAction={send} />)}
                </div>
              ),
            )}
            {confirm && (
              <div className="rounded-2xl border-2 border-gold bg-gold/10 p-3 text-sm">
                <p className="font-semibold text-forest">May I do this?</p>
                <p className="mt-1">{confirm.label}</p>
                <div className="mt-3 flex gap-2">
                  <button onClick={() => answer(true)} className="rounded-xl bg-forest px-3 py-1.5 text-xs font-semibold text-white hover:bg-forest-soft">
                    Yes, go ahead
                  </button>
                  <button onClick={() => answer(false)} className="rounded-xl border border-line px-3 py-1.5 text-xs font-semibold hover:bg-beige">
                    No
                  </button>
                </div>
              </div>
            )}
            <div ref={endRef} />
          </div>

          {!busy && lastSuggestions?.length > 0 && (
            <div className="flex flex-wrap gap-1.5 px-4 pb-2">
              {lastSuggestions.map((s) => (
                <button key={s} onClick={() => send(s)} className="rounded-full border border-line px-2.5 py-1 text-xs text-forest hover:bg-beige">
                  {s}
                </button>
              ))}
            </div>
          )}

          <form
            className="flex items-center gap-2 border-t border-line p-3"
            onSubmit={(e) => {
              e.preventDefault();
              send();
            }}
          >
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              disabled={busy}
              placeholder={busy ? "Working…" : "Ask anything about your projects…"}
              className="h-10 flex-1 rounded-xl border border-line px-3 text-sm focus:outline-none focus:ring-4 focus:ring-sage/25 disabled:bg-beige/50"
              aria-label="Message"
            />
            <button type="submit" disabled={busy || !input.trim()} className="grid size-10 place-items-center rounded-xl bg-forest text-white disabled:opacity-50" aria-label="Send">
              <Send className="size-4" />
            </button>
          </form>
        </aside>
      )}
    </>
  );
}
