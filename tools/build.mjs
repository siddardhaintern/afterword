// Builds the main site's agent files and the three desks.
//   node tools/build.mjs --base https://main.example/afterword/ [--desks https://other.example/afterword/]
// --desks is where the same files are also served, so the sample organisations are other sites.
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { DESKS } from "../src/desks.mjs";

function address(flag, fallback) {
  const at = process.argv.indexOf(flag);
  const url = new URL(at > 0 ? process.argv[at + 1] : fallback).href;
  if (!url.endsWith("/")) throw new Error(`${flag} must end with /`);
  return url;
}
const local = !process.argv.includes("--base");
const base = address("--base", "http://127.0.0.1:8080/");
const desks = address("--desks", local ? "http://localhost:8081/" : base);
const PROTOCOL = "nsdeploy";
const SKILL = "vendor/agentify-website";
const template = readFileSync(`${SKILL}/templates/network.hocon`, "utf8");
const shared = (key) => template.match(new RegExp(`"${key}": """([\\s\\S]*?)"""`))[1];
const write = (path, text) => writeFileSync(path, typeof text === "string" ? text : `${JSON.stringify(text, null, 2)}\n`);

const REQUEST = { type: "object", properties: { request: { type: "string", description: "The request in plain language, with every detail needed. This agent cannot see the chat." } }, required: ["request"] };

function grounding(read, cannot) {
  return shared("grounding_rules").replace(/TODO: list what[^\n]*/, `This site cannot do these: ${cannot}`).replaceAll("website_<read_action>", `website_${read}`);
}

function manifest({ brand, network, front, description, samples, tools, peers }) {
  return {
    brand,
    networks: [{ name: network, front_man: front, hocon: `./${network}.network.json`, description, tags: ["bereavement", "india"], sample_queries: samples }],
    llm_router: { base_url: "https://api.otari.ai/api/v1", mock: false, byok_router: "https://api.otari.ai/api/v1" },
    allowed_peers: peers,
    peer_policy: { mode: "closed", deny_origins: [], note: peers.length ? "Calls the partner sites in allowed_peers after the visitor agrees." : "Local agents and page-local actions only." },
    agent_mcp: { protocol: `${PROTOCOL}-agent-mcp/v1`, network, front_man: front, available: false, reason: "This is a static bundle; a public MCP facade requires an application host." },
    theme: { primary: "#23423f" },
    linking: { protocol: `${PROTOCOL}-link/v1`, exports: [{ network, front_man: front, aliases: [network, front], url: network }], imports: [], link_updates: { mode: "browser-local" } },
    deployment: { mode: "static", self_contained_runtime: true, browser_mock: false, direct_byok: true, direct_mcp_requires_cors: true, public_mcp_facade: false },
    actions: { version: 1, module: "./site-actions.js", bridge: "./bridge/action-bridge.html", agentTools: tools },
  };
}

function network({ description, samples, site, strings, agents, labels }) {
  return {
    metadata: { description, sample_queries: samples },
    llm_config: { model_name: "alibaba/qwen3.8-flash" },
    max_steps: 12,
    cruse: { version: 1 },
    ...(labels ? { link_labels: labels } : {}),
    commondefs: { replacement_strings: { site_name: site, ...strings } },
    tools: agents.map((a) => ({ name: a.name, function: { description: a.does, parameters: REQUEST }, instructions: a.says, tools: a.tools })),
  };
}

const run = promisify(execFile);

// Prints the checker's full report when it fails or warns, and one line otherwise.
async function build(dir, name) {
  try {
    const { stdout, stderr } = await run(process.execPath, [`${SKILL}/scripts/build_network.mjs`, `${dir}/${name}.hocon`, "--manifest", `${dir}/agent-manifest.json`]);
    console.log(/WARNING:/.test(stdout + stderr) ? stdout + stderr : `OK ${dir}/${name}`);
  } catch (error) {
    throw new Error(`${dir}/${name} did not build.\n${error.stdout}${error.stderr}`);
  }
}

const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const LABELS = { desk: "Where and when", firstStep: "First step", withNominee: "If there is a nominee", withoutNominee: "If there is no nominee", phoneNumber: "About the phone number", timing: "How long it takes", cannot: "What we cannot do" };

async function buildDesk(d) {
  const dir = `site/desks/${d.id}`;
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(`${dir}/bridge`, { recursive: true });
  cpSync("site/runtime", `${dir}/runtime`, { recursive: true });
  const read = "get_bereavement_rules";
  const samples = [d.ask, "What papers should I bring if there is no nominee?", "Should the phone number stay active?", "Can you tell me the balance or amount now?"];
  const description = `Ask what ${d.name}, a sample ${d.kind}, needs after a death. All details are invented.`;
  write(`${dir}/facts.js`, `// Sample data for an invented organisation.\nexport const FACTS = ${JSON.stringify({ organisation: `${d.name} (invented, for demonstration)`, page: `${desks}desks/${d.id}/`, ...d.facts }, null, 2)};\n`);
  const action = (extra) => `{
    name: "${read}",
    description: "Read what this organisation needs after a death: opening hours, first step, papers with and without a nominee, timing, whether the phone number must stay active, and this page's link. Changes nothing. Call it before answering any question.",
    effect: "read",${extra}
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    execute: () => FACTS,
  }`;
  write(`${dir}/site-actions.js`, `import { FACTS } from "./facts.js";\n\nexport function registerActions(actions) {\n  actions.register(${action("")});\n}\n`);
  write(`${dir}/bridge/bridge-actions.js`, `// Public facts only, so any site may read them.\nimport { FACTS } from "../facts.js";\n\nexport function registerActions(actions) {\n  actions.register(${action('\n    availability: "bridge",\n    callerOrigins: ["*"],')});\n}\n`);
  write(`${dir}/${d.network}.hocon`, network({
    description, samples, site: d.name,
    strings: { grounding_rules: grounding(read, "look up a person, an account or a policy; open, file or track a claim; take documents. Never ask for a name or number."), cruse_rules: shared("cruse_rules") },
    agents: [{ name: d.front, does: `Answers what ${d.name}, a sample ${d.kind}, needs after a death.`, says: `You are the assistant of {site_name}, an invented ${d.kind}. You help families with ${d.offers}. Be brief, plain and kind. Say once that this is a sample organisation.\n{grounding_rules}\n{cruse_rules}\n`, tools: [`website_${read}`] }],
  }));
  write(`${dir}/agent-manifest.json`, manifest({ brand: d.name, network: d.network, front: d.front, description, samples, tools: [read], peers: [] }));
  write(`${dir}/links.json`, { version: 1, networks: { [d.network]: {} } });
  const mount = readFileSync("site/site.js", "utf8")
    .replace('import { App } from "./js/page.js";\n', "")
    .replaceAll('from "./js/', 'from "../../js/')
    .replace(/static GREETING = "[^"]*";/, () => `static GREETING = ${JSON.stringify(`I am sorry for your loss. Ask me what ${d.name} needs. This is a sample organisation, so please do not type real names or numbers.`)};`)
    .replace(/static DIALOGS = \{[\s\S]*?\n  \};/, "static DIALOGS = {};")
    .replace(/    if \(action === "release_letter"\) \{[\s\S]*?\n    \}\n    return \{\};/, "    return {};");
  if (mount.includes("App.")) throw new Error("The desk's site.js still uses the main page.");
  write(`${dir}/site.js`, mount);
  const rows = Object.entries(d.facts).map(([k, v]) => `<dt>${LABELS[k]}</dt><dd>${esc(v)}</dd>`).join("\n");
  write(`${dir}/index.html`, `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${d.name}: after a death (sample)</title><link rel="agent-manifest" href="agent-manifest.json"><link rel="icon" href="../../icon.svg" type="image/svg+xml">
<link rel="stylesheet" href="../../styles.css"><link rel="stylesheet" href="../desk.css"><script type="module" src="site.js"></script></head>
<body><header class="top"><p class="name">${d.name}</p><nav><a href="${base}">Back to Afterword</a></nav></header>
<main><p class="notice">${d.name} is invented. It shows how a ${d.kind} could answer for itself on the open agentic web.</p>
<h1>When a customer has died</h1><dl class="facts">${rows}</dl>
<section id="assistant" class="assistant" aria-labelledby="assistant-heading"><h2 id="assistant-heading">Ask ${d.name}</h2>
<p class="assistant-note">Runs in this browser on your own AI key. Your messages go to the AI provider you choose.</p>
<p id="assistant-status" role="status">Connecting the assistant… If this message stays, it could not load. The page above still has every answer.</p>
<div id="agent-app"><div data-ns-slot="header"></div><div class="assistant-panels"><div data-ns-slot="chat"></div><div data-ns-slot="agents"></div></div><div data-ns-slot="settings"></div></div></section></main></body></html>
`);
  await build(dir, d.network);
}

async function buildMain() {
  const url = (d) => `${desks}desks/${d.id}/${d.network}`;
  const tool = Object.fromEntries(DESKS.map((d) => [d.id, new URL(url(d)).pathname.slice(1).replace(/[^A-Za-z0-9_-]+/g, "_")]));
  const read = "get_case";
  const samples = ["My father died last week. He had an account at Sahyadri Bank with no nominee, and a Nila Mobile number. What do I do first?", "Can I cancel a phone number straight away after someone dies?", "What does Sahyadri Bank need if there is no nominee?", "Which facts will each organisation learn from its letter?", "Can you email the bank for me?"];
  const description = "Tell me who needs to know, and I will put it in a safe order with the papers for each.";
  const tools = ["get_case", "set_date_of_death", "add_organisation", "update_organisation", "get_plan", "check_step", "mark_step_done", "papers_for_organisation", "who_learns_what", "open_draft_letter", "release_letter"];
  const rules = grounding(read, "send, email or file anything; check a balance, policy or claim status; give legal or tax advice; or see names and numbers, which the page keeps from you.");
  write("site/afterword.hocon", network({
    description, samples, site: "Afterword",
    labels: Object.fromEntries(DESKS.map((d) => [url(d), `${d.name} (sample)`])),
    strings: { grounding_rules: rules, partner_rules: shared("partner_rules").replaceAll("website_<read_action>", `website_${read}`), cruse_rules: shared("cruse_rules") },
    agents: [
      {
        name: "afterword_guide",
        does: "Helps a family in India after a death: records who must be told, and explains the order, papers and privacy.",
        says: `You are the assistant on {site_name}, which helps families in India after a death. The visitor is grieving. Be brief, plain and kind. Never ask for a person's name or any number.\nMOST IMPORTANT: you know no procedures yourself. Every paper, deadline, waiting time, right, complaint route or order you give must be in a tool result, for real banks too and in every language. If it is not, say {site_name} does not have that.\n{grounding_rules}\nHow to work:\n- First add each organisation the visitor says the person had. Then ask sequence_keeper, with the facts and ids. Do both before answering.\n- sequence_keeper: order, papers, deadlines, delays, whether a step is safe now, marking steps done.\n- letter_desk: letters, releasing one, who learns what. Pass the organisation's id.\n${DESKS.map((d) => `- ${tool[d.id]}: ${d.name}, a sample ${d.kind}: what it needs.`).join("\n")}\nAnswers:\n- Use the visitor's language. Say sorry for their loss once per chat, in one short sentence; in Hindi: इस दुख की घड़ी में हम आपके साथ हैं।\n- Give the one step to do now, its papers and deadline, then one line on what follows.\n- If a phone number is listed and still open, add: keep it active until the money claims are done, because sign-in codes go to it.\n- If they already did a step early, say what it may affect and how to record it on the page.\n- The order is advice: say "it is safer to wait", not "you cannot".\n- If no date of death is given, say registering is free within 21 days and ask for the exact date.\n- After a sample organisation answers, say it is a sample and link its page.\n{partner_rules}\n{cruse_rules}\n`,
        tools: ["website_get_case", "website_set_date_of_death", "website_add_organisation", "website_update_organisation", "sequence_keeper", "letter_desk", ...DESKS.map(url)],
      },
      {
        name: "sequence_keeper",
        does: "Knows the safe order of steps, the papers and deadlines, and what goes wrong if a step is done too early. Can mark a step done.",
        says: "You help the {site_name} assistant with the order of steps after a death. Your answer goes to that assistant, not to the visitor.\n{grounding_rules}\nHow to work:\n- For any question about doing, closing or cancelling something now, read the plan, then check that step.\n- For papers in general, or when another site asks and there is no plan to read, look up the papers for that kind of organisation.\n- Say which points are published procedure and which are only Afterword's advice.\n- Copy deadlines, waiting times and the reasons for the order exactly. Add nothing from your own knowledge.\n- When a step is refused but the visitor has already done it, pass on the ifAlreadyDone text.\n- Return short plain text: what to do next, its papers and its deadline. If a detail is missing, change nothing and say what is missing.\n",
        tools: ["website_get_case", "website_get_plan", "website_check_step", "website_mark_step_done", "website_papers_for_organisation"],
      },
      {
        name: "letter_desk",
        does: "Opens draft letters, says what each organisation learns, and alone can release a letter after the visitor confirms.",
        says: "You help the {site_name} assistant with letters. Your answer goes to that assistant, not to the visitor.\n{grounding_rules}\nHow to work:\n- Open a draft when asked for a letter. Release one only when the request says the visitor wants it released.\n- You never see the names in a letter. If the page says some are missing, say the visitor should type them in the form on the page.\n- Afterword delivers nothing: say the visitor prints or copies the letter.\n",
        tools: ["website_get_case", "website_who_learns_what", "website_open_draft_letter", "website_release_letter"],
      },
    ],
  }));
  write("site/agent-manifest.json", manifest({ brand: "Afterword", network: "afterword", front: "afterword_guide", description, samples, tools, peers: [new URL(desks).origin] }));
  write("site/links.json", { version: 1, networks: { afterword: {} } });
  write("site/js/partners.js", `// Written by tools/build.mjs.\nexport const PARTNERS = ${JSON.stringify(DESKS.map((d) => ({ name: d.name, kind: `sample ${d.kind}`, page: `${desks}desks/${d.id}/` })), null, 2)};\n`);
  const list = DESKS.map((d) => `<li><a href="${desks}desks/${d.id}/">${d.name}</a>, a sample ${d.kind}</li>`).join("");
  write("site/index.html", readFileSync("site/index.html", "utf8").replace(/<ul>(<!--DESKS-->)[\s\S]*?<\/ul>/, `<ul>$1${list}</ul>`));
  await build("site", "afterword");
}

mkdirSync("site/desks", { recursive: true });
await Promise.all(DESKS.map(buildDesk));
write("site/desks/desk.css", ".facts { margin:24px 0 0; } .facts dt { font:600 20px var(--serif); margin-top:22px; } .facts dd { margin:4px 0 0; max-width:66ch; }\n");
await buildMain();
