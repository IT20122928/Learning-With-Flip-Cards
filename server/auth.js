// server/auth.js
// Registration + Login with name and mobile, strong password policy, bcrypt hashing.

const express = require("express");
const bcrypt = require("bcrypt");
const { run, get, nowIso, newId } = require("./db");
const {
  parseCookies,
  setCookie,
  clearCookie,
  newSessionToken,
} = require("./util");

const r = express.Router();

// simple password policy on server as well
function isStrongPassword(s) {
  if (typeof s !== "string") return false;
  if (s.length < 8) return false;
  const hasUpper = /[A-Z]/.test(s);
  const hasLower = /[a-z]/.test(s);
  const hasDigit = /[0-9]/.test(s);
  const hasSymbol = /[^A-Za-z0-9]/.test(s);
  if (!hasUpper) return false;
  if (!hasLower) return false;
  if (!hasDigit) return false;
  if (!hasSymbol) return false;
  return true;
}

function validMobile(m) {
  if (typeof m !== "string") return false;
  const digits = m.replace(/[^0-9]/g, "");
  if (digits.length < 8) return false;
  if (digits.length > 15) return false;
  return true;
}

r.post("/register", async function (req, res, next) {
  try {
    const body = req.body || {};
    const name = typeof body.name === "string" ? body.name.trim() : "";
    const mobile = typeof body.mobile === "string" ? body.mobile.trim() : "";
    const email = typeof body.email === "string" ? body.email.trim() : "";
    const password = typeof body.password === "string" ? body.password : "";

    if (name.length === 0) {
      return res
        .status(400)
        .json({ error: { code: 400, message: "name required" } });
    }
    if (!validMobile(mobile)) {
      return res
        .status(400)
        .json({ error: { code: 400, message: "invalid mobile" } });
    }
    if (email.length === 0) {
      return res
        .status(400)
        .json({ error: { code: 400, message: "email required" } });
    }
    if (!isStrongPassword(password)) {
      return res
        .status(400)
        .json({ error: { code: 400, message: "weak password" } });
    }

    const exists = await get("SELECT 1 FROM users WHERE email = $e", {
      $e: email,
    });
    if (exists) {
      return res
        .status(400)
        .json({ error: { code: 400, message: "email already used" } });
    }

    const passHash = await bcrypt.hash(password, 10);
    const uid = newId("user");
    await run(
      "INSERT INTO users (id,email,pass_hash,created_at) VALUES ($i,$e,$h,$t)",
      { $i: uid, $e: email, $h: passHash, $t: nowIso() }
    );

    await run(
      "CREATE TABLE IF NOT EXISTS profiles (user_id TEXT PRIMARY KEY, name TEXT, mobile TEXT, FOREIGN KEY(user_id) REFERENCES users(id))",
      {}
    );
    await run(
      "INSERT OR REPLACE INTO profiles (user_id,name,mobile) VALUES ($u,$n,$m)",
      { $u: uid, $n: name, $m: mobile }
    );

    const token = newSessionToken();
    const expiry = new Date(Date.now() + 7 * 86400000).toISOString();
    await run(
      "INSERT INTO sessions (token,user_id,expires_at) VALUES ($t,$u,$x)",
      { $t: token, $u: uid, $x: expiry }
    );
    setCookie(res, "sid", token, { maxAge: 7 * 86400000 }); // httpOnly+SameSite set in util
    return res.json({ id: uid, email: email, name: name, mobile: mobile });
  } catch (err) {
    next(err);
  }
});

r.post("/login", async function (req, res, next) {
  try {
    const body = req.body || {};
    const email = typeof body.email === "string" ? body.email.trim() : "";
    const password = typeof body.password === "string" ? body.password : "";

    const user = await get("SELECT * FROM users WHERE email = $e", {
      $e: email,
    });
    if (!user) {
      return res
        .status(400)
        .json({ error: { code: 400, message: "invalid credentials" } });
    }
    const ok = await bcrypt.compare(password, user.pass_hash);
    if (!ok) {
      return res
        .status(400)
        .json({ error: { code: 400, message: "invalid credentials" } });
    }

    const token = newSessionToken();
    const expiry = new Date(Date.now() + 7 * 86400000).toISOString();
    await run(
      "INSERT INTO sessions (token,user_id,expires_at) VALUES ($t,$u,$x)",
      { $t: token, $u: user.id, $x: expiry }
    );
    setCookie(res, "sid", token, { maxAge: 7 * 86400000 });
    const profile = await get(
      "SELECT name, mobile FROM profiles WHERE user_id = $u",
      { $u: user.id }
    );
    const name = profile && profile.name ? profile.name : "";
    const mobile = profile && profile.mobile ? profile.mobile : "";
    return res.json({
      id: user.id,
      email: user.email,
      name: name,
      mobile: mobile,
    });
  } catch (err) {
    next(err);
  }
});

r.post("/logout", async function (req, res, next) {
  try {
    const cookies = parseCookies(req);
    const sid = cookies.sid || "";
    if (sid.length > 0) {
      await run("DELETE FROM sessions WHERE token = $t", { $t: sid });
    }
    clearCookie(res, "sid");
    return res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

r.get("/users/me", async function (req, res, next) {
  try {
    const cookies = parseCookies(req);
    const sid = cookies.sid || "";
    if (sid.length === 0) {
      return res.json({ user: null });
    }
    const row = await get(
      "SELECT u.id AS uid, u.email AS email, p.name AS name, p.mobile AS mobile FROM sessions s JOIN users u ON u.id = s.user_id LEFT JOIN profiles p ON p.user_id = u.id WHERE s.token = $t",
      { $t: sid }
    );
    if (!row) {
      return res.json({ user: null });
    }
    return res.json({
      user: {
        id: row.uid,
        email: row.email,
        name: row.name || "",
        mobile: row.mobile || "",
      },
    });
  } catch (err) {
    next(err);
  }
});

module.exports = r;
