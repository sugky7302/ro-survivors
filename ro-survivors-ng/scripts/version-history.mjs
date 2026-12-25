import { execFileSync } from 'node:child_process';

export const FIRST_RELEASE_DATE = '2026-12-06';
export const FIRST_VERSION = '0.1.0';
/** 維護者指定的改號點。當日固定使用此版號，之後的日期由此遞增。 */
export const RENUMBERED_RELEASE = Object.freeze({ date: '2026-12-25', version: '0.6.0' });

const priority = { none: 0, patch: 1, minor: 2, major: 3 };
const conventional = /^([a-z][a-z0-9-]*)(?:\([^()]+\))?(!)?:\s/;

/** 依 Conventional Commits 分類。標明玩法影響的重構才納入修訂。 */
export function commitBump({ subject, body = '' }) {
  const header = conventional.exec(subject);
  if (header?.[2] || /^BREAKING[ -]CHANGE:\s/m.test(body)) return 'major';
  const type = header?.[1];
  if (type === 'feat') return 'minor';
  if (['fix', 'change', 'perf'].includes(type) ||
    (type === 'refactor' && /^Gameplay-Impact:\s*yes\s*$/im.test(body))) return 'patch';
  return 'none';
}

/** 遞增版本並歸零較低位。開發期將相容性變更記為新的次版號，正式版由維護者切換。 */
function bumpVersion(version, bump) {
  const [major, minor, patch] = version.split('.').map(Number);
  if (bump === 'major' && major > 0) return `${major + 1}.0.0`;
  if (bump === 'major' || bump === 'minor') return `${major}.${minor + 1}.0`;
  return `${major}.${minor}.${patch + 1}`;
}

/**
 * 依日期遞增，每個有產品變更的日期只採用最高幅度。日期必須是 YYYY-MM-DD。
 * 歷史跨過改號點時，版號改由指定值起算，因此可能小於先前日期的版號。
 */
export function calculateReleases(commits, initial = { date: FIRST_RELEASE_DATE, version: FIRST_VERSION }) {
  const days = new Map([[initial.date, { bump: 'none', candidates: [] }]]);
  for (const commit of commits) {
    if (commit.date < initial.date) continue;
    const bump = commitBump(commit);
    if (bump === 'none') continue;
    const day = days.get(commit.date) ?? { bump: 'none', candidates: [] };
    if (priority[bump] > priority[day.bump]) day.bump = bump;
    day.candidates.push({ hash: commit.hash, subject: commit.subject });
    days.set(commit.date, day);
  }

  let version = initial.version;
  let renumbered = initial.date >= RENUMBERED_RELEASE.date;
  return [...days.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([date, { bump, candidates }]) => {
    if (!renumbered && date >= RENUMBERED_RELEASE.date) {
      renumbered = true;
      version = date === RENUMBERED_RELEASE.date
        ? RENUMBERED_RELEASE.version
        : bumpVersion(RENUMBERED_RELEASE.version, bump);
    } else if (date !== initial.date) {
      version = bumpVersion(version, bump);
    }
    return { date, version, bump, candidates };
  });
}

/** 從目前建置的 HEAD 讀取 main 尚未包含的非合併提交，以臺北日曆日分組。 */
export function readRewriteHistory(cwd) {
  const git = (args) => execFileSync('git', args, {
    cwd,
    encoding: 'utf8',
    env: { ...process.env, TZ: 'Asia/Taipei' },
    stdio: ['ignore', 'pipe', 'ignore'],
  });
  if (git(['rev-parse', '--is-shallow-repository']).trim() === 'true') {
    throw new Error('Git 歷史不完整。');
  }
  let main = 'refs/heads/main';
  try {
    git(['rev-parse', '--verify', main]);
  } catch {
    main = 'refs/remotes/origin/main';
  }

  // 以 NUL 分隔欄位。提交內文的換行不會與欄位邊界混淆。
  const fields = git(['log', '--no-merges', '-z', '--date=format-local:%Y-%m-%d',
    '--format=%ad%x00%h%x00%s%x00%b', `${main}..HEAD`]).split('\0');
  const commits = [];
  for (let cursor = 0; cursor + 3 < fields.length; cursor += 4) {
    const [date, hash, subject, body] = fields.slice(cursor, cursor + 4);
    commits.push({ date, hash, subject, body });
  }
  return commits;
}
