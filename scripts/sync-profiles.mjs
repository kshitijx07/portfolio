/**
 * Zero-backend profile sync script.
 * Runs locally or inside .github/workflows/sync.yml daily.
 * Preserves last known good values if any single upstream source fails.
 * Never fabricates 0s for missing values — keeps null so UI renders "unavailable".
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = resolve(ROOT, 'public/data/profile.json');

const HANDLES = {
  codeforces: 'kshitij___x07',
  github: 'kshitijx07',
  leetcode: 'kshitij72',
  codechef: process.env.CODECHEF_HANDLE || null,
};

function loadExisting() {
  try {
    return JSON.parse(readFileSync(OUT, 'utf8'));
  } catch {
    return {
      updatedAt: null,
      leetcode: { handle: HANDLES.leetcode, easy: null, medium: null, hard: null, total: null, rating: null, calendar: {} },
      codeforces: { handle: HANDLES.codeforces, rating: null, maxRating: null, rank: null, history: [] },
      codechef: { handle: HANDLES.codechef, rating: null, stars: null },
      github: { handle: HANDLES.github, publicRepos: null, followers: null, repos: [], days: [] },
    };
  }
}

async function fetchJson(url, options = {}) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 12000);
  try {
    const res = await fetch(url, {
      ...options,
      signal: ctrl.signal,
      headers: {
        'User-Agent': 'kshitij-portfolio-sync/1.0',
        Accept: 'application/json',
        ...(options.headers || {}),
      },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function syncCodeforces(prev) {
  try {
    const info = await fetchJson(`https://codeforces.com/api/user.info?handles=${encodeURIComponent(HANDLES.codeforces)}`);
    await sleep(2100); // Respect Codeforces 1 req / 2s rate limit
    const ratingRes = await fetchJson(`https://codeforces.com/api/user.rating?handle=${encodeURIComponent(HANDLES.codeforces)}`);
    const user = info?.result?.[0];
    const history = (ratingRes?.result || []).map((r) => ({
      contest: r.contestName,
      rating: r.newRating,
      time: r.ratingUpdateTimeSeconds,
    }));
    return {
      ok: true,
      data: {
        handle: HANDLES.codeforces,
        rating: typeof user?.rating === 'number' ? user.rating : prev.rating,
        maxRating: typeof user?.maxRating === 'number' ? user.maxRating : prev.maxRating,
        rank: user?.rank ?? prev.rank ?? null,
        history: history.length ? history : prev.history,
      },
    };
  } catch (err) {
    console.warn('[sync] codeforces failed:', err.message);
    return { ok: false, data: prev };
  }
}

async function syncGitHub(prev) {
  const token = process.env.GITHUB_TOKEN;
  const auth = token ? { Authorization: `Bearer ${token}` } : {};
  let next = { ...prev, handle: HANDLES.github };
  let ok = false;

  try {
    const profile = await fetchJson(`https://api.github.com/users/${HANDLES.github}`, { headers: auth });
    const repos = await fetchJson(`https://api.github.com/users/${HANDLES.github}/repos?sort=updated&per_page=12`, { headers: auth });
    next.publicRepos = typeof profile?.public_repos === 'number' ? profile.public_repos : prev.publicRepos;
    next.followers = typeof profile?.followers === 'number' ? profile.followers : prev.followers;
    next.repos = Array.isArray(repos)
      ? repos
          .filter((r) => !r.fork)
          .slice(0, 8)
          .map((r) => ({
            name: r.name,
            description: r.description,
            url: r.html_url,
            stars: r.stargazers_count,
            language: r.language,
            updatedAt: r.updated_at,
          }))
      : prev.repos;
    ok = true;
  } catch (err) {
    console.warn('[sync] github REST failed:', err.message);
  }

  // Contributions calendar via GraphQL (only possible when token is supplied)
  if (token) {
    try {
      const query = `query($login:String!) {
        user(login:$login) {
          contributionsCollection {
            contributionCalendar {
              weeks {
                contributionDays { date contributionCount }
              }
            }
          }
        }
      }`;
      const gql = await fetchJson('https://api.github.com/graphql', {
        method: 'POST',
        headers: { ...auth, 'Content-Type': 'application/json' },
        body: JSON.stringify({ query, variables: { login: HANDLES.github } }),
      });
      const weeks = gql?.data?.user?.contributionsCollection?.contributionCalendar?.weeks || [];
      const days = weeks.flatMap((w) => w.contributionDays || []).map((d) => ({ date: d.date, count: d.contributionCount }));
      if (days.length) {
        next.days = days;
        ok = true;
      }
    } catch (err) {
      console.warn('[sync] github GraphQL failed:', err.message);
    }
  }

  return { ok, data: next };
}

async function syncLeetCode(prev) {
  try {
    const query = `query($username:String!) {
      matchedUser(username:$username) {
        submitStats { acSubmissionNum { difficulty count } }
        userCalendar { submissionCalendar }
      }
      userContestRanking(username:$username) { rating }
    }`;
    const res = await fetchJson('https://leetcode.com/graphql', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Referer: 'https://leetcode.com' },
      body: JSON.stringify({ query, variables: { username: HANDLES.leetcode } }),
    });
    const stats = res?.data?.matchedUser?.submitStats?.acSubmissionNum;
    if (!Array.isArray(stats)) throw new Error('unexpected LeetCode payload');
    const get = (diff) => stats.find((s) => s.difficulty === diff)?.count ?? null;
    const rawCal = res?.data?.matchedUser?.userCalendar?.submissionCalendar;
    const calendar = typeof rawCal === 'string' ? JSON.parse(rawCal) : prev.calendar || {};
    const ratingRaw = res?.data?.userContestRanking?.rating;
    return {
      ok: true,
      data: {
        handle: HANDLES.leetcode,
        easy: get('Easy'),
        medium: get('Medium'),
        hard: get('Hard'),
        total: get('All'),
        rating: typeof ratingRaw === 'number' ? Math.round(ratingRaw) : prev.rating,
        calendar,
      },
    };
  } catch (err) {
    console.warn('[sync] leetcode failed:', err.message);
    return { ok: false, data: prev };
  }
}

async function main() {
  const existing = loadExisting();
  const [cf, gh, lc] = await Promise.all([
    syncCodeforces(existing.codeforces),
    syncGitHub(existing.github),
    syncLeetCode(existing.leetcode),
  ]);

  const anyOk = cf.ok || gh.ok || lc.ok;
  const output = {
    updatedAt: anyOk ? new Date().toISOString() : existing.updatedAt,
    leetcode: lc.data,
    codeforces: cf.data,
    codechef: existing.codechef || { handle: null, rating: null, stars: null },
    github: gh.data,
  };

  mkdirSync(dirname(OUT), { recursive: true });
  writeFileSync(OUT, JSON.stringify(output, null, 2) + '\n', 'utf8');
  console.log('[sync] complete:', { codeforces: cf.ok, github: gh.ok, leetcode: lc.ok, updatedAt: output.updatedAt });
}

main();
