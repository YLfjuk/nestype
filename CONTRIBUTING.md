# Contributing to nestmore

nestmore is in early development. The [requirements](notes/requirements.md) and
[decisions](notes/decisions.md) describe what the library must do and why. Open
an issue before starting a large change, so the design can be discussed first.

The package is marked `private` until its first release, so the release
workflow does not publish it yet.

## Requirements

- Node.js: a version in the `engines.node` range of the root
  [package.json](package.json). [.node-version](.node-version) selects the
  default.
- pnpm: the version in the `packageManager` field of the root package.json. On
  Windows, an older global pnpm may fail to switch to it automatically. Install
  that version, or run it with `npx pnpm@<version>`.

## Setup

```sh
pnpm install
```

### Agent skills

Project agent skills come from [skills.sh](https://skills.sh). Restore them with
`npx skills install`, and update them with `npx skills update -p`.

## Checks

Run `pnpm run check` before you push. It runs the format check and build, then
lint, typecheck, and test. The compat packages read the built package, so lint
and typecheck need the build first. `pnpm run format` rewrites files to fix
formatting. The `scripts` field of the root [package.json](package.json) lists
the individual checks.

The packages in `compat/` run a shared test suite against NestJS 10, 11, and 12.
They test the built package, so `pnpm run test` builds it first.

`packages/nestmore/test/http.oracle.test.ts` is an oracle: it checks request
validation against a model, on generated schema results. It runs with the other
tests. After you change `src/http.ts` or `src/issue.ts`, run `pnpm run test:gaps` in
`packages/nestmore`. It changes that code in small ways and lists each change that the
oracle does not notice. It exits successfully even when it lists some, so read the
report. A `timeout` can come from a busy machine. Run it again before you act on one.

The `type cost` tests in `packages/nestmore/test` fail when a helper costs the
TypeScript compiler more work than `attest.instantiations` records. Run these in
`packages/nestmore`:

- `pnpm run test -u --no-file-parallelism` records new counts, after an intended
  change or a TypeScript update. Run it twice for a new test: the first run counts the
  call before it has its arguments.
- `ATTEST_skipTypes=true pnpm run test` skips the counting, for a faster run.

CI runs the same scripts on Ubuntu and Windows, and builds and tests on the
minimum and newest supported Node.js lines.

## Changesets

Add a changeset for every change that affects package consumers:

```sh
pnpm run changeset
```

Changes that only touch tooling, tests, or notes do not need one.

To release, a maintainer runs `pnpm run version` in a pull request.

The release workflow builds, tests, and packs every pull request as a publish
dry run. After the merge, it publishes each package version that npm does not
have yet, and creates its release tag and GitHub release.

## Branches and merging

- `main` changes only through pull requests. Direct pushes, force pushes, and
  branch deletion are blocked.
- A pull request merges only when all CI checks pass on a branch that is up to
  date with `main` and every review conversation is resolved. It also needs one
  approval from a code owner, given after the last push.
- Pull requests are squash-merged, so `main` keeps a linear history. Merged
  branches are deleted automatically.

## Pull requests

- Keep each pull request focused, and fill in the template.
- Keep repository content public-safe. Do not commit credentials, private
  conversation or session links, absolute machine paths, or personal contact
  details. Use an author email you are willing to publish, such as your GitHub
  noreply address.

## Security issues

Do not report vulnerabilities in public issues. Follow the
[security policy](SECURITY.md).

## License

By contributing, you agree that your contributions are licensed under the
[MIT License](LICENSE).
