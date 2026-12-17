import assert from "node:assert/strict";
import { bentoFromWidgets } from "../../frontend/src/bento-layout";
import {
  screenPresets,
  contentFromPreset,
} from "../../frontend/src/screen-presets";
import {
  backdropGradient,
  backdropMotion,
  cardMaterial,
  motionColors,
  screenMotionNames,
  screenPalettes,
  tileStyle,
  type ScreenAppearance,
} from "../../frontend/src/screen-appearance";
import {
  cleanClockTextDocument,
  clockDocumentFromText,
  clockDocumentHasText,
  readableClockText,
} from "../../frontend/src/clock-text-document";
import { contrast, mixColor } from "../../frontend/src/theme-colors";

assert.ok(screenPresets.length >= 10);
const glass = screenPresets.filter(
  (preset) => preset.appearance?.material === "glass",
);
assert.equal(glass.length, 2);
assert.notEqual(
  glass[0].appearance?.backdrop?.kind,
  glass[1].appearance?.backdrop?.kind,
);

for (const preset of screenPresets) {
  const started = contentFromPreset(preset);
  const reopened = contentFromPreset(preset);
  if (preset.cards.length)
    assert.notDeepEqual(
      started.widgets.map((w) => w.id),
      reopened.widgets.map((w) => w.id),
      "Unique IDs per new screen",
    );
  const packed = bentoFromWidgets(started.widgets, 2);
  assert.deepEqual(
    packed.map(({ id, ...area }) => area),
    preset.cards.map((card) => card.grid),
    preset.name,
  );
}
for (const kind of ["linear", "radial", "conic"] as const) {
  const appearance: ScreenAppearance = {
    backdrop: { kind, angle: -20, x: 500, colors: ["#112233", "bad! invalid"] },
  };
  const css = backdropGradient("nuit", appearance);
  assert.ok(css.startsWith(kind + "-gradient"));
  assert.ok(!css.includes("bad!"));
  assert.ok(!css.includes("500%"));
}
assert.equal(Object.keys(screenPalettes).length, 15);
assert.deepEqual(Object.keys(screenPalettes).slice(0, 5), [
  "nuit",
  "papier",
  "lagon",
  "prune",
  "sable",
]);
assert.equal(Object.keys(screenMotionNames).length, 5);
assert.equal(backdropMotion("reflets"), "reflets");
assert.deepEqual(
  motionColors("nuit", {
    backdrop: { kind: "animated", colors: ["#112233", "#abcdcc"] },
  }).slice(0, 2),
  ["#112233", "#abcdcc"],
);
assert.equal(
  cardMaterial({ material: "glass" }, { material: "solid" }),
  "solid",
);
const opaque = tileStyle(
  "nuit",
  {
    material: "glass",
    opaque: { opacity: 42, blur: 17 },
  },
  { material: "solid", opaque: { opacity: 29 } },
) as Record<string, unknown>;
assert.ok(String(opaque["--tile-face"]).includes(" 29%"));
assert.equal(opaque["--tile-face-filter"], "blur(17px)");
assert.equal(
  (tileStyle("nuit") as Record<string, unknown>)["--tile-face-filter"],
  "none",
);
const opaqueOnPhoto = tileStyle("nuit", {
  opaque: { opacity: 25 },
  backdrop: { kind: "image", imageId: "test", shade: 0 },
}) as Record<string, unknown>;
const [, opaqueColor, opaqueAlpha] = /(#[a-f\d]{6}) (\d+)%/i.exec(
  String(opaqueOnPhoto["--tile-face"]),
)!;
assert.ok(
  contrast(
    String(opaqueOnPhoto["--tile-ink"]),
    mixColor(opaqueColor, "#FFFFFF", Number(opaqueAlpha) / 100),
  ) >= 4.5,
);
for (const opacity of [0, 30, 63, 100]) {
  const appearance: ScreenAppearance = {
    material: "glass",
    glass: { opacity, dispersion: 124 },
    backdrop: { kind: "linear", colors: ["#000000", "#ffffff"] },
  };
  for (const background of [
    "#112233",
    "#f0b5aa",
    "#767676",
    "#012ba8",
    "#dddd00",
  ]) {
    const vars = tileStyle("nuit", appearance, {
      background,
      glass: { bend: 260 },
    }) as Record<string, unknown>;
    const ink = String(vars["--tile-ink"]);
    assert.ok(String(vars["--tile-glass"]).includes(` ${opacity}%`));
    const [, tint, applied] = /(#[a-f\d]{6}) (\d+)%/i.exec(
      String(vars["--tile-glass-preview"]),
    )!;
    const worst = mixColor(tint, ink, Number(applied) / 100);
    assert.ok(contrast(ink, worst) >= 4.5, background);
    assert.ok(contrast(String(vars["--tile-muted"]), worst) >= 4.5, background);
    assert.equal(vars["--tile-glass-bend"], 2.6);
    assert.equal(vars["--tile-glass-dispersion"], 1.24);
  }
}
const old = clockDocumentFromText("Bonjour\n\nDeuxième ligne");
assert.equal(old.content?.length, 3);
assert.equal(clockDocumentHasText(old), true);
assert.equal(clockDocumentHasText(clockDocumentFromText("")), false);
const rich = cleanClockTextDocument({
  type: "doc",
  content: [
    {
      type: "paragraph",
      attrs: { textAlign: "center" },
      content: [
        {
          type: "text",
          text: "Mot",
          marks: [
            { type: "underline" },
            { type: "textStyle", attrs: { color: "#2d85ff" } },
            { type: "highlight", attrs: { color: "url(https://example.com)" } },
          ],
        },
        { type: "image", attrs: { src: "https://example.com" } },
      ],
    },
  ],
})!;
assert.equal(rich.content![0].attrs?.textAlign, "center");
assert.equal(rich.content![0].content!.length, 1);
assert.deepEqual(rich.content![0].content![0].marks, [
  { type: "underline" },
  { type: "textStyle", attrs: { color: "#2d85ff" } },
]);
assert.ok(contrast(readableClockText("#063339", "#1a2327"), "#1a2327") >= 4.5);
console.log(
  "Projection templates, glass contrast, valid gradient bounds and rich clock text passed.",
);
