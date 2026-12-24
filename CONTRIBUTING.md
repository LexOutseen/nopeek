# Contributing

Use Node.js 22.13.0 and npm 10 for compatibility with the pinned NSFWJS package. Install dependencies with npm ci, then run npm run build. Use a temporary browser profile for testing.

~~~sh
npx playwright install chromium
npm test
npm run test:load
npm run test:ui
~~~

Alternatively set NP_BROWSER to a compatible Chromium executable. Browser tests start local fixtures on loopback and load the unpacked extension. The full suite exercises local models, so allow time for the first scan.

Run node scripts/check-source.mjs after staging changes in Git.

Edit src/ for analysis changes and extension/ for the user interface, rules and browser integration. Rebuild after changing analysis code. Do not commit generated bundles, weights, browser profiles, personal images or backups.

For pull requests, describe the behavior change, list tests run, and include redacted screenshots for visible changes. Explain changes to permissions or network requests. Submit only material you have permission to contribute.
