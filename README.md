# Afterword

They may have left money nobody told you about. Drop in the bank statement of someone who has died, and Afterword finds the insurance, deposits, shares and pensions hiding in it. Then it puts every claim in a safe order, and checks what the bank may ask for. For families in India.
An open agentic website for the [Open Agentic Web Challenge](https://cognizant-agenticweb.devpost.com/).

## Run it
Needs Node.js 22 or newer. No packages to install.

```shell
node tools/build.mjs
node tools/serve.mjs
```
Open http://127.0.0.1:8080/ and select **Try a sample statement**. The page works without an AI key. The assistant needs yours.

## Test it
```shell
node --test "site/tests/*.test.mjs"
```
The official check, from a clone of [agentic-web](https://github.com/cognizant-ai-labs/agentic-web):
```shell
node conformance/check_site.mjs http://127.0.0.1:8080/ --local-site
```

## Publish it
Live at https://siddardhaintern.github.io/afterword/. Every push to `main` runs the tests, builds for the public address and publishes with GitHub Pages.

For another host, build for its address first, then upload `site/`:
```shell
node tools/build.mjs --base https://YOUR-HOST/PATH/
```
The host must send `Access-Control-Allow-Origin: *` on the public JSON files. Run the build without `--base` to go back to local use. Add `--desks https://SECOND-HOST/PATH/` if the sample organisations are served from another address. On a single host, the visitor sees no question before a sample organisation is asked.

## How it is put together
| Path | What it is |
| --- | --- |
| `site/statement/` | The reusable Statement Reader, with a live demo page. Reads PDF, Excel, CSV and SMS on the device, and checks its own reading |
| `site/js/found.js` | What each find means for the family, and what to do next |
| `site/js/bank-says.js` | Checks a bank's demand against RBI's directions, paragraph by paragraph, and writes the reply |
| `site/js/questions.js` | Fifteen common questions with checked answers and sources, for the page and the assistant |
| `site/js/money-actions.js` | Two general look-ups that other agentic sites can call |
| `tools/make_sample.py` | Makes the invented sample statement (needs reportlab) |
| `site/js/rules.js` | Papers for each organisation, with sources |
| `site/js/plan.js` | Order, deadlines, and "what if I do this now?" |
| `site/js/disclosure.js` | Which facts each letter may contain |
| `site/need-to-know/` | The reusable tool behind it, with a live demo page. `partner-gate.js` stops a request to another site that says too much |
| `site/js/listen.js` | Turns what the reader finds into proper names and a plan, with fixed patterns as a fallback |
| `site/js/reader.js`, `site/reader-*.bin` | Two small neural networks we trained, which vote and read the sentence on the visitor's device |
| `training/` | How the reader was trained and tested, with its data sources |
| `site/js/trail.js` | Shows which assistant asked which, lists the sources behind an answer or warns when nothing was looked up, and checks every AI request for private facts |
| `site/js/steady-model.js` | Keeps answering when a free model is busy or at its limit |
| `site/recording.json` | A real conversation, for visitors without a key |
| `site/js/case-file.js` | The one shared case, used by both the page and the agents |
| `site/site-actions.js` | The functions offered to the agents |
| `src/desks.mjs`, `tools/build.mjs` | Sample organisations, and the build that writes every agent file |
| `site/runtime/`, `vendor/` | The challenge's browser runtime and tools, Apache 2.0, unchanged apart from line endings |

## Agents
- `afterword_guide` talks to the visitor, records organisations, and asks partner desks.
- `sequence_keeper` knows the order, papers and deadlines.
- `money_finder` explains what a statement shows, what one line means, and whether a bank may ask for something.
- `letter_desk` is the only agent that can release a letter, and the page asks the visitor first.
- Three invented organisations (`site/desks/`) each publish their own agent network.
- For a suspicious call or message, the guide can ask [Asli ya Nakli?](https://mrityunjay1199.github.io/asli-ya-nakli-web/), another team's live scam checker, after the visitor agrees.

Other agentic sites can call `afterword` for general rules: `papers_for_organisation`, `look_up_rbi_rules` and `explain_statement_line`. They can never read a family's case or statement.

[Agent Customs](https://montbaga.github.io/agent-customs/), another entrant's safety tool, checked Afterword's public agent files on 29 December 2026: Cleared, 16 of 16 checks passed ([signed certificate](https://montbaga.github.io/agent-customs/receipts/siddardhaintern.github.io/afterword/afterword.json)). It does not cover the statement reader or the advice.

## Privacy and limits
- The statement is read on the device and never uploaded. The agents see what kind of thing was found and with which company, never a line, date or amount from it, or the account holder's name.
- Finds are signs, not promises. Each organisation decides its own claim.
- Names, phone numbers and account numbers typed in the form are never offered to the agents. Anything typed into the chat does go to the visitor's AI provider.
- The page reads every request before it goes to the AI provider or to another organisation's assistant. Under each answer it says what it found. A request that tells an organisation too much is stopped in code.
- Nothing is stored after the tab closes. Nothing is sent to any organisation: the visitor prints or copies each letter.
- General information, not legal advice. It assumes no will and no dispute between heirs.

## Licence
MIT, see `LICENSE`. `site/banks.json` and `site/statement/bank-codes.json` come from Razorpay's [IFSC registry](https://github.com/razorpay/ifsc), MIT. PDFs are opened with [PDF.js](https://mozilla.github.io/pdf.js/), Apache 2.0. The statement reader was tested on AgamiAI's [Indian Bank Statements](https://huggingface.co/datasets/AgamiAI/Indian-Bank-Statements) (Apache 2.0) and two CC0 transaction sets from Kaggle; none of that data is in this repository. The sentence reader's data sources are credited in `training/README.md`. `vendor/` and `site/runtime/` come from the challenge repository under Apache 2.0.
