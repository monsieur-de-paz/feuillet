export type WebEntry = {
  slug: string;
  name: string;
  label: string;
  aliases: string[];
  tags?: string[];
};

const frenchLabels: Record<string, string> = {
  tractor: "Tracteur, agriculture",
  wheat: "Blé, agriculture, céréales",
  "arrow-down": "Flèche vers le bas",
  "arrow-left": "Flèche vers la gauche",
  "arrow-right": "Flèche vers la droite",
  "arrow-up": "Flèche vers le haut",
  "arrow-up-right": "Flèche diagonale lien externe",
  book: "Livre",
  "book-open": "Livre ouvert",
  "book-text": "Livre de cours",
  notebook: "Carnet de notes",
  "notebook-pen": "Carnet de notes avec crayon",
  library: "Bibliothèque",
  books: "Livres",
  folder: "Dossier",
  "folder-open": "Dossier ouvert",
  file: "Fichier",
  files: "Fichiers",
  "file-text": "Document texte, fichier PDF",
  "folder-archive": "Dossier d’archives",
  "notepad-text": "Bloc-notes",
  pencil: "Crayon",
  pen: "Stylo",
  eraser: "Gomme",
  paperclip: "Trombone, pièce jointe",
  pin: "Punaise",
  bookmark: "Marque-page, signet",
  bot: "Robot, robotique",
  "bot-message-square": "Assistant conversationnel",
  cpu: "Processeur, puce, microcontrôleur",
  "circuit-board": "Circuit imprimé, carte électronique",
  wifi: "Wi-Fi, réseau sans fil",
  network: "Réseau, connexion",
  waypoints: "Connexions, réseau",
  workflow: "Automatisation, algorigramme",
  plug: "Prise électrique",
  battery: "Pile, batterie",
  zap: "Éclair, électricité, énergie",
  lightbulb: "Ampoule, idée, lumière",
  printer: "Imprimante",
  "printer-check": "Imprimante et confirmation",
  laptop: "Ordinateur portable",
  monitor: "Écran, moniteur",
  smartphone: "Téléphone portable, mobile",
  keyboard: "Clavier",
  wrench: "Clé à molette, réparation, outil",
  hammer: "Marteau, bricolage",
  settings: "Réglages, paramètres, roue dentée",
  cog: "Engrenage, roue dentée",
  ruler: "Règle, mesure",
  gauge: "Jauge, mesure, compteur",
  calculator: "Calculatrice, mathématiques",
  microscope: "Microscope, sciences",
  "flask-conical": "Fiole, chimie, sciences",
  "test-tube": "Éprouvette, chimie",
  atom: "Atome, physique, sciences",
  school: "École, collège, établissement",
  "graduation-cap": "Études, diplôme, scolarité",
  presentation: "Présentation, diaporama, cours",
  backpack: "Sac à dos, cartable",
  "clipboard-list": "Liste, formulaire, fiche",
  "clipboard-check": "Liste validée, évaluation",
  "list-checks": "Liste de tâches, cases à cocher",
  table: "Tableau, grille",
  database: "Base de données",
  "chart-bar": "Graphique à barres, histogramme",
  "chart-line": "Graphique en courbe",
  "chart-pie": "Graphique circulaire, camembert",
  "chart-column": "Graphique à colonnes",
  scan: "Scanner, numérisation",
  search: "Recherche, loupe",
  filter: "Filtre, entonnoir",
  link: "Lien, hyperlien",
  "share-2": "Partager, partage",
  "external-link": "Lien externe",
  mail: "Courriel, lettre, enveloppe",
  lock: "Cadenas, verrou",
  key: "Clé",
  shield: "Bouclier, sécurité",
  "circle-alert": "Avertissement, attention, alerte",
  info: "Information",
  "circle-help": "Aide, question",
  download: "Télécharger, téléchargement",
  upload: "Téléverser, envoyer",
  save: "Enregistrer, sauvegarde",
  house: "Maison, accueil",
  map: "Carte, plan",
  "map-pin": "Lieu, adresse, repère",
  globe: "Globe, planète, monde",
  earth: "Terre, globe",
  mountain: "Montagne, sommet",
  "tree-pine": "Sapin, forêt",
  leaf: "Feuille, nature, écologie",
  sun: "Soleil",
  moon: "Lune",
  cloud: "Nuage, cloud",
  sunset: "Coucher de soleil",
  waves: "Vagues, eau, mer",
  snowflake: "Flocon, neige",
  flower: "Fleur",
  telescope: "Télescope, astronomie",
  satellite: "Satellite",
  rocket: "Fusée, espace",
  "paw-print": "Patte, empreinte animale",
  dog: "Chien",
  cat: "Chat",
  rabbit: "Lapin",
  bird: "Oiseau",
  fish: "Poisson",
  squirrel: "Écureuil",
  bug: "Insecte, punaise",
  camera: "Appareil photo, photographie",
  image: "Image, photo, illustration",
  images: "Galerie, photos",
  video: "Vidéo, caméra",
  clapperboard: "Clap, cinéma",
  film: "Film, cinéma",
  music: "Musique, note",
  headphones: "Casque audio, écoute",
  "volume-2": "Son, volume, haut-parleur",
  mic: "Microphone, micro",
  play: "Lecture, lire",
  "circle-play": "Bouton de lecture, vidéo",
  clock: "Horloge, heure",
  "alarm-clock": "Réveil, alarme",
  timer: "Minuteur, chronomètre",
  calendar: "Calendrier, agenda",
  user: "Personne, utilisateur, profil",
  users: "Groupe, personnes, équipe",
  hand: "Main",
  heart: "Cœur, amour, favori",
  star: "Étoile, favori",
  smile: "Sourire, visage",
  flag: "Drapeau",
  bike: "Vélo, bicyclette",
  car: "Voiture, automobile",
  plane: "Avion",
  "train-front": "Train, transport ferroviaire",
  ship: "Bateau, navire",
  "shopping-cart": "Panier, courses",
  trophy: "Trophée, compétition",
  medal: "Médaille",
  "circle-check": "Validation, coche",
  palette: "Palette, peinture, couleurs",
  paintbrush: "Pinceau, peinture",
  puzzle: "Puzzle, casse-tête",
};

const related: Record<string, string[]> = {
  recherche: ["search"],
  loupe: ["search"],
  fichier: ["file"],
  document: ["file", "notebook"],
  dossier: ["folder"],
  classe: ["school", "presentation"],
  scolaire: ["school", "graduation"],
  bibliotheque: ["library", "book"],
  carnet: ["notebook"],
  note: ["notebook", "sticky"],
  cours: ["book", "graduation", "school", "presentation"],
  exercice: ["clipboard", "pencil"],
  logiciel: ["app", "code", "terminal"],
  robotique: ["bot", "robot"],
  puce: ["cpu", "microchip"],
  impression: ["printer"],
  modele: ["template"],
  modele3d: ["box", "cuboid", "blocks"],
  ordinateur: ["computer", "laptop", "monitor"],
  casque: ["headphones", "headset"],
  reglages: ["settings", "sliders", "cog"],
  schema: ["workflow", "circuit", "diagram"],
  graphique: ["chart", "graph"],
  fleche: ["arrow", "chevron"],
  coeur: ["heart"],
  etoile: ["star"],
  maison: ["house", "home"],
  personne: ["user", "person"],
  telephone: ["phone", "smartphone"],
  ecran: ["screen", "monitor"],
  carte: ["map", "card"],
  enfant: ["child", "baby"],
  entreprise: ["building", "briefcase"],
  argent: ["euro", "dollar", "wallet"],
  outil: ["tool", "wrench", "hammer"],
  science: ["flask", "atom", "microscope"],
  nature: ["tree", "leaf", "flower", "bird"],
  animaux: ["cat", "dog", "paw", "rabbit", "bird", "fish"],
  couleur: ["palette", "paint"],
  partage: ["share"],
  escargot: ["snail"],
  abeille: ["bee", "bug"],
};

const preferred = [
  "file-text",
  "folder",
  "book-open",
  "notebook-pen",
  "clipboard-list",
  "calendar",
  "image",
  "camera",
  "video",
  "lightbulb",
  "search",
  "map-pin",
  "star",
  "heart",
  "circle-check",
  "circle-alert",
  "graduation-cap",
  "school",
  "bot",
  "circuit-board",
  "code-xml",
  "monitor",
  "network",
  "wrench",
  "flask-conical",
  "atom",
  "calculator",
  "chart-column",
  "database",
  "palette",
  "puzzle",
  "mountain",
  "leaf",
  "rocket",
  "link",
  "paperclip",
  "users",
];

export function foldSearch(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/œ/g, "oe")
    .replace(/æ/g, "ae")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

const stopWords = new Set([
  "a",
  "au",
  "aux",
  "avec",
  "de",
  "d",
  "du",
  "des",
  "le",
  "la",
  "les",
  "et",
  "un",
  "une",
  "vers",
  "the",
  "and",
  "with",
  "of",
  "to",
]);
const significant = (value: string) =>
  foldSearch(value)
    .split(" ")
    .filter((word) => word && !stopWords.has(word));
const singular = (word: string) =>
  word.length > 4 ? word.replace(/[sx]$/, "") : word;
export const iconFrenchLabel = (entry: WebEntry) =>
  frenchLabels[entry.slug] || entry.label;

function oneTypo(a: string, b: string): boolean {
  if (
    Math.min(a.length, b.length) < 4 ||
    Math.abs(a.length - b.length) > 1 ||
    a[0] !== b[0]
  )
    return false;
  if (a.length === b.length) {
    const differences = [...a].reduce<number[]>(
      (all, item, i) => (item === b[i] ? all : [...all, i]),
      [],
    );
    return (
      differences.length === 1 ||
      (differences.length === 2 &&
        differences[1] === differences[0] + 1 &&
        a[differences[0]] === b[differences[1]] &&
        a[differences[1]] === b[differences[0]])
    );
  }
  const [shorter, longer] = a.length < b.length ? [a, b] : [b, a];
  const i = [...shorter].findIndex((ch, index) => ch !== longer[index]);
  return i < 0 || shorter.slice(i) === longer.slice(i + 1);
}

export function rankIconCatalog(
  entries: WebEntry[],
  query: string,
  group: string[] = [],
): WebEntry[] {
  const phrase = foldSearch(query);
  const terms = significant(query);
  const candidates = entries.filter(
    (entry) => !group.length || group.some((term) => entry.slug.includes(term)),
  );
  if (!terms.length)
    return candidates
      .map((entry) => ({ entry, order: preferred.indexOf(entry.slug) }))
      .sort(
        (a, b) =>
          (a.order < 0 ? preferred.length : a.order) -
          (b.order < 0 ? preferred.length : b.order),
      )
      .map(({ entry }) => entry);

  return candidates
    .map((entry) => {
      const main = foldSearch(entry.slug);
      const fr = foldSearch(frenchLabels[entry.slug] || "");
      const nameWords = significant(main);
      const frenchWords = significant(fr);
      const metadata = significant(
        [...entry.aliases, ...(entry.tags || [])].join(" "),
      );
      let score = phrase === main ? 180 : phrase === fr ? 170 : 0;
      if (terms.length > 1 && (main.includes(phrase) || fr.includes(phrase)))
        score += 90;
      for (const term of terms) {
        const exact = (words: string[]) =>
          words.some((word) => singular(word) === singular(term));
        const starts = (words: string[]) =>
          term.length >= 2 && words.some((word) => word.startsWith(term));
        const equivalent = [
          ...(related[term] || []),
          ...(related[singular(term)] || []),
        ];
        if (exact(frenchWords)) score += 35;
        else if (exact(nameWords)) score += 32;
        else if (exact(metadata)) score += 24;
        else if (equivalent.some((word) => nameWords.includes(word)))
          score += 17;
        else if (starts(frenchWords) || starts(nameWords)) score += 12;
        else if (starts(metadata)) score += 7;
        else if (
          [...frenchWords, ...nameWords].some((word) => oneTypo(term, word))
        )
          score += 4;
        else return { entry, score: 0 };
      }
      const ordering = preferred.indexOf(entry.slug);
      score +=
        ordering < 0 ? 0 : (preferred.length - ordering) / preferred.length;
      return { entry, score };
    })
    .filter(({ score }) => score > 0)
    .sort(
      (a, b) => b.score - a.score || a.entry.slug.length - b.entry.slug.length,
    )
    .map(({ entry }) => entry);
}

export type RecentIcons = { web: string[]; emoji: string[] };
const RECENT_LIMIT = 12;
export function readRecentIcons(raw: string | null): RecentIcons {
  try {
    const parsed = JSON.parse(raw || "{}");
    const validate = (list: unknown) =>
      Array.isArray(list)
        ? [
            ...new Set(
              list.filter(
                (item): item is string =>
                  typeof item === "string" &&
                  item.length > 0 &&
                  item.length <= 100,
              ),
            ),
          ].slice(0, RECENT_LIMIT)
        : [];
    return { web: validate(parsed?.web), emoji: validate(parsed?.emoji) };
  } catch {
    return { web: [], emoji: [] };
  }
}

export function rememberIcon(
  recent: RecentIcons,
  type: keyof RecentIcons,
  value: string,
): RecentIcons {
  const same = (candidate: string) =>
    type === "web"
      ? candidate.split(":")[1] === value.split(":")[1]
      : candidate === value;
  return {
    ...recent,
    [type]: [
      value,
      ...recent[type].filter((candidate) => !same(candidate)),
    ].slice(0, RECENT_LIMIT),
  };
}
