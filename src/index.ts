import express from "express";
import { z } from "zod";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const app = express();
app.use(express.json());
// --- Day 3: request logger (method, path, status, ms) ---
app.use((req, res, next) => {
  const start = Date.now();
  res.on("finish", () => {
    console.log(
      `${req.method} ${req.path} ${res.statusCode} ${Date.now() - start}ms`,
    );
  });
  next();
});

// Day 8: priority — a closed set of values, validated with a Zod enum
const priorities = ["low", "medium", "high"] as const;
type Priority = (typeof priorities)[number];

// Day 7: createdAt/updatedAt timestamps (ISO strings)
type Task = {
  id: number;
  title: string;
  done: boolean;
  priority: Priority;
  createdAt: string;
  updatedAt: string;
};

// --- Day 2: JSON file persistence (data/tasks.json) ---
const dataDir = join(dirname(fileURLToPath(import.meta.url)), "..", "data");
const dataFile = join(dataDir, "tasks.json");

function loadTasks(): { tasks: Task[]; nextId: number } {
  try {
    if (!existsSync(dataFile)) return { tasks: [], nextId: 1 };
    // Older files may miss fields added later, so tasks load as partials.
    const raw = JSON.parse(readFileSync(dataFile, "utf-8")) as {
      tasks: Array<Partial<Task> & Pick<Task, "id" | "title" | "done">>;
      nextId: number;
    };
    // Backfill timestamps (pre-Day 7) and priority (pre-Day 8) on old tasks.
    const loadedAt = new Date().toISOString();
    return {
      tasks: (raw.tasks ?? []).map((task) => ({
        createdAt: loadedAt,
        updatedAt: loadedAt,
        priority: "medium" as Priority,
        ...task,
      })),
      nextId: raw.nextId ?? 1,
    };
  } catch {
    return { tasks: [], nextId: 1 };
  }
}

const store = loadTasks();
const tasks: Task[] = store.tasks;
let nextId = store.nextId;

function saveTasks() {
  mkdirSync(dataDir, { recursive: true });
  writeFileSync(dataFile, JSON.stringify({ tasks, nextId }, null, 2));
}

// --- Day 4: Zod validation schemas ---
const taskInput = z.object({
  title: z.string().trim().min(1, "title is required"),
  done: z.boolean().optional().default(false),
  priority: z.enum(priorities).optional().default("medium"),
});

// Day 4: partial schema for PATCH — every field optional.
// Day 8: spelled out instead of taskInput.partial() so the create-time
// defaults (done/priority) don't leak into a PATCH that omits them.
const taskPatchInput = z.object({
  title: z.string().trim().min(1, "title is required").optional(),
  done: z.boolean().optional(),
  priority: z.enum(priorities).optional(),
});

// Day 4: id param must be a positive integer
const idParam = z.coerce.number().int().positive();

function parseId(raw: string) {
  const parsed = idParam.safeParse(raw);
  return parsed.success ? parsed.data : null;
}

app.get("/", (_req, res) => {
  res.json({ message: "task-api is running" });
});

app.get("/tasks", (req, res) => {
  let list = tasks;

  // Day 5: ?done=true|false filter (exact values only, others ignored)
  const done = req.query.done;
  if (done === "true") list = list.filter((t) => t.done);
  else if (done === "false") list = list.filter((t) => !t.done);

  // Day 8: ?priority=low|medium|high filter; anything else is a 400.
  const priority = req.query.priority;
  if (priority !== undefined) {
    if (!priorities.includes(priority as Priority)) {
      return res
        .status(400)
        .json({ error: "priority must be 'low', 'medium' or 'high'" });
    }
    list = list.filter((t) => t.priority === priority);
  }

  // Day 6: ?search=text — case-insensitive substring match on title
  const search = req.query.search;
  if (typeof search === "string" && search.trim() !== "") {
    const needle = search.trim().toLowerCase();
    list = list.filter((t) => t.title.toLowerCase().includes(needle));
  }

  // Day 6: ?sort=title|id with ?order=asc|desc (defaults: id, asc)
  const sort = req.query.sort === "title" ? "title" : "id";
  const order = req.query.order === "desc" ? -1 : 1;
  list = [...list].sort((a, b) =>
    sort === "title"
      ? a.title.localeCompare(b.title) * order
      : (a.id - b.id) * order,
  );

  // Day 6: ?limit & ?offset pagination (limit clamped to 1..100)
  const total = list.length;
  const limit = Math.min(
    100,
    Math.max(1, Number.parseInt(String(req.query.limit ?? "20"), 10) || 20),
  );
  const offset = Math.max(
    0,
    Number.parseInt(String(req.query.offset ?? "0"), 10) || 0,
  );
  const page = list.slice(offset, offset + limit);

  res.json({ tasks: page, total, limit, offset });
});

app.get("/tasks/:id", (req, res) => {
  const id = parseId(req.params.id);
  if (id === null)
    return res.status(400).json({ error: "id must be a positive integer" });
  const task = tasks.find((t) => t.id === id);
  if (!task) return res.status(404).json({ error: "task not found" });
  res.json(task);
});

app.post("/tasks", (req, res) => {
  const parsed = taskInput.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: z.prettifyError(parsed.error) });
  }
  const now = new Date().toISOString();
  const task: Task = {
    id: nextId++,
    ...parsed.data,
    createdAt: now,
    updatedAt: now,
  };
  tasks.push(task);
  saveTasks();
  res.status(201).json(task);
});

// Day 5: PUT replaces a task (full body, same schema as POST)
app.put("/tasks/:id", (req, res) => {
  const id = parseId(req.params.id);
  if (id === null)
    return res.status(400).json({ error: "id must be a positive integer" });
  const task = tasks.find((t) => t.id === id);
  if (!task) return res.status(404).json({ error: "task not found" });
  const parsed = taskInput.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: z.prettifyError(parsed.error) });
  }
  task.title = parsed.data.title;
  task.done = parsed.data.done;
  task.priority = parsed.data.priority;
  task.updatedAt = new Date().toISOString();
  saveTasks();
  res.json(task);
});

// Day 4: PATCH updates only the fields that are present
app.patch("/tasks/:id", (req, res) => {
  const id = parseId(req.params.id);
  if (id === null)
    return res.status(400).json({ error: "id must be a positive integer" });
  const task = tasks.find((t) => t.id === id);
  if (!task) return res.status(404).json({ error: "task not found" });
  const parsed = taskPatchInput.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: z.prettifyError(parsed.error) });
  }
  if (parsed.data.title !== undefined) task.title = parsed.data.title;
  if (parsed.data.done !== undefined) task.done = parsed.data.done;
  if (parsed.data.priority !== undefined) task.priority = parsed.data.priority;
  task.updatedAt = new Date().toISOString();
  saveTasks();
  res.json(task);
});

app.delete("/tasks/:id", (req, res) => {
  const id = parseId(req.params.id);
  if (id === null)
    return res.status(400).json({ error: "id must be a positive integer" });
  const index = tasks.findIndex((t) => t.id === id);
  if (index === -1) return res.status(404).json({ error: "task not found" });
  tasks.splice(index, 1);
  saveTasks();
  res.status(204).send();
});

app.listen(3000, () => {
  console.log("Server running on http://localhost:3000");
});
