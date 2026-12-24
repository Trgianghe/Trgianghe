import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const configPath = path.join(__dirname, 'config.json');
const outPath = path.join(__dirname, 'data', 'github.json');

const token = process.env.GITHUB_TOKEN;
if (!token) {
  console.log('No GITHUB_TOKEN found. Skipping GitHub GraphQL fetch; renderer will use labeled sample data.');
  process.exit(0);
}

const config = JSON.parse(await fs.readFile(configPath, 'utf8'));
const login = config.username;

const query = `
  query($login: String!) {
    user(login: $login) {
      login
      name
      followers { totalCount }
      contributionsCollection {
        totalCommitContributions
        restrictedContributionsCount
        totalPullRequestContributions
        totalIssueContributions
        contributionCalendar {
          totalContributions
          weeks {
            contributionDays {
              date
              contributionCount
              contributionLevel
            }
          }
        }
      }
      pullRequests(first: 1) { totalCount }
      issues(first: 1) { totalCount }
      repositories(first: 100, ownerAffiliations: OWNER, isFork: false, privacy: PUBLIC) {
        totalCount
        nodes {
          name
          stargazerCount
          languages(first: 10, orderBy: { field: SIZE, direction: DESC }) {
            edges {
              size
              node { name color }
            }
          }
        }
      }
    }
  }
`;

const res = await fetch('https://api.github.com/graphql', {
  method: 'POST',
  headers: {
    Authorization: `Bearer ${token}`,
    'Content-Type': 'application/json',
    'User-Agent': `${login}-profile-cards`,
  },
  body: JSON.stringify({ query, variables: { login } }),
});

if (!res.ok) {
  const body = await res.text();
  throw new Error(`GitHub GraphQL error ${res.status}: ${body}`);
}

const json = await res.json();
if (json.errors) {
  throw new Error(`GitHub GraphQL errors: ${JSON.stringify(json.errors)}`);
}

const user = json.data?.user;
if (!user) {
  throw new Error(`GitHub user "${login}" not found.`);
}

const cc = user.contributionsCollection;
const days = cc.contributionCalendar.weeks.flatMap((w) => w.contributionDays);
const stars = user.repositories.nodes.reduce((sum, r) => sum + (r.stargazerCount || 0), 0);

const langMap = new Map();
for (const repo of user.repositories.nodes) {
  for (const edge of repo.languages?.edges || []) {
    const name = edge.node.name;
    const prev = langMap.get(name) || { name, size: 0, color: edge.node.color || '#888F99' };
    prev.size += edge.size;
    langMap.set(name, prev);
  }
}

const languages = [...langMap.values()]
  .sort((a, b) => b.size - a.size)
  .slice(0, 6);

const output = {
  fetchedAt: new Date().toISOString(),
  isSample: false,
  stats: {
    commits: cc.totalCommitContributions + (cc.restrictedContributionsCount || 0),
    prs: cc.totalPullRequestContributions,
    issues: cc.totalIssueContributions,
    stars,
    repos: user.repositories.totalCount,
    followers: user.followers.totalCount,
  },
  totalContributions: cc.contributionCalendar.totalContributions,
  weeks: cc.contributionCalendar.weeks,
  days,
  languages,
};

await fs.mkdir(path.dirname(outPath), { recursive: true });
await fs.writeFile(outPath, JSON.stringify(output, null, 2), 'utf8');
console.log(`Saved GitHub data for ${login} to ${outPath}`);
