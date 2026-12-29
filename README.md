# Self-healing locators measured on OWASP Juice Shop

This experiment supplies data for the InfoQ article on self-healing tests. It records Playwright locators on one release of a real open-source Angular app, runs the same tests on later releases, and checks whether each healing strategy repairs the test correctly or hides a problem.

Last updated: December 28, 2026.

## The GitHub project under test

| Item | Value |
| --- | --- |
| Project | OWASP Juice Shop, a deliberately insecure web shop |
| Repository | https://github.com/juice-shop/juice-shop |
| License | MIT |
| Front end | Angular with Angular Material |
| Baseline release | v14.0.0 (locators are recorded here) |
| Later releases | v15.3.0, v16.0.1, v17.3.0, v18.0.0, v19.2.1, v20.5.0 |
| App changes made by us | None to its source. Defects are injected in the browser while a test runs. |

Our runs used the packaged Linux builds from the project's GitHub releases page. `docker-compose.yml` uses the project's own Docker images of the same versions. CI runs the 13 tests with known-good locators on those images, and all 91 runs pass. The published healing results come from the packaged builds.

Every release runs on its own port:

| Release | Local address |
| --- | --- |
| v14.0.0 | http://127.0.0.1:4101 |
| v15.3.0 | http://127.0.0.1:4102 |
| v16.0.1 | http://127.0.0.1:4103 |
| v17.3.0 | http://127.0.0.1:4104 |
| v18.0.0 | http://127.0.0.1:4105 |
| v19.2.1 | http://127.0.0.1:4106 |
| v20.5.0 | http://127.0.0.1:4107 |

The healing code in `src/healing/` comes from Suresh's `selfheal-lab` pilot. Only the call to Claude in `llm.ts` has changed since the published results.

## Run it locally

You need Node 20.19 or later and Docker Desktop. The commands are the same on Windows, macOS and Linux.

```
git clone https://github.com/surkuar/self-healing-playwright
cd self-healing-playwright
npm install
npx playwright install chromium
npm run apps:up
npm run apps:wait
npm run reference
npm run drift
npm run defects
npm run score
npm run apps:down
```

`npm run apps:wait` waits up to five minutes for all seven releases to answer. `npm run check` prints their status at any time.

`npm run reference` runs all 13 tests on all seven releases with known-good locators. All 91 runs must pass before the other results mean anything.

`npm run drift` runs the recorded v14.0.0 locators on every release, three times. In our setup each repeat took about 7 minutes with 6 workers. `npm run defects` runs the 148 injected defects under every strategy and threshold, and took about 25 minutes. Both overwrite the files in `results/`, so copy that folder first if you want to keep it.

`npm run score` rebuilds the summary and the CSV files from the raw files. It needs neither Docker nor a browser.

For a shorter run, set these environment variables:

| Variable | Meaning | Default |
| --- | --- | --- |
| `TREATMENTS` | Strategies to run, for example `T2,T4` | `REF,T0,T1,T2,T3,T4` |
| `REPEATS` | Repeats of the drift run | `3` |
| `THRESHOLDS` | Extra T4 confidence thresholds | `0.3,0.5,0.6,0.9` |
| `WORKERS` | Browsers in parallel | `4` |

In PowerShell, for example: `$env:TREATMENTS="T0,T4"; $env:REPEATS="1"; npm run drift`

Keep Juice Shop on your own machine. It is insecure on purpose, and `docker-compose.yml` binds it to 127.0.0.1 only.

### Use a real LLM

The published results had no API key, so T3 and the last step of T4 used the pilot's rule-based stand-in (`mock-llm`). With `ANTHROPIC_API_KEY` set, both call Claude. The client has been tested against a local fake server, not yet against the real API. The healing code has no Gemini or OpenAI client.

In PowerShell, this asks for the key without showing it and keeps it only in that window:

```
$env:ANTHROPIC_API_KEY = [Net.NetworkCredential]::new('', (Read-Host "API key" -AsSecureString)).Password
npm run llm:check
```

`npm run llm:check` makes one small paid call and stops with the error if the key or the model name is wrong. Then run `npm run drift`, `npm run defects` and `npm run score` in the same window.

| Variable | Meaning | Default |
| --- | --- | --- |
| `HEAL_LLM_MODEL` | Claude model | `claude-sonnet-5-5` |
| `HEAL_LLM_EFFORT` | How much the model thinks: `low`, `medium` or `high` | `low` |

Each call's token counts go to `llm-*.jsonl` beside the raw results. If a call to Claude fails, `npm run score` refuses to score that file, because a failed call would look like a caught defect. Never put the key in a file in this repository.

## Test data

Each test creates its own customer through the API, so tests share no state and need no seeded account.

| Data | Value |
| --- | --- |
| Customer email | `t<timestamp><random>@example.com`, new for each test |
| Password | `Passw0rd!` |
| Security question | Id 2 (mother's maiden name), answer `x` |
| Browser | Chromium, 1280 x 900, English, welcome and cookie banners dismissed |

| Test | Data it uses | What it checks |
| --- | --- | --- |
| logs in | The new customer | Account menu shows the customer's email |
| rejects a wrong password | Password `wrong-password` | "Invalid email or password." |
| registers a customer | Email `r<timestamp><random>@example.com`, question "Mother's maiden name?", answer `Smith` | Login page heading reads "Login" |
| sends customer feedback | Comment `Great juice`, rating raised with the right arrow key, CAPTCHA sum computed from the page | "Thank you for your feedback" |
| files a complaint | `The bottle was broken` | "Customer support will get in touch with you soon" |
| saves an address | Norway, Pat Tester, 5551234567, 12345, 1 Main Street, Oslo, Viken | Name column reads "Pat Tester" and Country column reads "Norway" |
| changes the password | `Passw0rd!` to `N3wPassw0rd!` | "Your password was successfully changed" |
| adds a product to the basket | Search for `banana`, which returns one product | Basket counter reads 1 |
| increases the quantity | 2 x Banana Juice (product id 6, price 1.99) | Quantity 3, total 5.97 |
| removes an item | 2 x Banana Juice | Total Price: 0 |
| chooses a delivery speed | A saved address, "One Day Delivery" | Heading "My Payment Options" |
| saves a payment card | Pat Tester, 4111111111111234, month 7, year 2085 | Saved card reads `************1234` |
| rejects an invalid coupon | `XXXXXXXXXX` | "Invalid coupon" |

## How the experiment works

A script recorded the locators from v14.0.0: the element's id if it has one, otherwise a CSS path. Nobody picked locators by hand to make a point. There are 61 locators across the 13 tests, in `experiment/locators-v14.0.0.json`.

`src/oracle.ts` holds a second, hand-checked locator for each element that works on all seven releases. The healers never see it. The harness uses it to decide whether a healer returned the right element.

| Strategy | What it does when a locator finds nothing |
| --- | --- |
| REF | Uses the hand-checked locators. This is the control run. |
| T0 | Fails the test |
| T1 | Tries test ID, then role and name, then exact text, and needs a unique match |
| T2 | Takes the most similar element, however low the score |
| T3 | Lets the LLM (here the stand-in) choose from the elements on the page |
| T4 | Tries T1 first. Assertion targets stop there. Action targets may use T2, then T3, at 0.75 confidence or higher. |

The defect run covers v14.0.0 and v20.5.0. For each release it removes each of the 61 elements in turn, and makes each of the 13 tests' main API call return HTTP 500. That gives 148 cases in `experiment/defect-cases.json`. A case counts only if the test fails on it with known-good locators; 144 do.

`npm run check:assertions` confirms that no `expect()` in the tests has changed since `assertions.lock.json` was written.

## Results

Full tables are in `results/summary.md`. All 273 control runs passed. The first two columns below show how often a strategy repaired tests that broke through real changes between releases. The last shows how many of the 144 injected defects ended up as passing tests.

| Strategy | Clean repairs of broken tests | Heals that picked the right element | Defects masked |
| --- | --- | --- | --- |
| T0 no healing | 0 of 140 | none | 0 of 144 |
| T1 identity only | 41 of 140 (29%) | 60 of 66 | 2 of 144 |
| T2 similarity, no gate | 107 of 140 (76%) | 159 of 165 | 8 of 144 |
| T3 rule-based stand-in, no gate | 81 of 140 (58%) | 122 of 152 | 6 of 144 |
| T4 gated, 0.75 | 71 of 140 (51%) | 124 of 130 | 4 of 144 |

The gated pipeline did mask defects here. It masked none of 5 in the pilot. Two of the four came from the delivery page: with "One Day Delivery" removed, the healer selected another speed and the test passed. At a threshold of 0.9 the pipeline still masked 3 of 144.

The other two came from the address form on v20.5.0, which shows a failure no healing gate sees. In v14.0.0, `#mat-input-1` is Country and `#mat-input-2` is Name. In v20.5.0 the two fields have swapped places, so the old ids still match, but each matches the other field. No healer runs. The test saves "Norway" as the name and "Pat Tester" as the country. T1's exact-text rule then finds both values in the wrong columns, and the test passes with a heal. This happened in all three repeats under every healing strategy, with no defect injected.

The wording of the assertion mattered as well. Under T2, 62 defects were caught only because the assertion compared text. With `toBeVisible()`, those assertions would have passed.

On v14.0.0 itself, the feedback test failed in 2 of 3 repeats without healing, because the recorded path to the confirmation message is unstable.

## Checks on GitHub

Two workflows run on every pull request and on every push to `main`.

| Workflow | What must pass |
| --- | --- |
| CI | TypeScript types, ESLint, the assertion lock, result tables that match the raw data, and all 91 control runs on the seven releases |
| Security | gitleaks over the full history, `npm audit` for high-severity issues, npm package signatures, and zizmor on the workflow files. It also runs every Monday. |

CodeQL scans the code on every pull request and push. Dependency review checks each pull request for vulnerable packages, and needs the dependency graph turned on in the repository settings. Dependabot proposes npm and GitHub Actions updates each week. It leaves the Juice Shop images alone, since the experiment depends on those exact releases, and `docker-compose.yml` pins them by digest.

Run the first four checks locally with `npm run typecheck`, `npm run lint`, `npm run check:assertions` and `npm run score`.

## Limits

- The v14.0.0 server crashed once during our runs. We discarded the affected v14.0.0 results and ran them again. `npm run score` now refuses files recorded while an app was down, and Docker restarts the app.
- This is one app. The breakages in v17 to v20 mostly come from the same change, so they are not independent samples.
- The defects are injected. The changes between releases are real.
- The locators are recorded ids and CSS paths. A suite built on roles or test IDs would break less often.
- The T3 and T4 numbers come from a rule-based stand-in and say nothing about how a real LLM would do.
- The pilot's threshold of 0.75 was kept and not tuned for this app.

## Files

| Path | Contents |
| --- | --- |
| `tests/juice-shop.spec.ts` | The 13 tests |
| `src/healing/` | The healer from the pilot |
| `src/fixtures.ts` | Test setup, defect injection, scoring of each element |
| `src/oracle.ts` | Hand-checked locators |
| `experiment/` | Recorded locators and the list of defects |
| `fingerprints/baseline.json` | Element fingerprints recorded on v14.0.0 |
| `scripts/run.ts`, `scripts/score.ts` | Runner and scoring |
| `results/summary.md` | All result tables |
| `results/defects.csv` | One row per strategy and defect |
| `results/drift.csv` | One row per strategy, release, test and repeat |
| `results/elements.csv` | One row per element lookup, with the HTML that came back |
| `results/drift/`, `results/defects/` | Raw run files and heal logs |

## License

MIT, see `LICENSE`. OWASP Juice Shop is a separate project with its own MIT license.

## Change log

- December 29, 2026: the tests now block requests to outside sites. Juice Shop v14.0.0 loads scripts from a public CDN, and a slow reply made pages time out. `npm run score` also refuses runs in which a page did not load. The published results are unchanged and contain no such timeouts.
- December 28, 2026: added the MIT license.
- December 28, 2026: added CI and security checks. The feedback test now solves the CAPTCHA with a small parser in place of `eval`. The published results came from the earlier version.
- December 29, 2026: fixed the call to Claude, which current models rejected. It now uses the Anthropic SDK. Added `npm run llm:check`, token logs and a scoring check for failed calls. The published results are unchanged.
- December 28, 2026: moved to the `self-healing-playwright` GitHub repository and added `package-lock.json`.
- December 28, 2026: first version, with 3 drift repeats and 148 injected defects.
