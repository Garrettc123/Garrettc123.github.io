/* Runs the RHNS goal planner (plain Python, no packages) in the browser with Pyodide. */
const PYODIDE = "https://cdn.jsdelivr.net/pyodide/v0.27.7/full/";
importScripts(PYODIDE + "pyodide.js");

const FILES = ["engine/__init__.py", "engine/goals.py", "symbolic/__init__.py", "symbolic/plan_verifier.py"];
let ready = null;

async function boot() {
  const py = await loadPyodide({ indexURL: PYODIDE });
  const root = "/home/pyodide/rhns";
  for (const dir of ["/engine", "/symbolic"]) py.FS.mkdirTree(root + dir);
  await Promise.all(FILES.map(async (f) => {
    const res = await fetch("py/" + f);
    if (!res.ok) throw new Error("could not load " + f);
    py.FS.writeFile(root + "/" + f, new Uint8Array(await res.arrayBuffer()));
  }));
  py.runPython(`
import json, sys
sys.path.insert(0, "${root}")
from engine.goals import plan_goal
def plan(problem_json):
    return json.dumps(plan_goal(json.loads(problem_json)))
`);
  return py;
}

self.onmessage = async (e) => {
  const { id, payload } = e.data;
  try {
    if (!ready) ready = boot();
    const plan = (await ready).globals.get("plan");
    self.postMessage({ id, ok: true, result: JSON.parse(plan(JSON.stringify(payload))) });
  } catch (err) {
    ready = null; // a failed download can be tried again
    self.postMessage({ id, ok: false, error: String((err && err.message) || err) });
  }
};
