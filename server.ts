import express from "express";
import { createServer as createViteServer } from "vite";
import multer from "multer";
import pdf from "pdf-parse";
import Database from "better-sqlite3";
import path from "path";
import fs from "fs";

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json({ limit: '50mb' }));

  // Database setup
  const db = new Database("app.db");
  db.exec(`
    CREATE TABLE IF NOT EXISTS products (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT,
      price REAL,
      category TEXT,
      stock INTEGER
    );
    
    -- Seed data if empty
    IF (SELECT COUNT(*) FROM products) = 0 THEN
      INSERT INTO products (name, price, category, stock) VALUES 
      ('Laptop', 1200.00, 'Electronics', 10),
      ('Smartphone', 800.00, 'Electronics', 25),
      ('Coffee Maker', 150.00, 'Appliances', 15),
      ('Desk Chair', 200.00, 'Furniture', 8);
    END IF;
  `.replace(/IF \(SELECT COUNT\(\*\) FROM products\) = 0 THEN[\s\S]*?END IF;/, (match) => {
      const count = db.prepare("SELECT COUNT(*) as count FROM products").get() as { count: number };
      if (count.count === 0) {
        return `
          INSERT INTO products (name, price, category, stock) VALUES 
          ('Laptop', 1200.00, 'Electronics', 10),
          ('Smartphone', 800.00, 'Electronics', 25),
          ('Coffee Maker', 150.00, 'Appliances', 15),
          ('Desk Chair', 200.00, 'Furniture', 8);
        `;
      }
      return "";
  }));

  // Multer for PDF uploads
  const upload = multer({ storage: multer.memoryStorage() });

  // API Routes
  app.post("/api/upload-pdf", upload.single("pdf"), async (req, res) => {
    try {
      if (!req.file) {
        return res.status(400).json({ error: "No file uploaded" });
      }
      const data = await pdf(req.file.buffer);
      res.json({ text: data.text });
    } catch (error) {
      console.error("PDF Error:", error);
      res.status(500).json({ error: "Failed to parse PDF" });
    }
  });

  app.post("/api/query-db", (req, res) => {
    try {
      const { sql } = req.body;
      if (!sql) return res.status(400).json({ error: "No SQL provided" });
      
      // Basic safety check (only SELECT allowed for this demo)
      if (!sql.trim().toUpperCase().startsWith("SELECT")) {
        return res.status(403).json({ error: "Only SELECT queries are allowed" });
      }

      const results = db.prepare(sql).all();
      res.json({ results });
    } catch (error) {
      console.error("DB Error:", error);
      res.status(500).json({ error: (error as Error).message });
    }
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static("dist"));
    app.get("*", (req, res) => {
      res.sendFile(path.resolve("dist/index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
