// server/cards.js
// Cards routes with public deck read access and owner-only writes

const express = require("express");
const { run, get, all, nowIso, newId } = require("./db");
const { requireAuth } = require("./util");

const r = express.Router();

// Permission helpers
async function canReadDeck(userId, deckId) {
  const d = await get("SELECT owner_id, is_public FROM decks WHERE id = $i", {
    $i: deckId,
  });
  if (!d) return { ok: false, code: 404, msg: "deck not found" };
  if (d.owner_id === userId)
    return { ok: true, owner: true, pub: d.is_public === 1 };
  if (d.is_public === 1) return { ok: true, owner: false, pub: true };
  return { ok: false, code: 403, msg: "forbidden" };
}
async function mustOwnDeck(userId, deckId) {
  const d = await get("SELECT owner_id FROM decks WHERE id = $i", {
    $i: deckId,
  });
  if (!d) return { ok: false, code: 404, msg: "deck not found" };
  if (d.owner_id !== userId) return { ok: false, code: 403, msg: "forbidden" };
  return { ok: true };
}

// List cards for a deck
r.get("/:deckId/cards", requireAuth, async function (req, res, next) {
  try {
    const deckId = req.params.deckId;
    const perm = await canReadDeck(req.user.id, deckId);
    if (!perm.ok) {
      return res
        .status(perm.code)
        .json({ error: { code: perm.code, message: perm.msg } });
    }

    // Public viewers do not get annotations
    if (!perm.owner) {
      const rows = await all(
        "SELECT id, deck_id, front, back, image_url FROM cards WHERE deck_id = $d ORDER BY created_at ASC",
        { $d: deckId }
      );
      const out = [];
      let i = 0;
      while (i < rows.length) {
        const c = rows[i];
        out.push({
          id: c.id,
          deckId: c.deck_id,
          front: c.front || "",
          back: c.back || "",
          imageUrl: c.image_url || "",
        });
        i = i + 1;
      }
      return res.json(out);
    }

    // Owner path includes annotations
    const rows = await all(
      "SELECT id, deck_id, front, back, image_url, annotations_json FROM cards WHERE deck_id = $d ORDER BY created_at ASC",
      { $d: deckId }
    );
    const out = [];
    let i = 0;
    while (i < rows.length) {
      const c = rows[i];
      out.push({
        id: c.id,
        deckId: c.deck_id,
        front: c.front || "",
        back: c.back || "",
        imageUrl: c.image_url || "",
        annotations: JSON.parse(
          c.annotations_json || '{"strokes":[],"images":[]}'
        ),
      });
      i = i + 1;
    }
    return res.json(out);
  } catch (err) {
    next(err);
  }
});

// Create a card in a deck, owner only
r.post("/:deckId/cards", requireAuth, async function (req, res, next) {
  try {
    const deckId = req.params.deckId;
    const own = await mustOwnDeck(req.user.id, deckId);
    if (!own.ok) {
      return res
        .status(own.code)
        .json({ error: { code: own.code, message: own.msg } });
    }

    const body = req.body || {};
    const front = typeof body.front === "string" ? body.front.trim() : "";
    const back = typeof body.back === "string" ? body.back.trim() : "";
    const imageUrl =
      typeof body.imageUrl === "string" ? body.imageUrl.trim() : "";
    if (front.length === 0 || back.length === 0) {
      return res
        .status(400)
        .json({ error: { code: 400, message: "front and back required" } });
    }

    const id = newId("card");
    const now = nowIso();
    await run(
      "INSERT INTO cards (id, deck_id, front, back, image_url, annotations_json, created_at, updated_at) VALUES ($i,$d,$f,$b,$u,$a,$c,$t)",
      {
        $i: id,
        $d: deckId,
        $f: front,
        $b: back,
        $u: imageUrl,
        $a: '{"strokes":[],"images":[]}',
        $c: now,
        $t: now,
      }
    );

    return res.json({
      id: id,
      deckId: deckId,
      front: front,
      back: back,
      imageUrl: imageUrl,
      annotations: { strokes: [], images: [] },
    });
  } catch (err) {
    next(err);
  }
});

// Save annotations for a card, owner only
r.post(
  "/cards/:cardId/annotations",
  requireAuth,
  async function (req, res, next) {
    try {
      const cardId = req.params.cardId;
      const card = await get("SELECT id, deck_id FROM cards WHERE id = $i", {
        $i: cardId,
      });
      if (!card) {
        return res
          .status(404)
          .json({ error: { code: 404, message: "card not found" } });
      }
      const own = await mustOwnDeck(req.user.id, card.deck_id);
      if (!own.ok) {
        return res
          .status(own.code)
          .json({ error: { code: own.code, message: own.msg } });
      }

      const body = req.body || {};
      const annotations =
        body.annotations && typeof body.annotations === "object"
          ? body.annotations
          : { strokes: [], images: [] };
      await run(
        "UPDATE cards SET annotations_json = $a, updated_at = $u WHERE id = $i",
        { $a: JSON.stringify(annotations), $u: nowIso(), $i: cardId }
      );
      return res.json({ ok: true });
    } catch (err) {
      next(err);
    }
  }
);

module.exports = r;
