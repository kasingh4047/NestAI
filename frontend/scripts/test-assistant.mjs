/**
 * Assistant check: asks the NestAI Assistant a fixed list of questions (with the sample data, no AI key,
 * nothing saved) and checks each answer: which assistant answered and what the reply must / must not say.
 *
 *   npm run test:assistant
 *
 * Every "May I do this?" is answered Yes. Exits with code 1 if any check fails.
 * Add a check when a bug is fixed, so it can't come back unnoticed.
 */
import { createServer } from "vite";

// The sample data lives in browser storage; give Node an in-memory one.
const store = {};
const memoryStorage = () => ({
  getItem: (k) => store[k] ?? null,
  setItem: (k, v) => void (store[k] = String(v)),
  removeItem: (k) => void delete store[k],
  key: (i) => Object.keys(store)[i] ?? null,
  get length() {
    return Object.keys(store).length;
  },
});
globalThis.localStorage = memoryStorage();
globalThis.sessionStorage = memoryStorage();
globalThis.window = globalThis;

/**
 * [question, expected assistant id, text the reply must contain (regex), text it must NOT contain (regex)?]
 * Assistant ids: design, budget, planner, support. They run in order and share one conversation.
 */
const CHECKS = [
  ["hi", "design", /NestAI Assistant/],
  ["what are my projects", "planner", /You have \d+ projects/],
  ["give me the estimation", "budget", /room by room/],
  ["what style suits my bedroom?", "design", /suggest/],
  ["which rooms are pending for design?", "design", /pending|Nothing is pending/],
  ["design all rooms", "design", /design concepts/],
  ["Choose the soft design for living room", "design", /chosen design for Living Room/],
  ["add all rooms budget in the budget estimator", "budget", /to the budget estimator/],
  // The estimate and the budget must show the same total once every room is in the budget.
  ["give me the estimation", "budget", /same total as the \*\*Budget Estimator\*\*/],
  ["am I within budget?", "budget", /total \*\*/],
  ["how do I calculate GST?", "budget", /GST 18%/],
  ["how much GST am I paying?", "budget", /GST \(18%\) is/],
  ["where can I buy plywood?", "budget", /plywood/i, /Wardrobe/],
  ["find cheaper tiles", "budget", /cheapest/i],
  ["how much is a king size bed?", "budget", /King Bed/],
  ["I have a problem with my order", "support", /contact that seller/],
  ['create a project "Hill Villa" with 3 bedrooms, budget 30 lakh', "planner", /Created \*\*Hill Villa\*\*/],
  ['add a study to "Hill Villa"', "planner", /Added \*\*1 room\*\*/],
  ['rename bedroom 2 to Kids Room in "Hill Villa"', "planner", /Bedroom 2.*now called \*\*Kids Room\*\*/],
  // A room that doesn't exist must never rename another room or a project.
  ['rename bedroom 2 to Guest Room in "My Dream Home"', "planner", /has no room called/, /now called/],
  ['rename bedroom 9 to "Kids Room"', "planner", /has no room called/, /now called/],
  ['remove Study from "Hill Villa"', "planner", /Removed \*\*Study\*\*/],
  ['change the budget of "Hill Villa" to 35 lakh', "planner", /35,00,000/],
  ['which rooms are pending for design in "Hill Villa"?', "design", /No designs yet/],
  ['design the pending rooms in "Hill Villa"', "design", /pending rooms of \*\*Hill Villa\*\*/],
  ["plan my project", "planner", /Plan for/],
];

const vite = await createServer({ root: process.cwd(), server: { middlewareMode: true, hmr: false }, appType: "custom", logLevel: "error" });
let failed = 0;
try {
  const { authService } = await vite.ssrLoadModule("/src/services/index.js");
  const { tokenStorage } = await vite.ssrLoadModule("/src/services/tokenStorage.js");
  const { runAssistantTurn } = await vite.ssrLoadModule("/src/agents/runtime.js");
  const signedIn = await authService.login({ email: "customer@nestai.demo", password: "Demo@123" });
  if (tokenStorage.save) tokenStorage.save(signedIn.token, signedIn.user, true);
  const ctx = { user: signedIn.user, memory: {} };
  const ui = { onStep: () => {}, onConfirm: async () => true };
  console.warn = ((warn) => (...a) => (String(a[0]).startsWith("[agent-log]") ? undefined : warn(...a)))(console.warn); // the dev log of each answer

  for (const [question, agent, must, mustNot] of CHECKS) {
    let reply;
    try {
      reply = await runAssistantTurn("customer", question, ctx, ui);
    } catch (err) {
      reply = { text: `CRASHED: ${err.message}`, agentId: "-" };
    }
    const text = reply.text || "";
    const problems = [
      reply.agentId !== agent && `answered by ${reply.agentId}, expected ${agent}`,
      !must.test(text) && `reply lacks ${must}`,
      mustNot?.test(text) && `reply must not match ${mustNot}`,
    ].filter(Boolean);
    if (problems.length) failed++;
    console.log(`${problems.length ? "FAIL" : "ok  "}  ${question}`);
    if (problems.length) console.log(`      ${problems.join("; ")}\n      reply: ${text.slice(0, 220).replace(/\n/g, " ")}`);
  }
} finally {
  await vite.close();
}
console.log(`\n${CHECKS.length - failed} of ${CHECKS.length} checks passed.`);
process.exit(failed ? 1 : 0);
