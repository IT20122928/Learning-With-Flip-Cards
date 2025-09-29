// server/index.js

const path = require("path");
const express = require("express");
const { parseCookies } = require("./util");
const { get } = require("./db");

const auth = require("./auth");
const decks = require("./decks");
const cards = require("./cards");
const sessions = require("./sessions");

const app = express();
app.use(express.json({ limit: "6mb" })); 
app.use(express.json({ limit: "1mb" }));

// ---- Gate "/" and "/index.html" BEFORE static ----
async function sendIndexIfAuthed(req, res, next) {
  try {
    const cookies = parseCookies(req);
    const sid = cookies.sid || "";
    if (sid.length === 0) {
      res.redirect("/login.html");
      return;
    }
    const row = await get(
      "SELECT token FROM sessions WHERE token = $t AND expires_at > $now",
      { $t: sid, $now: new Date().toISOString() }
    );
    if (!row) {
      res.redirect("/login.html");
      return;
    }
    res.sendFile(path.join(__dirname, "..", "public", "index.html"));
  } catch (err) {
    next(err);
  }
}
app.get("/", sendIndexIfAuthed);
app.get("/index.html", sendIndexIfAuthed);

// ---- API routes ----
app.get("/api/health", function (req, res) {
  res.json({ ok: true });
});
app.use("/api/auth", auth);
app.use("/api/decks", decks);
app.use("/api", cards);
app.use("/api/sessions", sessions);

// ---- Static AFTER, with index disabled ----
app.use(express.static(path.join(__dirname, "..", "public"), { index: false }));

// API 404 + error handler
app.use("/api", function (req, res) {
  res.status(404).json({ error: { code: 404, message: "not found" } });
});
app.use(function (err, req, res, next) {
  console.error(err);
  const code = err.status || 500;
  res
    .status(code)
    .json({ error: { code: code, message: err.message || "server error" } });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, function () {
  console.log("server on http://localhost:" + String(PORT));
});
