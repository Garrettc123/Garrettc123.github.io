/* Runs the RHNS engine (Python + NumPy) in the browser with Pyodide. */
const PYODIDE = "https://cdn.jsdelivr.net/pyodide/v0.27.7/full/";
importScripts(PYODIDE + "pyodide.js");

const FILES = [
  "engine/__init__.py", "engine/ops.py", "engine/policy.py", "engine/policy.npz",
  "engine/solver.py", "engine/skills.py", "engine/goals.py",
  "engine/rules.py", "engine/objects.py", "engine/tiles.py",
  "symbolic/__init__.py", "symbolic/plan_verifier.py",
];

const GLUE = `
import json, time
import numpy as np
from engine.ops import to_grid
from engine.policy import NeuralPolicy
from engine.solver import Solver, TaskEnvelope
from engine.goals import plan_goal

_solver = Solver(NeuralPolicy())

def solve(task_json, budget):
    t = json.loads(task_json)
    train = tuple((to_grid(p["input"]), to_grid(p["output"])) for p in t["train"])
    queries = tuple(to_grid(p["input"]) for p in t["test"])
    start = time.perf_counter()
    r = _solver.solve(TaskEnvelope(train, queries, int(budget)))
    out = r.to_dict()
    out["ms"] = round((time.perf_counter() - start) * 1000)
    out.pop("trace", None)
    return json.dumps(out)

def plan(problem_json):
    return json.dumps(plan_goal(json.loads(problem_json)))
`;

let ready = null;

async function boot() {
  const py = await loadPyodide({ indexURL: PYODIDE });
  await py.loadPackage("numpy");
  const root = "/home/pyodide/rhns";
  py.FS.mkdirTree(root + "/engine");
  py.FS.mkdirTree(root + "/symbolic");
  await Promise.all(FILES.map(async (f) => {
    const res = await fetch("py/" + f);
    if (!res.ok) throw new Error("could not load " + f);
    py.FS.writeFile(root + "/" + f, new Uint8Array(await res.arrayBuffer()));
  }));
  py.runPython(`import sys; sys.path.insert(0, "${root}")`);
  py.runPython(GLUE);
  return py;
}

self.onmessage = async (e) => {
  const { id, kind, payload } = e.data;
  try {
    if (!ready) ready = boot();
    const py = await ready;
    let result;
    if (kind === "boot") result = "{}";
    else if (kind === "solve") result = py.globals.get("solve")(JSON.stringify(payload.task), payload.budget);
    else if (kind === "plan") result = py.globals.get("plan")(JSON.stringify(payload));
    else throw new Error("unknown request");
    self.postMessage({ id, ok: true, result: JSON.parse(result) });
  } catch (err) {
    self.postMessage({ id, ok: false, error: String(err && err.message || err) });
  }
};
