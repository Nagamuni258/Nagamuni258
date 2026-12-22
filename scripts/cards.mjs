// Draws the cards in cards/ from GitHub's own numbers. Run by .github/workflows/cards.yml.
import { writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const LOGIN = process.env.PROFILE_LOGIN || 'Nagamuni258';
const ZONE = 'Asia/Kolkata';
const DAY = 86400000;

async function github(query, variables) {
  const res = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: { Authorization: `Bearer ${process.env.GITHUB_TOKEN}`, 'Content-Type': 'application/json', 'User-Agent': 'profile-cards' },
    body: JSON.stringify({ query, variables })
  });
  const out = await res.json().catch(() => ({}));
  // Stop here rather than publish cards with missing numbers
  if (!res.ok || out.errors || !out.data?.user) throw new Error(`GitHub answered ${res.status}: ${JSON.stringify(out.errors || out).slice(0, 300)}`);
  return out.data.user;
}

// days: { 'YYYY-MM-DD': contributions }
export function streaks(days, today) {
  const dates = Object.keys(days).filter(d => d <= today).sort();
  let run = [], longest = [], current = [];
  for (const d of dates) {
    if (days[d] > 0) run.push(d);
    else if (d !== today) run = []; // today can still get its first contribution
    if (run.length > longest.length) longest = [...run];
    current = run;
  }
  return { total: dates.reduce((s, d) => s + days[d], 0), first: dates.find(d => days[d] > 0) || null, current, longest };
}

export function topLanguages(repos, count = 8) {
  const sums = new Map();
  for (const repo of repos) for (const { size, node } of repo.languages.edges) {
    const l = sums.get(node.name) || { name: node.name, color: node.color || '#8b949e', size: 0 };
    l.size += size;
    sums.set(node.name, l);
  }
  const top = [...sums.values()].sort((a, b) => b.size - a.size).slice(0, count), all = top.reduce((s, l) => s + l.size, 0) || 1;
  return top.map(l => ({ ...l, share: l.size / all }));
}

const esc = s => String(s).replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);
const show = (iso, year = true) => new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', ...(year ? { year: 'numeric' } : {}), timeZone: 'UTC' });
const range = days => (!days.length ? '—' : days.length === 1 ? show(days[0]) : `${show(days[0], days[0].slice(0, 4) !== days.at(-1).slice(0, 4))} – ${show(days.at(-1))}`);
const card = (label, updated, body) => `<svg xmlns="http://www.w3.org/2000/svg" width="495" height="205" viewBox="0 0 495 205" role="img" aria-label="${esc(label)}">
<style>text{font-family:'Segoe UI',Ubuntu,Helvetica,Arial,sans-serif;fill:#68b587}.n{font-size:30px;font-weight:700;fill:#abd200}.t{font-size:14px;font-weight:600;fill:#b7d364}.h{font-size:17px;font-weight:600;fill:#abd200}.s{font-size:12px}.u{font-size:10px;opacity:.75}</style>
<rect x=".5" y=".5" width="494" height="204" rx="6" fill="#0a0f0b" stroke="#2b3b2f"/>
${body}
<text class="u" x="480" y="195" text-anchor="end">Updated ${show(updated)}</text>
</svg>
`;

export function streakCard(s, updated) {
  const days = n => `${n} ${n === 1 ? 'day' : 'days'}`;
  const column = (x, number, title, note) => `<text class="n" x="${x}" y="92" text-anchor="middle">${number}</text><text class="t" x="${x}" y="137" text-anchor="middle">${title}</text><text class="s" x="${x}" y="159" text-anchor="middle">${note}</text>`;
  return card(`${s.total} contributions, current streak ${days(s.current.length)}, longest streak ${days(s.longest.length)}`, updated, `
${column(83, s.total.toLocaleString('en-IN'), 'Total Contributions', s.first ? `Since ${show(s.first)}` : '—')}
<circle cx="247.5" cy="81" r="36" fill="none" stroke="#abd200" stroke-width="5"/>
<path transform="translate(236.5 29)" fill="#abd200" stroke="#0a0f0b" stroke-width="4" paint-order="stroke" d="M11.5.7s.7 2.6.7 4.7c0 2-1.3 3.7-3.4 3.7S5.200 7.400 5.200 5.400l0-.4C3.200 7.400 2 10.500 2 13.800 2 18.200 6 22 11 22s9-3.800 9-8.200C20 8.400 16.600 3.500 11.500.700z"/>
${column(247.5, s.current.length, 'Current Streak', range(s.current))}
${column(412, s.longest.length, 'Longest Streak', range(s.longest))}
<path d="M165 40v125M330 40v125" stroke="#2b3b2f"/>`);
}

export function languageCard(langs, updated) {
  const r = 42, around = 2 * Math.PI * r;
  let from = 0;
  const ring = langs.map(l => {
    const part = `<circle cx="405" cy="105" r="${r}" fill="none" stroke="${l.color}" stroke-width="16" stroke-dasharray="${(l.share * around).toFixed(2)} ${around.toFixed(2)}" stroke-dashoffset="${(-from * around).toFixed(2)}" transform="rotate(-90 405 105)"/>`;
    from += l.share;
    return part;
  });
  const names = langs.map((l, i) => {
    const x = 25 + (i % 2) * 155, y = 72 + Math.floor(i / 2) * 29;
    return `<circle cx="${x + 5}" cy="${y - 4}" r="5" fill="${l.color}"/><text class="s" x="${x + 17}" y="${y}">${esc(l.name)} ${(l.share * 100).toFixed(1)}%</text>`;
  });
  return card(`Most used languages: ${langs.map(l => `${l.name} ${(l.share * 100).toFixed(1)}%`).join(', ')}`, updated, `<text class="h" x="25" y="36">Most Used Languages</text>\n${names.join('\n')}\n${ring.join('\n')}`);
}

async function main() {
  const today = new Date().toLocaleDateString('en-CA', { timeZone: ZONE });
  const { createdAt, repositories } = await github(`query($login:String!){user(login:$login){createdAt repositories(ownerAffiliations:OWNER,isFork:false,privacy:PUBLIC,first:100){nodes{languages(first:20){edges{size node{name color}}}}}}}`, { login: LOGIN });
  const days = {};
  // GitHub answers for at most one year at a time
  for (let from = Date.parse(`${createdAt.slice(0, 4)}-01-01T00:00:00Z`); from < Date.now() + DAY; ) {
    const year = new Date(from).getUTCFullYear();
    const { contributionsCollection: c } = await github(`query($login:String!,$from:DateTime!,$to:DateTime!){user(login:$login){contributionsCollection(from:$from,to:$to){contributionCalendar{weeks{contributionDays{date contributionCount}}}}}}`,
      { login: LOGIN, from: `${year}-01-01T00:00:00Z`, to: `${year}-12-31T23:59:59Z` });
    for (const w of c.contributionCalendar.weeks) for (const d of w.contributionDays) days[d.date] = d.contributionCount;
    from = Date.UTC(year + 1, 0, 1);
  }
  const s = streaks(days, today), langs = topLanguages(repositories.nodes);
  mkdirSync('cards', { recursive: true });
  writeFileSync('cards/streak.svg', streakCard(s, today));
  writeFileSync('cards/languages.svg', languageCard(langs, today));
  console.log(`${s.total} contributions, streak ${s.current.length}, longest ${s.longest.length}, ${langs.map(l => l.name).join(', ')}`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
