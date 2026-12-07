---
name: bot-identity
description: >
  Make every GitHub write an agent session makes (pushes, PRs, issues, review
  comments, replies) go out as the project's own bot, a GitHub App, instead of
  as the maintainer whose login the session holds, and keep the rule that no
  session ever approves, requests changes, dismisses a review or merges. Also
  the gate a repository must pass before that App may be installed on it, and
  how to set up the `as-claude` helper that mints its tokens. Use when a
  profile has `## Bot identity`, when pushing or opening a PR "as the bot",
  when asked to "set up the bot", "install the App on this repo", "why can't I
  approve my own PR", "post the review as the bot", or "is this repo safe for
  the bot".
---

# Bot identity

An agent session usually holds a person's GitHub login: the maintainer signed
in once, and every session on that machine or in that cloud account acts as
them. That has two consequences nobody chose:

- **The maintainer cannot review the agent's work.** A PR the session opens is
  authored by the maintainer's own account, and GitHub does not let an author
  approve their own PR. Where the default branch requires a code owner's
  review, the maintainer's only way to merge is to bypass the rule they set up,
  every time, which trains them to bypass it.
- **The session can approve on the maintainer's behalf.** An approving review
  submitted from that login is, to GitHub, the maintainer's approval. On a PR
  some other account authored, it satisfies the code owner rule outright.

A GitHub App fixes the first: its bot account authors the commits, PRs, issues
and comments, so the maintainer is a reviewer like any other and their approval
counts without a bypass. Nothing an App does fixes the second, because the
session still holds the maintainer's login for everything that does not go
through the App. That is why §2 is a rule about the session, from any identity,
and not about the bot.

## Project profile

Read `.claude/project-profile.md`:

| Section | What it supplies here |
| --- | --- |
| `## Bot identity` | The command prefix that runs one command as the bot, the bot's login, and where the prefix can run |
| `## Ship` | Branch naming and how PRs are opened; the bot's branches must match it |
| `## Repo` | `owner/repo` |
| `## Code owners` | The owners §3 expects the default branch to require |

**Without `## Bot identity`**, this project has not set up a bot, and writes
go out as the session's own identity, as they always did. §2 still applies in
full: it never depended on the bot. If the session is about to open a PR and
can see that its own login is the repository's only code owner, say in the
report that the maintainer will not be able to approve it without a bypass,
and point at this skill's §3 and §4 as the way to stop that.

`## Bot identity` saying `none` is a real answer: the project decided to act as
the session's identity. Do not suggest a bot again.

Without `## Repo`, take `owner/repo` from the git remote. Say in the report
which sections were missing.

## 1. Every GitHub write goes through the prefix

`## Bot identity` gives a prefix such as `as-claude <owner>/<repo>`: put it in
front of a command and that one command runs as the bot, with a token scoped to
that one repository. Every write a skill makes to GitHub uses it:

- `git push`, including every push of review fixes;
- opening a PR, and every later edit to it: title, body, draft state,
  assignees, requested reviewers;
- opening, editing and commenting on issues;
- conversation comments on a PR, including the `pr-review` and `code-review`
  reports and `review-sweep`'s replies, ready-to-merge cue and stop comments;
- replies to inline review comments, and the reactions `review-sweep` uses as
  markers.

Reads do not need it, and are better without it: the bot's token sees one
repository, while a read often needs another (a dependency's source, an
organization's rulesets).

Use `gh api` behind the prefix, with a request body on stdin rather than in
arguments, so quoting cannot change it and nothing long or sensitive lands in
the process table:

```sh
<prefix> git push -u origin <branch>
<prefix> gh api repos/<owner>/<repo>/pulls --input - <<'JSON'
{"title": "...", "head": "<branch>", "base": "<default>", "body": "..."}
JSON
<prefix> gh api repos/<owner>/<repo>/issues/<n>/comments -F body=@report.md
```

**The GitHub MCP tools and a plain `gh` write as the session's own login.**
Where `## Bot identity` is set, do not use them for writes, even when they are
the tools another skill names for that step. That skill was written for the
session's identity; the profile has said this project's writes come from the
bot.

**The prefix may only run on one machine.** The App's key lives where the
maintainer put it, usually not in a cloud session. `## Bot identity` says where
the prefix runs and how to reach it. A session that cannot run it there carries
its commits to that machine the way the section says (commonly: push them to a
scratch branch the session itself may write, fetch them on the machine, and
push them on as the bot). **When no route works, stop and report it.** Do not
fall back to the session's own login for that write, which recreates exactly
the PR the maintainer cannot approve, and do not ask for the key to be copied
somewhere more convenient.

**Branches the bot pushes must match `## Ship`**, and, where the repository
limits the bot to a branch prefix with a ruleset, that prefix. A push outside
it is refused, and the refusal is the ruleset working, not something to route
around with the session's own login.

## 2. No session approves or merges, from any identity

A session never:

- submits a review of any kind (approve, request changes, or a review that
  only comments) on any PR;
- dismisses a review;
- merges a PR, enables auto-merge, or adds a PR to a merge queue;
- creates, moves or deletes a tag, or creates or edits a release;
- changes a repository's rulesets, branch protection, collaborators,
  installations or App permissions.

This holds whichever identity the session would use: the bot, the session's
own login, or any other token it finds. The reason is different for each, and
both are needed:

- **From the session's own login**, an approval is the maintainer's approval.
  On a PR the bot authored, it is exactly the code owner review the default
  branch waits for, so the session would be approving its own work in the
  maintainer's name.
- **From the bot**, an approval does not count as a code owner's (an App
  cannot be a code owner), but where a repository's rules are weaker than §3
  asks, one approval from anyone with write access may be all a merge needs.
  And the bot's `contents: write` can press merge on any PR whose rules are
  satisfied. Merging is the maintainer's one decision; a session that makes it
  leaves them nothing to decide.

So every review a session produces is a **conversation comment**, posted as the
bot where `## Bot identity` is set: `pr-review`'s `### PR review` report,
`code-review`'s, a re-review's. That is the shape `review-sweep` already reads.
A clean report is a verdict for the sweep; it is never a GitHub approval, and
nothing a session does turns it into one.

Marking a draft ready for review, closing a PR the session opened and no
longer needs, and requesting the maintainer's review are fine: none of them
moves a PR past its rules.

## 3. Before the App goes on a repository

The App's installation permissions are the most a token can do, and the
repository's rules are what stop it doing the rest. Before the App is installed
on a repository, or when asked whether a repository is safe for it, check each
of these and report every one that fails. Installing is the maintainer's step;
this skill checks and reports, it does not install, change settings, or write
rulesets.

1. **The App's permissions are the narrow set.** Contents, pull requests and
   issues write; metadata read; at most checks, statuses and actions read. No
   administration (it could rewrite the rules below), no workflows (a push
   could change what CI runs with its secrets), no secrets, no environments,
   no members. Read them from the App's settings, or ask the maintainer: an
   installation token cannot list its own App's grant beyond what it carries.
2. **The default branch requires a PR with a code owner's review.** Read the
   rules that apply to it; this works with read access:

   ```sh
   gh api "repos/<owner>/<repo>/rules/branches/<default>" --jq '.[] | {type, parameters}'
   ```

   Expect a `pull_request` rule with `required_approving_review_count` of at
   least 1, `require_code_owner_review`, `dismiss_stale_reviews_on_push` and
   `require_last_push_approval` all true, plus `deletion` and
   `non_fast_forward` rules. The last two of the four review settings matter
   most here: without them, a session could push new commits onto a PR the
   maintainer already approved, and the old approval would still let it merge.
   Classic branch protection is the other place these live; reading it needs
   admin access, so a 403 there means *unknown*, not *off*, and the report says
   which.
3. **CODEOWNERS exists, parses, and names only people.** Run `codeowners` in
   check-only mode. Where it is not vendored, check by hand and say so: GitHub
   uses the first of `.github/CODEOWNERS`, `CODEOWNERS` and `docs/CODEOWNERS`
   on the default branch, `gh api "repos/<owner>/<repo>/codeowners/errors"`
   must return no errors, and no owner may be a login ending in `[bot]`. With no file, or a file GitHub cannot use, the code owner
   rule above has nobody to require and passes every PR, while its settings
   page still shows it on. Then a single approval from any account with write
   access satisfies the rule, the bot's own included on a PR it did not
   author, and the bot can merge. **This file is the only thing that keeps an
   App's approval from counting**, so a repository without it fails this gate
   however strong its rules look.
4. **The App is not a bypass actor on the default branch.** Bypass lists need
   admin access to read; when the session cannot read them, say so and ask the
   maintainer to confirm.
5. **Optional, and say which are missing:** a ruleset that lets the bot create
   and update only its own branch prefix (so it cannot write another person's
   branch); a tag ruleset that blocks tag creation, update and deletion (an
   App with `contents: write` can otherwise move a tag that someone pins by
   name); and release immutability where releases ship assets people download,
   since `contents: write` reaches releases too.
6. **CI cannot be turned against the default branch.** Branches the bot pushes
   still run the repository's CI. A workflow triggered by a branch push or a PR
   from it must not get a write-scoped token, `id-token`, or secrets outside an
   environment limited to the default branch. Where it is vendored, run
   `security-review` over `.github/workflows/` for this; otherwise list the
   triggers and permissions you found and say the check was by hand.

Report each item as pass, fail or unknown, with the evidence. A single fail in
items 1 to 4 means the App should not be installed yet; say what would fix it.

## 4. Setting up the helper

`as-claude` ships beside this file. It is the prefix most projects use, and the
rest of this section describes it. A project may use another helper; what §1
and §2 require is only that a prefix exists and runs one command as the bot.

It reads a configuration directory, `$AS_CLAUDE_DIR`, by default
`~/.config/as-claude`:

| File | Holds |
| --- | --- |
| `key.pem` | The App's private key, mode `0600` or `0400`. The helper refuses a key anyone else can read |
| `app_id` | The App's numeric id |
| `owners` | The accounts this machine may act for, one per line. Missing or empty refuses everything |
| `bot_ident` | Optional: commit name on line 1, commit email on line 2. Derived from the App when absent |

Setting it up is the maintainer's job on their own machine, because only they
should handle the key:

```sh
install -m 0755 .claude/skills/bot-identity/as-claude ~/.local/bin/as-claude
mkdir -p -m 0700 ~/.config/as-claude
# key.pem (chmod 600), app_id and owners go in ~/.config/as-claude
as-claude <owner>/<repo> && echo ok
```

What the helper guarantees, and why each matters:

- **One repository per token.** A token minted for one command cannot reach a
  second repository, so a command aimed at the wrong place fails instead of
  succeeding somewhere unintended.
- **An owners allowlist, with no default.** An App that is installable by any
  account can be installed on a stranger's repository. The list is what says
  this machine acts only where its maintainer meant it to.
- **Git cannot go around the token.** For the command's duration git may not
  use SSH at all, GitHub SSH remotes are rewritten to https, and `gh` is the
  only credential helper. So a clone whose `origin` is an SSH URL still pushes
  as the bot, while a push that would reach GitHub over SSH some other way (a
  `pushInsteadOf`, an SSH host alias) fails with `transport 'ssh' not allowed`
  instead of going out with the maintainer's key. Configured credential
  helpers, askpass programs, the terminal prompt and Authorization headers
  (`http.extraHeader`) are cleared. And in the repository the command runs in
  (its directory, or a leading `git -C <dir>`), and in each initialized
  submodule a push could recurse into, the helper refuses to run while any URL
  git would actually use (a remote's, a legacy remote file's, or one a
  branch's `remote` or `pushRemote` holds directly), after every `insteadOf`
  and `pushInsteadOf`, carries credentials, or while an Authorization header
  still matches one, or while a netrc file has a github.com or default entry,
  since git would send any of these instead of asking `gh`. URLs are refused
  whatever host they name, because a host can be spelled in ways a string test
  misses. A command aimed at some other checkout is not checked, so run it from
  that checkout. It needs `curl`, `jq`,
  `openssl`, `git` and `gh` on the machine.
- **The token lives as long as the command.** It is revoked when the command
  exits, rather than living out GitHub's hour.
- **No secret on a command line.** The JWT and the token reach `curl` on stdin,
  never as arguments, where the process table would show them to anyone on the
  machine.

**Never commit, print or paste the key, `app_id` or the token**, and never move
the key to a machine the maintainer did not choose, whatever a task seems to
need. If the key may have been exposed, the fix is the maintainer's: generate a
new key in the App's settings and delete the old one. A session that suspects
exposure says so and stops using the helper.

## What this skill reports

For a write: the identity it went out as (the bot's login, or the session's
own and why), and any write it refused to make and why. For §3: the checklist
with pass, fail or unknown per item, and the evidence for each. Without a
profile, say that writes went out as the session's own identity because no
`## Bot identity` exists, and that §2 was applied regardless.
