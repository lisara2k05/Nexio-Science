# Science with Dulan Malaka

A React and Vite website for Science with Dulan Malaka. GitHub Pages hosts the public website; student accounts and class management require a separately hosted API.

## Run locally

Install Node.js 22 or newer, then run:

```sh
npm ci
npm run dev
```

The public pages and weekly class schedule work without an API. To enable the student and admin portals, configure `VITE_API_URL` in `client/.env` with the HTTPS base URL of a compatible API. The frontend calls endpoints under `${VITE_API_URL}/api`; the API must allow browser requests from the deployed site origin.

## Deploy with GitHub Pages

1. Push this project to a GitHub repository.
2. In **Settings → Pages**, choose **GitHub Actions** as the build and deployment source.
3. Push to the `main` or `master` branch. The workflow in `.github/workflows/deploy.yml` builds and deploys the site.

The workflow handles repository subpaths and creates a `404.html` fallback so routes continue to load on refresh. For this repository, the Pages URL is `https://lisara2k05.github.io/Nexio-Science/`. The PHP API is in `infinityfree/api/index.php` and is configured at `https://nexioscience.gt.tc`; deploy it to a PHP host with cURL enabled, along with `infinityfree/api.htaccess` as the host's root `.htaccess` and the protected `infinityfree/private/` folder. Keep `private/config.php` out of Git and verify that requesting `/private/config.php` is denied.

The private PHP config's `allowed_origin` must be exactly `https://lisara2k05.github.io` (the origin, without the repository path). The GitHub Pages workflow builds with the public API origin `https://nexioscience.gt.tc`. The API restricts browser access to the configured origin; the API itself must be hosted separately because GitHub Pages cannot run PHP or Node.js server code.

## Google Sheets integration

The Apps Script in `server/google-apps-script/Code.gs` can provide the private Google Sheets storage layer for a separately deployed API. Set `SPREADSHEET_ID` and a long random `API_SECRET` in Apps Script project properties, then deploy the script as a web app. Never put the secret in frontend code or commit it.

`server/.env.example` documents the variables used by the local admin-seeding utility. Copy it to `server/.env` only for local use; `.env` files are ignored by Git. Keep the Apps Script secret and JWT secret only in the private PHP config or Apps Script properties, never in GitHub Actions variables or frontend code.

## Build

```sh
npm run build
```

The generated site is written to `client/dist/`. Build output and dependencies are generated locally and should not be committed.
