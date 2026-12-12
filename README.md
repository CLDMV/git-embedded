# @cldmv/git-embedded

[![npm version]][npm_version_url] [![npm downloads]][npm_downloads_url] [![Last commit]][last_commit_url] [![npm last update]][npm_last_update_url]

[![Contributors]][contributors_url] [![Sponsor shinrai]][sponsor_url]

Manage embedded git repositories (anonymous gitlinks) without `.gitmodules`. Provides hooks that restore standard git-command ergonomics for embedded child repos while keeping the child's origin URL out of the public parent repo.

## ✨ What's New

### Latest: v1.3.0 (December 2026)

- **`deinit` command** — the full undo of `init`: removes the per-repo hooks and restores git's 'embedded git repository' advice. `uninstall-hooks` now restores the advice too, only when it is still `false` ([#42](https://github.com/CLDMV/git-embedded/issues/42)).
- **`--version` and `-V` work** — both flags print the git-embedded, Node.js and platform versions like the `version` command, instead of printing help and exiting 1 ([#140](https://github.com/CLDMV/git-embedded/pull/140)).
- **Tooling refresh** — development dependencies move to `@cldmv/fix-headers` 2.6.4, `@cldmv/vitest-runner` 2.0.2, `@cldmv/configs` 1.7.0 and vitest 5.1.2, file headers are restamped, and the CI workflows are synced to the current templates; no runtime dependency changed ([#142](https://github.com/CLDMV/git-embedded/pull/142)).
- [View full v1.3.0 Changelog](https://github.com/CLDMV/git-embedded/blob/master/docs/changelog/v1/v1.3.0.md)

### Recent Releases

- **v1.2.0** (November 2026) — the CLI is built from `src/bin/` into `dist/` with tsup, and the runtime and development Node.js floors are separated (#125, #122) ([Changelog](https://github.com/CLDMV/git-embedded/blob/master/docs/changelog/v1/v1.2.0.md))
- **v1.1.13** (October 2026) — `engines.node` raised to `>=22.15.0` to match `@cldmv/slothlet` 3.22, and tests restore `process.env` in place for Node.js 26.11; no published file changed (#103, #104) ([Changelog](https://github.com/CLDMV/git-embedded/blob/master/docs/changelog/v1/v1.1.13.md))
- **v1.1.12** (October 2026) — header tooling on `@cldmv/fix-headers` 2.2.0 (`@Last modified by` now follows content edits only) with `@cldmv/configs` 1.2.4, and a complete changelog history from v1.0.0; no CLI code, hook, published file or runtime dependency changed (#90, #91, #94) ([Changelog](https://github.com/CLDMV/git-embedded/blob/master/docs/changelog/v1/v1.1.12.md))
- **v1.1.11** (October 2026) — the CI `✅ Required PR Check` mirror job runs on every path instead of being skipped on in-repo PRs, plus lockfile updates (#85, #86, #88) ([Changelog](https://github.com/CLDMV/git-embedded/blob/master/docs/changelog/v1/v1.1.11.md))

📚 **For complete version history, see [docs/changelog/](https://github.com/CLDMV/git-embedded/tree/master/docs/changelog/) and the [GitHub Releases](https://github.com/CLDMV/git-embedded/releases).**

## What this is

Git uses **gitlinks** internally to track sub-repositories: a tree entry of mode `160000` pointing at a specific commit SHA in another repository. Submodules are built on top of gitlinks, with a registry file (`.gitmodules`) that records the child's URL alongside the gitlink. The URL is what makes `git clone --recurse-submodules`, `git submodule update`, and `submodule.recurse=true` checkout-flavored automation work — but it's also what publicly advertises the child repo's existence and location.

A gitlink without a `.gitmodules` entry is sometimes called an "anonymous submodule" or "embedded git repo." It's a fully supported git state: the gitlink still pins a specific child SHA, git still recognizes the child as a submodule boundary, and the parent commits a clean reference to the child's pinned version. What's missing is git's automatic update behavior, because the submodule machinery requires registration to act.

This package fills that gap with two git hooks:

- **`reference-transaction`** — blocks `git checkout`, `git switch`, `git reset`, `git pull`, `git merge`, `git rebase`, `git bisect`, and `git cherry-pick` when any embedded child repo has uncommitted changes. Prevents the silent inconsistent-state failure mode where the parent moves to a new commit but the child stays behind, dirty.
- **`update-embedded-repos`** — installed as `post-checkout`, `post-merge`, and `post-rewrite`. After a HEAD-moving operation, walks every gitlink in the new HEAD and updates the embedded child to its pinned SHA, using the child's own `origin` remote to fetch missing commits.

Together, the two hooks make embedded gitlinks behave like properly-registered submodules for the common workflow operations — without ever recording the child's URL in the public parent repo.

## Why this matters

The motivating use case is OSS repositories that want comprehensive test coverage running in CI but cannot afford to publish the full test suite. Tests are a high-fidelity behavioral specification of the code under test; modern AI tooling makes clean-room reimplementation from tests fast and effective. Hiding the tests is the most direct mitigation. See [`docs/use-case-private-tests.md`](docs/use-case-private-tests.md) for the full motivation, threat model, and licensing strategy.

The mechanism is general, though. The hooks don't know or care that the embedded repo is a test suite — they work for any gitlink. Other plausible uses: private vendor directories, license-restricted dependencies, encrypted asset trees, internal tooling sub-repos.

## Install

```bash
npm install -g @cldmv/git-embedded
```

That places a `git-embedded` executable in npm's global `bin` directory, which makes git's subcommand discovery surface it as `git embedded …`.

## Usage

Run inside the parent repo (the one that holds the embedded gitlinks):

```bash
git embedded doctor          # inspect environment; takes no action
git embedded install-hooks   # install hooks into this repo's .git/hooks
git embedded uninstall-hooks # remove hooks installed by this CLI, and restore the embedded-repo advice
git embedded init            # install-hooks, then silence git's 'embedded git repository' advice
git embedded deinit          # the undo of init: uninstall-hooks plus restoring the advice
```

### Guard behavior (config knobs)

The installed hooks read two settings (`git config`, local overrides global; one-shot override with `git -c <key>=<value> <command>`):

| Key                    | Values                        | Default   | What it controls                                                                                                                                                                                                                                                                                                                                                                 |
| ---------------------- | ----------------------------- | --------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `embedded.guard`       | `precise` · `strict` · `off`  | `precise` | When HEAD moves are blocked. `precise` blocks only a move that would re-pin a child with uncommitted changes. `strict` is the everything-synced policy: any dirty child blocks any move, and a parent commit is refused while any child's pin is stale (child HEAD not recorded) — for workspaces where the parent must always snapshot a fully-committed, fully-recorded state. |
| `embedded.pushRecurse` | `check` · `on-demand` · `off` | `check`   | Whether a parent push verifies that newly-pinned child commits are reachable from each child's origin. `check` rejects with a "push the child first" message; `on-demand` tries pushing the child's current branch first. Prevents publishing a parent whose pins dangle for every other machine.                                                                                |

Two-part keys like these can never collide with the per-child registry entries (`embedded.<path>.url` / `.branch`), which are always three-part.

`install-hooks` adapts to whatever's already in place:

- **Nothing configured** — offers to install a small dispatcher script at `~/.config/git/hooks/_dispatch`, link every standard hook name to it, and set `git config --global core.hooksPath` to that directory. Then drops this package's hook scripts into the repo's `.git/hooks/`. The dispatcher chains to per-repo hooks, so every other repo on the machine keeps working as before.
- **Canonical dispatcher already present** — installs only the per-repo hook scripts; the existing dispatcher activates them.
- **Dispatcher present but missing required entries** — offers to add the missing symlinks (with explicit confirmation), then installs per-repo hooks.
- **Foreign hook manager detected** (Husky, lefthook, simple-git-hooks, pre-commit) — refuses to install and prints instructions for hand-integrating, since clobbering those tools' generated files would be reverted on their next run.
- **Non-conforming dispatcher / bare `.githooks/`** — refuses and prints integration options; the CLI never rewrites someone else's dispatcher.

`deinit` is the mirror of `init`. It removes the per-repo hooks and unsets `advice.addEmbeddedRepo` in the repo's local config, but only when the local value is still `false` (what `init` writes); a value you set yourself is left alone. `uninstall-hooks` restores the advice the same way. The global dispatcher that `install-hooks` may have set up is shared by every repo on the machine, so neither command touches it.

### Flags

```text
--no-symlinks             use hard links instead of symbolic links
                          (avoids the Windows UAC prompt; same-volume only)
--yes                     skip confirmation prompts
--dispatcher-dir <path>   override the default ~/.config/git/hooks
```

### Other subcommands

```bash
git embedded install-template   # install hooks into git config init.templateDir/hooks
                                # so new repos start with them already wired
git embedded print-hook-script <name>
                                # emit a packaged hook script to stdout
                                # (post-checkout / post-merge / post-rewrite /
                                #  reference-transaction / update-embedded-repos / _dispatch)
```

## Quick start: embed a child repo

After the hooks are installed:

```bash
git clone <private-child-url> embedded-child
git add embedded-child
git commit -m "embed child"

# silence the harmless 'embedded git repository' warning if desired
git config advice.addEmbeddedRepo false
```

The committed parent tree now contains a gitlink at `embedded-child` pinning the child's current HEAD. No `.gitmodules` is created; the child's URL never lands in the public repo.

`link` clones into a missing **or empty** target directory (a fresh clone of a parent materializes each gitlink as an empty dir, so `link` works to fill one in); it refuses anything else — a non-empty directory, a file, a symlink (even to an empty dir), or an unreadable path. After staging, it also records the child's URL and branch into this clone's local registry (see below).

## Restoring embedded children (machine-B bootstrap)

The parent commits only anonymous gitlinks — a path and a pinned SHA, never a URL. So a fresh clone of the parent materializes each embedded child as an _empty directory_: git knows the pin but has nowhere to fetch it from. `git embedded restore` fills those directories in.

```bash
git clone <parent-url> myproject
cd myproject
git embedded restore          # clone every embedded child and check out its pinned SHA
```

`restore` resolves each child's clone URL from up to four **optional** sources, strictest first, stopping at the first that yields a URL:

1. **Local config registry** — `embedded.<path>.url` (and `embedded.<path>.branch`, see below) in _this clone's_ `.git/config`. Per-clone, never committed. Written automatically after a successful restore, and by `record` / `link`.
2. **Manifest file** (`--from <file>`) — a JSON transfer file carried out-of-band (never committed). See `export` below.
3. **`--base <url-base>`** — derives `<url-base>/<basename>.git` for each child.
4. **Convention** (zero state) — the child is a sibling of wherever the parent was cloned from: the parent's origin with its last path segment replaced by `<basename>.git`. A URL- or path-style origin splits on the final `/` (`https://host/org/parent.git` → `https://host/org/tests.git`); a scp-style origin whose repo sits at the path root has no `/`, so the sibling is taken after the last `:` instead (`git@host:parent.git` → `git@host:tests.git`). No configuration, but it only resolves when the child's repository is actually named after the gitlink path and sits beside the parent. A convention guess can only ever name strings already derivable from the committed tree, so it discloses nothing new.

Every clone is **SHA-verified**: the parent's pinned commit must exist in the freshly cloned child (a `git fetch` is attempted first). If it doesn't — e.g. a convention guess resolved to the wrong repository — the clone `restore` created is removed and the child is reported `pinned-mismatch`. A wrong guess fails closed; it never plants the wrong code.

Per-child outcomes are `restored`, `already-present`, `unresolved`, `pinned-mismatch`, or `skipped`, and `restore` exits non-zero if any child ends `unresolved` or `pinned-mismatch`. Use `--dry-run` to report resolution without cloning.

### Branch-aware checkout

A restored child does not have to end up detached. `restore` resolves a **branch** for each child with the same layering as the URL — `embedded.<path>.branch` in the local registry, then the manifest — and when neither supplies one, it infers the branch from the pin: if exactly **one** `origin` branch contains the pinned commit, that branch is used. With a branch, the child ends ON it at the pin (`checkout -B`), with upstream tracking set to `origin/<branch>` when it exists, and the branch is auto-registered like the URL. An ambiguous pin (on several branches) or an unmatchable one keeps today's detached checkout — inference never guesses.

**Partial restore is the normal case.** A public contributor without access to a private child simply skips it:

```bash
git embedded restore --skip tests            # comma-separate several: --skip tests,vendor/foo
```

### Obscured children

A child whose repository name does not match its gitlink path — the intended state for a hidden private child — is deliberately _not_ convention-resolvable. Provide its URL once (via `link` into the empty gitlink dir, or `record` if it is already cloned) and this clone's registry remembers it for every later restore:

```bash
git embedded link tests git@example.com:org/private-tests.git
# ...or, if the child is already present on disk:
git embedded record
```

### Sharing URLs between machines: `export` / `record`

`record` writes the origin URL (and current branch) of every present child into the local registry. `export` serializes that registry to a manifest another machine can consume:

```bash
git embedded export --scan -o children.json   # record present children, then write the manifest
```

On the other machine:

```bash
git clone <parent-url> myproject && cd myproject
git embedded restore --from children.json
```

> **Never commit the manifest.** It contains the very URLs the anonymous-gitlink design keeps out of the tree. When `export -o` writes inside the worktree it appends the filename to `.git/info/exclude` as a courtesy, but keeping the manifest out-of-band is your responsibility.

## Day-2: syncing pins

When the parent pulls commits that move gitlink pins, the children on disk are still at the old SHAs. `git embedded sync` moves them — and only them; sync never touches the parent, so pulling the parent first is your step:

```bash
git pull
git embedded sync
```

Per child, sync is deliberately conservative — a clean child follows the pin, anything that looks like your work is reported and left alone:

- **already at the pin** — nothing to do (`in-sync`).
- **uncommitted changes** — left alone (`dirty`).
- **on the registered branch** (`embedded.<path>.branch`), clean — the branch is moved to the pin **fast-forward only**: the child's HEAD must be an ancestor of the pin. Commits beyond the pin are your work (`ahead`, left alone).
- **on any other branch** — left alone (`unregistered-branch`).
- **detached**, clean — snapped to the pin, staying detached (`synced`).
- **pin not present locally** — one `git fetch origin` inside the child; if the pin still cannot be found the child is reported `pin-unavailable` and sync exits non-zero.

Only `pin-unavailable` (and an unexpected checkout failure) fail the run — the left-alone outcomes protect in-progress work and exit zero. `sync` takes the same `[paths…]`, `--skip`, and `--dry-run` surface as `restore`.

If the hooks from this package are installed, most parent operations already update the children automatically (detached, like standard submodules). `sync` covers the rest: hook-less clones, the `git reset --hard` gap, and keeping a child _on its branch_ as pins advance.

## Manual install (no CLI)

If you'd rather wire things up by hand:

```bash
mkdir -p .githooks
cp /path/to/git-embedded/hooks/reference-transaction .githooks/
cp /path/to/git-embedded/hooks/update-embedded-repos .githooks/
chmod +x .githooks/*

ln -sf update-embedded-repos .githooks/post-checkout
ln -sf update-embedded-repos .githooks/post-merge
ln -sf update-embedded-repos .githooks/post-rewrite

git config core.hooksPath .githooks
```

## Documentation

- [`docs/design.md`](docs/design.md) — how the hooks work, coverage matrix, limitations, comparison to standard submodules.
- [`docs/use-case-private-tests.md`](docs/use-case-private-tests.md) — the OSS-tests-in-private-repo motivation, threat model, licensing strategy, why anonymous gitlinks rather than alternatives.

## Compatibility

- **Git 2.28 or newer** for the `reference-transaction` hook (released July 2020). The `update-embedded-repos` hook works on older git but loses its guard.
- **Node 22.15+** for the CLI (development needs Node 22.22.0+). The hooks themselves are shell scripts with no Node dependency at hook execution time.
- **Linux / macOS / Windows.** On Windows, symlink creation needs admin elevation (a one-shot UAC prompt the CLI requests). Pass `--no-symlinks` to use hard links instead and skip the prompt.

## Links

- **npm**: [@cldmv/git-embedded](https://www.npmjs.com/package/@cldmv/git-embedded)
- **GitHub**: [CLDMV/git-embedded](https://github.com/CLDMV/git-embedded)
- **Issues**: [GitHub Issues](https://github.com/CLDMV/git-embedded/issues)
- **Releases**: [GitHub Releases](https://github.com/CLDMV/git-embedded/releases)

## License

[![GitHub license]][github_license_url] [![npm license]][npm_license_url]

Apache-2.0 © Shinrai / CLDMV. See [LICENSE](LICENSE).

[npm version]: https://img.shields.io/npm/v/%40cldmv%2Fgit-embedded.svg?style=for-the-badge&logo=npm&logoColor=white&labelColor=CB3837
[npm_version_url]: https://www.npmjs.com/package/@cldmv/git-embedded
[npm downloads]: https://img.shields.io/npm/dm/%40cldmv%2Fgit-embedded.svg?style=for-the-badge&logo=npm&logoColor=white&labelColor=CB3837
[npm_downloads_url]: https://www.npmjs.com/package/@cldmv/git-embedded
[npm last update]: https://img.shields.io/npm/last-update/%40cldmv%2Fgit-embedded?style=for-the-badge&logo=npm&logoColor=white&labelColor=CB3837
[npm_last_update_url]: https://www.npmjs.com/package/@cldmv/git-embedded
[last commit]: https://img.shields.io/github/last-commit/CLDMV/git-embedded?style=for-the-badge&logo=github&logoColor=white&labelColor=181717
[last_commit_url]: https://github.com/CLDMV/git-embedded/commits
[contributors]: https://img.shields.io/github/contributors/CLDMV/git-embedded.svg?style=for-the-badge&logo=github&logoColor=white&labelColor=181717
[contributors_url]: https://github.com/CLDMV/git-embedded/graphs/contributors
[sponsor shinrai]: https://img.shields.io/github/sponsors/shinrai?style=for-the-badge&logo=githubsponsors&logoColor=white&labelColor=EA4AAA&label=Sponsor
[sponsor_url]: https://github.com/sponsors/shinrai
[github license]: https://img.shields.io/github/license/CLDMV/git-embedded.svg?style=for-the-badge&logo=github&logoColor=white&labelColor=181717
[github_license_url]: https://github.com/CLDMV/git-embedded/blob/HEAD/LICENSE
[npm license]: https://img.shields.io/npm/l/%40cldmv%2Fgit-embedded.svg?style=for-the-badge&logo=npm&logoColor=white&labelColor=CB3837
[npm_license_url]: https://www.npmjs.com/package/@cldmv/git-embedded
