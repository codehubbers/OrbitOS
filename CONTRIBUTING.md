# Contributing to OrbitOS

Thanks for helping build OrbitOS! Beginners are welcome: a typo fix or a
single test is a real contribution, and we'll help you through your first PR.
Questions are always fine on [Discord](https://discord.gg/NW2YZACf4k).

By taking part you agree to our
[Code of Conduct](https://github.com/codehubbers/.github/blob/main/CODE_OF_CONDUCT.md).
Found a security problem? Don't open an issue, see [SECURITY.md](SECURITY.md).

## 1. Pick something to work on

- Browse issues labelled
  [`good first issue`](https://github.com/codehubbers/OrbitOS/issues?q=is%3Aopen+label%3A%22good+first+issue%22)
  or the [project board](https://github.com/orgs/codehubbers/projects/2).
- Comment **"I'd like to take this"** and wait for a maintainer to assign you,
  so two people don't build the same thing.
- Have an idea that isn't an issue yet? Open one with the
  [issue templates](https://github.com/codehubbers/OrbitOS/issues/new/choose)
  (bug, feature, or new app proposal) before writing a lot of code.

## 2. Set up

Fork the repo, then follow [Setup in the README](README.md#setup). Docker is
the quickest way (`docker compose up`), and running without Docker works too.

Create a branch from `main` named after the change, for example
`feat/desktop-widgets` or `fix/calculator-history`.

## 3. Make the change

- **Style:** JavaScript (not TypeScript), functional React components with
  hooks, and Tailwind classes. Colours come from the theme files in
  `src/themes/`, never hard-coded, so every theme works.
- **API routes** go in `src/pages/api/`, return consistent JSON errors, and use
  the middleware in `src/middleware/` for validation, rate limiting and
  permissions.
- **New apps:** follow [Adding a new app](README.md#adding-a-new-app). For
  detailed guidance, see the **[App SDK Documentation](docs/APP_SDK.md)** and use
  the starter templates in `templates/app-template/`. App icons are generated:
  add a palette, a glyph and a name in `scripts/generate-app-icons.js` and run
  `node scripts/generate-app-icons.js`. Don't hand-draw SVGs (see
  `public/icons/apps/README.md`).
- **Text in the UI** goes through i18n: add every new key to all files in
  `src/locales/` (a test checks they all have the same keys).
- **Tests:** add or update tests in `tests/` for the behaviour you change.
- **Accessibility:** semantic HTML, labels for controls, and keyboard support.

## 4. Commit

Commits follow [Conventional Commits](https://www.conventionalcommits.org/):
`type(scope): summary`, for example `fix(calculator): keep history after reload`.
Common types are `feat`, `fix`, `docs`, `test`, `refactor` and `chore`. Keep the
summary lowercase. Commitlint rejects messages that don't fit.

Git hooks (Husky) run on every commit:

- **pre-commit:** `npm test`, then ESLint and Prettier on staged files
  (`lint-staged`);
- **commit-msg:** commitlint.

## 5. Before you open a PR

Run these locally. CI runs the same checks on every pull request:

| Check  | Command                                    | CI job                 |
| ------ | ------------------------------------------ | ---------------------- |
| Tests  | `npm test`                                 | Tests (Node 22 and 24) |
| Lint   | `npm run lint`                             | Lint                   |
| Format | `npx prettier --check <files you changed>` | Format (changed files) |
| Build  | `npm run build`                            | Build                  |

Then pull in the latest `main` and fix any conflicts.

### API integration tests

`npm test` also runs `tests/integration/`, which calls the real API routes over
HTTP against an in-memory MongoDB 7 (`mongodb-memory-server`). There is no
database to start. The first run downloads the MongoDB binary (about 85 MB) into
`~/.cache/mongodb-binaries`, so it needs network access once. To run only these tests:

```sh
npm run test:integration
```

Put a test there when it depends on real queries: who owns a file, who it is
shared with, whether a session is still valid. Tests of a handler's own logic
(validation, rate limits) can keep mocking the database in `tests/`.

### Chromium smoke test

Use Node 22 and a dedicated MongoDB 7 instance on loopback port 27018. With
Docker, start it in one terminal and leave it running while you test:

```sh
docker run --rm -p 127.0.0.1:27018:27017 mongo:7
```

From the repository root, after installing the project dependencies:

```sh
npx playwright install chromium
npm run test:e2e
```

Playwright builds and starts OrbitOS on port 3100 against the isolated
`orbitos-e2e` database. Each test seeds a temporary user and removes it afterward.
The separate CI job uploads traces and screenshots on failure.

## 6. Open the pull request

- Reference the issue and fill in the
  [PR template](.github/PULL_REQUEST_TEMPLATE.md). Use `Closes #123` only
  when the PR fully finishes the issue. For partial work use `Refs #123`: the
  issue stays open and the PR still shows up in its timeline.
- **Back every claim with evidence** so reviewers can check it quickly, for
  example:
  - "fixes a crash": a test that failed before and passes now;
  - a UI change: before and after screenshots or a short video;
  - performance: the numbers before and after, and how you measured them;
  - security: a runnable proof of the problem on `main`, the same check passing
    on your branch, and how the code is reached.

  "Unverified, please check" means the reviewer has to redo your work, and
  those PRs wait longest.

- Keep PRs focused. Several small PRs get reviewed faster than one big one.

## 7. Review and merge

`main` is protected, and these rules apply to every PR:

- **2 approving reviews** are required.
- **New commits dismiss earlier approvals**, so changes pushed after an
  approval are reviewed again.
- **The latest push must be approved by someone other than whoever pushed it.**
- **All review conversations must be resolved.**
- Branches can't be force-pushed or deleted on the main repo.

Reply to review comments, push fixes to the same branch, and mark threads
resolved once they're addressed. Maintainers may push small fixes (like a
merge with `main`) to your branch if you allowed edits from maintainers;
pull before you push again.

Once merged, your change is deployed to https://orbitos.codehubbers.com
automatically after CI passes.

## Getting help

Stuck? Ask in [Discord](https://discord.gg/NW2YZACf4k). Once you join the org
you're in `core-contributors` plus a language team, and your team is a good
place to ask.
