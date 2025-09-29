// server/sessions.js
// Start a quiz session, submit results, read one session

const express = require("express");
const { run, get, all, nowIso, newId } = require("./db");
const { requireAuth } = require("./util");

const r = express.Router();

r.post("/start", requireAuth, async function (req, res, next) {
  try {
    const body = req.body || {};
    const deckId = typeof body.deckId === "string" ? body.deckId.trim() : "";
    const deck = await get("SELECT * FROM decks WHERE id = $i", { $i: deckId });
    if (!deck) {
      return res
        .status(404)
        .json({ error: { code: 404, message: "deck not found" } });
    }
    const rows = await all("SELECT id FROM cards WHERE deck_id = $d", {
      $d: deckId,
    });
    if (rows.length === 0) {
      return res
        .status(400)
        .json({ error: { code: 400, message: "no cards in deck" } });
    }
    const order = [];
    let j = 0;
    while (j < rows.length) {
      order.push(rows[j].id);
      j = j + 1;
    }
    order.sort(function () {
      return Math.random() - 0.5;
    });

    const sid = newId("session");
    await run(
      "INSERT INTO sessions_quiz (id,user_id,deck_id,started_at) VALUES ($i,$u,$d,$t)",
      { $i: sid, $u: req.user.id, $d: deckId, $t: nowIso() }
    );
    return res.json({ sessionId: sid, cards: order });
  } catch (err) {
    next(err);
  }
});

r.post("/:sessionId/submit", requireAuth, async function (req, res, next) {
  try {
    const sessionId = req.params.sessionId;
    const s = await get("SELECT * FROM sessions_quiz WHERE id = $i", {
      $i: sessionId,
    });
    if (!s) {
      return res
        .status(404)
        .json({ error: { code: 404, message: "session not found" } });
    }
    const body = req.body || {};
    const items = Array.isArray(body.items) ? body.items : [];
    const score = body.score || { known: 0, unknown: 0 };

    let k = 0;
    while (k < items.length) {
      const it = items[k];
      const cid = it.cardId || "";
      const resultVal = it.result === "known" ? "known" : "unknown";
      const tms = Number(it.timeMs || 0);
      await run(
        "INSERT INTO session_items (id,session_id,card_id,result,time_ms) VALUES ($i,$s,$c,$r,$m)",
        { $i: newId("sitem"), $s: sessionId, $c: cid, $r: resultVal, $m: tms }
      );
      k = k + 1;
    }

    await run(
      "UPDATE sessions_quiz SET ended_at = $e, score_json = $j WHERE id = $i",
      { $e: nowIso(), $j: JSON.stringify(score), $i: sessionId }
    );
    return res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

r.get("/:sessionId", requireAuth, async function (req, res, next) {
  try {
    const sessionId = req.params.sessionId;
    const s = await get("SELECT * FROM sessions_quiz WHERE id = $i", {
      $i: sessionId,
    });
    if (!s) {
      return res
        .status(404)
        .json({ error: { code: 404, message: "session not found" } });
    }
    const items = await all(
      "SELECT * FROM session_items WHERE session_id = $s",
      { $s: sessionId }
    );
    return res.json({
      id: s.id,
      deckId: s.deck_id,
      userId: s.user_id,
      startedAt: s.started_at,
      endedAt: s.ended_at,
      score: JSON.parse(s.score_json || "{}"),
      items: items,
    });
  } catch (err) {
    next(err);
  }
});

module.exports = r;
