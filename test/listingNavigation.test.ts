import test from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import fs from "node:fs";
import ts from "typescript";

// Exercise App's real navigation and listing without requiring a browser or live APIs.
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const listeners = new Map<string, () => void>();
const document = {
  nodeType: 9, activeElement: null, hidden: false,
  createElement: (tag: string) => ({
    nodeType: 1, tagName: tag.toUpperCase(), childNodes: [] as any[], style: {},
    ownerDocument: document,
    setAttribute() {}, removeAttribute() {}, addEventListener() {}, removeEventListener() {},
    appendChild(child: any) { this.childNodes.push(child); return child; },
    removeChild(child: any) { this.childNodes = this.childNodes.filter((item) => item !== child); return child; },
    insertBefore(child: any, before: any) { this.childNodes.splice(this.childNodes.indexOf(before), 0, child); return child; },
    set textContent(value: string) { this.childNodes = value ? [{ nodeType: 3, nodeValue: value }] : []; },
  }),
  createElementNS: (_namespace: string, tag: string) => document.createElement(tag),
  createTextNode: (text: string) => ({ nodeType: 3, nodeValue: text }),
  addEventListener() {}, removeEventListener() {}, defaultView: globalThis,
};
Object.assign(globalThis, {
  document, window: globalThis, HTMLIFrameElement: class {},
  location: new URL("http://localhost/"), scrollTo() {},
  history: { pushState(_state: unknown, _unused: string, url: string) { globalThis.location = new URL(url) as any; } },
  addEventListener: (name: string, fn: () => void) => listeners.set(name, fn),
  removeEventListener: (name: string) => listeners.delete(name),
});

const matches = { typeMatches: [{ matchType: "International", seriesMatches: [{ seriesAdWrapper: {
  seriesId: 1, seriesName: "Test series", matches: [{ matchInfo: {
    matchId: 101, matchDesc: "1st T20", matchFormat: "T20", state: "Preview", status: "Starts tomorrow",
    team1: { teamName: "India" }, team2: { teamName: "Australia" },
  } }],
} }] }] };
let rating: unknown = null;
let ratingError = false;
const posts: number[] = [];
let post: () => Promise<void> = async () => {};
const ratingSignals: AbortSignal[] = [];
let postSignal: AbortSignal | undefined;
Object.assign(globalThis, {
  __listingMatches: () => Promise.resolve(matches),
  __listingRating: (_id: number, signal: AbortSignal) => {
    ratingSignals.push(signal);
    return ratingError ? Promise.reject(new Error("503")) : Promise.resolve(rating);
  },
  __listingPost: async (id: number, signal: AbortSignal, task: string) => {
    assert.equal(task, "match-setup"); posts.push(id); postSignal = signal; await post();
  },
});
const api = "data:text/javascript," + encodeURIComponent(`
  export const fetchMatches = () => globalThis.__listingMatches();
  export const fetchRatingState = (...args) => globalThis.__listingRating(...args);
  export const postAutoEvent = (...args) => globalThis.__listingPost(...args);
`);
const panel = "data:text/javascript," + encodeURIComponent(`
  export const usePanelData = () => ({ info: {}, live: {}, rating: {} });
`);
const empty = "data:text/javascript,export default function Empty(){return null}";
registerHooks({
  resolve(specifier, context, next) {
    if (/\/api$/.test(specifier)) return next(api, context);
    if (specifier === "./usePanelData") return next(panel, context);
    if (/\/components\/(Header|Scorecard|ParTable|Squads)$/.test(specifier)) return next(empty, context);
    if (specifier.startsWith(".")) {
      const base = new URL(specifier, context.parentURL);
      for (const suffix of [".ts", ".tsx"]) {
        if (fs.existsSync(new URL(base.href + suffix))) return next(base.href + suffix, context);
      }
    }
    return next(specifier, context);
  },
  load(url, context, next) {
    if (url.endsWith(".tsx")) return {
      format: "module", shortCircuit: true,
      source: ts.transpileModule(fs.readFileSync(new URL(url), "utf8"), {
        compilerOptions: { target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.ESNext },
      }).outputText,
    };
    return next(url, context);
  },
});
const { createRoot } = await import("react-dom/client");
const { act, createElement } = await import("react");
const { default: App } = await import("../src/App.tsx");

function descendants(node: any): any[] { return [node, ...(node.childNodes ?? []).flatMap(descendants)]; }
function props(node: any): any { return node[Object.keys(node).find((key) => key.startsWith("__reactProps$"))!] ?? {}; }
function text(node: any): string { return node.nodeValue ?? (node.childNodes ?? []).map(text).join(""); }
function find(container: any, predicate: (props: any, node: any) => boolean) {
  const node = descendants(container).find((node) => predicate(props(node), node));
  assert.ok(node, "Expected UI element to exist");
  return node;
}
async function click(node: any) {
  await act(async () => { await props(node).onClick({ button: 0, preventDefault() {} }); });
}
async function mount(t: any, initialRating: unknown = null, failed = false) {
  rating = initialRating; ratingError = failed; posts.length = 0; ratingSignals.length = 0; post = async () => {};
  globalThis.location = new URL("http://localhost/") as any;
  const container = document.createElement("div");
  const root = createRoot(container as any);
  t.after(async () => { await act(async () => root.unmount()); });
  await act(async () => { root.render(createElement(App)); });
  return container;
}

for (const back of ["button", "browser"]) test(`tab, category and format remain selected after returning via ${back}`, async (t) => {
  const container = await mount(t);
  await click(find(container, (_, n) => n.tagName === "BUTTON" && text(n) === "Recent"));
  await click(find(container, (_, n) => n.tagName === "BUTTON" && text(n) === "International"));
  await click(find(container, (_, n) => n.tagName === "BUTTON" && text(n) === "T20"));
  await click(find(container, (p) => p.href === "?matchId=101"));
  assert.ok(ratingSignals.at(-1)?.aborted, "leaving the listing cancels its PAR request");
  if (back === "button") {
    await click(find(container, (_, n) => n.tagName === "BUTTON" && text(n).includes("Back to matches")));
  } else {
    await act(async () => { globalThis.location = new URL("http://localhost/") as any; listeners.get("popstate")!(); });
  }
  assert.equal(props(find(container, (_, n) => n.tagName === "BUTTON" && text(n) === "Recent"))["aria-selected"], true);
  for (const label of ["International", "T20"]) {
    assert.equal(props(find(container, (_, n) => n.tagName === "BUTTON" && text(n) === label))["aria-pressed"], true, `${label} must be restored`);
  }
});

for (const scenario of [
  { name: "missing", rating: null, label: "PAR not set up", setup: true },
  { name: "empty", rating: { par: null, ratings: null }, label: "PAR not set up", setup: true },
  { name: "calculated", rating: { par: { cells: [] }, ratings: null }, label: "PAR calculated", setup: false },
  { name: "archived", rating: { par: null, ratings: {} }, label: "PAR unavailable (archived)", setup: false },
]) test(`listing identifies ${scenario.name} PAR and offers setup only when missing`, async (t) => {
  const container = await mount(t, scenario.rating);
  assert.ok(text(container).includes(scenario.label));
  assert.equal(descendants(container).some((n) => n.tagName === "BUTTON" && text(n) === "Setup PAR"), scenario.setup);
});

test("setup posts for the listed match, waits for PAR and does not navigate", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const container = await mount(t);
  await click(find(container, (_, n) => n.tagName === "BUTTON" && text(n) === "Setup PAR"));
  assert.deepEqual(posts, [101]);
  assert.equal(globalThis.location.search, "");
  assert.ok(text(container).includes("PAR setup requested…"));
  const button = find(container, (_, n) => n.tagName === "BUTTON" && text(n) === "Setup requested");
  assert.equal(props(button).disabled, true);
  await click(button);
  assert.deepEqual(posts, [101]);
  rating = { par: { cells: [] }, ratings: null };
  await act(async () => { t.mock.timers.tick(30000); });
  assert.ok(text(container).includes("PAR calculated"));
  assert.equal(descendants(container).some((n) => n.tagName === "BUTTON" && text(n).includes("Setup")), false);
});

test("failed status checks are recoverable and never offer setup for an unknown status", async (t) => {
  const container = await mount(t, null, true);
  assert.ok(text(container).includes("Could not check PAR"));
  assert.equal(descendants(container).some((n) => n.tagName === "BUTTON" && text(n) === "Setup PAR"), false);
  ratingError = false;
  await click(find(container, (_, n) => n.tagName === "BUTTON" && text(n) === "Recheck PAR"));
  assert.ok(text(container).includes("PAR not set up"));
});

test("failed setup can be retried and refreshing matches reloads PAR status", async (t) => {
  const container = await mount(t);
  post = async () => { throw new Error("503"); };
  await click(find(container, (_, n) => n.tagName === "BUTTON" && text(n) === "Setup PAR"));
  assert.ok(text(container).includes("PAR setup failed"));
  assert.equal(props(find(container, (_, n) => n.tagName === "BUTTON" && text(n) === "Setup PAR")).disabled, false);
  rating = { par: { cells: [] }, ratings: null };
  await click(find(container, (_, n) => n.tagName === "BUTTON" && text(n) === "Refresh matches"));
  assert.ok(text(container).includes("PAR calculated"));
  assert.equal(text(container).includes("PAR setup failed"), false);
});

test("in-flight setup blocks duplicate submissions and is cancelled on leaving the listing", async (t) => {
  const container = await mount(t);
  let complete!: () => void;
  post = () => new Promise<void>((resolve) => { complete = resolve; });
  const button = find(container, (_, n) => n.tagName === "BUTTON" && text(n) === "Setup PAR");
  let pending!: Promise<void>;
  await act(async () => { pending = props(button).onClick(); });
  assert.equal(props(button).disabled, true);
  await click(button);
  assert.deepEqual(posts, [101]);
  await click(find(container, (p) => p.href === "?matchId=101"));
  assert.ok(postSignal?.aborted);
  await act(async () => { complete(); await pending; });
  assert.equal(globalThis.location.search, "?matchId=101");
});
