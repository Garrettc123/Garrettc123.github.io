/* Runs the picture-search core (engine/native/pieces.c, compiled to WebAssembly)
 * off the main thread. The module has no imports, so it can only compute.
 *
 * The same rule as the engine's oversight step decides the verdict here: the
 * winning rule is replayed from the raw grids, at least 60% of the vote must
 * agree, and the search must predict at least half of the examples when each
 * one is hidden from it in turn. */
const MEGABYTES = 128, MAX_INPUT = 32 * 902, MAX_OUTPUT = 1 << 20;
let core = null, loading = null;

async function load() {
  const res = await fetch("pieces.wasm");
  if (!res.ok) throw new Error("could not download the engine");
  const { instance } = await WebAssembly.instantiate(await res.arrayBuffer(), {});
  const x = instance.exports;
  x._initialize();
  if (!x.pieces_setup(MEGABYTES)) throw new Error("this device did not have enough free memory");
  return { x, input: x.malloc(MAX_INPUT), output: x.malloc(MAX_OUTPUT), text: x.malloc(2048), grid: x.malloc(902), drawn: x.malloc(902) };
}
const bytes = () => new Uint8Array(core.x.memory.buffer);
const pack = (g) => [g.length, g[0].length, ...g.flat()];

function search(task, budget) {
  const b = [task.train.length, task.test.length];
  for (const p of task.train) b.push(...pack(p.input), ...pack(p.output));
  for (const p of task.test) b.push(...pack(p.input));
  if (task.train.length + task.test.length > 16) return null;
  bytes().set(b, core.input);
  const n = core.x.pieces_solve(core.input, budget, 1, core.output, MAX_OUTPUT);
  return n > 0 ? JSON.parse(new TextDecoder().decode(bytes().slice(core.output, core.output + n))) : null;
}

/* Redraw one picture from a raw grid. */
function draw(path, g, canvas) {
  const name = new TextEncoder().encode(path.join("\n"));
  bytes().set(name, core.text); bytes()[core.text + name.length] = 0;
  bytes().set(pack(g), core.grid);
  if (core.x.pieces_render(core.text, core.grid, canvas ? 1 : 0, core.drawn) !== 1) return null;
  const [h, w] = bytes().slice(core.drawn, core.drawn + 2), c = bytes().slice(core.drawn + 2, core.drawn + 2 + h * w);
  return Array.from({ length: h }, (_, i) => Array.from(c.slice(i * w, i * w + w)));
}
function layer(pic, g, canvas) {
  if ("colour" in pic) return pic.colour;
  if ("value" in pic) { const v = draw(pic.value, g, false); return v ? v[0][0] : null; }
  return draw(pic.picture, g, canvas);
}
/* Apply a rule to one grid, starting from nothing else. */
function replay(rule, g, canvas) {
  const pics = rule.kind === "cases" ? [...rule.cases.flatMap((c) => [c.if, c.then]), rule.else] : rule.of;
  const layers = pics.map((p) => layer(p, g, canvas));
  if (layers.some((l) => l === null)) return null;
  const grids = layers.filter(Array.isArray), h = grids.length ? grids[0].length : g.length, w = grids.length ? grids[0][0].length : g[0].length;
  if (grids.some((l) => l.length !== h || l[0].length !== w) || (!grids.length && !canvas)) return null;
  const at = (l, i, j) => (Array.isArray(l) ? l[i][j] : l);
  const out = [];
  for (let i = 0; i < h; i++) {
    out.push([]);
    for (let j = 0; j < w; j++) {
      let y;
      if (rule.kind === "cases") {
        let k = rule.cases.findIndex((c, n) => {
          const x = at(layers[2 * n], i, j);
          return "is not" in c ? x !== c["is not"] : c.is === "filled" ? x !== 0 : c.is === "blank" ? x === 0 : x === c.is;
        });
        y = k < 0 ? at(layers[layers.length - 1], i, j) : at(layers[2 * k + 1], i, j);
      } else {
        const row = rule.table.find((r) => layers.every((l, n) => at(l, i, j) === r[n]));
        if (!row) return null;
        y = row[row.length - 1];
      }
      out[i].push(y);
    }
  }
  return out;
}
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

function solve(task, budget) {
  const start = performance.now();
  const found = search(task, budget), best = found && found.answers[0];
  if (!best) return { verdict: "BLOCKED", ms: performance.now() - start, pictures: found ? found.pictures : 0 };
  const canvas = task.train.every((p) => p.input.length === p.output.length && p.input[0].length === p.output[0].length);
  const checked = task.train.every((p) => same(replay(best.rule, p.input, canvas), p.output));
  const answers = task.test.map((p) => replay(best.rule, p.input, canvas));
  const [predicted, tried] = found.hidden;
  const agreed = best.share >= 0.6, tested = tried > 0 && 2 * predicted >= tried, replayed = checked && answers.every((a) => a);
  const ms = performance.now() - start;
  const used = new Map();
  const all = best.rule.kind === "cases" ? [...best.rule.cases.flatMap((c) => [c.if, c.then]), best.rule.else] : best.rule.of;
  for (const p of all) if (p.picture && p.picture.length) used.set(p.picture.join(", then "), draw(p.picture, task.test[0].input, canvas));
  if (!replayed) return { verdict: "BLOCKED", replayFailed: true, ms, pictures: found.pictures };
  return {
    verdict: agreed && tested ? "APPROVED" : "FLAGGED", ms, checked, answers, rule: best.rule,
    share: best.share, predicted, tried, agreed, tested, rules: found.rules, pictures: found.pictures,
    second: found.answers[1] ? found.answers[1].grids : null, drawn: [...used].map(([name, grid]) => ({ name, grid })),
  };
}

self.onmessage = async (e) => {
  const { id, task, budget } = e.data;
  try {
    if (!core) core = await (loading ||= load()); // requests that arrive meanwhile share one engine
    self.postMessage({ id, ok: true, result: solve(task, budget || 100) });
  } catch (err) {
    if (!core) loading = null; // a failed download can be tried again
    self.postMessage({ id, ok: false, error: String((err && err.message) || err) });
  }
};
