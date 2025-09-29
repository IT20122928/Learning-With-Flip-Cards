// server/util.js
// Cookie helpers and simple auth guard

const crypto = require("crypto");
const { get } = require("./db");

function parseCookies(req) {
  const header = req.headers.cookie || "";
  const parts = header.split(";");
  const out = {};
  let i = 0;
  while (i < parts.length) {
    const pair = parts[i].trim();
    const eq = pair.indexOf("=");
    if (eq > -1) {
      const k = pair.slice(0, eq);
      const v = pair.slice(eq + 1);
      out[k] = decodeURIComponent(v);
    }
    i = i + 1;
  }
  return out;
}

function setCookie(res, name, value, opts) {
  const options = opts || {};
  let c =
    name + "=" + encodeURIComponent(value) + "; Path=/; HttpOnly; SameSite=Lax";
  if (options.maxAge && options.maxAge > 0) {
    const secs = Math.floor(options.maxAge / 1000);
    c = c + "; Max-Age=" + String(secs);
  }
  res.setHeader("Set-Cookie", c);
}

function clearCookie(res, name) {
  const c = name + "=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax";
  res.setHeader("Set-Cookie", c);
}

async function requireAuth(req, res, next) {
  try {
    const cookies = parseCookies(req);
    const sid = cookies.sid || "";
    if (sid.length === 0) {
      return res
        .status(401)
        .json({ error: { code: 401, message: "unauthorized" } });
    }
    const row = await get(
      "SELECT s.token AS token, s.user_id AS user_id, u.email AS email, s.expires_at AS expires_at FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token = $t",
      { $t: sid }
    );
    if (!row) {
      return res
        .status(401)
        .json({ error: { code: 401, message: "invalid session" } });
    }
    if (new Date(row.expires_at) < new Date()) {
      return res
        .status(401)
        .json({ error: { code: 401, message: "session expired" } });
    }
    req.user = { id: row.user_id, email: row.email, token: row.token };
    next();
  } catch (err) {
    next(err);
  }
}

function newSessionToken() {
  return crypto.randomBytes(24).toString("hex");
}

module.exports = {
  parseCookies,
  setCookie,
  clearCookie,
  requireAuth,
  newSessionToken,
};
