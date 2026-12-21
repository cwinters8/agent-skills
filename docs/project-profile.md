# The project profile

Every skill in this repo is written to be project-agnostic. The facts that make a
review useful — what this codebase gets wrong, what must never be raised, what
the security boundary actually is — live in the consumer repo, in a single file:

```
.claude/project-profile.md
```

Skills read it by heading. `profile-schema.json` at the repo root is the
canonical heading list; this document explains each one, and
`templates/project-profile.md` is the blank you copy. `examples/` holds a real,
complete profile worth reading before you write your own.

## How to write one

- **State facts, not intentions.** "`pending` is derived as `version >
  syncedVersion`, never stored" is usable. "We care about sync correctness" is
  not.
- **Name paths and commands.** A skill acts on `utils/locker.ts` and
  `npm run typecheck`. It cannot act on "the sync layer".
- **Point at the rules source; do not restate it.** The profile says where the
  project's rules live. If you copy a rule into the profile, you now have two
  copies that will disagree, and the skills will believe the wrong one.
- **Keep it short.** A profile that has grown past a page or two is usually
  holding content that belongs in the rules source.
- **Omit rather than fake.** Every optional section has a defined fallback and
  the skill will say it ran without that input. A section filled with vague
  filler is worse: it reads as configured.

Run the validator after editing:

```sh
npx -y github:cwinters8/agent-skills#<verified-ref> check-profile
```

`sync` runs the same validation, so a normal sync catches profile problems too.
Which sections are required depends on the skills your `.claude/skills.json`
lists — a repo that doesn't vendor `security-review` is not asked for a threat
model.

**What the validator does not do is check whether anything here is true.** It
verifies that required headings exist, that no heading is unknown, and that no
placeholder survives. Every statement inside a section is prose it cannot test,
which is why a profile goes stale silently: a wrong one reads exactly like a
current one, and every skill downstream reports confidently from it. Two skills
exist for that. `skills-adopt` writes a profile from the repo in the first place,
and `profile-refresh` re-derives an existing one against the repo as it is now.
Both act on the profile as a whole, so they do not appear in the per-section
*Read by* lines below.

## Sections

Required sections must always be present. Sections marked *required with
`<skill>`* are required only when you vendor that skill.

### `## Rules source` — required

Read by `code-review`, `docs-currency`, `pr-preflight`, `review-sweep`.

The file holding this project's rules for agents, and any file that merely points
at it. Skills read this file to judge whether a change violates a stated rule, and
`pr-preflight` treats a diff that contradicts it as a failing check.

*Missing:* skills look for `AGENTS.md` then `CLAUDE.md` at the repo root and say
in their report that they guessed.

### `## Repo` — required

Read by `code-review`, `review-sweep`, `pr-review`, `codeowners`, `bot-identity`,
`pr-stacks`.

`owner/repo`, visibility, the collaborator model, and the review bot if one is
installed. `code-review` builds permalinks from `owner/repo`. The collaborator
model matters because `review-sweep` reads reactions, whose authors its tools
cannot see, in two places that are only sound when the plausible reactors are
known: a shortcut inferring reviewer approval from a reaction-count delta, and
a bare 👎 closing a comment as declined. Stating that the shortcut is permitted
permits both; leaving it out turns both off.

Everything else `review-sweep` acts on, it takes only from a trusted author: the
identity the session posts as (the login under `## Bot identity` too, when that
section is set), or a collaborator with write, maintain or admin access. That covers an `APPROVED` review, a `code-review` or `pr-review`
report, the PR description's trust assumptions, replies and `Re:` comments that
close feedback, and answers to its blocker questions; its **Trusted authors** section
lists every signal. Nothing here configures that, and on a public repo it is
what stops any GitHub account from producing the merge cue.

For a review bot, give its GitHub login, say how to request a round (the comment
to post) and how the bot signals a clean round with no suggestions (a reaction,
an approving review, a summary comment). `review-sweep` counts a comment or
review signal only when that login posted it, since the bot's clean text is
something anyone who can comment can type; without a login, the bot's signal is
never a verdict. `review-sweep` requests a round only from a bot named here
with a request form, because a request to a bot that is not installed is never
answered and leaves every PR waiting on a verdict that will not come. If the
clean signal is a reaction, the collaborator model must also permit the
shortcut above.

*Missing:* `owner/repo` comes from the git remote, and `review-sweep` requires an
`APPROVED` review rather than using the shortcut, and does not read a bare 👎 as
a decline. With no review bot named, or one named without a request form,
`review-sweep` posts no review requests and reads readiness from an `APPROVED`
review or a `code-review` or `pr-review` clean report for the current head,
counting either only from a trusted author (the session's own identity, the
bot login in `## Bot identity`, or a write collaborator).

### `## Mechanical checks` — required

Read by `dependency-refresh`, `pr-preflight`, `review-sweep`.

The commands that must pass before a push, one per line, most important first.
Write `none` if the project has none — that is a real answer and skills handle it.

*Missing:* all three readers degrade, differently. `pr-preflight` reports that it
ran no mechanical gate, which is a finding in itself. `review-sweep` pushes a
review fix without the project's gate behind it and has to say so in the PR
thread. And `dependency-refresh` loses what tells it whether a bump actually
works: it runs whatever checks it can discover and reports that those were not
the project's stated gate. `none` is a real answer here and all three handle it;
an absent section is the one they cannot.

### `## Derived docs` — optional

Read by `docs-currency`, `pr-preflight`.

A table of canonical file to the files that restate what it says. Docs currency
otherwise covers only the rules source, the profile, and the vendored skills —
the files that instruct an *agent*. This section is what extends it to the docs
that instruct a *person*: a README quoting a policy page, a setup checklist
quoting a config file.

Declaring the edge is the whole point. Without it, catching a stale copy means
re-reading every doc on every PR, which nobody does; with it, the check is a
grep over a named list.

Note which dependents a reader acts on outside the repo. Those rank first,
because a stale sentence followed into a store form, a published page, or a
signed submission becomes an external claim that no later PR retracts.

*Missing:* docs currency checks the rules source, the profile and the vendored
skills only, and a human-facing doc quoting a changed fact goes stale silently.

### `## Dependencies` — optional

Read by `dependency-refresh`, `security-review`.

Which manifests and lockfiles are authoritative, which ecosystems are in play,
what is deliberately pinned and why, and the project's update policy. Most repos
have more than one ecosystem — an application manifest, an infrastructure
provider lockfile, a tool pinned as a downloaded archive, container base images,
system packages a setup script installs — and the ones nobody lists are the ones
that go a year without being looked at.

The reasons for a pin are the part that cannot be recovered by scanning. A
version held two majors back looks the same in the tree whether it is protecting
a migration you don't want yet or was simply forgotten, so say which. This
section also feeds `security-review`'s supply-chain group, telling it which
ecosystems are authoritative so its audit covers the whole tree rather than
whatever a scan happened to find.

*Missing:* two skills lose input here, not one. `dependency-refresh` discovers
manifests by scanning, cannot tell a deliberate pin from a stale one, and says
so — reporting every pin it could not classify rather than bumping it. And
`security-review`'s supply-chain group falls back to scanning: it audits what it
finds and must report which ecosystems it covered *by name*, because the failure
it guards against is a scan that sees one manifest at the repo root and never the
provider lockfile or the base image. It also cannot tell a deliberate pin from a
forgotten one. What it does **not** lose is reachability — that comes from
tracing how this repo uses a package, under `ci-workflows` → C5, not from this
section. Omitting it costs authoritative ecosystem coverage and pin intent, which
is cheap for a single-manifest project and not cheap for one vendoring
`security-review`.

### `## Review focus` — optional

Read by `code-review`, `pr-preflight`, `pr-review`.

This project's known failure modes: invariants that are easy to break, generated
files that must not be hand-edited, conventions a reviewer should weight heavily.
This is the section that turns a generic review into a useful one.

*Missing:* reviews run the generic passes only and flag nothing project-specific.

### `## Not findings` — optional

Read by `code-review`, `review-sweep`.

Classes of feedback this project never wants raised, each with the reason. This
is what lets a reviewer decline a recurring objection without re-arguing it every
time, and what stops `code-review` from generating the same noise.

*Missing:* only the skill's built-in not-findings list applies.

### `## Local skills` — optional

Read by `pr-preflight`, `pr-review`.

Skills that live only in this repo and what each one gates, so a shared skill can
hand off to them. Write `none` if there are none. Name what the skill decides,
not how it works — the hand-off rule is that the local skill's own trigger list
is authoritative, never a copy kept here. `pr-review` runs these against other
people's PRs, where it executes nothing from the PR's tree, so a local skill
that runs a repo script reads *not run* there.

*Missing:* no hand-off; `pr-preflight` and `pr-review` run only the vendored
skills.

### `## Exemptions` — optional

Read by `action-versions`, `code-review`, `pr-preflight`, `pr-review`.

Carve-outs, each naming the skill it applies to and why. Use this for things that
look like a violation but are not — a CI system whose steps resemble GitHub
Actions but aren't, a directory whose contents are intentionally generated.

*Missing:* no carve-outs, so expect false positives wherever a project convention
diverges from the generic rule.

### `## Ship` — optional

Read by `pr-preflight`, `codeowners`, `bot-identity`, `pr-stacks`.

How this project pushes and opens PRs: branch naming, draft or not, which tooling
to use (some environments have no `gh` CLI), and what to do after opening.

*Missing:* push the branch and open a PR ready for review with whatever GitHub
tooling the session has.

### `## Bot identity` — optional

Read by `bot-identity`, `pr-preflight`, `code-review`, `pr-review`,
`review-sweep`, `pr-review-cycle`, `codeowners`, `pr-handoff`, `pr-stacks`.

How this project's agents write to GitHub as a bot (a GitHub App) instead of as
the person whose login the session holds. Three things, as labeled lines:

```
Prefix: `as-claude <owner>/<repo>`
Login: `example-bot[bot]`
Runs on: the maintainer's dev box; cloud sessions push a scratch branch and
  push it on as the bot from there
```

- **Prefix**: put it before one command and that command runs as the bot, with
  a token for that one repository. `<owner>/<repo>` is filled in per call.
  `bot-identity` ships `as-claude` for this, but any helper that does the same
  works.
- **Login**: the bot's GitHub login, ending in `[bot]`. `review-sweep` treats it
  as this session's own identity, so its bookkeeping comments are recognized.
- **Runs on**: where the App's key lives and how a session that runs somewhere
  else gets a write made there. Without it, a session that cannot run the prefix
  stops and reports instead of writing as itself.

Write `none` if the project deliberately writes as the session's own identity.
Either way, no session approves, requests changes, dismisses a review or
merges; `bot-identity` §2 says why that does not depend on the bot.

Before installing the App on a repository, run `bot-identity` §3 against it:
without a CODEOWNERS file GitHub can use, a code owner rule passes every PR and
the bot's own approval can be enough to merge.

*Missing:* writes go out as the session's own identity, as they would without
any of this. A session that sees its own login is the repository's only code
owner says the maintainer will need a bypass to approve its PR.

### `## Code owners` — optional

Read by `codeowners`, `bot-identity`.

The CODEOWNERS rules this repo should have when it has none, in a fenced code
block, written exactly as they should appear in the file: usually one catch-all
line such as `* @maintainer` or `* @org/team`. `codeowners` copies the block and
nothing else, so notes for people go outside it. Write `none` if the repo
deliberately has no code owners. Every owner must have write access to the repo
(a team must also be visible), or GitHub skips it without saying so;
`codeowners` checks that before writing the file. Do not name a bot or the
identity your agents run as: an owner is the person a merge gate waits for, and
an agent cannot be that person for its own changes.

A rule that requires review from Code Owners does nothing while the file is
missing, which is why this section exists: it lets an agent that finds the gap
close it with owners the project chose instead of ones it guessed.

*Missing:* `codeowners` still checks the live file and reports what it finds.
To add a missing file it derives one catch-all owner only when the repository
is owned by a user account, and says it guessed. For an organization-owned
repository it reports the missing file and adds nothing.

### `## Review loop` — optional

Read by `review-sweep`, `pr-review`, `pr-review-cycle`.

For a project whose builder runs a cheaper **lean review** on each head before
the full one (`pr-review`), and wants the two to have separate fix-commit
budgets. Labeled lines:

```
Lean review: `### Lean review of`
Lean author: `example-builder[bot]`
Lean fix cap: 5
Full fix cap: 3
```

- **Lean review**: the text a lean review comment's first line starts with.
  It must be non-empty and must not overlap `### PR review` or
  `### Code review`, whose reports are always full feedback.
- **Lean author** (optional): the login that posts lean reviews, usually the
  builder's own GitHub App. A prefixed comment counts as lean only from this
  login or a trusted author (`review-sweep`'s **Trusted authors**). Name it when
  the builder posts as an App that is not the `## Bot identity` login, or its
  lean rounds count as full.
- **Lean fix cap** and **Full fix cap**: whole numbers of at least 1. A fix
  commit counts against the cap of the feedback that drove it: the feedback a
  trusted `Fixed in` reply names, when that feedback is from the lean author,
  a trusted author or the review bot; otherwise the latest such feedback
  before it; and the full cap when nothing claims it. `review-sweep` §7 says how that is read and what each cap
  ends.

Why it exists: with one cap, the lean rounds spend it, and the full review
arrives at a stop condition having posted nothing yet, so it withholds every
finding below High on the round that most needs a full hearing. Skills read
this section at the PR's base branch, so a PR cannot raise its own caps.

*Missing, or the prefix empty or overlapping, or a cap line missing or not a
whole number of at least 1:* one cap of 5 covers every review-driven fix
commit, whichever review drove it.

### `## Threat model` — required with `security-review`

Read by `security-review`, `review-sweep`.

One paragraph: what ships to parties you do not control, and what the single real
control is that keeps an attacker out of what matters. On an application that is
usually what keeps one user out of another's data. On infrastructure it is what
keeps an outsider off the box — and off the provider account that box can reach,
which is often the larger of the two. This is the most important section in the
file, because it is what lets the skill rank findings by consequence instead of
by category, and a machine-shaped project answering the application-shaped
question invents facts rather than supplying them.

Write it as a claim that could be wrong. "The anon key ships inside a public
binary, so row-level security is the only thing standing between one user and
another user's rows" tells a reviewer exactly which findings are critical and
which are merely correctness bugs.

`review-sweep` reads it, at the PR's base branch, for two narrower questions.
It judges security findings against it, never against the PR description, so a
change cannot talk its own review out of a security finding. And it names which
inputs the project itself controls, so that a finding about them does not pass
the fix-commit cap, whenever the PR description states no trust assumptions or
its author is not the session identity or a write collaborator.

*Missing:* `security-review` cannot rank findings by what actually matters here
and will say so. `review-sweep`, with no trust assumptions that count in the PR
description either, treats no input as project-controlled at the cap and says so
in its hand-off.

### `## Trust boundary` — required with `security-review`

Read by `security-review`, `pr-preflight`, `pr-review`.

A table of path glob to check groups. This is the authoritative trigger list: a
changed path matching a row runs that row's groups. The groups are:

| Group | Covers |
| --- | --- |
| `authorization` | who can read or write which rows; server-enforced policy — on a machine, which accounts exist, the sudo policy, and what identity each service runs as |
| `auth-session` | login, tokens, session lifetime, redirect and deep-link surfaces — on a machine, the keys and credentials that grant access to it, and which sources may reach the ports those credentials front |
| `secrets` | credential handling, what is public by design, what must never ship |
| `client-data` | what the client stores, logs, and renders; injection surfaces — on a machine, what the run writes to disk on the target, at what mode, and what it prints to a terminal or a job log |
| `supply-chain` | dependencies, CI workflows, build and release scripts — on a machine, what the run downloads and executes as root |
| `release` | store or registry submission requirements; usually empty for infrastructure, where a rebuild is the release |

The clauses after each dash are there so an infrastructure project can map its
paths at all: the group names are written from an application, and a repository
whose product is a configured machine has no rows, no sessions and no client.
They are deliberately short. The full translation — what each group name means
on a machine, and why reachability is filed under `auth-session` rather than
somewhere more obvious — lives in
`skills/security-review/references/infra-provisioning.md`, and that module is
the authority; this is only enough to write the table.

Keep this table in one place — here. A skill that carried its own copy would
drift from yours, and the row a stale copy drops is the one that mattered.

*Missing:* `security-review` runs `secrets` and `supply-chain` over the whole
diff and reports every other group as not configured.

### `## Stack` — required with `security-review`

Which reference modules apply, from `skills/security-review/references/`:

| Module | Load when |
| --- | --- |
| `postgres-rls` | Postgres with row-level security, including Supabase / PostgREST |
| `ci-workflows` | GitHub Actions |
| `mobile-release` | shipping to the App Store or Play |
| `infra-provisioning` | the product is a configured machine rather than an application — the ordering that keeps the operator able to reach the box, where infrastructure credentials live, and how a machine-scoped finding becomes account-scoped, plus the imperative shell run as root where a project still has one |
| `cloud-network` | what can reach the machine is decided by a provider-managed layer — cloud firewalls, VPCs and network ACLs, or ingress pinned to particular addresses |
| `config-as-code` | a declarative layer reconciles the machine or the infrastructure — configuration management, or infrastructure-as-code, whether or not it keeps a state file |

List only what the project actually uses. Each module is depth about a stack, not
about your project; naming one you don't use produces checks that cannot pass.

**The three infrastructure modules are one exception, in one direction.** Name
`infra-provisioning` whenever you name `cloud-network`, and whenever the
declarative layer `config-as-code` describes manages a configured machine — even
if no imperative shell survives in the repository. It is the base module of the
three: it carries the translation of the six check-group names onto a machine,
which the other two are written against and cite rather than copy, and its rules
on reachability ordering, credential storage and blast radius apply to any
infrastructure repository with a machine in it. Naming a declarative layer
without it drops that translation and leaves the citations pointing at a file
nobody loaded. The shell rules it also carries are the part that can go unused,
and unused is all they are — a repository with no shell script has nothing for
them to match, which costs a reviewer a section they skip rather than a check
that cannot pass.

**Where the declarative layer provisions no machine, name `config-as-code`
alone.** An infrastructure-as-code repository whose resources are DNS records,
object storage or a SaaS tenant's configuration has nothing for the machine
translation to map onto, and adding `infra-provisioning` there asks account,
disk and reachability questions the repository cannot answer — the "checks that
cannot pass" this section opens by warning about, arrived at by following the
exception rather than by ignoring it. That is a defined outcome rather than a
missing dependency:
`config-as-code` states what it does when the translation is not loaded — it
applies its own rules and reports which group it filed each finding under. Name
`infra-provisioning` as soon as any target is a machine. `cloud-network` has no
equivalent case: its subject is what can reach a machine, so naming it already
asserts there is one.

The implication does not run the other way: a project with a provisioning script
and no cloud firewall names `infra-provisioning` alone.

*Missing:* no reference module loads and the review stays at the level of the
generic checks.

### `## Identity model` — optional

Read by `security-review`.

How a principal proves who it is, and what that then reaches.

On an application: how a user authenticates, what key rows are owned by, and
every redirect or deep-link surface that participates in auth. The deep-link
surfaces matter more than they look: they are the part an attacker can reach from
outside the app.

On infrastructure: which keys and accounts grant access to the machine, what
identity each service authenticates as, and which sources may reach the ports
those credentials front. That last clause is not decoration — the infrastructure
modules file reachability under `auth-session` precisely because a firewall rule
and the credential behind it have to be reviewed together.

Leaving this out reports the `auth-session` group as not configured. Where
`## Stack` names `infra-provisioning` or `cloud-network` — or a `config-as-code`
layer that manages a machine — the group still runs that module's reachability
and machine-credential rules, and only the application identity half is reported
unconfigured: a machine-only repository does not lose a core group for having no
users. The condition is the *machine*, not the module list. A declarative layer
that provisions nothing — DNS records, object storage, a SaaS tenant — has no
ports, no host credentials and nothing for those rules to reach, so there the
whole group reports as not configured, which is the no-machine path this file
describes under `## Stack`.

*Missing:* the `auth-session` group reports as not configured — except where the
stack has a machine (`infra-provisioning`, `cloud-network`, or a
`config-as-code` layer managing one), in which case that module's reachability
and machine-credential rules still run and only the application identity half
reports unconfigured.

### `## Secrets policy` — optional

Read by `security-review`, `code-review`, `pr-preflight`, `pr-review`.

Which env prefixes are public by design, where real secrets live, and what must
never appear in a commit. State the trap explicitly if your framework has one:
a "public" prefix usually controls *visibility*, not *safety*, so a privileged
key placed behind that prefix ships to every user and passes a naive grep.

*Missing:* the `secrets` group flags only obvious credential patterns and cannot
tell a public key from a private one.

### `## Probe policy` — optional

Read by `security-review`.

Whether live cross-account probing is permitted, against which environment, with
which accounts, and what is off limits. Write `no live probing` to forbid it.

Probing is how an authorization claim gets *tested* rather than read. Without it
the skill can only report what the policies say, which is weaker evidence and
must be labeled as such.

*Missing:* no live probing, and authorization findings rest on reading policy
definitions only — which the report must state.

### `## Known gaps` — optional

Read by `security-review`.

Security findings already recorded, each with a status: **open** (real, not yet
fixed), **accepted** (a decision was made to live with it — say by whom and
why), or **launch blocker** (must be fixed before shipping). Write `none` when
there are none.

This exists so a review reports a known issue as known instead of re-discovering
it every time, which is what trains a reader to skim security reports. Two rules
keep it from becoming a place to bury things: a diff that *worsens* a known gap
is a new finding at full severity, and "known" is not "accepted" unless the entry
says it was accepted.

*Missing:* every recurring finding is re-reported as new on each review.

### `## Release targets` — optional

Read by `security-review`.

Where this project ships: app stores, a web deploy, a package registry, or none.
Drives the release-readiness group, which is otherwise skipped.

*Missing:* the `release` group is skipped and reported as skipped.

### `## Photos` — optional

Read by `apple-photos`.

Two facts the skill cannot know:

- **Writable albums** — the Apple Photos albums this project may import into,
  one per line, or `none`. A name containing `{`, `}` or `/` is refused when
  used, because osxphotos treats those as a template or a folder path. These are the only writes the skill makes to the
  library; it never modifies, retags or deletes anything already there.
- **Relay app** — `iTerm` or `Terminal`, whichever holds Full Disk Access and
  Photos access on the maintainer's Mac. Leave it out for iTerm. The skill
  has a launch line for these two only. macOS grants those to the app
  that launches a process, so the skill runs `osxphotos` inside this app rather
  than in the agent's own shell. Allowing the agent's host app to control this
  app gives everything running under the host its Full Disk Access, so a
  dedicated app used only for the relay is narrower than an everyday terminal.

Delete the section in a project that never touches Photos.

*Missing:* the skill queries and exports, and imports only into an album the
user names as the destination in that session. It relays
through iTerm if installed, Terminal otherwise, and says it guessed.
