// node player-src/build.mjs  ->  writes public/player.html
import fs from "node:fs";
const at = (f) => new URL(f, import.meta.url);
let html = fs.readFileSync(at("template.html"), "utf8");
html = html.replace(/\/\*\{\{(.+?)\}\}\*\//g, (_, f) => {
  const s = fs.readFileSync(at(f), "utf8");
  if (/<\/script/i.test(s)) throw new Error(f + " contains a closing script tag");
  return s;
});
fs.mkdirSync(at("../public/"), { recursive: true });
fs.writeFileSync(at("../public/player.html"), html);
console.log("player.html", (html.length / 1024).toFixed(0) + " KB");
