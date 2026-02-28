import express from "express";
import { createServer as createViteServer } from "vite";
import path from "path";
import { fileURLToPath } from "url";
import dotenv from "dotenv";

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// GitHub Database Configuration
const GITHUB_TOKEN = process.env.GITHUB_TOKEN;
const GITHUB_REPO = process.env.GITHUB_REPO;
const GITHUB_PATH = process.env.GITHUB_PATH || "members.json";

interface Member {
  username: string;
  password?: string;
  pass?: string;
  role: string;
}

class GitHubDB {
  private async fetchFile() {
    if (!GITHUB_TOKEN || !GITHUB_REPO) {
      console.warn("GitHub configuration missing. Using local fallback (empty).");
      return { content: [], sha: null };
    }

    try {
      const response = await fetch(`https://api.github.com/repos/${GITHUB_REPO}/contents/${GITHUB_PATH}`, {
        headers: {
          Authorization: `token ${GITHUB_TOKEN}`,
          Accept: "application/vnd.github.v3+json",
        },
      });

      if (response.status === 404) {
        return { content: [], sha: null };
      }

      const data = await response.json();
      const content = JSON.parse(Buffer.from(data.content, "base64").toString("utf-8"));
      return { content, sha: data.sha };
    } catch (err) {
      console.error("Error fetching from GitHub:", err);
      return { content: [], sha: null };
    }
  }

  private async saveFile(content: Member[], sha: string | null) {
    if (!GITHUB_TOKEN || !GITHUB_REPO) return;

    try {
      const body: any = {
        message: "Update members database",
        content: Buffer.from(JSON.stringify(content, null, 2)).toString("base64"),
      };
      if (sha) body.sha = sha;

      const response = await fetch(`https://api.github.com/repos/${GITHUB_REPO}/contents/${GITHUB_PATH}`, {
        method: "PUT",
        headers: {
          Authorization: `token ${GITHUB_TOKEN}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(body),
      });

      if (!response.ok) {
        const err = await response.json();
        console.error("Error saving to GitHub:", err);
      }
    } catch (err) {
      console.error("Error saving to GitHub:", err);
    }
  }

  async getAll(): Promise<Member[]> {
    const { content } = await this.fetchFile();
    return content;
  }

  async getOne(username: string): Promise<Member | undefined> {
    const { content } = await this.fetchFile();
    return content.find((m: Member) => m.username === username);
  }

  async add(member: Member) {
    const { content, sha } = await this.fetchFile();
    if (content.find((m: Member) => m.username === member.username)) {
      throw new Error("Username already exists");
    }
    content.push(member);
    await this.saveFile(content, sha);
  }

  async remove(username: string) {
    const { content, sha } = await this.fetchFile();
    const newContent = content.filter((m: Member) => m.username !== username);
    await this.saveFile(newContent, sha);
  }
}

const db = new GitHubDB();

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json());

  // API Routes
  app.post("/api/login", async (req, res) => {
    const { username, password } = req.body;
    console.log(`Login attempt for: ${username}`);

    // Admin Check
    if (username === "admin" && password === "admin123") {
      console.log("Admin login successful");
      return res.json({ username: "admin", role: "admin" });
    }

    // Member Check
    const member = await db.getOne(username);

    if (member && member.password === password) {
      console.log(`Member login successful: ${username}`);
      return res.json({ username: member.username, role: member.role });
    }

    console.log(`Login failed for: ${username}`);
    res.status(401).json({ error: "Username atau password salah!" });
  });

  app.get("/api/members", async (req, res) => {
    const members = await db.getAll();
    // Map to match frontend expectation (pass instead of password)
    const result = members.map(m => ({
      username: m.username,
      pass: m.password,
      role: m.role
    }));
    res.json(result);
  });

  app.post("/api/members", async (req, res) => {
    const { username, password, role } = req.body;
    console.log(`Adding member: ${username} with role: ${role}`);
    try {
      await db.add({ username, password, role });
      res.json({ success: true });
    } catch (err) {
      console.error(`Error adding member: ${err}`);
      res.status(400).json({ error: "Username sudah ada atau error GitHub!" });
    }
  });

  app.delete("/api/members/:username", async (req, res) => {
    const { username } = req.params;
    await db.remove(username);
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
