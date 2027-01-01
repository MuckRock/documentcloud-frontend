# DocumentCloud frontend

**DocumentCloud Frontend** &middot; [Squarelet][squarelet] &middot; [MuckRock][muckrock] &middot; [DocumentCloud][documentcloud]

The main frontend for DocumentCloud, written in [SvelteKit](https://kit.svelte.dev/).

## Usage

### Local Stack

It's possible to run all the dependencies for this project completely locally, as long as you already have both [Squarelet](https://github.com/muckrock/squarelet) and the [DocumentCloud (Django)](https://github.com/muckrock/documentcloud) running in Docker containers. Follow the steps in their READMEs before setting up this project.

In order to install dependencies inside the Docker container and on your host machine, run:

```bash
make install
```

Once the node modules have been installed, start the app with:

```bash
make dev
```

Set up your hosts:

```bash
echo "127.0.0.1 www.dev.documentcloud.org" | sudo tee -a /etc/hosts
```

Once everything is up and running, you should be able to see the website live at [www.dev.documentcloud.org](http://www.dev.documentcloud.org/).

### Remote Stack

It's possible to run the frontend against the staging API, instead of a locally running API server, providing a lightweight solution for local development. The frontend needs to run on a custom localhost, `https://local.staging.documentcloud.org`, and is exposed on the standard `5173` port used by Vite dev servers.

To run the dev server locally against the staging API, take the following steps:

1. Update your hosts file
   ```bash
   echo "127.0.0.1 local.staging.documentcloud.org" | sudo tee -a /etc/hosts
   ```
2. Make a local certificate in a `certs` directory
   ```bash
   mkdir certs && cd certs
   mkcert -install
   mkcert local.staging.documentcloud.org
   ```
3. Use NPM to install and run the `dev:remote` script
   ```bash
   npm install
   npm run dev:remote
   ```

Now, you should have a dev server accessible at `https://local.staging.documentcloud.org:5173` that connects to the staging DocumentCloud API (https://api.staging.documentcloud.org) and staging authentication service (https://staging-accounts.muckrock.com).

## Building for production

Run `make build` to build the production version of the app. The project will be output in the `build` directory. (This happens on Netlify and during Github Actions automatically.)

## Browser support

DocumentCloud is tested and runs on recent versions of modern browsers -- Chrome, FireFox, Safari and Microsoft Edge. Older versions of those browsers will likely work, too, but we can't guarantee a bug-free experience on versions from more than a year ago, or on browsers that no longer receive updates, such as Internet Explorer.

## Environment Variables

- Use `process.env` for things running on a development machine in a Node context, like Vite configs and other dev or build scripts.
- In SvelteKit:
  - In a server context, you can use `import {env} from "$env/dynamic/private` to access variables defined in `process.env`.
  - In a client context, you can only `import {env} from "$env/static/public` to access variables named with a `PUBLIC_` prefix.

_Learn more about using environment variables in [the SvelteKit learning docs](https://learn.svelte.dev/tutorial/env-static-private)._

### Trending documents (Cloudflare analytics)

The homepage shows a "Trending documents" list powered by the [Cloudflare GraphQL Analytics API](https://developers.cloudflare.com/analytics/graphql-api/). It reads two server-only variables:

- `CLOUDFLARE_ANALYTICS_TOKEN` — a Cloudflare API token with **Account Analytics: Read** permission. Store it as a Worker secret (see `docs/cloudflare.md`); never commit it.
- `CLOUDFLARE_ANALYTICS_ACCOUNT_TAG` — the Cloudflare **account ID** (a 32-character hex string), not a domain name. Find it under the API heading in the sidebar of the `documentcloud.org` site in the Cloudflare dashboard, or via `curl -H "Authorization: Bearer $TOKEN" "https://api.cloudflare.com/client/v4/zones?name=documentcloud.org"` (the `account.id` field).

We query the Web Analytics (RUM) `rumPageloadEventsAdaptiveGroups` dataset, which records real browser page loads, and filter to `/documents/%` paths server-side. The zone-level HTTP request dataset is not usable here: it counts every request on the zone, so the most-requested paths are static assets and document sub-resources (`.pdf`, `.txt.json`) rather than documents anyone actually viewed. The same query powers the [top-daily-docs Add-On](https://github.com/MuckRock/top-daily-docs-addon).

When either variable is missing (e.g. in local dev), the homepage gracefully falls back to the static featured-projects list, so these are optional for local development.

> **Local development:** analytics come from production traffic, but `npm run dev` points at the **dev** API (`api.dev.documentcloud.org`), which does not have those production documents. The trending list will therefore be empty locally even when both variables are set, and the page falls back to featured projects. To exercise it end to end, run `PUBLIC_ENV=production npm run dev` — the API base is selected by `PUBLIC_ENV` in `src/config/config.js`, so setting `PUBLIC_DC_BASE` has no effect. Note this also repoints auth and embeds at production, so treat it as a verification mode.
>
> Staging analytics cannot substitute: `staging.documentcloud.org` sees only a handful of page loads, and its document traffic is Playwright e2e fixtures that are deleted after each run.

### Zendesk

In-app feedback opens a ticket in Zendesk, which needs three private variables:

- `ZENDESK_SUBDOMAIN` — the account subdomain, e.g. `documentcloud` for `documentcloud.zendesk.com`
- `ZENDESK_EMAIL` — the email address of the agent whose API token we use
- `ZENDESK_API_TOKEN` — an API token from Admin Center → Apps and integrations → Zendesk API

Without them, feedback submissions fail with a "Zendesk is not configured" error.

## Developing

### Installing new packages

Run the relevant `npm install ...` command. If you use the local Docker stack, stop the running containers, install the updated dependencies, and start the stack again:

```bash
make down
make install
make dev
```

This prevents the running Vite server from continuing to serve previously installed dependencies.

[muckrock]: https://github.com/MuckRock/muckrock
[documentcloud]: https://github.com/MuckRock/documentcloud
[squarelet]: https://github.com/muckrock/squarelet

#### Updating existing dependencies

Keep upgrades small so that regressions are easier to identify. Use the Node.js version in `.node-version` and verify `node --version` and `npm --version`. The project's minimum release age protection requires npm 11.10 or later. Keep the repository's `.npmrc` settings intact, including the three-day minimum release age and disabled lifecycle scripts.

1. Create a branch from an up-to-date `main` and record a baseline with the existing lockfile. The checks below mirror the unit-test and type-check CI workflow:

   ```bash
   npm ci --include=dev
   npm audit --include=dev
   export NODE_ENV=production PUBLIC_ENV=development
   npm run sync
   npm run build
   npm run test:unit
   npm run check
   ```

   Record the audit findings alongside the test results. `npm audit` can exit nonzero when it reports vulnerabilities; distinguish those findings from a registry or other execution error. If a baseline check already fails, investigate or record it before upgrading. Do not attribute it to the upgrade or hide it.

2. Inspect the package and the available releases before installing anything:

   ```bash
   npm outdated <package>
   npm explain <package>
   npm view <package>@<version> engines peerDependencies
   ```

   Replace the placeholders with a specific package and version. `npm outdated` lists the installed version, the newest version allowed by the existing range, and the latest release. For a security alert, choose a release that contains the fix and check its release notes and compatibility requirements. A nonzero exit from `npm outdated` can simply mean updates are available.

3. Prefer an update within the current major version (patch or minor), unless the fix requires a breaking change. If the desired version is already permitted by `package.json`, `npm update <package> --include=dev --package-lock-only` can update the lockfile without intentionally widening the declared range. The clean install in step 4 then installs that resolution. To change the declared version, install a specific reviewed release:

   ```bash
   npm install --include=dev <package>@<version>
   # For an existing development dependency, use --save-dev instead:
   npm install --include=dev --save-dev <package>@<version>
   # If the existing declaration is an exact pin, retain it with --save-exact.
   ```

   Use the command appropriate to the dependency, not both. Check related peer dependencies together (for example, the Storybook packages). Avoid updating the entire dependency tree, using `--force`, or relaxing the project's installation protections simply to make an installation succeed. For transitive dependencies, inspect which direct dependency brings them in with `npm explain`; do not add an unrelated direct dependency just to silence an alert.

   If an urgent security fix is newer than the project's three-day release-age cutoff, verify the advisory, the specific fixed version, and its compatibility first. For that reviewed update only, override the cutoff on the installation command:

   ```bash
   npm install --include=dev --min-release-age=0 <package>@<version>
   ```

   Use `--save-dev` or `--save-exact` as appropriate to the existing dependency declaration. Do not change `.npmrc`. This override applies to the installation invocation, so review the entire lockfile diff and confirm that no unrelated new releases were pulled in. Run the regular checks and audit afterward with the repository's normal protections.

4. Inspect what actually changed and redo the clean baseline checks:

   ```bash
   git diff -- package.json package-lock.json
   npm ci --include=dev
   npm ls <package>
   npm audit --include=dev
   npm run sync
   npm run build
   npm run test:unit
   npm run check
   ```

   Review unexpected changes in the lockfile, including transitive dependencies and peer versions. Compare the new audit findings to the baseline rather than automatically running `npm audit fix` or using `--force`. If applicable, run the relevant browser or Storybook tests as well (see the sections below); use the local stack or an approved preview, never production credentials. If you also use the Docker development stack, stop and reinstall before restarting:

   ```bash
   make down
   make install
   make dev
   ```

   This ensures the restarted Vite process uses the updated dependencies.

5. For a **major** version upgrade, use a separate branch or pull request. Read the package's migration guide and changelog, check supported Node and peer versions, update any related dependencies as a coherent set, and adjust application code or configuration where necessary. Use the same checks above plus targeted regression tests for affected features. Treat pre-1.0 dependencies with similar care because minor updates can be breaking. Do not regenerate failing snapshots merely to make tests pass: verify that the change is expected.

6. Commit the intended manifest and lockfile changes together (or only the lockfile when the declared range did not change). In the pull request, identify the old and new versions, why the update was needed, any compatibility or migration considerations, and the checks that passed. If the update fails, keep the failed attempt isolated on its branch or discard it without touching `main`.

#### Cleaning up dependencies

We've added [knip](https://knip.dev/) to our workflow to help clean up unused files and dependencies. Run it with `npm run knip` to lint the codebase. Knip is an imperfect tool, so be sure to check for errors before committing and pushing changes. It's generally safe to leave unused files in the codebase.

### Unit tests

Run unit tests with `npm run test:unit`. Running `npm run test:watch` will re-run tests as code changes.

We use snapshots for testing component rendering. After updating Svelte components or styles, snapshot tests may fail if they're not updated. To update snapshots, run `npm run test:unit -- -u`.

### End-to-end (browser) tests

We use [Playwright](https://playwright.dev) for end-to-end tests that run in a real browser against a running site. They live in the `tests/` directory (separate from the unit tests under `src/`). See [`tests/README.md`](tests/README.md) for full details.

Install the browser binary once:

```sh
npx playwright install chromium
```

Then run:

```sh
npm run test:e2e          # run all e2e tests
npm run test:e2e:ui       # interactive UI mode (great for debugging)
npm run test:e2e:headed   # watch the browser as tests run
npm run test:e2e:report   # open the last HTML report
```

By default tests run against `https://www.dev.documentcloud.org`. Override the target with the `URL` environment variable. In CI this is set automatically to the PR's Cloudflare preview deploy (`https://preview-<PR_NUMBER>.staging.documentcloud.org`):

```sh
URL=https://preview-123.staging.documentcloud.org npm run test:e2e
```

#### Authenticated tests

Tests are split into projects by the file name:

- `*.anon.spec.ts` — logged-out tests, run in the `chromium` project.
- any other `*.spec.ts` — logged-in tests, run in the `authenticated` project.

The `authenticated` project depends on a `setup` project that logs in through Squarelet once and saves the session to `playwright/.auth/user.json` for reuse. To run these, set credentials for a dedicated dev/staging test account (never a production login) in `.env`:

```sh
DC_TEST_USERNAME=...
DC_TEST_PASSWORD=...
```

If these are unset, the auth setup is skipped and the authenticated tests don't run.

### Development

The functional tests are colocated with the files they test, like this:

```
src/lib/api/
├── accounts.ts
├── addons.ts
├── collaborators.ts
├── documents.ts
├── embed.ts
├── feedback.ts
├── flatpages.ts
├── notes.ts
├── projects.ts
├── sections.ts
├── tests
│   ├── accounts.test.ts
│   ├── addons.test.ts
│   ├── collaborators.test.ts
│   ├── documents.test.ts
│   ├── embed.test.ts
│   ├── notes.test.ts
│   ├── projects.test.ts
│   └── sections.test.ts
└── types.d.ts
```

Component tests use the [Svelte Testing Library](https://testing-library.com/docs/svelte-testing-library/intro/) and are also colocated near the components they test, usually in a `tests` folder.

With any change, be sure to:

- develop it on a branch
- run tests and type checks locally (`npm run test` and `npm run check`)
- ensure `npm run build` finishes without errors

Our CI process _should_ catch any regressions, but it's always worth checking things locally.

## Legacy embed scripts

Earlier interations of DocumentCloud used scripts to inject the viewer, pages and notes into other web pages. This approach has been deprecated in favor of `iframe`-based embeds, but lots of legacy embeds exist across the internet. To support these older embeds, we've rewritten the original scripts to inject an `iframe` where appropriate.

These scripts live in the `src/embeds` directory and are built with `esbuild`. They're not part of the larger SvelteKit project, so they have a separate build process that may change later. (Our main build tool, Vite, also depends on `esbuild`.)

## Storybooks

Storybooks are used to create isolated environments for developing, testing and demonstrating the Svelte components that compose the user interface.

Storybooks run locally to your machine, not in the Docker container.

To run the Storybook dev server:

```sh
npm run storybook
```

To set and manage your Node version, you can use [NVM](https://github.com/nvm-sh/nvm) or [nodenv](https://github.com/nodenv/nodenv):

```sh
node -v
nvm install 20
# or
nvm install --lts
```

## Thanks

<a href="https://www.chromatic.com/"><img src="https://user-images.githubusercontent.com/321738/84662277-e3db4f80-af1b-11ea-88f5-91d67a5e59f6.png" width="153" height="30" alt="Chromatic" /></a>

Thanks to [Chromatic](https://www.chromatic.com/) for providing the visual testing platform that helps us review UI changes and catch visual regressions.
