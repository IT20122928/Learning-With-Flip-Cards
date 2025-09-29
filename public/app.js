// public/app.js
// Kids Letters app: decks, cards, flipping, device image upload
// This file wires all buttons in index.html and handles both owner and public views.

import { Auth, Decks, Cards, Sessions, toast } from "./api.js";
import { makeCanvas } from "./canvas.js";

// --------- tiny helpers ----------
function byId(id) {
  return document.getElementById(id);
}
function text(el, v) {
  if (el) el.textContent = v;
}

// --------- DOM refs ----------
const deckList = byId("deckList");
const publicDeckList = byId("publicDeckList");
const btnLoadPublic = byId("btnLoadPublic");

const review = byId("reviewPanel");

// flip-card structure: the rotator is the "inner"
const flipInner = byId("cardView");
const cardFront = byId("cardFront"); // big letter
const cardBackWord = byId("cardBackWord"); // word
const cardImage = byId("cardImage"); // image on back
const progress = byId("progress");

const annotCanvas = byId("annotCanvas");
const tool = byId("tool");
const size = byId("size");
const imgFile = byId("imgFile");
const btnAddImg = byId("btnAddImg");

const btnBackDecks = byId("btnBackDecks");
const btnAddCardToggle = byId("btnAddCardToggle");
const addCardBox = byId("addCardBox");
const cardFrontInput = byId("cardFrontInput"); // Letter
const cardBackInput = byId("cardBackInput"); // Word
const cardImageFile = byId("cardImageFile"); // Device file input
const btnSaveCard = byId("btnSaveCard");
const btnCancelCard = byId("btnCancelCard");
const addCardMsg = byId("addCardMsg");
const cardList = byId("cardList");

const signedInText = byId("signedInText");
const loginLink = byId("loginLink");
const btnLogout = byId("btnLogout");

// --------- state ----------
let user = null;
let currentDeck = null;
let cards = [];
let idx = 0;
let flipped = false;
let sessionId = null;
let known = 0;
let unknown = 0;

// --------- canvas for annotation ----------
const painter = makeCanvas(
  annotCanvas,
  function () {
    return tool.value;
  },
  function () {
    return size.value;
  }
);

// --------- view helpers ----------
function setFlip(on) {
  flipped = on;
  if (!flipInner) return;
  if (on) flipInner.classList.add("is-flipped");
  else flipInner.classList.remove("is-flipped");
}

function showReview(on) {
  if (on) review.classList.remove("d-none");
  else review.classList.add("d-none");
}

function showAddCard(on) {
  if (on) addCardBox.classList.remove("d-none");
  else addCardBox.classList.add("d-none");
  if (!on) {
    cardFrontInput.value = "";
    cardBackInput.value = "";
    if (cardImageFile) cardImageFile.value = "";
    addCardMsg.textContent = "";
  }
}

function setReadOnly(on) {
  // hide controls when viewing someone else's published deck
  function hide(id, yes) {
    const el = byId(id);
    if (el) el.style.display = yes ? "none" : "";
  }
  hide("btnAddCardToggle", on);
  hide("btnStart", on);
  hide("btnSaveAnn", on);
  hide("imgFile", on);
  hide("btnAddImg", on);
  hide("btnKnown", on);
  hide("btnUnknown", on);
  const annCol = annotCanvas.closest(".col-lg-6");
  if (annCol) annCol.style.display = on ? "none" : "";
}

// --------- auth ----------
async function ensureLoggedIn() {
  const info = await Auth.me();
  user = info.user || null;
  if (!user) {
    window.location.href = "/login.html";
    return;
  }
  if (signedInText) {
    signedInText.textContent = "signed in using " + user.email;
    signedInText.classList.remove("d-none");
  }
  if (loginLink) loginLink.classList.add("d-none");
  if (btnLogout) {
    btnLogout.classList.remove("d-none");
    btnLogout.onclick = async function () {
      try {
        await Auth.logout();
      } catch (e) {}
      window.location.href = "/login.html";
    };
  }
}

// --------- decks ----------
async function loadDecks() {
  const list = await Decks.list();
  deckList.innerHTML = "";
  let i = 0;
  while (i < list.length) {
    const d = list[i];
    const li = document.createElement("li");
    li.className =
      "list-group-item d-flex justify-content-between align-items-center";
    li.innerHTML =
      "<span><strong>" +
      d.title +
      "</strong></span>" +
      "<span>" +
      '<button class="btn btn-sm btn-outline-primary open" data-id="' +
      d.id +
      '">Open</button> ' +
      '<button class="btn btn-sm btn-outline-warning update" data-id="' +
      d.id +
      '">Update</button> ' +
      '<button class="btn btn-sm btn-outline-danger delete" data-id="' +
      d.id +
      '">Delete</button> ' +
      '<button class="btn btn-sm btn-outline-secondary publish" data-id="' +
      d.id +
      '">' +
      (d.isPublic ? "Unpublish" : "Publish") +
      "</button>" +
      "</span>";
    deckList.appendChild(li);
    i = i + 1;
  }
}

async function loadPublicDecks() {
  const result = await Decks.listPublic();
  const list = result.decks || [];
  publicDeckList.innerHTML = "";
  let i = 0;
  while (i < list.length) {
    const d = list[i];
    const ownerLabel = d.ownerName || "Unknown";
    const li = document.createElement("li");
    li.className =
      "list-group-item d-flex justify-content-between align-items-center";
    li.innerHTML =
      "<span><strong>" +
      d.title +
      "</strong> by " +
      ownerLabel +
      "</span>" +
      '<span><button class="btn btn-sm btn-outline-primary open" data-id="' +
      d.id +
      '">Open</button></span>';
    publicDeckList.appendChild(li);
    i = i + 1;
  }
}

// --------- cards ----------
function renderCardList() {
  cardList.innerHTML = "";
  let i = 0;
  while (i < cards.length) {
    const c = cards[i];
    const item = document.createElement("li");
    item.className =
      "list-group-item d-flex justify-content-between align-items-center";
    const label = c.front.length > 60 ? c.front.slice(0, 60) + "..." : c.front;
    item.innerHTML =
      "<span>" +
      label +
      "</span>" +
      '<span><button class="btn btn-sm btn-outline-primary open-card" data-id="' +
      c.id +
      '">Open</button></span>';
    cardList.appendChild(item);
    i = i + 1;
  }
}

function loadCard(index) {
  const c = cards[index];
  if (!c) return;

  // front
  text(cardFront, c.front || "");

  // back
  cardBackWord.innerHTML = "";
  cardBackWord.textContent = c.back || "";

  if (c.imageUrl && c.imageUrl.length > 0) {
    cardImage.src = c.imageUrl;
    cardImage.style.display = "";
  } else {
    cardImage.removeAttribute("src");
    cardImage.style.display = "none";
  }

  // annotations only for owner
  const isMine = currentDeck && user && currentDeck.ownerId === user.id;
  if (isMine && c.annotations) painter.importJSON(c.annotations);
  else painter.clear();

  setFlip(false);
  text(
    progress,
    "Card " +
      String(index + 1) +
      " of " +
      String(cards.length) +
      "  Known " +
      String(known) +
      "  Unknown " +
      String(unknown)
  );
}

async function openDeck(id) {
  currentDeck = await Decks.get(id);
  cards = await Cards.list(id);
  byId("deckTitle").textContent = currentDeck.title;

  const isMine = currentDeck.ownerId === user.id;
  setReadOnly(!isMine);

  idx = 0;
  known = 0;
  unknown = 0;
  renderCardList();
  if (cards.length === 0) {
    toast("No cards yet");
    text(cardFront, "");
    cardBackWord.innerHTML = "";
    painter.clear();
    text(progress, "");
  } else {
    loadCard(idx);
  }
  showAddCard(false);
  showReview(true);
}

async function startSession() {
  if (!currentDeck) return;
  const s = await Sessions.start(currentDeck.id);
  sessionId = s.sessionId;
  const order = s.cards;

  const map = {};
  let m = 0;
  while (m < cards.length) {
    map[cards[m].id] = cards[m];
    m = m + 1;
  }
  const ordered = [];
  let n = 0;
  while (n < order.length) {
    if (map[order[n]]) ordered.push(map[order[n]]);
    n = n + 1;
  }
  cards = ordered;

  idx = 0;
  known = 0;
  unknown = 0;
  renderCardList();
  loadCard(idx);
  toast("Session started");
}

async function submitSession() {
  if (!sessionId) return;
  const items = [];
  let i = 0;
  while (i < cards.length) {
    const c = cards[i];
    const res = c._r === "known" ? "known" : "unknown";
    items.push({ cardId: c.id, result: res, timeMs: 0 });
    i = i + 1;
  }
  const payload = { items: items, score: { known: known, unknown: unknown } };
  await Sessions.submit(sessionId, payload);
  toast("Session saved");
  sessionId = null;
}

// --------- create card with device image ----------
async function createCardWithImage(deckId, front, back, imageDataUrl) {
  if (typeof Cards.create === "function" && Cards.create.length >= 4) {
    return await Cards.create(deckId, front, back, imageDataUrl);
  }
  const r = await fetch("/api/" + deckId + "/cards", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      front: front,
      back: back,
      imageUrl: imageDataUrl || "",
    }),
  });
  if (!r.ok) throw new Error("create card failed");
  return await r.json();
}

// --------- event wiring ----------

// Create deck
byId("btnCreateDeck").onclick = async function () {
  const titleEl = byId("newDeckTitle");
  const title = (titleEl.value || "").trim();
  if (title.length === 0) {
    toast("Title required");
    return;
  }
  await Decks.create(title);
  titleEl.value = "";
  await loadDecks();
  toast("Deck created");
};

// Refresh public decks
btnLoadPublic.onclick = loadPublicDecks;

// Delegated clicks for your decks and public decks
function deckClickHandler(e) {
  const t = e.target;
  const id = t.getAttribute("data-id");
  if (!id) return;

  if (t.classList.contains("open")) {
    openDeck(id);
    return;
  }

  if (t.classList.contains("publish")) {
    Decks.publish(id)
      .then(loadDecks)
      .then(function () {
        toast("Deck publish state updated");
      });
    return;
  }
  if (t.classList.contains("update")) {
    const newTitle = prompt("Enter new deck title");
    if (newTitle && newTitle.trim().length > 0) {
      Decks.update(id, { title: newTitle.trim() })
        .then(loadDecks)
        .then(function () {
          toast("Deck updated");
        });
    }
    return;
  }
  if (t.classList.contains("delete")) {
    const ok = confirm("Confirm delete this deck");
    if (ok) {
      Decks.remove(id)
        .then(loadDecks)
        .then(function () {
          toast("Deck deleted");
        });
    }
    return;
  }
}

deckList.addEventListener("click", deckClickHandler);
publicDeckList.addEventListener("click", deckClickHandler);

// Back to decks list
btnBackDecks.onclick = function () {
  showReview(false);
  addCardBox.classList.add("d-none");
  currentDeck = null;
  cards = [];
  idx = 0;
  painter.clear();
};

// Toggle add-card form
btnAddCardToggle.onclick = function () {
  const isHidden = addCardBox.classList.contains("d-none");
  showAddCard(isHidden);
};

// Cancel add card
btnCancelCard.onclick = function () {
  showAddCard(false);
};

// Save card with optional device image
btnSaveCard.onclick = async function () {
  if (!currentDeck) return;
  const f = (cardFrontInput.value || "").trim().slice(0, 1);
  const b = (cardBackInput.value || "").trim();

  if (f.length === 0 || b.length === 0) {
    addCardMsg.textContent = "Letter and word required";
    return;
  }

  async function finish(saved) {
    cards = await Cards.list(currentDeck.id);
    renderCardList();
    let newIndex = 0;
    let i = 0;
    while (i < cards.length) {
      if (cards[i].id === saved.id) {
        newIndex = i;
        break;
      }
      i = i + 1;
    }
    idx = newIndex;
    loadCard(idx);
    showAddCard(false);
    toast("Card saved");
  }

  const file =
    cardImageFile && cardImageFile.files && cardImageFile.files[0]
      ? cardImageFile.files[0]
      : null;
  if (!file) {
    const saved = await createCardWithImage(currentDeck.id, f, b, "");
    await finish(saved);
    return;
  }

  if (file.size > 4.5 * 1024 * 1024) {
    addCardMsg.textContent = "Image is too large. Choose a smaller file";
    return;
  }

  const reader = new FileReader();
  reader.onload = async function () {
    const saved = await createCardWithImage(
      currentDeck.id,
      f,
      b,
      reader.result
    );
    await finish(saved);
  };
  reader.onerror = function () {
    addCardMsg.textContent = "Failed to read image file";
  };
  reader.readAsDataURL(file);
};

// Open a specific card from the list
cardList.addEventListener("click", function (e) {
  const t = e.target;
  const id = t.getAttribute("data-id");
  if (!id) return;
  if (t.classList.contains("open-card")) {
    let i = 0;
    while (i < cards.length) {
      if (cards[i].id === id) {
        idx = i;
        break;
      }
      i = i + 1;
    }
    loadCard(idx);
  }
});

// Quiz and annotation controls
byId("btnFlip").onclick = function () {
  setFlip(!flipped);
};
byId("btnUndo").onclick = function () {
  painter.undo();
};
byId("btnClear").onclick = function () {
  painter.clear();
};
byId("btnSaveAnn").onclick = async function () {
  const c = cards[idx];
  if (!c) return;
  await fetch("/api/cards/" + c.id + "/annotations", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ annotations: painter.exportJSON() }),
  });
  toast("Annotation saved");
};
btnAddImg.onclick = function () {
  if (!imgFile || !imgFile.files || imgFile.files.length === 0) {
    toast("Choose an image file first");
    return;
  }
  painter.addImageFromFile(imgFile.files[0]);
  toast("Image added");
};
byId("btnStart").onclick = startSession;
byId("btnKnown").onclick = async function () {
  const c = cards[idx];
  if (!c) return;
  c._r = "known";
  known = known + 1;
  if (idx < cards.length - 1) {
    idx = idx + 1;
    loadCard(idx);
  } else {
    await submitSession();
    toast("Done");
  }
};
byId("btnUnknown").onclick = async function () {
  const c = cards[idx];
  if (!c) return;
  c._r = "unknown";
  unknown = unknown + 1;
  if (idx < cards.length - 1) {
    idx = idx + 1;
    loadCard(idx);
  } else {
    await submitSession();
    toast("Done");
  }
};
window.addEventListener("keydown", function (e) {
  const k = (e.key || "").toLowerCase();
  if (k === "f") byId("btnFlip").click();
  if (k === "k") byId("btnKnown").click();
  if (k === "u") byId("btnUnknown").click();
});

// --------- boot ---------
await ensureLoggedIn();
await loadDecks();
