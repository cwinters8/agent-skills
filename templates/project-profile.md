# Project profile

<!--
  Copy this file to .claude/project-profile.md in your repo and fill it in.

  Shared skills read this file by heading. Keep the headings exactly as written;
  the validator rejects renamed or unknown ones. Delete each HTML comment as you
  write that section, so an unfinished profile stays visibly unfinished.

  Every "TODO" below must be replaced — the validator fails while any remain.
  A section you genuinely don't need can be deleted outright if it is optional;
  see docs/project-profile.md in cwinters8/agent-skills for what each fallback
  costs you.

  Validate with:
    npx -y github:cwinters8/agent-skills#<verified-ref> check-profile
-->

## Rules source

<!-- REQUIRED. The file holding this project's rules for agents, plus any file
     that just points at it. Skills read it to judge whether a diff breaks a
     stated rule. -->

TODO

## Repo

<!-- REQUIRED. owner/repo, visibility, and the collaborator model. The
     collaborator model decides whether review-sweep may infer approval from a
     reaction-count delta (and read a bare thumbs-down as a decline) or must
     require an APPROVED review from a trusted author. If a review bot
     is installed, name it, its GitHub login, the comment that requests a
     round, and how it signals a clean round; review-sweep requests no rounds
     otherwise, and counts a bot's comment or review as clean only from that
     login. -->

TODO

## Mechanical checks

<!-- REQUIRED. Commands that must pass before a push, one per line, most
     important first. "none" is a real answer. -->

TODO

## Derived docs

<!-- Canonical file -> the files that restate what it says, so a changed fact
     can be traced to every copy of it. Without this, docs currency covers only
     the files that instruct an agent (the rules source, this profile, the
     vendored skills) and never the ones that instruct a person.

     | Canonical | Restated in |
     | --- | --- |
     | `docs/privacy.md` | `README.md`, `SETUP.md` (store-submission steps) |

     Say which dependents a reader acts on outside the repo — a form, a store
     submission, a published page. Those rank first: a stale sentence followed
     off-repo becomes a claim no later PR retracts. "none" if no doc restates
     another. -->

TODO

## Dependencies

<!-- Which manifests and lockfiles are authoritative, which ecosystems are in
     play, what is deliberately pinned and why, and the update policy. List
     every ecosystem, not just the obvious one: an application manifest, an
     infrastructure provider lockfile, a tool pinned as a downloaded archive,
     container base images, system packages a setup script installs.

     The "why" behind a pin is the part scanning cannot recover — a version held
     back deliberately looks exactly like one that was forgotten. Without it a
     refresh leaves those pins alone and reports them as unclassified. -->

TODO

## Review focus

<!-- This project's known failure modes: invariants that are easy to break,
     generated files that must not be hand-edited, conventions to weight
     heavily. This section is what makes a review project-specific. -->

TODO

## Not findings

<!-- Feedback this project never wants raised, each with its reason. This is
     what lets a reviewer decline a recurring objection without re-arguing it. -->

TODO

## Local skills

<!-- Skills that live only in this repo and what each one gates, so a shared
     skill can hand off. "none" if there are none. Name what the skill decides;
     its own trigger list stays authoritative. -->

TODO

## Exemptions

<!-- Carve-outs, each naming the skill it applies to and why. For things that
     look like a violation but aren't. -->

TODO

## Ship

<!-- How this project pushes and opens PRs: branch naming, draft or not, which
     tooling (some environments have no gh CLI), what to do after opening. -->

TODO

## Bot identity

<!-- How agents write to GitHub as the project's bot (a GitHub App) instead of
     as the person whose login the session holds:
       Prefix: `as-claude <owner>/<repo>`
       Login: `example-bot[bot]`
       Runs on: where the App's key lives, and how a session elsewhere gets a
         write made there.
     "none" if agents deliberately write as the session's own identity. Run
     the bot-identity skill's section 3 before installing the App on a repo. -->

TODO

## Code owners

<!-- The CODEOWNERS rules this repo should have when it has none, in a fenced
     code block, exactly as they should appear in the file, e.g.
     "* @maintainer". Only the block is copied; notes go outside it. Owners
     need write access. "none" if the repo deliberately has no code owners.
     Never a bot. -->

TODO

## Review loop

<!-- Only for a project that runs a cheaper lean review before the full
     pr-review, and wants each to have its own fix-commit budget:
       Lean review: `### Lean review of`
       Lean author: `example-builder[bot]`  (optional: the login that posts
         lean reviews, when it is not a trusted author)
       Lean fix cap: 5
       Full fix cap: 3
     The first line is what a lean review comment starts with. Delete this
     section to keep one cap of 5 for every review-driven fix commit. -->

TODO

## Threat model

<!-- REQUIRED IF YOU VENDOR security-review. One paragraph: what ships to
     parties you don't control, and the single real control keeping an attacker
     out of what matters — one user out of another's data on an application; an
     outsider off the box and off the provider account it can reach, on
     infrastructure. Write it as a claim that could be wrong — it is what ranks
     findings by consequence instead of by category. -->

TODO

## Trust boundary

<!-- REQUIRED IF YOU VENDOR security-review. Path glob -> check groups. This is
     the authoritative trigger list. Groups: authorization, auth-session,
     secrets, client-data, supply-chain, release.

     | Path | Groups |
     | --- | --- |
     | `db/**` | authorization |
     | `.github/workflows/**` | supply-chain |

     If your product is a configured machine rather than an application, the
     group names still apply but map onto the box — accounts and sudo policy,
     the keys and firewall rules that decide who reaches it, what the run
     writes to the target and what it prints. Something like:

     | Path | Groups |
     | --- | --- |
     | `provision/**` | authorization, auth-session, secrets, client-data, supply-chain |
     | `firewall/**` | auth-session |
     | `roles/*/templates/**` | client-data, secrets |

     A broad provisioning glob earns most of the groups, and that is not
     padding: one script can add an account, install a key, write a credential
     file, reorder the firewall and curl an installer. Narrow the paths if you
     want narrower routing — a row that omits a group means that group never
     runs for those files, and the report will look clean. -->

TODO

## Stack

<!-- REQUIRED IF YOU VENDOR security-review. Which reference modules apply:
     postgres-rls, ci-workflows, mobile-release, infra-provisioning,
     cloud-network, config-as-code. List only what you actually use — naming one
     you don't produces checks that cannot pass.

     One exception, in one direction: name infra-provisioning whenever you name
     cloud-network, and whenever the layer config-as-code covers manages a
     configured machine. It is the base module of the three and carries the
     group translation the other two are written against, even if no imperative
     shell survives in your repository. An infrastructure-as-code repository
     that provisions no machine — DNS, object storage, SaaS configuration —
     names config-as-code alone. -->

TODO

## Identity model

<!-- How a principal proves who it is, and what that then reaches.

     On an application: how a user authenticates, what key rows are owned by,
     and every redirect or deep-link surface participating in auth.

     On infrastructure: which keys and accounts grant access to the machine,
     what identity each service authenticates as, and which sources may reach
     the ports those credentials front. -->

TODO

## Secrets policy

<!-- Which env prefixes are public by design, where real secrets live, what must
     never be committed. State the visibility-vs-safety trap if your framework
     has one. -->

TODO

## Probe policy

<!-- Whether live cross-account probing is permitted, against which environment,
     with which accounts, and what is off limits. "no live probing" forbids it —
     findings then rest on reading policy definitions, which the report says. -->

TODO

## Known gaps

<!-- Security findings already recorded, each with a status: open, accepted (say
     by whom and why), or launch blocker. "none" if there are none. A review
     reports these as known instead of re-discovering them; a diff that worsens
     one is still a new finding. -->

TODO

## Release targets

<!-- Where this ships: app stores, a web deploy, a package registry, or none. -->

TODO

## Photos

<!-- Only for a project that reads or writes the Apple Photos library through
     the apple-photos skill. Delete this section otherwise.
     Writable albums: the albums this project may import into, one per line —
     the only writes allowed to the library. Write "none" for read-only.
     Album names may not contain {, } or /.
     Relay app: iTerm or Terminal, whichever holds Full Disk Access and Photos
     access on the maintainer's Mac. Leave it out for iTerm. -->

TODO
