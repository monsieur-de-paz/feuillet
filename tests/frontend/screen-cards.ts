import assert from "node:assert/strict";
import {
  makeWidget,
  widgetKinds,
  type ScreenWidget,
} from "../../frontend/src/ScreenWidgets";
import {
  changeScreenCardKind,
  decodeScreenCard,
  decodeScreenCards,
  duplicateScreenCard,
  encodeScreenCard,
  encodeScreenCards,
} from "../../frontend/src/screen-card-clipboard";

const scope = "http://localhost/feuillet/admin";
const otherScope = "http://localhost/feuillet/visitor";
for (const kind of widgetKinds) {
  const card = makeWidget(kind);
  const copied = encodeScreenCard(card, scope);
  assert.deepEqual(decodeScreenCard(copied, scope), card, kind);
  assert.equal(
    decodeScreenCard(copied, otherScope),
    null,
    "Separate visitor and admin clipboards",
  );
}

const original = {
  ...makeWidget("list"),
  kind: "list",
  title: "Suivi de la séance",
  format: "check",
  items: [
    { id: crypto.randomUUID(), text: "Déposer le fichier", checked: true },
  ],
  grid: { x: 2, y: 1, w: 6, h: 3 },
  appearance: {
    background: "#174941",
    font: "quicksand",
    textSize: "large",
    material: "solid",
    opaque: { opacity: 0, blur: 18 },
  },
} satisfies ScreenWidget;
const copy = duplicateScreenCard(original);
assert.ok(copy.kind === "list");
assert.notEqual(copy.id, original.id);
assert.notEqual(copy.items[0].id, original.items[0].id);
assert.equal(copy.items[0].checked, true);
copy.items[0].checked = false;
assert.equal(original.items[0].checked, true);
assert.deepEqual(copy.grid, original.grid);
assert.deepEqual(copy.appearance, original.appearance);
assert.notEqual(copy.appearance, original.appearance);

const text = changeScreenCardKind(original, "text");
assert.ok(text.kind === "text");
assert.equal(text.title, original.title);
assert.equal(text.text, original.items[0].text);
assert.equal(text.id, original.id);
assert.deepEqual(text.grid, original.grid);
assert.deepEqual(text.appearance, original.appearance);

const table = changeScreenCardKind(
  { ...text, text: "Activité\tHoraire\nTravail" },
  "table",
);
assert.ok(table.kind === "table");
assert.deepEqual(table.rows, [
  ["Activité", "Horaire"],
  ["Travail", ""],
]);
const agenda = changeScreenCardKind(text, "agenda");
assert.ok(agenda.kind === "agenda");
assert.equal(agenda.events[0].label, original.items[0].text);

assert.equal(decodeScreenCard("Du texte ordinaire", scope), null);
assert.equal(
  decodeScreenCard(
    encodeScreenCard(
      { ...original, items: [...original.items, ...original.items] },
      scope,
    ),
    scope,
  ),
  null,
);
console.log(
  "Bento cards: all clipboard types, instance scope, independent checklist copies and conversion passed.",
);

const second = {
  ...text,
  id: crypto.randomUUID(),
  grid: { x: 8, y: 4, w: 4, h: 3 },
};
const batch = encodeScreenCards([original, second], scope);
assert.deepEqual(decodeScreenCards(batch, scope), [original, second]);
assert.equal(decodeScreenCards(batch, otherScope), null);
assert.deepEqual(decodeScreenCards(encodeScreenCard(original, scope), scope), [
  original,
]);
assert.equal(
  decodeScreenCards(encodeScreenCards([original, original], scope), scope),
  null,
);
assert.equal(
  decodeScreenCards(
    encodeScreenCards([original, { ...second, grid: original.grid }], scope),
    scope,
  ),
  null,
);
console.log(
  "Bento groups: relative geometry, legacy clipboard and atomic rejection passed.",
);

const coated = {
  ...second,
  appearance: {
    material: "glass" as const,
    glass: { opacity: 32, dispersion: 166 },
  },
};
assert.deepEqual(
  decodeScreenCards(encodeScreenCards([original, coated], scope), scope),
  [original, coated],
);
assert.equal(
  decodeScreenCard(
    encodeScreenCard(
      {
        ...coated,
        appearance: { ...coated.appearance, glass: { opacity: 101 } },
      },
      scope,
    ),
    scope,
  ),
  null,
);
