// `skills/bot-identity/as-claude`: the helper that runs one command as a GitHub
// App's bot. Every test points it at a throwaway config directory, and the ones
// that get past its local checks run against a stub `curl` on PATH, so nothing
// here reaches GitHub or reads a real key.

import { spawnSync } from 'node:child_process';
import {
  chmodSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';

const repo = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const helper = join(repo, 'skills', 'bot-identity', 'as-claude');

const has = (tool) => spawnSync('sh', ['-c', `command -v ${tool}`]).status === 0;
// The helper refuses to run without git and gh, so every test that gets past
// its argument checks needs them too.
const tools = ['bash', 'jq', 'openssl', 'git', 'gh'].every(has);

let scratch;
let config;
let bin;
let log;

beforeEach(() => {
  scratch = realpathSync(mkdtempSync(join(tmpdir(), 'agent-skills-as-claude-')));
  config = join(scratch, 'config');
  bin = join(scratch, 'bin');
  log = join(scratch, 'curl.log');
  mkdirSync(config, { mode: 0o700 });
  mkdirSync(bin);
});

afterEach(() => rmSync(scratch, { recursive: true, force: true }));

const configure = ({ owners = 'acme\n', keyMode = 0o600, ident = true } = {}) => {
  if (owners !== null) writeFileSync(join(config, 'owners'), owners);
  writeFileSync(join(config, 'app_id'), '12345\n');
  const key = join(config, 'key.pem');
  const gen = spawnSync('openssl', ['genrsa', '-out', key, '2048'], { stdio: 'ignore' });
  assert.equal(gen.status, 0, 'openssl genrsa failed');
  chmodSync(key, keyMode);
  if (ident) writeFileSync(join(config, 'bot_ident'), 'bot[bot]\n1+bot[bot]@users.noreply.github.com\n');
};

// A curl that answers the three calls the helper makes and logs each call's
// argv and stdin, so a test can see what reached the command line.
const stubCurl = () => {
  const stub = join(bin, 'curl');
  writeFileSync(
    stub,
    `#!/usr/bin/env bash
stdin=$(cat)
printf 'ARGV %s\\n' "$*" >> "${log}"
printf 'STDIN %s\\n' "$stdin" >> "${log}"
case "$*" in
  *"GET https://api.github.com/repos/"*"/installation"*) echo '{"id":7}' ;;
  *"POST https://api.github.com/app/installations/7/access_tokens"*) echo '{"token":"ghs_stubtoken"}' ;;
  *"DELETE https://api.github.com/installation/token"*) ;;
  *) echo "unexpected call: $*" >&2; exit 22 ;;
esac
`,
  );
  chmodSync(stub, 0o755);
};

const run = (args) =>
  spawnSync('bash', [helper, ...args], {
    encoding: 'utf8',
    env: {
      PATH: `${bin}:${process.env.PATH}`,
      HOME: scratch,
      AS_CLAUDE_DIR: config,
      GITHUB_TOKEN: 'should-not-leak',
    },
  });

test('no arguments prints usage', { skip: !tools }, () => {
  const r = run([]);
  assert.equal(r.status, 2);
  assert.match(r.stderr, /usage: as-claude/);
});

for (const slug of ['acme', 'acme/', '/widgets', 'acme/widgets/x', 'acme/../x', 'acme/..', '../widgets', 'acme/wid gets', 'acme/w;id']) {
  test(`refuses the malformed repository ${JSON.stringify(slug)}`, { skip: !tools }, () => {
    configure();
    const r = run([slug, 'true']);
    assert.equal(r.status, 2, r.stderr);
    assert.match(r.stderr, /bad repository/);
  });
}

test('refuses everything when the owners file is missing', { skip: !tools }, () => {
  configure({ owners: null });
  const r = run(['acme/widgets', 'true']);
  assert.equal(r.status, 1);
  assert.match(r.stderr, /missing .*owners/);
});

test('refuses everything when the owners file lists nobody', { skip: !tools }, () => {
  configure({ owners: '# nobody yet\n\n' });
  const r = run(['acme/widgets', 'true']);
  assert.equal(r.status, 2);
  assert.match(r.stderr, /owner 'acme' is not in/);
});

test('refuses an owner the owners file does not list', { skip: !tools }, () => {
  configure({ owners: 'acme\n' });
  const r = run(['evil/widgets', 'true']);
  assert.equal(r.status, 2);
  assert.match(r.stderr, /owner 'evil' is not in/);
});

test('refuses a key that others can read', { skip: !tools }, () => {
  configure({ keyMode: 0o644 });
  const r = run(['acme/widgets', 'true']);
  assert.equal(r.status, 1);
  assert.match(r.stderr, /readable by others/);
});

test('matches owners case-insensitively and ignores comments', { skip: !tools }, () => {
  configure({ owners: '# the maintainer\n  ACME  # org\n' });
  stubCurl();
  const r = run(['acme/widgets']);
  assert.equal(r.status, 0, r.stderr);
});

test('runs the command as the bot, keeps the bearer off argv, and revokes the token', { skip: !tools }, () => {
  configure();
  stubCurl();
  const r = run([
    'acme/widgets',
    'sh',
    '-c',
    'printf "%s|%s|%s|%s" "$GH_TOKEN" "${GITHUB_TOKEN-unset}" "$GIT_AUTHOR_NAME" "$GIT_COMMITTER_EMAIL"; exit 3',
  ]);
  assert.equal(r.status, 3, 'the command exit status passes through');
  assert.equal(r.stdout, 'ghs_stubtoken|unset|bot[bot]|1+bot[bot]@users.noreply.github.com');

  const calls = readFileSync(log, 'utf8');
  const argv = calls.split('\n').filter((l) => l.startsWith('ARGV '));
  assert.equal(argv.length, 3);
  assert.match(argv[0], /GET https:\/\/api\.github\.com\/repos\/acme\/widgets\/installation/);
  assert.match(argv[1], /POST https:\/\/api\.github\.com\/app\/installations\/7\/access_tokens/);
  assert.match(argv[1], /"repositories":\["widgets"\]/);
  assert.match(argv[2], /DELETE https:\/\/api\.github\.com\/installation\/token/);
  for (const line of argv) assert.doesNotMatch(line, /Bearer|ghs_stubtoken|eyJ/);
  assert.match(calls, /STDIN header = "Authorization: Bearer ghs_stubtoken"/);
});

test('git pushes through https and gh even from an SSH remote, keeping the caller git config', { skip: !tools || !has('git') }, () => {
  configure();
  stubCurl();
  const work = join(scratch, 'work');
  mkdirSync(work);
  assert.equal(spawnSync('git', ['init', '-q', work]).status, 0);
  assert.equal(spawnSync('git', ['-C', work, 'remote', 'add', 'origin', 'git@github.com:acme/widgets.git']).status, 0);
  const r = spawnSync(
    'bash',
    [
      helper,
      'acme/widgets',
      'sh',
      '-c',
      'git -C "$1" remote get-url --push origin; git config --get-all credential.helper | tail -1; git config --get credential.https://github.com.helper; git config --get caller.kept',
      'sh',
      work,
    ],
    {
      encoding: 'utf8',
      env: {
        PATH: `${bin}:${process.env.PATH}`,
        HOME: scratch,
        AS_CLAUDE_DIR: config,
        GIT_CONFIG_COUNT: '1',
        GIT_CONFIG_KEY_0: 'caller.kept',
        GIT_CONFIG_VALUE_0: 'yes',
      },
    },
  );
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(r.stdout.trim().split('\n'), [
    'https://github.com/acme/widgets.git',
    '', // the last general helper is the empty reset, which drops every configured one
    '!gh auth git-credential',
    'yes',
  ]);
});

test('refuses ssh even where a pushInsteadOf or GIT_ALLOW_PROTOCOL would route a push over it', { skip: !tools || !has('git') }, () => {
  configure();
  stubCurl();
  writeFileSync(
    join(scratch, '.gitconfig'),
    '[url "git@github.com:"]\n\tpushInsteadOf = https://github.com/\n[user]\n\tname = t\n\temail = t@example.com\n',
  );
  const work = join(scratch, 'work');
  mkdirSync(work);
  const git = (...a) => spawnSync('git', ['-C', work, ...a], { env: { ...process.env, HOME: scratch } });
  assert.equal(git('init', '-q').status, 0);
  assert.equal(git('commit', '-q', '--allow-empty', '-m', 'x').status, 0);
  assert.equal(git('remote', 'add', 'origin', 'https://github.com/acme/widgets.git').status, 0);
  const r = spawnSync('bash', [helper, 'acme/widgets', 'git', '-C', work, 'push', 'origin', 'HEAD:refs/heads/x'], {
    encoding: 'utf8',
    env: {
      PATH: `${bin}:${process.env.PATH}`,
      HOME: scratch,
      AS_CLAUDE_DIR: config,
      GIT_ALLOW_PROTOCOL: 'ssh:https',
      GIT_SSH_COMMAND: 'false',
    },
  });
  assert.notEqual(r.status, 0);
  assert.match(r.stderr, /transport 'ssh' not allowed/);
});

const gitRepo = (remote) => {
  const work = join(scratch, 'work');
  mkdirSync(work);
  assert.equal(spawnSync('git', ['init', '-q', work]).status, 0);
  assert.equal(spawnSync('git', ['-C', work, 'remote', 'add', 'origin', remote]).status, 0);
  return work;
};
const runIn = (work, args, env = {}) =>
  spawnSync('bash', [helper, 'acme/widgets', ...args], {
    cwd: work,
    encoding: 'utf8',
    env: { PATH: `${bin}:${process.env.PATH}`, HOME: scratch, AS_CLAUDE_DIR: config, ...env },
  });

test('refuses to run where a github.com remote URL carries credentials', { skip: !tools || !has('git') }, () => {
  configure();
  stubCurl();
  const work = gitRepo('https://x-access-token:ghp_stub@github.com/acme/widgets.git');
  const r = runIn(work, ['true']);
  assert.equal(r.status, 1);
  assert.match(r.stderr, /carries credentials/);
  assert.doesNotMatch(r.stderr, /ghp_stub/);
  // The same check reaches a repository named by a leading git -C.
  const r2 = spawnSync('bash', [helper, 'acme/widgets', 'git', '-C', work, 'status'], {
    cwd: scratch,
    encoding: 'utf8',
    env: { PATH: `${bin}:${process.env.PATH}`, HOME: scratch, AS_CLAUDE_DIR: config },
  });
  assert.equal(r2.status, 1);
  assert.match(r2.stderr, /carries credentials/);
});

test('clears unscoped and github.com-scoped extraheaders and refuses a path-scoped one', { skip: !tools || !has('git') }, () => {
  configure();
  stubCurl();
  const work = gitRepo('https://github.com/acme/widgets.git');
  const set = (k) => assert.equal(spawnSync('git', ['-C', work, 'config', '--add', k, 'AUTHORIZATION: basic c3R1Yg==']).status, 0);
  set('http.extraheader');
  set('http.https://github.com/.extraheader');
  const ok = runIn(work, ['git', 'config', '--get-urlmatch', 'http.extraheader', 'https://github.com/acme/widgets']);
  assert.equal(ok.status, 0, ok.stderr);
  assert.equal(ok.stdout.trim(), '');
  set('http.https://github.com/acme/widgets.extraheader');
  const r = runIn(work, ['true']);
  assert.equal(r.status, 1);
  assert.match(r.stderr, /http\.extraheader/);
});

// Not observable at run time: env(1) holds its arguments only until it execs,
// so a test of the child's parent would pass either way. The token reaches the
// command by export, never as an argument to env or any other program.
test('passes the token by export, never as a command argument', () => {
  const source = readFileSync(helper, 'utf8');
  assert.doesNotMatch(source, /^\s*env\b[^\n]*GH_TOKEN=/m);
  assert.match(source, /^export GH_TOKEN="\$token"/m);
});

test('refuses a credentialed insteadOf and pushInsteadOf in the user config', { skip: !tools || !has('git') }, () => {
  configure();
  stubCurl();
  const work = gitRepo('https://github.com/acme/widgets.git');
  for (const key of ['insteadOf', 'pushInsteadOf']) {
    writeFileSync(join(scratch, '.gitconfig'), `[url "https://x:SECRET@github.com/"]\n\t${key} = https://github.com/\n`);
    const r = runIn(work, ['true']);
    assert.equal(r.status, 1, key);
    assert.match(r.stderr, /carries credentials/, key);
    assert.doesNotMatch(r.stderr, /SECRET/, key);
  }
  // Also outside any repository, for a command that names the URL itself.
  for (const key of ['insteadOf', 'pushInsteadOf']) {
    writeFileSync(join(scratch, '.gitconfig'), `[url "https://x:SECRET@github.com/"]\n\t${key} = https://github.com/\n`);
    const r2 = spawnSync('bash', [helper, 'acme/widgets', 'true'], {
      cwd: scratch,
      encoding: 'utf8',
      env: { PATH: `${bin}:${process.env.PATH}`, HOME: scratch, AS_CLAUDE_DIR: config },
    });
    assert.equal(r2.status, 1, `${key}: ${r2.stderr}`);
    assert.match(r2.stderr, /carries credentials/);
    assert.doesNotMatch(r2.stderr, /SECRET/);
  }
});

test('a caller GIT_CONFIG_PARAMETERS cannot outrank the helper config', { skip: !tools }, () => {
  configure();
  stubCurl();
  const r = spawnSync(
    'bash',
    [helper, 'acme/widgets', 'sh', '-c', 'printf "%s|%s" "${GIT_CONFIG_PARAMETERS-unset}" "$(git config protocol.ssh.allow)"'],
    {
      cwd: scratch,
      encoding: 'utf8',
      env: {
        PATH: `${bin}:${process.env.PATH}`,
        HOME: scratch,
        AS_CLAUDE_DIR: config,
        GIT_CONFIG_PARAMETERS: "'protocol.ssh.allow'='always'",
      },
    },
  );
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stdout, 'unset|never');
});

test('refuses a header scoped to the clone URL with .git', { skip: !tools || !has('git') }, () => {
  configure();
  stubCurl();
  const work = gitRepo('https://github.com/acme/widgets.git');
  assert.equal(
    spawnSync('git', ['-C', work, 'config', 'http.https://github.com/acme/widgets.git.extraheader', 'AUTHORIZATION: basic c3R1Yg==']).status,
    0,
  );
  const r = runIn(work, ['true']);
  assert.equal(r.status, 1);
  assert.match(r.stderr, /http\.extraheader/);
});

test('leaves git no askpass or terminal prompt to fall back on', { skip: !tools || !has('git') }, () => {
  configure();
  stubCurl();
  const r = spawnSync(
    'bash',
    [helper, 'acme/widgets', 'sh', '-c', 'printf "%s|%s|%s|%s" "${GIT_ASKPASS-unset}" "${SSH_ASKPASS-unset}" "$GIT_TERMINAL_PROMPT" "$(git config core.askPass)"'],
    {
      cwd: scratch,
      encoding: 'utf8',
      env: {
        PATH: `${bin}:${process.env.PATH}`,
        HOME: scratch,
        AS_CLAUDE_DIR: config,
        GIT_ASKPASS: '/bin/echo',
        SSH_ASKPASS: '/bin/echo',
      },
    },
  );
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stdout, 'unset|unset|0|');
});

test('refuses a netrc entry git would send for github.com', { skip: !tools }, () => {
  configure();
  stubCurl();
  for (const entry of ['machine github.com login u password SECRET', 'machine API.GitHub.com login u password SECRET', 'default login u password SECRET', 'machine "github.com" login u password SECRET', 'machine github.com. login u password SECRET']) {
    writeFileSync(join(scratch, '.netrc'), `${entry}\n`);
    const r = run(['acme/widgets', 'true']);
    assert.equal(r.status, 1, entry);
    assert.match(r.stderr, /netrc has an entry for github\.com/, entry);
    assert.doesNotMatch(r.stderr, /SECRET/);
  }
  writeFileSync(join(scratch, '.netrc'), 'machine example.com login u password p\n');
  const ok = run(['acme/widgets', 'true']);
  assert.equal(ok.status, 0, ok.stderr);
});

test('ends a URL authority at ? and # as curl does', { skip: !tools || !has('git') }, () => {
  configure();
  stubCurl();
  const work = gitRepo('https://tok@github.com#@x/acme/widgets.git');
  const r = runIn(work, ['true']);
  assert.equal(r.status, 1);
  assert.match(r.stderr, /carries credentials/);
});

test('checks the URL inside a transport-helper remote', { skip: !tools || !has('git') }, () => {
  configure();
  stubCurl();
  const work = gitRepo('https::https://x-access-token:ghp_stub@github.com/acme/widgets.git');
  const r = runIn(work, ['true']);
  assert.equal(r.status, 1);
  assert.match(r.stderr, /carries credentials/);
  assert.doesNotMatch(r.stderr, /ghp_stub/);
});

test('reads :: as a transport helper only after scheme characters, as git does', { skip: !tools || !has('git') }, () => {
  configure();
  stubCurl();
  const bad = gitRepo('https://x-access-token:ghp_stub@github.com/acme/::/../widgets.git');
  const r = runIn(bad, ['true']);
  assert.equal(r.status, 1);
  assert.match(r.stderr, /carries credentials/);
  assert.doesNotMatch(r.stderr, /ghp_stub/);
  assert.equal(spawnSync('git', ['-C', bad, 'remote', 'set-url', 'origin', 'https://github.com/acme/::/../widgets.git']).status, 0);
  const ok = runIn(bad, ['true']);
  assert.equal(ok.status, 0, ok.stderr);
});

test('refuses credentials whatever spelling of the host a URL uses', { skip: !tools || !has('git') }, () => {
  configure();
  stubCurl();
  const work = gitRepo('https://github.com/acme/widgets.git');
  for (const url of [
    'https://x-access-token:ghp_stub@github%2ecom/acme/widgets.git',
    'https://x-access-token:ghp_stub@github.com./acme/widgets.git',
    'https://x-access-token:ghp_stub@example.com/acme/widgets.git',
  ]) {
    assert.equal(spawnSync('git', ['-C', work, 'remote', 'set-url', 'origin', url]).status, 0);
    const r = runIn(work, ['true']);
    assert.equal(r.status, 1, url);
    assert.match(r.stderr, /carries credentials/, url);
    assert.doesNotMatch(r.stderr, /ghp_stub/, url);
  }
});

test('finds the authority after one to three slashes, as curl does', { skip: !tools || !has('git') }, () => {
  configure();
  stubCurl();
  const work = gitRepo('https://github.com/acme/widgets.git');
  for (const url of [
    'https:///x-access-token:ghp_stub@github.com/acme/widgets.git',
    'https:/x-access-token:ghp_stub@github.com/acme/widgets.git',
    'https::https:///x-access-token:ghp_stub@github.com/acme/widgets.git',
  ]) {
    assert.equal(spawnSync('git', ['-C', work, 'remote', 'set-url', 'origin', url]).status, 0);
    const r = runIn(work, ['true']);
    assert.equal(r.status, 1, url);
    assert.match(r.stderr, /carries credentials/, url);
    assert.doesNotMatch(r.stderr, /ghp_stub/, url);
  }
});

test('checks a URL a branch names directly instead of a remote', { skip: !tools || !has('git') }, () => {
  configure();
  stubCurl();
  const work = gitRepo('https://github.com/acme/widgets.git');
  const cred = 'https://x-access-token:ghp_stub@github.com/acme/widgets.git';
  for (const key of ['branch.main.remote', 'branch.main.pushRemote', 'remote.pushDefault']) {
    assert.equal(spawnSync('git', ['-C', work, 'config', key, cred]).status, 0);
    const r = runIn(work, ['true']);
    assert.equal(r.status, 1, key);
    assert.match(r.stderr, /carries credentials/, key);
    assert.doesNotMatch(r.stderr, /ghp_stub/, key);
    assert.equal(spawnSync('git', ['-C', work, 'config', '--unset', key]).status, 0);
  }
  // A remote name there is fine.
  assert.equal(spawnSync('git', ['-C', work, 'config', 'branch.main.remote', 'origin']).status, 0);
  const ok = runIn(work, ['true']);
  assert.equal(ok.status, 0, ok.stderr);
});

test('checks legacy remotes in $GIT_DIR/remotes and $GIT_DIR/branches', { skip: !tools || !has('git') }, () => {
  configure();
  stubCurl();
  const work = gitRepo('https://github.com/acme/widgets.git');
  const files = [
    ['remotes', 'old', 'URL: https://x-access-token:ghp_stub@github.com/acme/widgets.git\nPush: refs/heads/main\n'],
    ['branches', 'older', 'https://x-access-token:ghp_stub@github.com/acme/widgets.git#main\n'],
  ];
  for (const [dir, name, body] of files) {
    mkdirSync(join(work, '.git', dir), { recursive: true });
    const path = join(work, '.git', dir, name);
    writeFileSync(path, body);
    const r = runIn(work, ['true']);
    assert.equal(r.status, 1, dir);
    assert.match(r.stderr, /carries credentials/, dir);
    assert.doesNotMatch(r.stderr, /ghp_stub/, dir);
    rmSync(path);
  }
  const ok = runIn(work, ['true']);
  assert.equal(ok.status, 0, ok.stderr);
});

test('checks the remotes of each submodule a push could recurse into', { skip: !tools || !has('git') }, () => {
  configure();
  stubCurl();
  const work = gitRepo('https://github.com/acme/widgets.git');
  const g = (...a) => spawnSync('git', a, { encoding: 'utf8', env: { ...process.env, HOME: scratch } });
  const lib = join(scratch, 'lib');
  assert.equal(g('init', '-q', lib).status, 0);
  assert.equal(g('-C', lib, '-c', 'user.name=t', '-c', 'user.email=t@example.com', 'commit', '-q', '--allow-empty', '-m', 'x').status, 0);
  const add = g('-C', work, '-c', 'protocol.file.allow=always', 'submodule', 'add', '-q', lib, 'lib');
  assert.equal(add.status, 0, add.stderr);
  const ok = runIn(work, ['true']);
  assert.equal(ok.status, 0, ok.stderr);
  assert.equal(g('-C', join(work, 'lib'), 'remote', 'set-url', 'origin', 'https://x-access-token:ghp_stub@github.com/acme/lib.git').status, 0);
  const r = runIn(work, ['true']);
  assert.equal(r.status, 1);
  assert.match(r.stderr, /carries credentials/);
  assert.doesNotMatch(r.stderr, /ghp_stub/);
});

test('reads a bot_ident whose last line has no newline', { skip: !tools }, () => {
  configure();
  stubCurl();
  writeFileSync(join(config, 'bot_ident'), 'bot[bot]\n1+bot[bot]@users.noreply.github.com');
  const r = run(['acme/widgets', 'sh', '-c', 'printf %s "$GIT_COMMITTER_EMAIL"']);
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stdout, '1+bot[bot]@users.noreply.github.com');
});

test('refuses a key whose ACL may grant others read', { skip: !tools }, () => {
  configure();
  const ls = join(bin, 'ls');
  writeFileSync(ls, '#!/usr/bin/env bash\necho "-rw-------+ 1 u g 1675 Jan  1 00:00 $2"\n');
  chmodSync(ls, 0o755);
  const r = run(['acme/widgets', 'true']);
  assert.equal(r.status, 1);
  assert.match(r.stderr, /readable by others/);
});

test('revokes the token when only checking access', { skip: !tools }, () => {
  configure();
  stubCurl();
  const r = run(['acme/widgets']);
  assert.equal(r.status, 0, r.stderr);
  assert.match(readFileSync(log, 'utf8'), /DELETE https:\/\/api\.github\.com\/installation\/token/);
});
