// public/api.js
// Small fetch helpers and typed API wrappers

export function toast(msg) {
  const box = document.getElementById("toast");
  const body = document.getElementById("toastBody");
  if (!box || !body) return;
  body.textContent = msg;
  box.classList.remove("d-none");
  setTimeout(function () {
    box.classList.add("d-none");
  }, 1200);
}

async function get(url) {
  const r = await fetch(url, { method: "GET" });
  if (!r.ok) throw new Error("request failed");
  return await r.json();
}
async function post(url, body) {
  const r = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body || {}),
  });
  if (!r.ok) throw new Error("request failed");
  return await r.json();
}
async function put(url, body) {
  const r = await fetch(url, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body || {}),
  });
  if (!r.ok) throw new Error("request failed");
  return await r.json();
}
async function del(url) {
  const r = await fetch(url, { method: "DELETE" });
  if (!r.ok) throw new Error("request failed");
  return await r.json();
}

export const Auth = {
  async me() {
    return await get("/api/auth/users/me");
  },
  async logout() {
    return await post("/api/auth/logout", {});
  },
};

export const Decks = {
  async create(title) {
    return await post("/api/decks", { title: title });
  },
  async list() {
    return await get("/api/decks");
  },
  async listPublic() {
    return await get("/api/decks/public");
  },
  async get(id) {
    return await get("/api/decks/" + id);
  },
  async update(id, body) {
    return await put("/api/decks/" + id, body);
  },
  async remove(id) {
    return await del("/api/decks/" + id);
  },
  async publish(id) {
    return await post("/api/decks/" + id + "/publish", {});
  },
};

export const Cards = {
  async list(deckId) {
    return await get("/api/" + deckId + "/cards");
  },
  async create(deckId, front, back, imageUrl) {
    return await post("/api/" + deckId + "/cards", {
      front: front,
      back: back,
      imageUrl: imageUrl || "",
    });
  },
  async annotations(cardId, json) {
    return await post("/api/cards/" + cardId + "/annotations", {
      annotations: json,
    });
  },
};

export const Sessions = {
  async start(deckId) {
    return await post("/api/sessions/start", { deckId: deckId });
  },
  async submit(id, payload) {
    return await post("/api/sessions/" + id + "/submit", payload);
  },
};
