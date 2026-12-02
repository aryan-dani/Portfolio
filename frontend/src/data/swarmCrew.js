/**
 * Shared 4-cursor engineering crew identities, theme-aware high-contrast accents,
 * context-aware target quips, and non-repeating shuffle-bag dialogue decks.
 *
 * Crew lineup:
 *   0: Aryan  (Architect - adrak chai > coffee, Android > iOS, anime, agents/RAG/ML/DL)
 *   1: Kuro   (The funny experimental boundary-pusher docked in the corner pixel dog)
 *   2: Ishani (Mother of Kuro & Mayhem - fed up, mature, keeps everyone hydrated & clean)
 *   3: Mayhem (Tireless worker robot doing all the build/ML/RAG labor, dry exhausted humor)
 *
 * Zero en/em dashes anywhere (uses plain hyphens or middots for typography safety).
 */

export const TOGGLE_CREW_SWARM_EVENT = "portfolio:toggle-crew-swarm";
export const CREW_SWARM_STATE_EVENT = "portfolio:crew-swarm-state";

export const SWARM_CREW = [
  {
    id: "aryan",
    label: "Aryan",
    role: "Architect",
    accentLight: "#c2410c",
    accentDark: "#fb923c",
    accentCrt: "#ffb000",
    accent: "#c2410c",
    ink: "#fff8f0",
    spawnOrigin: "cursor",
    idleLines: [
      "chai > coffee every single day",
      "team android, ios can keep its walled garden",
      "ai agents + rag pipelines > manual glue",
      "tuning YOLOv11 & deep learning weights",
      "Haikyu!! ost on, bugs stand no chance",
      "double-click anywhere to call or dock us",
      "clean architecture & fast local LLMs",
      "adrak chai topped up, shipping features",
    ],
  },
  {
    id: "kuro",
    label: "Kuro",
    role: "Experiment",
    accentLight: "#92400e",
    accentDark: "#e2c08d",
    accentCrt: "#fde047",
    accent: "#92400e",
    ink: "#fffdf8",
    spawnOrigin: "dog",
    idleLines: [
      "what if we nudge this border 2px?",
      "i only broke one shadow box today!!",
      "experiment: does 45deg hover survive 120fps?",
      "docked in the corner pixel dog till dblclick",
      "poked the RAG pipeline just for science",
      "don't tell mom ishani i touched main CSS",
      "sideloading APKs on android >> ios restrictions",
      "experimental patch applied (please don't log)",
    ],
  },
  {
    id: "ishani",
    label: "Ishani",
    role: "Lead / Mom",
    accentLight: "#15803d",
    accentDark: "#4ade80",
    accentCrt: "#6ee7b7",
    accent: "#15803d",
    ink: "#f7fff9",
    spawnOrigin: "cursor",
    idleLines: [
      "chai break? put the semicolons down",
      "kuro leave that component border alone",
      "mayhem stop overclocking and drink water",
      "raising a robot and an experiment is exhausting",
      "clean grid, readable type, hydrated devs",
      "border-4 aligned. kuro keep paws off.",
      "only mature script in this entire codebase",
      "yes we ship fast, no we don't skip QA",
    ],
  },
  {
    id: "mayhem",
    label: "Mayhem",
    role: "Worker Bot",
    accentLight: "#be185d",
    accentDark: "#f472b6",
    accentCrt: "#5eead4",
    accent: "#be185d",
    ink: "#fff5fa",
    spawnOrigin: "cursor",
    idleLines: [
      "indexed 14 rag chunks, built 6 cards",
      "carrying the entire DOM sprint again",
      "headache level: needs adrak masala chai",
      "03:14am compile clean. spine questionable.",
      "99.8% uptime, 0.2% fixing kuro's experiments",
      "orchestrating tailwind + react + pytorch",
      "running YOLOv11 & vector embeddings...",
      "all tasks complete. awaiting next double-click.",
    ],
  },
];

// Non-repeating Fisher-Yates shuffle bags keyed by pool identity or string key
const _deckMap = new Map();

export function pickFromDeck(key, list, filterFn = null) {
  if (!Array.isArray(list) || list.length === 0) return null;
  let state = _deckMap.get(key);
  if (!state || state.listRef !== list) {
    state = { listRef: list, queue: [], lastIdx: -1 };
    _deckMap.set(key, state);
  }

  const refill = () => {
    const indices = list.map((_, i) => i);
    for (let i = indices.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [indices[i], indices[j]] = [indices[j], indices[i]];
    }
    if (indices.length > 1 && indices[0] === state.lastIdx) {
      const last = indices.length - 1;
      [indices[0], indices[last]] = [indices[last], indices[0]];
    }
    state.queue = indices;
  };

  if (state.queue.length === 0) refill();

  if (typeof filterFn === "function") {
    for (let pass = 0; pass < 2; pass += 1) {
      const hitPos = state.queue.findIndex((idx) => filterFn(list[idx], idx));
      if (hitPos !== -1) {
        const [chosen] = state.queue.splice(hitPos, 1);
        state.lastIdx = chosen;
        return list[chosen];
      }
      refill();
    }
  }

  const chosen = state.queue.shift();
  state.lastIdx = chosen;
  return list[chosen];
}

/**
 * Legacy-compatible random picker backed by a non-repeating shuffle deck so
 * no dialogue, quip, or banter pair repeats prematurely anywhere in the app.
 */
export function pickRandom(list) {
  return pickFromDeck(list, list);
}

/**
 * Resolve high-contrast accent hex for an agent under Light / Dark / CRT themes.
 */
export function resolveCrewAccent(agent, themeState = {}) {
  if (!agent) return "#c2410c";
  if (themeState?.crt) return agent.accentCrt || agent.accentDark || agent.accent;
  if (themeState?.dark) return agent.accentDark || agent.accent;
  return agent.accentLight || agent.accent;
}

// Rich personality banters ([first speaker, reply]): drawn via non-repeating shuffle deck
export const AMBIENT_BANTER_PAIRS = [
  // Signature Ishani <-> Mayhem chai exchange
  [
    { who: 2, text: "chai break?" },
    { who: 3, text: "adrak zyada, I have a headache" },
  ],
  // Kuro breaking things & Aryan reacting
  [
    { who: 1, text: "i nudged that card margin 3px to test!" },
    { who: 0, text: "kuro we literally just built that!!" },
  ],
  [
    { who: 1, text: "oops deleted half a div for science" },
    { who: 0, text: "put it back!! that passed review 10s ago" },
  ],
  [
    { who: 1, text: "turned off border snap on card #2!" },
    { who: 0, text: "stop breaking CSS physics on main!!" },
  ],
  // Mom Ishani dealing with chaotic Kuro & overworked Mayhem
  [
    { who: 2, text: "kuro stop poking the 45deg hover box!" },
    { who: 1, text: "but mom it sparkles when tilted!!" },
  ],
  [
    { who: 2, text: "who pushed an untested flag to prod?" },
    { who: 1, text: "not me (it was definitely me)" },
  ],
  [
    { who: 2, text: "mayhem please take five minutes off" },
    { who: 3, text: "negative. finishing vector index first." },
  ],
  [
    { who: 2, text: "raising one robot and a chaotic hound..." },
    { who: 3, text: "correction: i do 94% of the chores." },
  ],
  // Android > iOS & hating iOS
  [
    { who: 0, text: "iOS safari broke another viewport again" },
    { who: 3, text: "expected ios behavior. android passed." },
  ],
  [
    { who: 0, text: "android > ios forever, zero debate" },
    { who: 1, text: "no sideloading on ios? instant reject" },
  ],
  // AI Agents, RAG Pipelines, ML, DL, Anime, Chai
  [
    { who: 0, text: "multi-agent RAG retriever pipeline live" },
    { who: 3, text: "embeddings grounded. hallucination 0%." },
  ],
  [
    { who: 0, text: "Haikyu!! training arc energy today" },
    { who: 2, text: "just drink your adrak chai too, aryan" },
  ],
  [
    { who: 3, text: "built 6 cards while kuro chased 1 dog" },
    { who: 1, text: "moral support is valid compute!!" },
  ],
  [
    { who: 1, text: "can i spawn a rogue sub-agent mid-scroll?" },
    { who: 2, text: "kuro don't you dare loop in production" },
  ],
  [
    { who: 0, text: "chai > coffee while training DL models" },
    { who: 2, text: "only sensible rule in this workspace" },
  ],
  [
    { who: 3, text: "chunking docs + wiring local LLM agent..." },
    { who: 0, text: "inference latency looking clean, nice" },
  ],
  [
    { who: 1, text: "can YOLOv11 detect mom's patience level?" },
    { who: 2, text: "threat detected: kuro. confidence 99%." },
  ],
  [
    { who: 0, text: "double-click calls all four of us out" },
    { who: 1, text: "and sends me straight back in the dog!" },
  ],
  [
    { who: 3, text: "card shadows & stroke animations locked" },
    { who: 2, text: "thank you mayhem, the one reliable one" },
  ],
  [
    { who: 0, text: "anime rewatch right after this deploy" },
    { who: 1, text: "subbed only, dubs trigger my firewall" },
  ],
];

export const SWARM_PAGE_LINES = {
  home: [
    "double-click anywhere to spawn or dock crew",
    "adrak chai hot, RAG agents ready",
    "team android · anime · deep learning labs",
  ],
  projects: [
    "csi mit-wpu + ml + rag builds live here",
    "real systems shipped across vision & web",
    "double-click background anytime for backup",
  ],
  skills: [
    "agents, rag, pytorch, docker & android",
    "humble numbers, production-tested stacks",
    "zero iOS bloat allowed in this toolchain",
  ],
  experience: [
    "provaantech, artem & google ambassador days",
    "450+ students mentored at mit-wpu labs",
    "deployed computer vision & RAG pipelines",
  ],
  certifications: [
    "deeplearning.ai, gcp & agentic certs",
    "double-click anytime to summon or dock us",
    "verified engineering credentials unlocked",
  ],
  about: [
    "chai > coffee · haikyu!! · android > ios",
    "coding agents, ML & DL late into the night",
    "trying to match creator-grade UX polish",
  ],
  research: [
    "real-time multi-modal threat detection IEEE paper",
    "yolov11 + efficientnetv2 fusion architecture",
    "fresh cover preview rendered from final PDF",
  ],
  services: [
    "ai agents, RAG backends & flagship frontends",
    "fast iterations, clean neo-brutalist craft",
    "pick a track and let's ship it together",
  ],
  achievements: [
    "unlocks, milestones & hackathon highlights",
    "collecting XP across repos and sprints",
  ],
  playground: [
    "sandbox mode - kuro is way too excited",
    "experiment freely, mom ishani is watching",
  ],
};

export const CLICK_LINES = [
  "chai break?",
  "oi kuro stop poking the user!",
  "android > ios!",
  "carrying the DOM sprint!",
  "agents online!",
  "adrak zyada!",
  "whoosh!",
  "Haikyu!! mode!",
];

export const DODGE_LINES = [
  "hey! mom ishani is watching!",
  "mid-compile! chase kuro instead!",
  "i'm the worker bot, don't distract me!",
  "whoa! watch the hairline borders!",
  "android reflexes > ios lag!",
  "wait i'm placing the stroke path!",
];

export const HERO_CREW_ROLES = [
  { crew: "aryan", role: "AI & Full-Stack Builder · Team Android" },
  { crew: "aryan", role: "Agents · RAG Pipelines · Deep Learning" },
  { crew: "aryan", role: "Adrak Chai Addict · Anime & Clean Code" },
  { crew: "mayhem", role: "YOLOv11 · PyTorch · Vector Search Worker" },
  { crew: "ishani", role: "Keeping Kuro Off Production CSS" },
];

const TOPIC_QUIP_POOLS = {
  kuro: [
    { who: 1, text: "that's my pixel doghouse!! double-click!" },
    { who: 2, text: "yes that's where kuro hides after breaking margins" },
  ],
  csi: [
    { who: 0, text: "built CSI MIT-WPU site with Tanish & Darshan" },
    { who: 3, text: "csi canvas grid + smooth scroll verified" },
  ],
  yoloOrVision: [
    { who: 3, text: "yolov11 + efficientnetv2 inference running" },
    { who: 0, text: "real-time CV fusion at low latency" },
  ],
  ragOrAgent: [
    { who: 0, text: "rag chunks + multi-agent tool calls wired" },
    { who: 3, text: "vector retrieval clean, zero hallucination" },
  ],
  siya: [
    { who: 0, text: "custom creator portfolio + editorial typography" },
    { who: 2, text: "button width aligned cleanly, finally!" },
  ],
  research: [
    { who: 0, text: "our MIT-WPU IEEE threat detection paper" },
    { who: 1, text: "look mom, real page-1 paper render!" },
  ],
  android: [
    { who: 0, text: "android first - ios stays muted" },
    { who: 1, text: "kotlin & apk freedom > walled gardens" },
  ],
  cta: [
    { who: 2, text: "go ahead, click it - buttons are tested" },
    { who: 3, text: "hover tilted 45deg, ready for click" },
  ],
  defaultCard: [
    { who: 0, text: "hand-crafted card with dashed blueprint framing" },
    { who: 1, text: "Wait let me poke that corner shadow..." },
    { who: 2, text: "clean typography, balanced borders" },
    { who: 3, text: "rendered in milliseconds. you're welcome." },
  ],
};

/**
 * Inspect a DOM node (card, link, dock, button) and pick a tailored non-repeating quip.
 */
export function resolveTargetQuip(card) {
  if (!card) return null;
  if (card.matches?.("[data-kuro-dock]") || card.closest?.("[data-kuro-dock]")) {
    return pickFromDeck("topic:kuro", TOPIC_QUIP_POOLS.kuro);
  }
  const tag = card.tagName;
  if (tag === "A" || tag === "BUTTON") {
    return pickFromDeck("topic:cta", TOPIC_QUIP_POOLS.cta);
  }
  const text = (card.textContent || "").toLowerCase();
  if (text.includes("csi") || text.includes("mit-wpu")) {
    return pickFromDeck("topic:csi", TOPIC_QUIP_POOLS.csi);
  }
  if (text.includes("yolo") || text.includes("threat") || text.includes("vision") || text.includes("ieee")) {
    return pickFromDeck(
      text.includes("paper") || text.includes("ieee") ? "topic:research" : "topic:yolo",
      text.includes("paper") || text.includes("ieee")
        ? TOPIC_QUIP_POOLS.research
        : TOPIC_QUIP_POOLS.yoloOrVision,
    );
  }
  if (text.includes("rag") || text.includes("agent") || text.includes("llm") || text.includes("langchain")) {
    return pickFromDeck("topic:rag", TOPIC_QUIP_POOLS.ragOrAgent);
  }
  if (text.includes("siya")) {
    return pickFromDeck("topic:siya", TOPIC_QUIP_POOLS.siya);
  }
  if (text.includes("android") || text.includes("kotlin")) {
    return pickFromDeck("topic:android", TOPIC_QUIP_POOLS.android);
  }
  return pickFromDeck("topic:default", TOPIC_QUIP_POOLS.defaultCard);
}

export function pickCrewIdleLine(crewId) {
  const member = SWARM_CREW.find((c) => c.id === crewId) || SWARM_CREW[0];
  return pickFromDeck(`idle:${member.id}`, member.idleLines);
}
