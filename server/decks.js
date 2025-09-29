// server/decks.js
// Deck CRUD and publish toggle with public browsing and privacy checks

const express = require("express");
const { run, get, all, nowIso, newId } = require("./db");
const { requireAuth } = require("./util");

const r = express.Router();

// create deck
r.post("/", requireAuth, async function (req, res, next) {
  try {
    const body = req.body || {};
    let title = "";
    if (typeof body.title === "string") {
      title = body.title.trim();
    }
    if (title.length === 0) {
      return res
        .status(400)
        .json({ error: { code: 400, message: "title required" } });
    }

    let tags = [];
    if (Array.isArray(body.tags)) {
      tags = body.tags;
    }

    const id = newId("deck");
    const now = nowIso();
    await run(
      "INSERT INTO decks (id,owner_id,title,tags_json,is_public,created_at,updated_at) VALUES ($i,$o,$t,$g,0,$c,$u)",
      {
        $i: id,
        $o: req.user.id,
        $t: title,
        $g: JSON.stringify(tags),
        $c: now,
        $u: now,
      }
    );

    return res.json({
      id: id,
      title: title,
      tags: tags,
      ownerId: req.user.id,
      isPublic: false,
    });
  } catch (err) {
    next(err);
  }
});

// list my decks
r.get("/", requireAuth, async function (req, res, next) {
  try {
    const rows = await all("SELECT * FROM decks WHERE owner_id = $o", {
      $o: req.user.id,
    });
    const out = [];
    let i = 0;
    while (i < rows.length) {
      const d = rows[i];
      let tags = [];
      try {
        tags = JSON.parse(d.tags_json || "[]");
      } catch (e) {
        tags = [];
      }
      out.push({
        id: d.id,
        ownerId: d.owner_id,
        title: d.title,
        tags: tags,
        isPublic: d.is_public === 1,
      });
      i = i + 1;
    }
    return res.json(out);
  } catch (err) {
    next(err);
  }
});

// list public decks owned by other users, include ownerName
r.get("/public", requireAuth, async function (req, res, next) {
  try {
    const rows = await all(
      "SELECT d.id, d.owner_id, d.title, d.tags_json, d.is_public, d.updated_at, p.name AS owner_name " +
        "FROM decks d LEFT JOIN profiles p ON p.user_id = d.owner_id " +
        "WHERE d.is_public = 1 AND d.owner_id <> $o " +
        "ORDER BY d.updated_at DESC",
      { $o: req.user.id }
    );
    const out = [];
    let i = 0;
    while (i < rows.length) {
      const d = rows[i];
      let tags = [];
      try {
        tags = JSON.parse(d.tags_json || "[]");
      } catch (e) {
        tags = [];
      }
      out.push({
        id: d.id,
        ownerId: d.owner_id,
        ownerName: d.owner_name || "Unknown",
        title: d.title,
        tags: tags,
        isPublic: true,
      });
      i = i + 1;
    }
    return res.json({ decks: out });
  } catch (err) {
    next(err);
  }
});

// read one deck with privacy enforcement
r.get("/:deckId", requireAuth, async function (req, res, next) {
  try {
    const deckId = req.params.deckId;
    const d = await get("SELECT * FROM decks WHERE id = $i", { $i: deckId });
    if (!d) {
      return res
        .status(404)
        .json({ error: { code: 404, message: "deck not found" } });
    }
    const isOwner = d.owner_id === req.user.id;
    const isPublic = d.is_public === 1;
    if (!isOwner && !isPublic) {
      return res
        .status(403)
        .json({ error: { code: 403, message: "forbidden" } });
    }
    let tags = [];
    try {
      tags = JSON.parse(d.tags_json || "[]");
    } catch (e) {
      tags = [];
    }
    return res.json({
      id: d.id,
      ownerId: d.owner_id,
      title: d.title,
      tags: tags,
      isPublic: isPublic,
    });
  } catch (err) {
    next(err);
  }
});

// update deck title tags and public flag
r.put("/:deckId", requireAuth, async function (req, res, next) {
  try {
    const deckId = req.params.deckId;
    const d = await get("SELECT * FROM decks WHERE id = $i", { $i: deckId });
    if (!d) {
      return res
        .status(404)
        .json({ error: { code: 404, message: "deck not found" } });
    }
    if (d.owner_id !== req.user.id) {
      return res
        .status(403)
        .json({ error: { code: 403, message: "forbidden" } });
    }

    const body = req.body || {};

    let newTitle = d.title;
    if (typeof body.title === "string") {
      const t = body.title.trim();
      if (t.length > 0) newTitle = t;
    }

    let newTags = [];
    try {
      newTags = JSON.parse(d.tags_json || "[]");
    } catch (e) {
      newTags = [];
    }
    if (Array.isArray(body.tags)) {
      newTags = body.tags;
    }

    let pub = d.is_public;
    if (typeof body.isPublic === "boolean") {
      if (body.isPublic) pub = 1;
      else pub = 0;
    }

    await run(
      "UPDATE decks SET title = $t, tags_json = $g, is_public = $p, updated_at = $u WHERE id = $i",
      {
        $t: newTitle,
        $g: JSON.stringify(newTags),
        $p: pub,
        $u: nowIso(),
        $i: deckId,
      }
    );
    return res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

// delete deck and its cards
r.delete("/:deckId", requireAuth, async function (req, res, next) {
  try {
    const deckId = req.params.deckId;
    const d = await get("SELECT * FROM decks WHERE id = $i", { $i: deckId });
    if (!d) {
      return res
        .status(404)
        .json({ error: { code: 404, message: "deck not found" } });
    }
    if (d.owner_id !== req.user.id) {
      return res
        .status(403)
        .json({ error: { code: 403, message: "forbidden" } });
    }
    await run("DELETE FROM cards WHERE deck_id = $i", { $i: deckId });
    await run("DELETE FROM decks WHERE id = $i", { $i: deckId });
    return res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

// toggle publish
r.post("/:deckId/publish", requireAuth, async function (req, res, next) {
  try {
    const deckId = req.params.deckId;
    const d = await get("SELECT * FROM decks WHERE id = $i", { $i: deckId });
    if (!d) {
      return res
        .status(404)
        .json({ error: { code: 404, message: "deck not found" } });
    }
    if (d.owner_id !== req.user.id) {
      return res
        .status(403)
        .json({ error: { code: 403, message: "forbidden" } });
    }
    let newVal = 0;
    if (d.is_public === 0) {
      newVal = 1;
    }
    await run(
      "UPDATE decks SET is_public = $p, updated_at = $u WHERE id = $i",
      { $p: newVal, $u: nowIso(), $i: deckId }
    );
    return res.json({ id: deckId, isPublic: newVal === 1 });
  } catch (err) {
    next(err);
  }
});

module.exports = r;
