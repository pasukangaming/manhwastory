import express from "express";
import { createServer as createViteServer } from "vite";
import Database from "better-sqlite3";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const db = new Database("studio.db");

// Initialize Database
db.exec(`
  CREATE TABLE IF NOT EXISTS members (
    username TEXT PRIMARY KEY,
    password TEXT NOT NULL,
    role TEXT NOT NULL
  )
`);

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json());

  // API Routes
  app.post("/api/login", (req, res) => {
    const { username, password } = req.body;
    console.log(`Login attempt for: ${username}`);

    // Admin Check
    if (username === "admin" && password === "admin123") {
      console.log("Admin login successful");
      return res.json({ username: "admin", role: "admin" });
    }

    // Member Check
    const stmt = db.prepare("SELECT * FROM members WHERE username = ? AND password = ?");
    const member = stmt.get(username, password) as any;

    if (member) {
      console.log(`Member login successful: ${username}`);
      return res.json({ username: member.username, role: member.role });
    }

    console.log(`Login failed for: ${username}`);
    res.status(401).json({ error: "Username atau password salah!" });
  });

  app.get("/api/members", (req, res) => {
    const members = db.prepare("SELECT username, password as pass, role FROM members").all();
    res.json(members);
  });

  app.post("/api/members", (req, res) => {
    const { username, password, role } = req.body;
    console.log(`Adding member: ${username} with role: ${role}`);
    try {
      const stmt = db.prepare("INSERT INTO members (username, password, role) VALUES (?, ?, ?)");
      stmt.run(username, password, role);
      res.json({ success: true });
    } catch (err) {
      console.error(`Error adding member: ${err}`);
      res.status(400).json({ error: "Username sudah ada!" });
    }
  });

  app.delete("/api/members/:username", (req, res) => {
    const { username } = req.params;
    const stmt = db.prepare("DELETE FROM members WHERE username = ?");
    stmt.run(username);
    res.json({ success: true });
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(path.join(__dirname, "dist")));
    app.get("*", (req, res) => {
      res.sendFile(path.join(__dirname, "dist", "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
