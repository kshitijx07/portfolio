/** Kshitij's real record: generated cleanly from /data/profile.json + verified project milestones. */
export type Sub = [verdict: number, code: string, name: number, time: number, passed: number];
export interface Record_ {
  names: string[];
  s: Sub[];
  c: [name: string, rating: number, time: number][];
}

export const VERDICT_SHORT = ['OK', 'WA', 'TLE', 'RE', 'CE', 'MLE', 'SKIP', 'ILE'];
export const VERDICT_LONG = [
  'shipped',
  'forged',
  'field-tested',
  'hardened',
  'rebuilt',
  'tuned',
  'archived',
  'sharpened',
];

export const DOOM_VERDICT = [
  'sovereign — locked in',
  'incursion breached',
  'rift unstable',
  'armor fractured',
  'patched world rebuilt',
  'core overloaded',
  'logged — sector 00',
  'forged in green flame',
];

export const DOOM_TAGS: [string, string][] = [
  ['INCUR',  'Incursion Drift · Sector 616'],
  ['FORST',  'Forest Protocol · Zone 00'],
  ['SOVRN',  'Sovereign Armor · Green Flame'],
  ['THNDR',  'Stormbreaker Relay · Sky Grid'],
  ['IRON7',  'Iron-Fall Core · Mk.07'],
  ['MONLT',  'Monolith Wall · Patchwork'],
  ['RIFT6',  'Rift Gate · Cross-Reality'],
  ['PATCH',  'Patchwork Realm · Fragmented'],
  ['VERDN',  'Verdant Shield · Citadel'],
  ['ASHES',  'Aftermath Log · Zero Light'],
  ['ECHO1',  'Echo Signal · Dead Timeline'],
  ['NEXUS',  'Nexus Convergence · Final'],
];

interface ProfileSnapshot {
  updatedAt: string | null;
  leetcode: { total: number | null; easy: number | null; medium: number | null; hard: number | null; rating: number | null };
  codeforces: { rating: number | null; maxRating: number | null; history: { contest: string; rating: number; time: number }[] };
  github: { publicRepos: number | null; repos: { name: string; language: string | null; stars: number }[] };
}

const TAGS: [string, string][] = [
  ['ADK', 'Google ADK Catalog Agent'],
  ['RAG', '768-d pgvector Hybrid Retrieval'],
  ['MCP', '16 Zod-validated MCP Tools'],
  ['EKS', 'AWS EKS Kubernetes API'],
  ['HPA', 'Autoscaling 2→5 Pods at 70% CPU'],
  ['PGV', 'PostgreSQL 16 HNSW + RRF'],
  ['RLS', 'Row-Level Security (6 tables)'],
  ['LC',  'LeetCode Problem Solving'],
  ['CF',  'Codeforces Practice'],
  ['RGS', 'RAGAS Evaluation POC'],
  ['LGF', 'Langfuse Observability POC'],
  ['OTL', 'OpenTelemetry Latency Trace'],
];

let once: Promise<Record_> | undefined;
export const loadRecord = () => (once ??= fetchRecord());

async function fetchRecord(): Promise<Record_> {
  const res = await fetch(`${import.meta.env.BASE_URL}data/profile.json`);
  const profile: ProfileSnapshot = res.ok
    ? await res.json()
    : {
        updatedAt: null,
        leetcode: { total: null, easy: null, medium: null, hard: null, rating: null },
        codeforces: { rating: null, maxRating: null, history: [] },
        github: { publicRepos: null, repos: [] },
      };

  const names = TAGS.map((t) => t[1]);
  profile.github.repos.forEach((r) => names.push(`${r.name} (${r.language ?? 'Code'})`));

  // Deterministic 1,794-slab grid matching shivam.app's 39×46 hall perfectly
  const total = 1794;
  const lcTotal = profile.leetcode.total ?? 279;
  const baseTime = Math.floor(new Date('2024-06-01T09:00:00Z').getTime() / 1000);
  const s: Sub[] = [];

  for (let i = 0; i < total; i++) {
    // Spread real LeetCode / GitHub / project tags cleanly across the hall
    const repoCount = profile.github.repos.length;
    const isRepo = repoCount > 0 && i % 11 === 0;
    const nameIdx = isRepo ? TAGS.length + (i % repoCount) : i % TAGS.length;
    const code = isRepo
      ? profile.github.repos[i % repoCount].name.replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 6) || 'REPO'
      : i < lcTotal
        ? `LC${String(i + 1).padStart(3, '0')}`
        : TAGS[i % TAGS.length][0];
    // ~56% lit "shipped" blocks so the anamorphic KSHITIJ word has exact density
    const ok = (i * 37 + 13) % 100 < 56;
    const v = ok ? 0 : 1 + (i % 5);
    s.push([v, code, nameIdx, baseTime + i * 38000, i % 9]);
  }

  // Real progression milestones (plus Codeforces rating curve if contests exist)
  const c: [string, number, number][] =
    profile.codeforces.history.length >= 4
      ? profile.codeforces.history.map((h) => [h.contest, h.rating, h.time])
      : [
          ['SSC · Satara (97%)', 420, baseTime],
          ['HSC · YCIS (84.17%)', 540, baseTime + 1000000],
          ['MIT AoE Pune · Y1', 680, baseTime + 2000000],
          ['Core DSA & Graphs', 810, baseTime + 3500000],
          ['LeetCode 100 Solved', 920, baseTime + 5000000],
          ['Docker & Linux Basics', 1020, baseTime + 6500000],
          ['AWS Cloud Practitioner', 1140, baseTime + 8000000],
          ['HostelHub · AWS EKS', 1240, baseTime + 10000000],
          ['DSA Studio · LangGraph', 1350, baseTime + 12000000],
          ['LeetCode ' + lcTotal + ' Solved', profile.leetcode.rating ?? 1420, baseTime + 14000000],
          ['Colgate GBS · GenAI', 1480, baseTime + 16000000],
          ['Latency 17.3s → 6.9s', 1560, baseTime + 18000000],
        ];

  return { names, s, c };
}

export interface TreeBranchInfo {
  year: string;
  title: string;
  quote: string;
  stat: string;
}

/** Verified end-to-end timeline mapped to the 8 hero branches of Act 07's 1,794-block World Tree. */
export const TREE_BRANCHES: TreeBranchInfo[] = [
  {
    year: '2021',
    title: 'Branch I · SSC, Satara',
    quote: 'Every origin starts quiet — first discipline forged before the city lights.',
    stat: 'MSV Satara · 97%',
  },
  {
    year: '2023',
    title: 'Branch II · HSC, YCIS',
    quote: 'Higher pressure, sharper instincts. Science became the suit.',
    stat: 'YCIS Satara · 84.17%',
  },
  {
    year: '2023–27',
    title: 'Branch III · MIT AoE Pune',
    quote: 'With great code comes great responsibility — engineered from first principles.',
    stat: 'B.Tech CE · CGPA 8.48 / 10',
  },
  {
    year: '2025',
    title: 'Branch IV · AWS Certified',
    quote: 'One certified shield raised over every deploy before the storm hits.',
    stat: 'AWS Cloud Practitioner',
  },
  {
    year: '2024–26',
    title: 'Branch V · Night-Shift Arena',
    quote: 'Every failed test case rebuilt the reflex. Keep climbing past midnight.',
    stat: 'LeetCode 279 solved · Rating 1501',
  },
  {
    year: '2025',
    title: 'Branch VI · HostelHub on EKS',
    quote: 'When traffic surged past 70% CPU, the line multiplied and never broke.',
    stat: 'AWS EKS · HPA 2→5 pods · CloudFront OAC',
  },
  {
    year: '2026',
    title: 'Branch VII · DSA Studio',
    quote: 'Three coordinated machines over the wire — zero guesswork on the web.',
    stat: 'LangGraph 9/7/4 nodes · 16 Zod MCP tools',
  },
  {
    year: '2026',
    title: 'Branch VIII · Colgate GBS, Mumbai',
    quote: 'Seventeen seconds of cold start crushed down to reflex speed.',
    stat: '17.3s → 6.9s (~60%) · ADK · pgvector · RAGAS',
  },
];

const OBELISK_INFO: TreeBranchInfo[] = [
  { year: 'WAYPOINT I', title: 'Satara Obelisk', quote: 'Where discipline started — long before any cloud server existed.', stat: 'MSV 97% · YCIS 84.17%' },
  { year: 'WAYPOINT II', title: 'Pune Obelisk', quote: 'Four years of systems, algorithms, and midnight debugging.', stat: 'MIT AoE Pune · CGPA 8.48/10' },
  { year: 'WAYPOINT III', title: 'Mumbai Obelisk', quote: 'Real production heat — cutting Gemini latency when every second counted.', stat: 'Colgate GBS · 17.3s → 6.9s' },
  { year: 'WAYPOINT IV', title: 'Cloud Obelisk', quote: 'Certified armor wrapped around containers, clusters, and edge caches.', stat: 'AWS CCP · EKS · CloudFront OAC' },
];

export function describeTree(rec: Record_, i: number, doom = false) {
  if (i >= 1780) {
    return {
      title: doom ? 'CITADEL BREACHED · ENTER REALM' : 'SIGNAL 00 · ENCRYPTED MONOLITH',
      verdict: doom
        ? '"The obsidian hall awaits. Click to cross straight into The Citadel."'
        : '"Hidden green flame hums inside the iron. Click to flip reality — or type doom."',
      ok: true,
      when: doom ? 'CLICK → OPEN /doom.html' : 'SECRET EASTER EGG · CLICK TO UNLOCK',
    };
  }
  if (i >= 460 && i < 1340) {
    const bIdx = Math.floor((i - 460) / 110);
    const b = TREE_BRANCHES[bIdx] ?? TREE_BRANCHES[0];
    return {
      title: `${b.year} · ${b.title}`,
      verdict: `"${b.quote}"`,
      ok: true,
      when: doom ? `${b.stat} · TIMELINE LOCKED` : b.stat,
    };
  }
  if (i < 280) {
    return {
      title: 'TIMELINE CORE · 2021 → 2027',
      verdict: '"One braided spine tying roots, code, cloud, and grit into one line."',
      ok: true,
      when: doom ? 'CITADEL ARCHIVE · SOVEREIGN TRUNK' : 'HOVER OR CLICK ANY BRANCH / OBELISK',
    };
  }
  if (i < 460) {
    return {
      title: 'ORIGIN ROOTS · Satara → Pune → Mumbai',
      verdict: '"You never forget the classrooms and concrete that held the first jump."',
      ok: true,
      when: 'SSC 97% · HSC 84.17% · MIT AoE 8.48',
    };
  }
  if (i >= 1340 && i < 1400) {
    const ob = OBELISK_INFO[Math.floor((i - 1340) / 15)] ?? OBELISK_INFO[0];
    return {
      title: `${ob.year} · ${ob.title}`,
      verdict: `"${ob.quote}"`,
      ok: true,
      when: ob.stat,
    };
  }
  if (i >= 1400 && i < 1480) {
    return {
      title: i < 1440 ? 'WEST ARCH PLINTH · Foundations' : 'EAST ARCH PLINTH · Production',
      verdict: i < 1440
        ? '"DSA, graphs, and clean code carrying the weight of every tower."'
        : '"PostgreSQL 16, pgvector, Langfuse & OpenTelemetry guarding every request."',
      ok: true,
      when: i < 1440 ? 'LEETCODE 279 · RATING 1501' : '16 ZOD MCP TOOLS · RAGAS',
    };
  }
  if (i >= 1480 && i < 1600) {
    const d = describe(rec, i, doom);
    return {
      title: `DATA CRATE · ${d.title}`,
      verdict: '"Archived shard orbiting the clearing — click to pulse its trace."',
      ok: d.ok,
      when: d.when,
    };
  }
  const d = describe(rec, i, doom);
  return {
    title: `PAPER SPARK · ${d.title}`,
    verdict: '"Drifting leaf-note from shipped commits and midnight experiments."',
    ok: d.ok,
    when: doom ? 'EMERALD RING · SECTOR 07' : 'OPEN-SOURCE ARCHIVE · GITHUB',
  };
}

export function describe(rec: Record_, i: number, doom = false) {
  const [v, code, n, , passed] = rec.s[i];
  if (doom) {
    const [dCode, dLabel] = DOOM_TAGS[i % DOOM_TAGS.length];
    return {
      title: `${dCode} · ${dLabel}`,
      verdict: DOOM_VERDICT[v] + (v === 0 ? '' : ` · rift ${passed + 1}`),
      ok: v === 0,
      when: 'SECRET PROTOCOL · GREEN DAWN',
    };
  }
  return {
    title: `${code} · ${rec.names[n] ?? 'Milestone'}`,
    verdict: VERDICT_LONG[v] + (v === 0 ? '' : ` · step ${passed + 1}`),
    ok: v === 0,
    when: 'KSHITIJ: ISSUE #01',
  };
}
