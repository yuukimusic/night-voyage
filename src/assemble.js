// src/game.html に src/data/data.json を埋め込んで、リポジトリ直下の index.html を作る
const fs = require("fs"), path = require("path");
const d = fs.readFileSync(path.join(__dirname, "data", "data.json"), "utf8");
const html = fs.readFileSync(path.join(__dirname, "game.html"), "utf8").replace("/*DATA*/null", () => d);
fs.writeFileSync(path.join(__dirname, "..", "index.html"), html);
console.log("index.html", fs.statSync(path.join(__dirname, "..", "index.html")).size, "bytes");
