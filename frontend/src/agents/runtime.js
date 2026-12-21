/**
 * Agent runtime: runs one turn of a conversation.
 *
 * An agent's "brain" is an async function (message, ctx, act) => reply. It decides which tools to use and
 * calls act(toolName, args) for each one. act() shows the step in the chat, asks the person first when the
 * tool needs approval, runs it and returns the result.
 *
 * Today every agent uses the free demo brain (rules in agents.js). To use a real AI later, give the agent a
 * brain that sends the message and TOOLS descriptions to the AI through the server (so the key stays secret),
 * and calls act() for each tool the AI asks for. The screens and tools stay the same.
 */
import { TOOLS } from "./tools";
import { AGENTS, directRoute } from "./agents";

export class Declined extends Error {
  constructor(label) {
    super(`Declined: ${label}`);
    this.label = label;
  }
}

let stepCounter = 0;

/**
 * @param agent   { id, brain }
 * @param message what the person typed
 * @param ctx     { user, memory } memory persists between turns of the same agent
 * @param ui      { onStep(step), onConfirm(label) => Promise<boolean> }
 * @returns       { text, cards?, suggestions? }
 */
/** Development only: write each question and answer to the dev-server log (on this laptop), to diagnose wrong answers. */
function devLog(agent, message, reply) {
  if (!import.meta.env?.DEV) return;
  const text = (reply?.text || "").replace(/\*/g, "").replace(/\n/g, " ").slice(0, 300);
  console.warn(`[agent-log] ${agent.id} | Q: ${message} | A: ${text}`);
}

/**
 * One assistant for everything: picks the best assistant for the message (clear-cut requests first, then the one whose
 * keywords match best, in list order on a tie), and hands over to the next best if it doesn't understand.
 * The reply says which assistant answered in agentName, instead of an "(Answered by …)" line.
 */
export async function runAssistantTurn(audience, message, ctx, ui) {
  const agents = AGENTS.filter((a) => a.audience === audience);
  const m = message.toLowerCase();
  const first = agents
    .map((a, i) => ({ a, i, score: (a.keywords || []).filter((k) => m.includes(k)).length }))
    .sort((x, y) => y.score - x.score || x.i - y.i)[0].a;
  const reply = await runAgentTurn(first, message, ctx, ui);
  const handed = reply.text?.match(/^\*\(Answered by (.+?)\.\)\*\n/);
  return { ...reply, text: handed ? reply.text.slice(handed[0].length) : reply.text, agentName: handed ? handed[1] : first.name, agentId: handed ? agents.find((a) => a.name === handed[1])?.id : first.id };
}

export async function runAgentTurn(agent, message, ctx, ui) {
  const reply = await runAgentTurnInner(agent, message, ctx, ui);
  devLog(agent, message, reply);
  return reply;
}

async function runAgentTurnInner(agent, message, ctx, ui) {
  const act = async (name, args = {}) => {
    const tool = TOOLS[name];
    if (!tool) throw new Error(`Unknown tool: ${name}`);
    const label = tool.label(args);
    const id = ++stepCounter;
    if (tool.approval) {
      ui.onStep({ id, label, status: "waiting" });
      const ok = await ui.onConfirm(label);
      if (!ok) {
        ui.onStep({ id, label, status: "declined" });
        throw new Declined(label);
      }
    }
    ui.onStep({ id, label, status: "running" });
    try {
      const result = await tool.run(args);
      ui.onStep({ id, label, status: "done" });
      return result;
    } catch (err) {
      ui.onStep({ id, label, status: "error", error: err.message });
      throw err;
    }
  };

  try {
    // "king size bedroom" means a king size bed (a bed size, not a room).
    const msg = message.trim().replace(/\b(king|queen|single|double)(\s*-?\s*size)?\s+bedroom\b/gi, "$1 size bed");
    // Clear-cut requests ("create a project …") go straight to the right assistant.
    const direct = directRoute(msg, agent.audience);
    if (direct && direct.id !== agent.id) {
      const handed = await direct.brain(msg, ctx, act);
      return { ...handed, text: `*(Answered by ${direct.name}.)*\n${handed.text}` };
    }
    const reply = await agent.brain(msg, ctx, act);
    if (!reply.fallback) return reply;
    // This agent didn't understand: hand the question to the agent whose keywords match it best.
    const m = msg.toLowerCase();
    const ranked = AGENTS.filter((a) => a.audience === agent.audience && a.id !== agent.id)
      .map((a) => ({ a, score: (a.keywords || []).filter((k) => m.includes(k)).length }))
      .filter((x) => x.score > 0)
      .sort((x, y) => y.score - x.score);
    // Try the best match first; if it doesn't understand either, try the next one.
    for (const { a } of ranked) {
      const handed = await a.brain(msg, ctx, act);
      if (!handed.fallback) return { ...handed, text: `*(Answered by ${a.name}.)*\n${handed.text}` };
    }
    return reply.text ? reply : { text: `I didn't understand “${msg}”.`, suggestions: agent.suggestions };
  } catch (err) {
    if (err instanceof Declined) {
      return { text: "Okay, I didn't do that. Nothing was changed.", suggestions: agent.suggestions };
    }
    return { text: `Something went wrong: ${err.message}`, suggestions: agent.suggestions };
  }
}
