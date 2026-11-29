import assert from "node:assert/strict";
import entries from "../../frontend/src/web-icon-data.json";
import { emojiSvg } from "../../frontend/src/emoji-svg";
import {
  rankIconCatalog,
  readRecentIcons,
  rememberIcon,
} from "../../frontend/src/icon-search";

const slugs = (q: string) =>
  rankIconCatalog(entries, q)
    .slice(0, 4)
    .map((entry) => entry.slug);
assert.equal(slugs("robot")[0], "bot");
assert(slugs("roue dentée").includes("cog"));
assert.equal(slugs("flèche vers le bas")[0], "arrow-down");
assert.equal(slugs("fichier PDF")[0], "file-text");
assert(slugs("voitture").includes("car"));
assert(slugs("agriculture").length > 0);
assert.equal(slugs("mzxkquia").length, 0);
let recent = readRecentIcons(null);
recent = rememberIcon(recent, "web", "lucide:bot");
recent = rememberIcon(recent, "web", "lucide:bot:#AA8800");
recent = rememberIcon(recent, "emoji", "🤖");
assert.deepEqual(recent, { web: ["lucide:bot:#AA8800"], emoji: ["🤖"] });
assert.deepEqual(readRecentIcons(JSON.stringify(recent)), recent);
assert.deepEqual(readRecentIcons("{malformed"), { web: [], emoji: [] });
assert.match(
  emojiSvg("🧑🏽‍🚀"),
  /^emoji\/1f9d\.svg\?v=17\.0\.3#e1f9d1-1f3fd-200d-1f680$/,
);
assert.match(emojiSvg("❤️"), /#e2764(?:-fe0f)?$/);
assert.equal(emojiSvg("not an emoji"), "");
console.log(
  "Icon relevance, French spelling, recent choices and local emoji SVG passed",
);
