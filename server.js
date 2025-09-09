import express from "express";
import fetch from "node-fetch";
import path from "path";
import { fileURLToPath } from "url";
import dotenv from "dotenv";
dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
console.log("Starting server...");
const PORT = process.env.PORT || 5173;
const ESV_TOKEN = process.env.ESV_API_TOKEN;

if (!ESV_TOKEN) {
  console.warn(
    "⚠️  Missing ESV_API_TOKEN in .env. Get one at https://api.esv.org/ (ESV API) and set ESV_API_TOKEN=your_token"
  );
}

app.use(express.static(path.join(__dirname, "public")));

app.get("/api/passage", async (req, res) => {
  try {
    const q = req.query.q || "";
    if (!q) return res.status(400).json({ error: "Missing q parameter" });

    // Tune these to your streaming preferences:
    const params = new URLSearchParams({
      q,
      "include-passage-references": "true",
      "include-verse-numbers": "true",
      "include-first-verse-numbers": "true",
      "include-footnotes": "false",
      "include-headings": "false",
      "include-short-copyright": "false",
      "include-passage-horizontal-lines": "false",
      "include-selahs": "false",
      "indent-poetry": "true",
      "indent-poetry-lines": "2",
      "indent-declares": "false",
      "line-length": "0" // no forced wrapping; let CSS handle it
    });

    const resp = await fetch(
      `https://api.esv.org/v3/passage/text/?${params.toString()}`,
      {
        headers: {
          Authorization: `Token ${ESV_TOKEN}`
        }
      }
    );

    if (!resp.ok) {
      const text = await resp.text();
      return res.status(resp.status).send(text);
    }

    const data = await resp.json();
    res.json(data);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Server error fetching passage" });
  }
});

app.listen(PORT, () => {
  console.log(`Server running at http://localhost:${PORT}`);
  console.log(`Open http://localhost:${PORT} in your browser`);
});

export default app;
