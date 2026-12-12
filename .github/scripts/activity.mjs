import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

const login = process.env.GH_LOGIN || "Sadekul21";
const outDir = process.env.OUT_DIR || "assets";

const query = `query ($login: String!) {
  user(login: $login) {
    contributionsCollection {
      totalCommitContributions
      totalIssueContributions
      totalPullRequestContributions
      totalPullRequestReviewContributions
      commitContributionsByRepository(maxRepositories: 100) { repository { nameWithOwner } contributions { totalCount } }
      issueContributionsByRepository(maxRepositories: 100) { repository { nameWithOwner } contributions { totalCount } }
      pullRequestContributionsByRepository(maxRepositories: 100) { repository { nameWithOwner } contributions { totalCount } }
      pullRequestReviewContributionsByRepository(maxRepositories: 100) { repository { nameWithOwner } contributions { totalCount } }
    }
  }
}`;

async function loadData() {
  if (process.env.SAMPLE) return JSON.parse(readFileSync(process.env.SAMPLE, "utf8"));

  const res = await fetch("https://api.github.com/graphql", {
    method: "POST",
    headers: {
      Authorization: `bearer ${process.env.GITHUB_TOKEN}`,
      "Content-Type": "application/json",
      "User-Agent": login,
    },
    body: JSON.stringify({ query, variables: { login } }),
  });
  const json = await res.json();
  if (!res.ok || json.errors) throw new Error(JSON.stringify(json.errors || json));

  const c = json.data.user.contributionsCollection;
  const repos = new Map();
  for (const key of [
    "commitContributionsByRepository",
    "issueContributionsByRepository",
    "pullRequestContributionsByRepository",
    "pullRequestReviewContributionsByRepository",
  ]) {
    for (const item of c[key]) {
      const name = item.repository.nameWithOwner;
      repos.set(name, (repos.get(name) || 0) + item.contributions.totalCount);
    }
  }

  return {
    commits: c.totalCommitContributions,
    pullRequests: c.totalPullRequestContributions,
    issues: c.totalIssueContributions,
    reviews: c.totalPullRequestReviewContributions,
    repos: [...repos].sort((a, b) => b[1] - a[1]).map(([name]) => name),
  };
}

const themes = {
  dark: {
    bg: "#0D1117", border: "#30363D", title: "#E6EDF3", text: "#E6EDF3", muted: "#9198A1",
    link: "#4493F8", axis: "#3FB950", fill: "#238636", dot: "#0D1117",
  },
  light: {
    bg: "#FFFFFF", border: "#D1D9E0", title: "#1F2328", text: "#1F2328", muted: "#59636E",
    link: "#0969DA", axis: "#2DA44E", fill: "#2DA44E", dot: "#FFFFFF",
  },
};

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

function percentages(d) {
  const total = d.commits + d.pullRequests + d.issues + d.reviews;
  const pct = (n) => (total ? Math.round((n / total) * 100) : 0);
  return {
    commits: pct(d.commits),
    pullRequests: pct(d.pullRequests),
    issues: pct(d.issues),
    reviews: pct(d.reviews),
  };
}

function repoLines(repos) {
  const shown = repos.slice(0, 3);
  const others = repos.length - shown.length;
  const parts = [{ t: "Contributed to ", link: false }];
  shown.forEach((name, i) => {
    parts.push({ t: name, link: true });
    if (i < shown.length - 1) parts.push({ t: ", ", link: false });
  });
  if (others > 0) parts.push({ t: ` and ${others} other ${others === 1 ? "repository" : "repositories"}`, link: false });
  if (!shown.length) return [[{ t: "No public contributions in the last year yet", link: false }]];

  const maxChars = 58;
  const lines = [[]];
  let len = 0;
  for (const part of parts) {
    const words = part.link ? [part.t] : part.t.split(/(?<= )/);
    for (const w of words) {
      if (len + w.length > maxChars && len > 0) {
        lines.push([]);
        len = 0;
      }
      const piece = len === 0 ? w.trimStart() : w;
      lines[lines.length - 1].push({ t: piece, link: part.link });
      len += piece.length;
    }
  }
  return lines;
}

function render(d, t) {
  const W = 1000, H = 300;
  const p = percentages(d);
  const cx = 770, cy = 150, L = 92;
  const max = Math.max(p.commits, p.pullRequests, p.issues, p.reviews, 1);
  const r = (v) => Math.max(3, (v / max) * L);

  const pts = [
    [cx, cy - r(p.reviews)],
    [cx + r(p.issues), cy],
    [cx, cy + r(p.pullRequests)],
    [cx - r(p.commits), cy],
  ];

  const font = `-apple-system,BlinkMacSystemFont,'Segoe UI','Noto Sans',Helvetica,Arial,sans-serif`;
  const lines = repoLines(d.repos);
  const repoText = lines
    .map((line, i) => {
      const spans = line
        .map((s) => `<tspan fill="${s.link ? t.link : t.text}">${esc(s.t)}</tspan>`)
        .join("");
      return `<text x="60" y="${112 + i * 26}" xml:space="preserve">${spans}</text>`;
    })
    .join("");

  const label = (x, y, pct, name, anchor) =>
    `<text x="${x}" y="${y}" text-anchor="${anchor}" fill="${t.muted}" font-size="13">${pct}%</text>` +
    `<text x="${x}" y="${y + 18}" text-anchor="${anchor}" fill="${t.muted}" font-size="13">${name}</text>`;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="Activity overview: ${p.commits}% commits, ${p.pullRequests}% pull requests, ${p.issues}% issues, ${p.reviews}% code review">
<title>Activity overview</title>
<g font-family="${font}">
<rect x="0.5" y="0.5" width="${W - 1}" height="${H - 1}" rx="10" fill="${t.bg}" stroke="${t.border}"/>
<text x="32" y="58" fill="${t.title}" font-size="18" font-weight="600">Activity overview</text>
<path transform="translate(32 98)" fill="${t.muted}" d="M2 2.5A2.5 2.5 0 0 1 4.5 0h8.75a.75.75 0 0 1 .75.75v12.5a.75.75 0 0 1-.75.75h-2.5a.75.75 0 0 1 0-1.5h1.750v-2h-8a1 1 0 0 0-.714 1.7.75.75 0 1 1-1.072 1.05A2.495 2.495 0 0 1 2 11.5Zm10.5-1h-8a1 1 0 0 0-1 1v6.708A2.486 2.486 0 0 1 4.5 9h8ZM5 12.25a.25.25 0 0 1 .25-.25h3.5a.25.25 0 0 1 .25.25v3.25a.25.25 0 0 1-.4.2l-1.45-1.087a.249.249 0 0 0-.3 0L5.4 15.7a.25.25 0 0 1-.4-.2Z"/>
<g font-size="15">${repoText}</g>
<line x1="540" y1="32" x2="540" y2="${H - 32}" stroke="${t.border}"/>
<g stroke="${t.axis}" stroke-width="2">
<line x1="${cx}" y1="${cy - L - 6}" x2="${cx}" y2="${cy + L + 6}"/>
<line x1="${cx - L - 40}" y1="${cy}" x2="${cx + L + 40}" y2="${cy}"/>
</g>
<polygon points="${pts.map((q) => q.join(",")).join(" ")}" fill="${t.fill}" fill-opacity="0.55" stroke="${t.axis}" stroke-width="2" stroke-linejoin="round"/>
${pts.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="4" fill="${t.dot}" stroke="${t.axis}" stroke-width="2"/>`).join("")}
${label(cx, cy - L - 34, p.reviews, "Code review", "middle")}
${label(cx, cy + L + 26, p.pullRequests, "Pull requests", "middle")}
${label(cx - L - 50, cy - 6, p.commits, "Commits", "end")}
${label(cx + L + 50, cy - 6, p.issues, "Issues", "start")}
</g>
</svg>`;
}

const data = await loadData();
mkdirSync(outDir, { recursive: true });
for (const [name, theme] of Object.entries(themes)) {
  writeFileSync(`${outDir}/activity-${name}.svg`, render(data, theme));
}
console.log(`Activity overview updated for ${login}`);
