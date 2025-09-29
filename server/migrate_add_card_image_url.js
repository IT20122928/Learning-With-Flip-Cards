// server/migrate_add_card_image_url.js
// Adds image_url column to cards table if it does not already exist

const { all, run } = require("./db");

(async function () {
  try {
    // Check existing columns on cards
    const cols = await all("PRAGMA table_info(cards)", {});
    let hasImage = false;
    let i = 0;
    while (i < cols.length) {
      const c = cols[i];
      if (String(c.name).toLowerCase() === "image_url") {
        hasImage = true;
        break;
      }
      i = i + 1;
    }

    if (!hasImage) {
      await run("ALTER TABLE cards ADD COLUMN image_url TEXT", {});
      console.log("added image_url column to cards");
    } else {
      console.log("image_url already exists on cards");
    }

    console.log("migration complete");
    process.exit(0);
  } catch (err) {
    console.error("migration failed:", err.message);
    process.exit(1);
  }
})();
