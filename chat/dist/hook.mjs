import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);

// src/chat.ts
import { readdir, readFile } from "node:fs/promises";
import { homedir } from "node:os";
import { basename, join } from "node:path";
var home = (env) => env.HOME || homedir();
function chatStateDir(env = process.env) {
  const appHome = env.HERDR_APP_HOME || join(home(env), ".config", "herdr-app");
  return join(appHome, "data", "herdr-chat");
}
var SHELLS = /* @__PURE__ */ new Set(["sh", "bash", "zsh", "dash", "fish"]);
async function chatOf(env, startPid, calls) {
  const terminal = env.HC_TERMINAL_ID;
  if (env.HERDR_CHAT_HOST !== "1" || !terminal) return null;
  const first = await calls.parentOf(startPid);
  if (!first) return null;
  const claude = SHELLS.has(basename(first.command).replace(/^-/, "")) ? first.ppid : startPid;
  const parent = claude === startPid ? first : await calls.parentOf(claude);
  if (!parent) return null;
  const chats = await calls.readChats(chatStateDir(env));
  const found = chats.find((c) => c.pid === parent.ppid && c.terminal === terminal && c.provider === "claude");
  return found && typeof found.chat === "string" && /^[\w-]+$/.test(found.chat) ? { chat: found.chat, terminal } : null;
}
function parsed(text2) {
  try {
    return JSON.parse(text2);
  } catch {
    return null;
  }
}
function processCalls(run2) {
  return {
    parentOf: async (pid) => {
      const r = await run2(["ps", "-o", "ppid=,comm=", "-p", String(pid)], { cwd: "/", timeoutMs: 5e3 });
      const m = /^\s*(\d+)\s+(.+?)\s*$/.exec(r.stdout);
      return r.code === 0 && m ? { ppid: Number(m[1]), command: m[2] ?? "" } : null;
    },
    readChats: async (dir) => {
      const names = (await readdir(join(dir, "chats")).catch(() => [])).filter((n) => n.endsWith(".json"));
      const records = await Promise.all(
        names.map((n) => readFile(join(dir, "chats", n), "utf8").then(parsed, () => null))
      );
      return records.filter((r) => r !== null);
    }
  };
}

// ../core/domain/other-machine.ts
var LOOPBACK_HOST = /^(localhost|.+\.localhost|127(\.\d{1,3}){3}|0\.0\.0\.0|\[::1\]|\[::ffff:(7f[0-9a-f]{2}:[0-9a-f]{1,4}|127(\.\d{1,3}){3})\])$/i;
function isLoopbackLink(url) {
  const host = /^https?:\/\/(?:[^@/?#]*@)?(\[[^\]]*\]|[^:/?#]*)/i.exec(url)?.[1];
  return host !== void 0 && LOOPBACK_HOST.test(host.replace(/\.$/, ""));
}
function pathThere(path, folder) {
  const isFromAnywhere = path.startsWith("/") || path.startsWith("~/") || folder === null;
  return isFromAnywhere ? path : `${folder.replace(/\/$/, "")}/${path.replace(/^\.\//, "")}`;
}
var pathCopy = (path, name, there) => ({
  text: pathThere(path, there.projectFolder),
  name: `path to ${name}`
});
var linkCopy = (url, name) => isLoopbackLink(url) ? { text: url, name: `link to ${name}` } : null;

// ../core/domain/option-previews.ts
var OPEN_PREVIEWS_LABEL = "Open previews";
var previewsLabel = (there) => there === null ? OPEN_PREVIEWS_LABEL : "Copy path to previews";
function previewEffects(item, there = null) {
  if (!item.previewPage) return [];
  return there === null ? [{ kind: "open", target: item.previewPage, name: "previews" }] : [{ kind: "copy", ...pathCopy(item.previewPage, "previews", there), isCommand: false }];
}

// ../core/domain/press-labels.ts
function actionId(p) {
  return p.action === "step" ? `step-${p.step}` : p.action;
}
function capitalized(text2) {
  return text2.charAt(0).toUpperCase() + text2.slice(1);
}
var ISSUE_LABEL = "File issue";
var SHOW_EXPLANATION_LABEL = "Show explanation";

// ../core/domain/text.ts
var TERMINAL_CONTROL = new RegExp(
  [
    String.raw`(?:\x1b[\]PX^_]|[\x90\x98\x9d-\x9f])[^\x07\x1b\x90\x98\x9c-\x9f]*(?:\x07|\x1b\\|\x9c)`,
    String.raw`(?:\x1b\[|\x9b)[\x30-\x3f]*[\x20-\x2f]*[\x40-\x7e]`,
    String.raw`\x1b[\x20-\x2f]*[\x30-\x7e]`,
    String.raw`[\x00-\x08\x0b-\x1f\x7f-\x9f]`
  ].join("|"),
  "g"
);
var HAS_CONTROL = /[\x00-\x08\x0b-\x1f\x7f-\x9f]/;
function drawableText(text2) {
  return HAS_CONTROL.test(text2) ? text2.replace(TERMINAL_CONTROL, "") : text2;
}
function isPlainObject(value) {
  if (typeof value !== "object" || value === null) return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}
function withDrawableText(value, isKept) {
  if (typeof value === "string") return drawableText(value);
  if (Array.isArray(value)) {
    const drawn2 = value.map((v) => withDrawableText(v, isKept));
    return drawn2.some((v, i) => v !== value[i]) ? drawn2 : value;
  }
  if (!isPlainObject(value)) return value;
  let drawn = null;
  for (const [key, v] of Object.entries(value)) {
    if (isKept(key)) continue;
    const d = withDrawableText(v, isKept);
    if (d !== v) (drawn ??= { ...value })[key] = d;
  }
  return drawn ?? value;
}
function clipLabel(text2, max) {
  return text2.length > max ? `${text2.slice(0, max - 1)}\u2026` : text2;
}
function cutForEllipsis(line, fits) {
  const parts = graphemesOf(line);
  while (parts.length > 0 && !fits(`${parts.join("")}\u2026`)) parts.pop();
  return parts.join("").replace(/[\s.,;:]+$/, "");
}
function wordCuts(line) {
  const words3 = line.split(" ");
  const cuts = words3.map(
    (_, n) => words3.slice(0, words3.length - n).join(" ").replace(/[\s.,;:]+$/, "")
  );
  return [...new Set(cuts.filter(Boolean).map((head) => `${head}\u2026`))];
}
function cutAtWord(line, fits) {
  return wordCuts(line).find(fits)?.slice(0, -1) ?? null;
}
function cutLine(line, fits) {
  if (fits(line)) return line;
  return `${cutAtWord(line, fits) ?? cutForEllipsis(line, fits)}\u2026`;
}
var segmenter = typeof Intl !== "undefined" && typeof Intl.Segmenter === "function" ? new Intl.Segmenter(void 0, { granularity: "grapheme" }) : null;
var LEADING_JAMO = String.raw`[\u1100-\u115F\uA960-\uA97C]`;
var VOWEL_JAMO = String.raw`[\u1160-\u11A7\uD7B0-\uD7C6]`;
var TRAILING_JAMO = String.raw`[\u11A8-\u11FF\uD7CB-\uD7FB]`;
var SYLLABLE = String.raw`[\uAC00-\uD7A3]`;
var OPEN_SYLLABLE = `[${Array.from({ length: 19 * 21 }, (_, i) => String.fromCharCode(44032 + i * 28)).join("")}]`;
var HANGUL = `(?:${LEADING_JAMO}*(?:${VOWEL_JAMO}+|${OPEN_SYLLABLE}${VOWEL_JAMO}*|${SYLLABLE})${TRAILING_JAMO}*|${LEADING_JAMO}+|${TRAILING_JAMO}+)`;
var FLAG = String.raw`[\u{1F1E6}-\u{1F1FF}]{2}`;
var EXTEND = String.raw`\p{M}\p{Emoji_Modifier}\u{E0020}-\u{E007F}‌ﾞﾟำຳ`;
var GRAPHEME = new RegExp(
  String.raw`[${EXTEND}\u200D]+|(?:${FLAG}|${HANGUL}|[^${EXTEND}\u200D])(?:[${EXTEND}]|\u200D[^${EXTEND}\u200D]?)*`,
  "gu"
);
function graphemesOf(text2) {
  return segmenter ? Array.from(segmenter.segment(text2), (s) => s.segment) : text2.match(GRAPHEME) ?? [];
}
var EMOJI = new RegExp("\\p{Emoji_Presentation}|\\uFE0F", "u");
function duration(ms) {
  const min = Math.max(1, Math.round(ms / 6e4));
  if (min < 60) return `${min}m`;
  const h = Math.round(min / 60);
  if (h < 48) return `${h}h`;
  return `${Math.round(h / 24)}d`;
}
function ago(ms) {
  return Math.round(ms / 6e4) < 1 ? "just now" : `${duration(ms)} ago`;
}
function clockTime(ms) {
  return new Date(ms).toLocaleTimeString(void 0, { hour: "numeric", minute: "2-digit" });
}

// ../core/view/banners.ts
var MAYBE_STALE_TEXT = "May be out of date";

// ../core/view/tabs.ts
var TAB_NAMES = [
  { id: "overview", label: "Status", symbol: "\u{1F9ED}" },
  { id: "needsYou", label: "Asks", symbol: "\u{1F64B}" },
  { id: "findings", label: "Finds", symbol: "\u{1F50D}" },
  { id: "prs", label: "PRs", symbol: "\u{1F500}" }
];
var numbered = (tabs) => tabs.map((t, n) => ({ ...t, hotkey: String(n + 1) }));
var SHOWN_TABS = numbered(TAB_NAMES);
function isRowTab(tab) {
  return tab !== "overview";
}
var ROW_TABS = TAB_NAMES.filter((t) => isRowTab(t.id));

// ../core/domain/open-targets.ts
function baseName(path) {
  return path.replace(/\/+$/, "").split("/").pop() ?? path;
}

// ../core/domain/status-limits.ts
var OPEN_SUBJECTS = 6;
var NAME_KEPT = 20;
var TEXT_KEPT = 12;
var DESCRIPTION_KEPT = 14;
var GOAL_LEFT_MS = 30 * 6e4;
var REMOVED_KEPT = 10;
var IDLE_AFTER_MS = 24 * 60 * 6e4;
var CHILD_KEPT_MS = 24 * 60 * 6e4;
var STOP_WORDS = /* @__PURE__ */ new Set([
  "a",
  "an",
  "the",
  "of",
  "for",
  "to",
  "in",
  "on",
  "and",
  "or",
  "is",
  "it",
  "its",
  "now",
  "be",
  "by",
  "at",
  "with"
]);
var EMPTY_SESSION_STATUS = {
  head: null,
  subjects: [],
  children: [],
  askSubjects: {},
  nextId: 1,
  nextChildId: 1,
  lastLookAt: null,
  missedInLastLook: {},
  look: null,
  lastCallReadAt: null,
  goal: null,
  removedGoals: [],
  goalRemoved: null,
  milestones: [],
  nextMilestoneId: 1,
  serves: {},
  goalRefused: null,
  suggestedGoal: null,
  changedAt: null,
  quietCalls: 0
};
var OPEN_STATUSES = ["working", "queued", "waits-on-other"];
var STATUSES = [...OPEN_STATUSES, "done", "dropped"];
function clipWords(text2, limit) {
  const words3 = text2.trim().split(/\s+/).filter(Boolean);
  return words3.length <= limit ? words3.join(" ") : `${words3.slice(0, limit).join(" ")}\u2026`;
}
function words(text2) {
  const matches = text2.toLowerCase().match(/[\p{L}\p{N}#.]+/gu) ?? [];
  return new Set(matches.map((w) => w.replace(/^\.+|\.+$/g, "")).filter((w) => w !== "" && !STOP_WORDS.has(w)));
}
var VERSION = /^v?\d+(\.\d+)+$/;
function namesOtherVersion(name, other) {
  const versions = (text2) => [...words(text2)].filter((w) => VERSION.test(w)).map((w) => w.replace(/^v/, "").replace(/(\.0)+$/, ""));
  const mine = versions(name);
  const theirs = new Set(versions(other));
  return mine.length > 0 && theirs.size > 0 && !mine.some((v) => theirs.has(v));
}
function nameKey(name) {
  return [...words(name)].sort().join(" ");
}
var SUFFIXES = ["ing", "ed", "es", "s"];
function stem(word) {
  if (/\d/.test(word)) return word;
  const suffix = SUFFIXES.find((s) => word.endsWith(s) && word.length - s.length >= 3) ?? "";
  const cut = word.slice(0, word.length - suffix.length);
  const base = cut.length > 3 && cut.endsWith("e") ? cut.slice(0, -1) : cut;
  return base.replace(/([b-df-hj-np-tv-z])\1$/, "$1");
}
function stems(text2) {
  return new Set([...words(text2)].map(stem));
}
function isOpen(s) {
  return s.status !== "done" && s.status !== "dropped";
}

// ../core/domain/ask-match.ts
function words2(text2) {
  return text2.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
}
function recommendedOption(options, rec) {
  if (!rec) return null;
  const named = new Set(words2(rec));
  let best = null;
  for (const option of options) {
    const w = words2(option);
    if (w.length > words2(best ?? "").length && w.every((x) => named.has(x))) best = option;
  }
  const label2 = (text2) => text2.match(/^\s*\(?([a-z]|\d{1,2})\s*[:.)]/i)?.[1]?.toLowerCase();
  const byLabel = /^\s*(?:option\s+)?([a-z]|\d{1,2})\s*[.!]?\s*$/i.exec(rec)?.[1]?.toLowerCase();
  return best ?? (byLabel ? options.find((o) => label2(o) === byLabel) ?? null : null);
}
var QUESTION_WORD = /^\s*(?:what|why|how|which|where|when|who)\b/i;
function isQuestionBack(answer) {
  const text2 = answer.trim();
  return text2.endsWith("?") && QUESTION_WORD.test(text2);
}
var SYNONYMS = [
  ["vanish", "disappear"],
  ["remove", "delete"],
  ["folder", "directory", "directories"],
  ["config", "configuration"]
];
var MEANING = new Map(SYNONYMS.flatMap((group) => group.map((w) => [stem(w), stem(group[0])])));

// ../core/domain/press-messages.ts
function findingBody(finding) {
  return [
    `${finding.kind === "issue" ? "Issue" : "Opportunity"}: ${finding.title}`,
    finding.detail,
    ...finding.path ? [`File: ${finding.path}`] : []
  ];
}
var EXPLAIN_REPLY_FORM = "Keep it under 80 words of plain language, not counting a diagram: no jargon, and name each thing by what it does. Call each choice by its name as listed. When a small ASCII diagram would show it faster than words, such as steps in order or a before-and-after, put one in a code block in your reply.";
var COMPARE_IN_BACKGROUND = "Compare the choices in this question you asked me by trying them against the code, not from memory. If you can run a subagent in the background, hand it this work and tell me in one line that it started, so we can keep talking. Otherwise do it now.";
var COMPARE_IN_TURN = "Compare the choices in this question you asked me by trying them against the code, not from memory. Do it now, and reply with the result before this turn ends, because a background subagent's report after your turn ends may not reach this chat.";
var compareRequest = (texts) => [
  texts.compareInBackground ? COMPARE_IN_BACKGROUND : COMPARE_IN_TURN,
  "For each choice, find out what it would change: read the code it touches, and where it is cheap, prototype it and run the tests or a small script. Work only in a folder Git ignores or a temporary folder. Leave every tracked file as it was, and never commit or push. Ask me before you call another model, or before you read my files or another session's data outside this repo.",
  `Then make a page from the inbox's comparison template. Write the comparison as JSON in the shape the comment at the top of the template shows, with the few measures that tell the choices apart. Put first the measures I would notice when using it, and judge the choices by those, not by how much code each takes. Build the page with: cat "${texts.comparePage}" <your JSON file> > <your page>.html`,
  "When the comparison is done, reply without a table, since the page holds the measures. Give your pick and say whether it changed, your reason in one line, one line on anything you did not expect, and the page's absolute path.",
  "Also call the inbox's record tool yourself with this question's ask and options as listed below, and the page's absolute path in steps. That updates the open question and marks it compared. It stays open, so do not close it. Call each choice by its name as listed."
].join("\n\n");
function quotedAsk(item) {
  return `"${item.ask}"${item.options.length > 0 ? `
Options: ${item.options.join(" / ")}` : ""}`;
}
var messages = {
  /**
   * A typed question back goes as a question about the ask, so the agent answers it instead of closing the ask with it.
   * The person's text comes last, so line breaks in it cannot run into the quoted ask.
   */
  answer: (item, answer) => isQuestionBack(answer) ? `About this question you asked me:
${quotedAsk(item)}

My question about it: ${answer}` : `Re "${item.ask}": ${answer}`,
  explain: (item) => {
    const what = item.kind === "task" ? "this task you left for me is about: why it came up, and what doing it involves" : "this question you asked me is about: why it came up, what each choice would do, and which you would pick";
    return `Remind me what ${what}. ${EXPLAIN_REPLY_FORM} Don't act on it yet.
${quotedAsk(item)}`;
  },
  compare: (item, texts) => `${compareRequest(texts)}
${quotedAsk(item)}`,
  run: (item, command) => `For "${item.ask}", run this:
\`\`\`
${command}
\`\`\``,
  taskReply: (item, words3) => `Re the task you left for me, "${item.ask}": ${words3}`,
  done: (asks) => asks.length === 1 ? `Done: ${asks[0]}` : `Done:
${asks.map((a) => `- ${a}`).join("\n")}`,
  /**
   * A close reason over 80 characters is refused, so filing asks for the issue's key there.
   */
  finding: (finding, how, words3 = "") => {
    const opening = how === "address" ? "Please address this finding you recorded:" : how === "issue" ? "Please file an issue for this finding you recorded, in the issue tracker you have tools for. First check whether one already exists, and if it does, use it instead of filing a duplicate. Then close the finding with the issue's key or number as the reason, and give me its link. If you have no tools for an issue tracker, say so and leave the finding open." : how === "explain" ? `Remind me what this finding you recorded is about: why it matters, what fixing it would involve, and whether you would fix it now. ${EXPLAIN_REPLY_FORM} Don't act on it yet.` : how === "discuss" ? "Let's talk through this finding you recorded before changing anything:" : "About this finding you recorded:";
    return [opening, ...findingBody(finding), ...how === "typed" ? ["", words3] : []].join("\n");
  }
};

// ../core/domain/forge.ts
function forgeOfRepo(repo) {
  return repo.split("/").length > 2 ? "gitlab" : "github";
}
var SEPARATORS = { github: "#", gitlab: "!" };
function refOf(repo, number) {
  return `${repo}${SEPARATORS[forgeOfRepo(repo)]}${number}`;
}
function forgeOfRef(ref) {
  return ref.includes("!") ? "gitlab" : "github";
}
function splitRef(ref) {
  const at = ref.lastIndexOf(SEPARATORS[forgeOfRef(ref)]);
  return at === -1 ? { repo: ref, number: "" } : { repo: ref.slice(0, at), number: ref.slice(at + 1) };
}
function prNumberText(ref, number = splitRef(ref).number) {
  return `${SEPARATORS[forgeOfRef(ref)]}${number}`;
}
function prNoun(ref) {
  return forgeOfRef(ref) === "gitlab" ? "merge request" : "PR";
}
function prName(ref, number) {
  return `${prNoun(ref)} ${prNumberText(ref, number)}`;
}
function forgeName(forge) {
  return forge === "gitlab" ? "GitLab" : "GitHub";
}
function cliName(forge) {
  return forge === "gitlab" ? "glab" : "gh";
}
function gitlabParts(repo) {
  const [host = "", ...path] = repo.split("/");
  return { host, path: path.join("/") };
}
function glabHostname(host) {
  return host.replace(/:\d+$/, "");
}
function prUrlOf(ref) {
  const { repo, number } = splitRef(ref);
  if (forgeOfRef(ref) === "github") return `https://github.com/${repo}/pull/${number}`;
  const { host, path } = gitlabParts(repo);
  return `https://${host}/${path}/-/merge_requests/${number}`;
}

// ../core/domain/pr-refs.ts
var PR_URL = /https:\/\/github\.com\/([\w.-]+\/[\w.-]+)\/pull\/(\d+)/g;
var MR_URL = /https?:\/\/([\w.-]+(?::\d+)?)\/((?:[\w.-]+\/)+[\w.-]+)\/-\/merge_requests\/(\d+)/g;
function prLinks(text2) {
  const github = [...text2.matchAll(PR_URL)].map((m) => ({ m, ref: `${m[1]}#${m[2]}`, number: m[2] ?? "" }));
  const gitlab = [...text2.matchAll(MR_URL)].map((m) => ({ m, ref: `${m[1]}/${m[2]}!${m[3]}`, number: m[3] ?? "" }));
  return [...github, ...gitlab].map(({ m, ref, number }) => ({ at: m.index, end: m.index + m[0].length, ref, number })).toSorted((a, b) => a.at - b.at);
}
var PR_MENTION = /(?<![\w./-])(?:([\w.-]+\/[\w.-]+))?#([1-9]\d*)\b/g;
var MR_MENTION = /(?<![\w./!-])(?:((?:[\w.-]+\/)+[\w.-]+))?!([1-9]\d*)\b/g;
var PR_VERB = String.raw`merg(?:e|es|ed|ing)|review(?:s|ed|ing)?|approv(?:e|es|ed|ing)|land(?:s|ed|ing)?`;
var PR_WORD_BEFORE = {
  github: new RegExp(String.raw`\b(?:prs?|pull requests?|${PR_VERB})\s*$`, "i"),
  gitlab: new RegExp(String.raw`\b(?:prs?|mrs?|pull requests?|merge requests?|${PR_VERB})\s*$`, "i")
};
var LIST_JOIN = /^\s*(?:,\s*)?(?:and|or|then|&)?\s*$/i;
function namedPrs(text2, known, repo) {
  const links = prLinks(text2).map((l) => ({ ...l, isBare: false, forge: forgeOfRef(l.ref) }));
  const linked = new Set(links.map((l) => `${l.forge}:${l.number}`));
  const onForge = (forge) => known.filter((ref) => forgeOfRef(ref) === forge);
  const tracked = (n, forge) => {
    const [first, ...others] = onForge(forge).filter((ref) => parseRef(ref).number === n);
    return first && others.length === 0 ? first : null;
  };
  const github = [...text2.matchAll(PR_MENTION)].map((m) => ({
    at: m.index,
    end: m.index + m[0].length,
    ref: m[1] ? `${m[1]}#${m[2]}` : null,
    isBare: !m[1],
    number: m[2] ?? "",
    forge: "github"
  }));
  const gitlab = [...text2.matchAll(MR_MENTION)].map((m) => {
    const project = m[1] ? gitlabProjectOf(m[1], known, repo) : null;
    return {
      at: m.index,
      end: m.index + m[0].length,
      ref: project ? `${project}!${m[2]}` : null,
      isBare: !m[1],
      number: m[2] ?? "",
      forge: "gitlab"
    };
  });
  const repoForge = repo ? forgeOfRepo(repo) : null;
  let lastEnd = -1;
  const named = [];
  for (const m of [...links, ...github, ...gitlab].toSorted((a, b) => a.at - b.at)) {
    const isListed = lastEnd >= 0 && LIST_JOIN.test(text2.slice(lastEnd, m.at));
    const isPrWord = PR_WORD_BEFORE[m.forge].test(text2.slice(0, m.at)) || isListed;
    const isLinked = linked.has(`${m.forge}:${m.number}`);
    const isInRepo = isPrWord && repo !== null && repoForge === m.forge && !hasTwinIn(onForge(m.forge), m.number);
    const ref = !m.isBare ? m.ref : isLinked ? null : tracked(m.number, m.forge) ?? (isInRepo && repo ? refOf(repo, m.number) : null);
    if (ref) named.push(ref);
    if (ref || isLinked) lastEnd = m.end;
  }
  return [...new Map(named.map((ref) => [ref.toLowerCase(), ref])).values()];
}
function gitlabProjectOf(path, known, repo) {
  const host = gitlabHostOf(path, known, repo);
  if (host) return `${host}/${path}`;
  const [first = "", ...rest] = path.split("/");
  const isProjectPath = rest.length > 1;
  const named = isProjectPath ? gitlabHostsIn(known, repo).find((h) => glabHostname(h) === first.toLowerCase()) : void 0;
  return named ? `${named}/${rest.join("/")}` : null;
}
function gitlabHostsIn(known, repo) {
  const repos = [...repo ? [repo] : [], ...known.map((ref) => splitRef(ref).repo)];
  const hosts = repos.filter((r) => forgeOfRepo(r) === "gitlab").map((r) => r.split("/")[0]?.toLowerCase() ?? "");
  return ["gitlab.com", ...hosts];
}
function gitlabHostOf(path, known, repo) {
  const isSame = (r) => forgeOfRepo(r) === "gitlab" && gitlabParts(r).path.toLowerCase() === path.toLowerCase();
  const repos = [...repo ? [repo] : [], ...known.map((ref) => splitRef(ref).repo)];
  return repos.find(isSame)?.split("/")[0] ?? null;
}
function hasTwinIn(known, n) {
  return known.filter((ref) => parseRef(ref).number === n).length > 1;
}
function parseRef(ref) {
  const { repo, number } = splitRef(ref);
  const parts = repo.split("/");
  return { repo, owner: parts.slice(0, -1).join("/"), name: parts.at(-1) ?? "", number, forge: forgeOfRef(ref) };
}

// ../core/domain/help-steps.ts
var COMMAND_LABEL_CHARS = 64;
var commandLabel = (command) => clipLabel(command, COMMAND_LABEL_CHARS);
function helpLabel(help) {
  return help.kind === "open" ? `Open ${baseName(help.path)}` : help.kind === "copy" ? `Copy ${help.name ?? "snippet"}` : help.kind === "run" ? `Run ${help.name ?? commandLabel(help.command)}` : help.kind === "terminal" ? `Copy ${help.name ?? commandLabel(help.command)}` : `Open ${help.name ?? new URL(help.url).host}`;
}
function steps(helps) {
  const copy = helps.find((h) => h.kind === "copy");
  const open = helps.find((h) => h.kind === "open");
  if (!copy || !open || copy.kind !== "copy" || open.kind !== "open")
    return helps.map((h) => ({ label: helpLabel(h), step: [h] }));
  return helps.filter((h) => h !== copy).map(
    (h) => h === open ? { label: `Copy ${copy.name ?? "snippet"} and open ${baseName(open.path)}`, step: [copy, open] } : { label: helpLabel(h), step: [h] }
  );
}
function prLinkName(ref, isTracked2, repo) {
  const { repo: refRepo, name } = parseRef(ref);
  const isSessionRepo = refRepo.toLowerCase() === repo?.toLowerCase();
  return isTracked2 ? prName(ref) : isSessionRepo ? prNumberText(ref) : `${name}${prNumberText(ref)}`;
}
var GITHUB_PR_OR_ISSUE_URL = /^https:\/\/github\.com\/([\w.-]+\/[\w.-]+)\/(?:pull|issues)\/(\d+)/;
var GITLAB_MR_URL = /^https?:\/\/([\w.-]+(?::\d+)?\/(?:[\w.-]+\/)+[\w.-]+)\/-\/merge_requests\/(\d+)/;
function linkRef(url) {
  const github = url.match(GITHUB_PR_OR_ISSUE_URL);
  const gitlab = github ? null : url.match(GITLAB_MR_URL);
  if (github) return `${github[1]}#${github[2]}`;
  return gitlab ? `${gitlab[1]}!${gitlab[2]}` : null;
}
var GITHUB_PR_OR_ISSUE_PAGE = /^(?:https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/(?:pull|issues)|https?:\/\/[\w.-]+(?::\d+)?\/(?:[\w.-]+\/)+[\w.-]+\/-\/merge_requests)\/\d+\/?(?:\?[^#]*)?$/;
var isSameRef = (a, b) => a.toLowerCase() === b.toLowerCase();
var LEADING_OPEN = /^open(?:\s+|$)/i;
function withLinkName(help, { tracked, repo }) {
  if (help.kind !== "link") return help;
  const ref = linkRef(help.url);
  if (ref && (GITHUB_PR_OR_ISSUE_PAGE.test(help.url) || !help.name)) {
    const isTracked2 = tracked.some((pr) => isSameRef(pr.ref, ref));
    return { ...help, name: prLinkName(ref, isTracked2, repo) };
  }
  const name = help.name?.replace(LEADING_OPEN, "") || null;
  return name === help.name ? help : { ...help, name };
}
function prSteps(item, { tracked, repo }) {
  const urls = new Map(tracked.map((pr) => [pr.ref, pr.url]));
  const isLinked = (ref, url) => item.helps.some((h) => {
    const linked = h.kind === "link" ? linkRef(h.url) : null;
    return h.kind === "link" && (h.url === url || linked !== null && isSameRef(linked, ref));
  });
  const named = namedPrs([item.ask, item.context ?? ""].join("\n"), [...urls.keys()], repo).flatMap((ref) => {
    const url = urls.get(ref) ?? prUrlOf(ref);
    return isLinked(ref, url) ? [] : [{ ref, url }];
  });
  const links = named.map(({ ref, url }) => ({
    kind: "link",
    url,
    name: prLinkName(ref, urls.has(ref), repo)
  }));
  const [only] = links;
  if (!only) return [];
  const isAllTracked = named.every(({ ref }) => urls.has(ref));
  const label2 = links.length === 1 ? helpLabel(only) : isAllTracked ? `Open ${links.length} PRs` : clipLabel(`Open ${links.map((l) => l.name).join(", ")}`, COMMAND_LABEL_CHARS);
  return [{ label: label2, step: links }];
}
function helpThere(help, there) {
  const copy = help.kind === "open" ? pathCopy(help.path, baseName(help.path), there) : help.kind === "link" ? linkCopy(help.url, help.name ?? new URL(help.url).host) : null;
  return copy ? { kind: "copy", ...copy } : help;
}
function stepThere(s, there) {
  const step = s.step.map((h) => helpThere(h, there));
  if (step.every((h, n) => h === s.step[n])) return s;
  const [first, second] = s.step;
  const kept = s.step.length === 2 && first?.kind === "copy" && second?.kind === "open" ? [first] : step;
  const [only] = kept;
  return { label: only && kept.length === 1 ? helpLabel(only) : s.label, step: kept, hostLabel: s.label };
}
function stepsOf(item, prs, there = null) {
  const all = [...steps(item.helps.map((h) => withLinkName(h, prs))), ...prSteps(item, prs)];
  return there === null ? all : all.map((s) => stepThere(s, there));
}
function stepIconKind(step) {
  if (!step) return void 0;
  if (step.step.some((h) => h.kind === "run")) return "run";
  const first = step.step[0]?.kind;
  return first === "copy" || first === "terminal" ? "copy" : first === "open" || first === "link" ? "open" : void 0;
}
function helpEffect(item, help) {
  switch (help.kind) {
    case "run":
      return { kind: "send", text: messages.run(item, help.command), by: { id: item.id, action: "run" } };
    case "open":
      return { kind: "open", target: help.path, name: baseName(help.path) };
    case "link":
      return { kind: "open", target: help.url, name: help.name ?? help.url };
    case "copy":
      return { kind: "copy", text: help.text, name: help.name ?? "snippet", isCommand: false };
    case "terminal":
      return { kind: "copy", text: help.command, name: help.name ?? clipLabel(help.command, 32), isCommand: true };
  }
}
function stepEffects(item, step) {
  return step.step.map((h) => helpEffect(item, h));
}
function localEffects(row, press) {
  if (!row.item) return [];
  if (press.action === "previews") return previewEffects(row.item, row.otherMachine);
  const step = press.action === "step" && press.step !== void 0 ? row.steps[press.step] : void 0;
  return step ? stepEffects(row.item, step) : [];
}

// ../core/domain/ledger-close.ts
var MAX_CLOSED = 12;
function pruneClosed(ledger, keep) {
  const pruned2 = (records) => records.filter((r, n) => n >= records.length - MAX_CLOSED || keep.has(r.id) || r.how === "dismissed");
  return { ...ledger, closed: pruned2(ledger.closed), closedFindings: pruned2(ledger.closedFindings) };
}
function idNumber(id) {
  return Number(id.match(/\d+/)?.[0] ?? Number.NaN);
}
function inIdOrder(open, entry) {
  const at = open.findIndex((x) => idNumber(x.id) > idNumber(entry.id));
  return at < 0 ? [...open, entry] : [...open.slice(0, at), entry, ...open.slice(at)];
}
function reopenItem(ledger, id) {
  const item = ledger.closed.findLast((c) => c.id === id)?.item;
  if (!item || ledger.items.some((i) => i.id === id)) return ledger;
  return { ...ledger, items: inIdOrder(ledger.items, item), closed: ledger.closed.filter((c) => c.id !== id) };
}
function reopenFinding(ledger, id) {
  const record = ledger.closedFindings.findLast((f) => f.id === id);
  if (!record || ledger.findings.some((f) => f.id === id)) return ledger;
  const { how: _how, outcome: _outcome, closedAt: _closedAt, ...finding } = record;
  return {
    ...ledger,
    findings: inIdOrder(ledger.findings, finding),
    closedFindings: ledger.closedFindings.filter((f) => f.id !== id)
  };
}
var OVERTAKEN_OUTCOMES = "no longer applies|replaced|superseded|moot";
var OVERTAKEN = new RegExp(`^(?:closed by \\w+: )?(?:${OVERTAKEN_OUTCOMES})`, "i");
function closedState(d) {
  if (d.how === "dismissed") return "dismissed";
  if (d.how === "expired") return "lapsed";
  const isOvertaken = OVERTAKEN.test(d.outcome);
  return (d.how === "claude" || d.how === "update") && isOvertaken ? "lapsed" : "handled";
}
function closedAt(c) {
  return "closedAt" in c ? c.closedAt : c.at;
}

// ../core/domain/status-freshness.ts
var STALE_AFTER_CALLS = 5;
var STATUS_FAILED = "The inbox couldn't update this page from one of the agent's replies. What changed in that reply may be missing. It will read the whole conversation to fix this after the next reply. If that fails, it waits longer before each new try.";
function isStatusQuiet(o) {
  return o.changedAt !== null && o.quietCalls >= STALE_AFTER_CALLS;
}
function statusSyncText(sync, now) {
  if (sync.is !== "stale") return null;
  return sync.why === "failed" || sync.since === null ? STATUS_FAILED : `Not updated in ${duration(now - sync.since)}`;
}

// ../core/domain/status-suggest.ts
var hasRunningGoal = (o) => o.goal !== null && o.goal.metAt === null;

// ../core/view/help.ts
var FINDING_GROUPS = {
  issue: { title: "Issues", mark: "\u25B2", tone: "issue" },
  opportunity: { title: "Opportunities", mark: "\u2726", tone: "opportunity" }
};
var QUESTION_MARK = { mark: "?", tone: "needsYou" };
var NEEDS_YOU_MARKS = {
  question: QUESTION_MARK,
  task: { mark: "\u2611", tone: "tasks" }
};
var SUBJECT_MARKS = {
  working: { mark: "\u25CF", tone: "working" },
  queued: { mark: "\u25CB", tone: null },
  "waits-on-other": { mark: "\u25CC", tone: null },
  done: { mark: "\u2713", tone: null },
  dropped: { mark: "\u2717", tone: null }
};
var WAITS_ON_YOU_MARK = { mark: "\u25C6", tone: "needsYou" };
var TASK_MARK = { mark: "\u25A1", tone: "tasks" };
var askMarkOf = (kind) => kind === "task" ? TASK_MARK : QUESTION_MARK;
var heldToneOf = (kinds) => kinds.some((k) => k === "question") ? QUESTION_MARK.tone : TASK_MARK.tone;
var RUNNING_FRAMES = ["\u25CF", "\u25C9", "\u25CE", "\u25C9"];
var RUNNING_MARK = RUNNING_FRAMES[0];
var IDLE_MARK = { mark: "\u25D0", tone: "working" };
var CLOSED_MARKS = {
  handled: SUBJECT_MARKS.done.mark,
  dismissed: "\u2715",
  lapsed: SUBJECT_MARKS.dropped.mark
};
var PR_MARKS = {
  waiting: { text: WAITS_ON_YOU_MARK.mark, tone: "needsYou" },
  sent: { text: SUBJECT_MARKS.done.mark, tone: "done" },
  failing: { text: FINDING_GROUPS.issue.mark, tone: "error" },
  cancelled: { text: "\u2298", tone: null }
};
var stoppedWords = (what) => `Stopped before it finished: ${what}`;
var MARK_LEGEND = [
  {
    mark: RUNNING_MARK,
    tone: "working",
    isRunning: true,
    words: "Working. It moves while the work runs or your message is on its way."
  },
  { mark: IDLE_MARK.mark, tone: IDLE_MARK.tone, isRunning: false, words: "Working, with nothing running right now" },
  { mark: SUBJECT_MARKS.queued.mark, tone: null, isRunning: false, words: "Queued: not started yet" },
  {
    mark: SUBJECT_MARKS["waits-on-other"].mark,
    tone: null,
    isRunning: false,
    words: "Waits on something other than you, such as a build or a review"
  },
  {
    mark: QUESTION_MARK.mark,
    tone: QUESTION_MARK.tone,
    isRunning: false,
    words: "A question for you. The work it holds up takes its color."
  },
  {
    mark: TASK_MARK.mark,
    tone: TASK_MARK.tone,
    isRunning: false,
    words: "A step only you can do. The work it holds up takes its color."
  },
  {
    mark: NEEDS_YOU_MARKS.task.mark,
    tone: NEEDS_YOU_MARKS.task.tone,
    isRunning: false,
    words: "The group of steps only you can do"
  },
  {
    mark: WAITS_ON_YOU_MARK.mark,
    tone: WAITS_ON_YOU_MARK.tone,
    isRunning: false,
    words: "Waits on your answer or approval: a delegate, a permission or a review thread"
  },
  { mark: SUBJECT_MARKS.done.mark, tone: "done", isRunning: false, words: "Done, or handed to the agent" },
  { mark: SUBJECT_MARKS.dropped.mark, tone: null, isRunning: false, words: stoppedWords("dropped work") },
  { mark: CLOSED_MARKS.dismissed, tone: null, isRunning: false, words: "Dismissed by you" },
  {
    mark: FINDING_GROUPS.issue.mark,
    tone: FINDING_GROUPS.issue.tone,
    isRunning: false,
    words: "Something is wrong: an issue or a failing check"
  },
  {
    mark: PR_MARKS.cancelled.text,
    tone: PR_MARKS.cancelled.tone,
    isRunning: false,
    words: stoppedWords("a cancelled check, which needs another run")
  },
  {
    mark: FINDING_GROUPS.opportunity.mark,
    tone: FINDING_GROUPS.opportunity.tone,
    isRunning: false,
    words: "Opportunity: something that could be better"
  }
];

// ../core/view/status-page-parts.ts
var LISTED_NAMES = 2;
var namedFoldMore = (n) => `+${n} more`;
function namedList(names) {
  const hidden = names.length - LISTED_NAMES;
  return [...names.slice(0, LISTED_NAMES), ...hidden > 0 ? [namedFoldMore(hidden)] : []].join(", ");
}
var NAMED_FOLD_TEXT = { done: "Done: ", dropped: "Dropped: " };
var namedFolds = (prefix, named, depth) => ["done", "dropped"].flatMap((status) => {
  const closed = named.filter((x) => x.status === status);
  return closed.length === 0 ? [] : [
    {
      kind: "fold",
      id: `${prefix}also-${status}`,
      depth,
      ...SUBJECT_MARKS[status],
      text: `${NAMED_FOLD_TEXT[status]}${namedList(closed.map((x) => x.name))}`,
      subjectIds: closed.map((x) => x.id)
    }
  ];
});
var CHILD_ROWS = 3;
var CHILD_MARK = SUBJECT_MARKS.working;
var COUNT_WORDS = {
  working: "working",
  "waits-on-other": "waiting"
};
var COUNTED_STATUSES = ["working", "waits-on-other"];
var isCounted = (x) => COUNTED_STATUSES.some((status) => status === x.status);
function countsByMark(folded) {
  return COUNTED_STATUSES.flatMap((status) => {
    const n = folded.filter((x) => x.status === status).length;
    return n === 0 ? [] : [{ ...SUBJECT_MARKS[status], text: `${n} ${COUNT_WORDS[status]}` }];
  });
}
var STALL_GAP = " \xB7 ";
var DAY_MS = 24 * 60 * 6e4;
function subjectStall(x, isHeld, isWorkRunning, now) {
  if (isHeld) return null;
  const idleMs = now - x.changedAt;
  const isIdle = isOpen(x) && !isWorkRunning && idleMs >= IDLE_AFTER_MS;
  return isIdle ? { text: `idle ${Math.floor(idleMs / DAY_MS)}d`, tone: "muted" } : null;
}
function isChildWorking(c) {
  return c.endedAt === null && c.delegateState !== "blocked";
}
var comparableName = (name) => name.toLowerCase().replace(/[\s\-_]+/g, "").replace(/[.!?:;,…]+$/, "");
var textBeyondName = (name, text2) => text2 && comparableName(text2) !== comparableName(name) ? text2 : null;
function isNamedLikeSubject(x, under) {
  return under.length === 1 && comparableName(under[0].name) === comparableName(x.name);
}
function carriedByChild(c, isHeld) {
  if (c.delegateState === "blocked") return { ...WAITS_ON_YOU_MARK, isRunning: false };
  if (c.delegateState === "finished" && !isHeld) return { ...SUBJECT_MARKS.done, isRunning: false };
  if (isChildWorking(c) && !isHeld) return { ...SUBJECT_MARKS.working, isRunning: true };
  return null;
}
function finishedLine(c, now) {
  if (c.summary) return c.summary;
  if (c.endedAt === null) return null;
  const finished = ago(now - c.endedAt);
  return `Ran ${duration(c.endedAt - c.startedAt)}, finished ${finished}`;
}
function childRow(c, branch, depth, text2 = null) {
  const marks = c.delegateState === "finished" ? SUBJECT_MARKS.done : c.delegateState === "blocked" ? WAITS_ON_YOU_MARK : CHILD_MARK;
  return {
    kind: "child",
    id: c.id,
    depth,
    ...marks,
    isRunning: isChildWorking(c),
    name: c.name,
    text: text2,
    branch
  };
}
function finishedRows(done, settled, c, depth) {
  const rows = [
    ...done.map((x) => ({ at: x.closedAt ?? x.changedAt, rows: partRows([x], c, depth) })),
    ...settled.map((ch) => ({
      at: ch.endedAt ?? ch.lastActivityAt ?? ch.startedAt,
      rows: [childRow(ch, null, depth, finishedLine(ch, c.now))]
    }))
  ];
  return rows.sort((x, y) => y.at - x.at).flatMap((r) => r.rows);
}
function unplacedChildren(children, c) {
  const unshown = c.running.filter((x) => x.subjectId === null || !c.shownIds.has(x.subjectId)).map((child) => {
    const subject = c.subjects.find((y) => y.id === child.subjectId);
    return { child, milestoneId: subject === void 0 ? null : c.milestoneOf(subject) };
  });
  const isFoldedFinished = (l) => l.child.delegateState === "finished" && l.milestoneId === null;
  const settled = [
    ...children.filter((x) => c.isSettled(x) && !c.subjects.some((y) => y.id === x.subjectId)),
    ...unshown.filter(isFoldedFinished).map((l) => l.child)
  ].sort((x, y) => (y.endedAt ?? 0) - (x.endedAt ?? 0));
  return { loose: unshown.filter((l) => !isFoldedFinished(l)), settled };
}
function askWords(items, ask) {
  const item = items.find((i) => i.id === ask?.id);
  if (item === void 0) return null;
  return item.ask.replace(/\s+/g, " ").trim() || item.label?.trim() || (item.kind === "task" ? "Open task" : "Open question");
}
function askRows(parentId, ask, items, depth, branch) {
  const text2 = askWords(items, ask);
  if (ask === null || text2 === null) return [];
  return [{ kind: "ask", id: `${parentId}-ask`, depth, ...askMarkOf(ask.kind), text: text2, ask, branch }];
}
function partRows(shown, c, depth, afterOpen = [], afterClosed = []) {
  const rows = [];
  const firstClosed = shown.findIndex((x) => !isOpen(x));
  for (const [i, x] of shown.entries()) {
    if (i === firstClosed) rows.push(...afterOpen);
    const under = c.running.filter((ch) => ch.subjectId === x.id);
    const shownUnder = under.slice(0, CHILD_ROWS);
    const isMore = under.length > CHILD_ROWS;
    const isRunning = x.status === "working" && !c.isHeld(x) && (c.isTurnRunning || under.some(isChildWorking));
    const isIdle = x.status === "working" && !isRunning;
    const isWorkRunning = isRunning || under.some((ch) => ch.endedAt === null);
    const lone = isOpen(x) && isNamedLikeSubject(x, under) ? under[0] : null;
    const carried = lone ? carriedByChild(lone, c.isHeld(x)) : null;
    const hasChildren = under.length > 0 && lone === null;
    const asks = askRows(x.id, c.askSettingMarkOf(x), c.items, depth + 1, hasChildren ? "mid" : "last");
    const ownMark = isIdle ? IDLE_MARK : SUBJECT_MARKS[x.status];
    const ownStall = subjectStall(x, c.isHeld(x), isWorkRunning, c.now);
    rows.push({
      kind: "subject",
      id: x.id,
      depth,
      ...ownMark,
      ...c.isHeld(x) ? { tone: heldToneOf(c.holdKindsOf(x)) } : {},
      isRunning,
      ...carried,
      name: x.name,
      text: c.isNew(x) || isOpen(x) ? textBeyondName(x.name, x.text) : null,
      stall: asks.length === 0 && !carried ? ownStall : null,
      merged: c.isNew(x) ? x.merged : null,
      was: c.isNew(x) ? x.was : null,
      hasChildren,
      foldCount: lone === null ? under.length : 0,
      ask: asks[0]?.ask ?? null
    });
    rows.push(...asks);
    if (lone === null)
      rows.push(
        ...shownUnder.map((ch, n) => childRow(ch, n === shownUnder.length - 1 && !isMore ? "last" : "mid", depth + 1))
      );
    const hidden = under.slice(CHILD_ROWS);
    const isEveryHiddenRunning = hidden.every((ch) => ch.delegateState !== "finished");
    if (isMore)
      rows.push({
        kind: "more",
        id: `${x.id}-more`,
        depth: depth + 1,
        text: `+ ${hidden.length} more${isEveryHiddenRunning ? " running" : ""}`,
        branch: "last"
      });
  }
  if (firstClosed === -1) rows.push(...afterOpen);
  rows.push(...afterClosed);
  return rows;
}

// ../core/view/status-folds.ts
function waitingUnderParents(ledger) {
  const o = ledger.overview;
  if (!o) return /* @__PURE__ */ new Map();
  const blockedOf = (subjectId) => o.children.filter((c) => c.subjectId === subjectId && c.endedAt === null && c.delegateState === "blocked").map((c) => c.id);
  const asksOf = (subjectId) => ledger.items.filter((i) => o.askSubjects[i.id]?.includes(subjectId)).map((i) => i.id);
  const subjects = o.subjects.filter((x) => x.into === null);
  const delegating = subjects.filter((x) => o.children.some((c) => c.subjectId === x.id));
  const milestones = o.goal ? o.milestones.filter((m) => subjects.some((x) => o.serves[x.id] === m.id)) : [];
  return new Map([
    ...delegating.map((x) => [x.id, blockedOf(x.id)]),
    ...milestones.map((m) => {
      const serving = subjects.filter((x) => o.serves[x.id] === m.id);
      return [m.id, [...new Set(serving.flatMap((x) => [...asksOf(x.id), ...blockedOf(x.id)]))]];
    })
  ]);
}
var COUNTS_GAP = STALL_GAP.replace(" ", "\xA0");
var NONE_COLLAPSED = () => false;
function withoutCollapsed(rows, isCollapsed) {
  let hiddenBelow = null;
  return rows.flatMap((r) => {
    if (hiddenBelow !== null && r.depth > hiddenBelow)
      return r.kind === "ask" && r.depth === hiddenBelow + 1 ? [{ ...r, branch: "last" }] : [];
    hiddenBelow = r.kind === "subject" && isParentCollapsed(r, isCollapsed) ? r.depth : null;
    return [r];
  });
}
var askRowsOf = (rows) => rows.filter((r) => r.kind === "ask" && r.depth === 1);
var isParentCollapsed = (p, isCollapsed) => p.foldCount > 0 && isCollapsed(p.id);
var listRows = (milestones, rows) => [
  ...milestones.flatMap((m) => [...m.subject ? [m.subject] : [], ...m.foldId === null ? m.rows : []]),
  ...rows
];
function statusListRows(page, isCollapsed = NONE_COLLAPSED) {
  const milestones = (page.goal?.milestones ?? []).map(
    (m) => isParentCollapsed(m, isCollapsed) ? { ...m, rows: askRowsOf(m.rows) } : m
  );
  return withoutCollapsed(listRows(milestones, page.rows), isCollapsed);
}

// ../core/view/status-path.ts
function milestonePath(shown) {
  const done = shown.filter((m) => m.status === "done").sort((x, y) => (x.closedAt ?? x.changedAt) - (y.closedAt ?? y.changedAt));
  const underWay = shown.filter((m) => m.status === "working" || m.status === "waits-on-other");
  const [next, ...later] = shown.filter((m) => m.status === "queued");
  const dropped = shown.filter((m) => m.status === "dropped");
  const onPath = [...done, ...underWay, ...next ? [next] : []];
  const lineBelow = (n) => n >= onPath.length - 1 ? null : onPath[n + 1] === next ? "to-next" : "continues";
  const pathSteps = onPath.map((m, n) => ({
    milestone: m,
    place: m === next ? "next" : m.status === "done" ? "done" : "now",
    line: lineBelow(n),
    startsLater: false
  }));
  const afterPath = [...later, ...dropped].map((m, n) => ({
    milestone: m,
    place: m.status === "dropped" ? "dropped" : "later",
    line: null,
    startsLater: n === 0 && later.length > 0
  }));
  return [...pathSteps, ...afterPath];
}
function namesOnlyMilestoneUnderWay(nowText, milestones) {
  const said = stems(nowText);
  return said.size > 0 && milestones.filter((m) => m.status === "working").some((m) => {
    const row = stems(`${m.name} ${m.text}`);
    return [...said].every((w) => row.has(w));
  });
}

// ../core/view/status-goal-page.ts
var GOAL_HEADING = "Goal";
var MILESTONES_FOLD_PREFIX = "goal-milestones";
var MET_LABEL = "Goal met";
function metMilestonesFold(g, milestones, isWorkClosed) {
  const isFolded = g.metAt !== null && milestones.length > 0 && milestones.every((m) => m.place === "done" && isWorkClosed(m));
  return isFolded ? { id: `${MILESTONES_FOLD_PREFIX}-${g.setAt}-${g.metAt}`, text: namedList(milestones.map((m) => m.name)) } : null;
}
function askSettingMark(holds) {
  const oldestFirst = [...holds].sort((i, j) => (i.at ?? -Infinity) - (j.at ?? -Infinity));
  const setter = oldestFirst.find((i) => i.kind === "question") ?? oldestFirst[0];
  return setter ? { id: setter.id, kind: setter.kind } : null;
}
var asksLinkedTo = (items, links, id) => items.filter((i) => links[i.id]?.includes(id));
function workCountText(m, o) {
  const work = o.subjects.filter((s) => s.status !== "dropped" && o.serves[s.id] === m.id);
  const done = work.filter((s) => s.status === "done").length;
  const isUnsaid = isOpen(m) && m.text.trim() === "" && done < work.length;
  return isUnsaid ? `${done} of ${work.length} done` : null;
}
function heldWorkOf(o, askId) {
  const links = o?.askSubjects[askId];
  if (!o || !links?.length) return [];
  const milestones = o.goal && !o.goal.isAwaitingMilestones ? o.milestones.filter(isOpen) : [];
  const targets = [...o.subjects.filter((s) => s.into === null && isOpen(s)), ...milestones];
  const direct = links.flatMap((id) => targets.filter((work) => work.id === id));
  if (direct.length) return direct;
  const owner = milestones.find((m) => links.some((id) => o.serves[id] === m.id));
  return owner ? [owner] : [];
}
function milestoneRow(step, o, items, heldWork) {
  const m = step.milestone;
  const isOpen2 = isOpen(m);
  const servingIds = new Set(Object.entries(o.serves).flatMap(([id, to]) => to === m.id ? [id] : []));
  const openServing = new Set(o.subjects.filter((s) => servingIds.has(s.id) && isOpen(s)).map((s) => s.id));
  const holds = items.filter((i) => {
    const to = o.askSubjects[i.id] ?? [];
    return to.some((id) => id === m.id || servingIds.has(id));
  });
  const isHeld = isOpen2 && holds.length > 0;
  const ownHolds = holds.filter((i) => {
    const owners = heldWork.get(i.id) ?? [];
    return owners.some((work) => work.id === m.id) && !owners.some((work) => openServing.has(work.id));
  });
  const lastChangeAt = Math.max(m.changedAt, m.madeNextAt ?? -Infinity);
  const isChanged = o.lastLookAt !== null && lastChangeAt > o.lastLookAt && lastChangeAt > (o.goal?.setAt ?? 0);
  return {
    id: m.id,
    ...SUBJECT_MARKS[m.status],
    ...isHeld ? { tone: heldToneOf(holds.map((i) => i.kind)) } : {},
    name: m.name,
    place: step.place,
    line: step.line,
    startsLater: step.startsLater,
    isBold: isOpen2,
    isMuted: step.place === "later" || step.place === "dropped" || step.place === "done",
    foldId: null,
    foldCount: 0,
    text: textBeyondName(m.name, m.text) ?? workCountText(m, o),
    was: isChanged ? m.was : null,
    rows: isHeld ? askRows(m.id, askSettingMark(ownHolds), items, 1, null) : [],
    subject: null
  };
}
function goalPage(o, items) {
  const g = o?.goal ?? null;
  const suggestedGoal = o === null || hasRunningGoal(o) ? null : o.suggestedGoal;
  if (o === null || g === null) return { goal: null, canRestoreGoal: o?.goalRemoved != null, suggestedGoal };
  const isWasShown = g.was !== null && (o.lastLookAt === null || g.setAt > o.lastLookAt);
  const kept = o.milestones.filter((m) => m.status !== "dropped");
  const shown = o.milestones.filter(
    (m) => m.status !== "dropped" || o.lastLookAt !== null && m.changedAt > o.lastLookAt
  );
  const isMet = g.metAt !== null;
  const head = o.head;
  const nowText = head ? head.description || head.title : null;
  const isNowSaid = nowText !== null && namesOnlyMilestoneUnderWay(nowText, g.isAwaitingMilestones ? [] : kept);
  const heldWork = new Map(items.map((i) => [i.id, heldWorkOf(o, i.id)]));
  const milestones = g.isAwaitingMilestones ? [] : milestonePath(shown).map((step) => milestoneRow(step, o, items, heldWork));
  return {
    goal: {
      label: isMet ? MET_LABEL : GOAL_HEADING,
      mark: isMet ? { mark: SUBJECT_MARKS.done.mark, tone: "success" } : null,
      text: g.text,
      isMet,
      was: isWasShown ? g.was : null,
      // A met goal's head draws in its own section, since the work no longer serves the goal.
      now: nowText !== null && !isNowSaid && !isMet ? `Now: ${nowText}` : null,
      milestonesFold: null,
      milestones
    },
    canRestoreGoal: false,
    suggestedGoal
  };
}

// ../core/view/status-keys.ts
var GOAL_KEYS_ID = "goal";

// ../core/view/pressed.ts
function offersUndo(c) {
  return c.how === "done" || c.how === "dismissed";
}
function isUndoable(c) {
  return offersUndo(c) && !c.isSentToAgent;
}
function pendingResult(effects, at, pressId) {
  return {
    state: "pending",
    parts: effects.flatMap(
      (e) => e.kind === "send" ? [] : [{ kind: e.kind, name: e.name, isCommand: e.kind === "copy" && e.isCommand, error: null }]
    ),
    at,
    ...pressId ? { pressId } : {}
  };
}
function retryOf(id, last) {
  if (!/^[if]\d+$/.test(id)) return null;
  const step = /^step-(\d+)$/.exec(last.action);
  if (step) return { action: "step", id, step: Number(step[1]), label: last.text };
  switch (last.action) {
    case "previews":
      return { action: "previews", id };
    case "answer":
      return { action: "answer", id, option: last.text };
    case "explain":
    case "compare":
    case "address":
    case "issue":
    case "discuss":
      return { action: last.action, id };
    default:
      return null;
  }
}
function isRepeatOf(last, action) {
  return last?.action === action && last.kind !== "local" && last.delivery?.state !== "failed";
}
function isHeldSend(last) {
  return last?.delivery?.state === "held";
}

// ../core/domain/presses.ts
function isPrRowId(id) {
  return id.startsWith("pr:") || id.includes(" ");
}

// ../core/view/timing.ts
var SETTLED_MS = 5120;
var QUEUED_AFTER_MS = 1e3;
var COMPARE_LIMIT_MS = 30 * 6e4;
var PR_READ_WAIT_MS = 6e4;
function queuedSentAt(last) {
  return last.delivery?.state === "queued" ? last.delivery.sentAt ?? last.at : last.at;
}
function isQueuedAt(last, now) {
  return last?.delivery?.state === "queued" && now - queuedSentAt(last) >= QUEUED_AFTER_MS;
}
function pendingDeliveryAt(last, now) {
  if (last?.delivery?.state === "held") return "held";
  if (last?.delivery?.state === "unconfirmed") return "unconfirmed";
  if (last?.delivery?.state !== "queued") return null;
  return isQueuedAt(last, now) ? "queued" : "sending";
}
var FOLD_QUIET_MS = 1e3;
function isListInUseSince(input, at, now) {
  return input !== null && now - input.last < FOLD_QUIET_MS && input.since <= at;
}
var NO_HOLDS = { replies: {}, discarded: {}, shownSince: null, listInput: null };
function isShownSince(at, shownSince) {
  return shownSince !== null && at >= shownSince;
}
function foldDueAt(state, lastTypedMessageAt, settleWindowMs) {
  const windowEndsAt = state.at + settleWindowMs;
  const isTypedSince = lastTypedMessageAt !== null && lastTypedMessageAt > state.at;
  return isTypedSince && !state.canUndo ? Math.min(lastTypedMessageAt, windowEndsAt) : windowEndsAt;
}
function isPressOutSince(pressOutSince, at) {
  return pressOutSince !== null && pressOutSince <= at;
}
function earliestOf(times) {
  const known = times.filter((t) => t !== null);
  return known.length > 0 ? Math.min(...known) : null;
}
function isSendOnItsWay(delivery) {
  return delivery === "held" || delivery === "sending" || delivery === "queued";
}
function isSettledInPlace(state, { shownSince, lastTypedMessageAt, listInput, now, settleWindowMs, undoShown, pressOutSince }, id) {
  const dueAt = foldDueAt(state, lastTypedMessageAt, settleWindowMs);
  const isUndoShown = id !== void 0 && (undoShown ?? []).includes(id);
  const isWaiting = now < dueAt || isUndoShown || isSendOnItsWay(state.delivery) && (state.sentAt ?? state.at) <= dueAt || isPressOutSince(pressOutSince, dueAt) || isListInUseSince(listInput, dueAt, now);
  return isShownSince(state.at, shownSince) && isWaiting;
}
function isUndoLeft(at, now, settleWindowMs) {
  return now - at < settleWindowMs;
}
function canUndoClose(closed, at, now, settleWindowMs) {
  return isUndoable(closed) && isUndoLeft(at, now, settleWindowMs);
}
var RUNNING_FRAME_MS = 300;
var RUNNING_PULSE_MS = RUNNING_FRAMES.length * RUNNING_FRAME_MS;

// ../core/view/band.ts
function isMaybeStale(ledger) {
  return ledger.is === "stale" || ledger.is === "unavailable";
}
function bandCounts(view) {
  return ROW_TABS.map((t) => ({ id: t.id, label: t.label, count: view[t.id].count })).filter((c) => c.count > 0);
}

// ../core/domain/status-children.ts
function isChildRunning(c, now) {
  return c.startedAt <= now && (c.endedAt === null || c.endedAt > now);
}
function isFinishedAfter(c, at) {
  return c.delegateState === "finished" && c.endedAt !== null && (at === null || c.endedAt > at);
}
function isChildSettled(c, now, lastLookAt) {
  return c.delegateState === "finished" && c.endedAt !== null && lastLookAt !== null && c.endedAt <= lastLookAt && now - c.endedAt < CHILD_KEPT_MS;
}
function isChildShown(c, now, lastLookAt) {
  return isChildRunning(c, now) || isFinishedAfter(c, lastLookAt);
}
function subjectSeenAt(o, id) {
  return id in o.missedInLastLook ? o.missedInLastLook[id] ?? null : o.lastLookAt;
}
function isSubjectSeen(o, s) {
  const seenAt = subjectSeenAt(o, s.id);
  return seenAt !== null && s.changedAt <= seenAt;
}

// ../core/domain/gh.ts
var GH_TIMEOUT_MS = 2e4;
var UNSTARTABLE_CODE = -1;
var TIMED_OUT_CODE = -2;

// ../core/domain/ask-subject.ts
var EMPTY_WORDS = new Set(
  `a about above after again ahead all already also an and any anything are as at back be been before being below both
but by can could did do does doing done each either else every everything first for from get go going had has have
here how i if in into is it its just last later lets let me more my need next no not now of ok okay on once one ones
only or other others our out over own rest same should so some something soon still such sure than that the their
them then there these they this those to today too until up us want was way we were what when where whether which who why
will with would yes yet you your
approve proceed continue start stop wait hold skip leave keep drop cancel finish resume restart retry redo
run merge push pull commit deploy ship publish open close post send file fix build make try test check
review mark ready use take add remove delete update change apply land rebase install copy move create write draft
edit set show see look pick choose decide answer reply tell say ask like prefer handle follow work
pr prs branch thing step plan design option variant version note rule issue item task question proposal idea
code problem stuff part green current new old latest previous mentioned proposed suggested remaining pending`.split(
    /\s+/
  )
);

// ../core/domain/reply-parse.ts
function readKind(kind) {
  return kind === "task" || kind === "do" ? "task" : "question";
}

// ../core/domain/ledger-update.ts
var EXPIRED = "expired, unanswered";
var NOT_AN_ANSWER = new RegExp(`^\\s*(?:done\\s*:|(?:${OVERTAKEN_OUTCOMES}|no longer relevant|dealt with)\\b)`, "i");

// ../core/domain/status-upgrade-goal.ts
var REFUSAL_LINES = ["goal", "retire"];
var REFUSAL_WHYS = [
  "typed",
  "met",
  "work-open",
  "moved",
  "no-work",
  "restates",
  "few-milestones"
];
function goalRefusedOf(saved) {
  const r = saved;
  const line = REFUSAL_LINES.find((x) => x === r?.line);
  const why = REFUSAL_WHYS.find((x) => x === r?.why);
  const unplaced = Array.isArray(r?.unplaced) ? r.unplaced.filter((id) => typeof id === "string") : [];
  return line && why ? { line, why, ...unplaced.length > 0 ? { unplaced } : {} } : null;
}
function time(value) {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}
function nonEmpty(value) {
  return typeof value === "string" && value.trim() !== "" ? value : null;
}
function goalOf(saved) {
  const g = saved;
  const text2 = nonEmpty(g?.text);
  const setAt = time(g?.setAt);
  if (typeof saved !== "object" || text2 === null || setAt === null) return null;
  const isAwaitingMilestones = g?.isAwaitingMilestones === true;
  const isTyped = g?.source === "typed" || g?.source !== "inferred" && isAwaitingMilestones;
  return {
    text: text2,
    setAt,
    metAt: time(g?.metAt),
    was: nonEmpty(g?.was),
    isAwaitingMilestones,
    source: isTyped ? "typed" : "inferred"
  };
}
function milestoneOf(saved) {
  const m = saved;
  const status = STATUSES.find((x) => x === m?.status);
  const changedAt = time(m?.changedAt);
  if (!m || typeof m.id !== "string" || typeof m.name !== "string" || !status || changedAt === null) return null;
  const madeNextAt = time(m.madeNextAt);
  return {
    id: m.id,
    name: m.name,
    status,
    text: typeof m.text === "string" ? m.text : "",
    was: nonEmpty(m.was),
    changedAt,
    closedAt: time(m.closedAt) ?? (status === "done" || status === "dropped" ? changedAt : null),
    ...madeNextAt === null ? {} : { madeNextAt }
  };
}
function milestonesOf(saved) {
  return (Array.isArray(saved) ? saved : []).map(milestoneOf).filter((m) => m !== null);
}
var isStringRecord = (value) => typeof value === "object" && value !== null && !Array.isArray(value);
function goalRemovedOf(saved) {
  const r = saved;
  const goal = goalOf(r?.goal);
  if (goal === null || !isStringRecord(r?.serves) || !isStringRecord(r?.askSubjects)) return null;
  const serves = Object.entries(r.serves).filter((e) => typeof e[1] === "string");
  const asks = Object.entries(r.askSubjects).filter(
    (e) => Array.isArray(e[1]) && e[1].every((x) => typeof x === "string")
  );
  return {
    goal,
    milestones: milestonesOf(r.milestones),
    serves: Object.fromEntries(serves),
    askSubjects: Object.fromEntries(asks)
  };
}
function droppedMilestoneIds(milestones) {
  return new Set(milestones.filter((m) => m.status === "dropped").map((m) => m.id));
}
function goalFields(o, subjects) {
  const milestones = milestonesOf(o.milestones);
  const dropped = droppedMilestoneIds(milestones);
  const live = new Map(milestones.filter((m) => !dropped.has(m.id)).map((m) => [m.id, m]));
  const names = new Map(subjects.map((s) => [s.id, s.name]));
  const savedServes = typeof o.serves === "object" && o.serves !== null ? Object.entries(o.serves) : [];
  const serves = Object.fromEntries(
    savedServes.filter(
      (e) => names.has(e[0]) && typeof e[1] === "string" && (e[1] === "none" || live.has(e[1]))
    ).map(([id, to]) => {
      const milestone = live.get(to);
      return [id, milestone && namesOtherVersion(names.get(id), milestone.name) ? "none" : to];
    })
  );
  const saved = [
    ...Array.isArray(o.declinedGoals) ? o.declinedGoals : [],
    ...Array.isArray(o.removedGoals) ? o.removedGoals : []
  ];
  const keys = saved.flatMap((d) => typeof d === "string" ? [nameKey(d)] : []);
  const removed = [...new Set(keys)].filter((key) => key !== "");
  return {
    goal: goalOf(o.goal),
    removedGoals: removed.slice(-REMOVED_KEPT),
    goalRemoved: goalRemovedOf(o.goalRemoved),
    milestones,
    nextMilestoneId: Math.max(time(o.nextMilestoneId) ?? 1, milestones.length + 1),
    serves,
    goalRefused: goalRefusedOf(o.goalRefused),
    suggestedGoal: nonEmpty(o.suggestedGoal),
    ...typeof o.noGoalFor === "string" ? { noGoalFor: o.noGoalFor } : {}
  };
}

// ../core/domain/status-upgrade.ts
var CHILD_KINDS = ["subagent", "workflow", "delegate"];
var DELEGATE_STATES = ["working", "blocked", "finished"];
function text(value) {
  return typeof value === "string" ? value : "";
}
function time2(value) {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}
var DROPPED_STATUSES = { "waits-on-you": "queued", problem: "queued" };
var OLD_MERGE = /^(.+?) folded in(?:; was: (.*))?$/s;
function wasAndMerged(was, merged) {
  const old = typeof was === "string" && typeof merged !== "string" ? OLD_MERGE.exec(was) : null;
  if (old) return { was: old[2] ?? null, merged: old[1] };
  return { was: typeof was === "string" ? was : null, merged: typeof merged === "string" ? merged : null };
}
function subjectOf(saved) {
  const s = saved;
  const status = STATUSES.find((x) => x === s?.status) ?? DROPPED_STATUSES[String(s?.status)];
  const changedAt = time2(s?.changedAt);
  const keptAt = time2(s?.keptAt);
  if (!s || typeof s.id !== "string" || typeof s.name !== "string" || !status || changedAt === null) return null;
  return {
    id: s.id,
    name: s.name,
    status,
    text: text(s.text),
    ...wasAndMerged(s.was, s.merged),
    createdAt: time2(s.createdAt) ?? changedAt,
    changedAt,
    closedAt: time2(s.closedAt) ?? (status === "done" || status === "dropped" ? changedAt : null),
    ...keptAt === null ? {} : { keptAt },
    into: typeof s.into === "string" ? s.into : null
  };
}
function childOf(saved) {
  const c = saved;
  const kind = CHILD_KINDS.find((k) => k === c?.kind);
  const startedAt = time2(c?.startedAt);
  if (!c || typeof c.id !== "string" || typeof c.ref !== "string" || !kind || startedAt === null) return null;
  return {
    id: c.id,
    ref: c.ref,
    kind,
    name: text(c.name),
    subjectId: typeof c.subjectId === "string" ? c.subjectId : null,
    startedAt,
    endedAt: time2(c.endedAt),
    lastActivityAt: time2(c.lastActivityAt),
    delegateState: DELEGATE_STATES.find((state) => state === c.delegateState) ?? null,
    ...typeof c.summary === "string" && c.summary.trim() ? { summary: c.summary } : {}
  };
}
var OLD_STATUS = {
  working: "working",
  queued: "queued",
  "waits-on-you": "queued",
  "waits-on-other": "waits-on-other",
  problem: "queued",
  unknown: "queued",
  done: null,
  "ruled-out": null
};
function headOfGoal(goal) {
  const title = clipWords(text(goal), DESCRIPTION_KEPT);
  return title === "" ? null : { title, description: "" };
}
function headOf(saved) {
  const h = saved;
  const title = text(h?.title);
  return title === "" ? null : { title, description: text(h?.description) };
}
function fromLists(o) {
  const lastLookAt = time2(o.lastLookAt);
  const items = lastLookAt === null ? [] : ["workstreams", "queue", "open"].flatMap((k) => Array.isArray(o[k]) ? o[k] : []);
  const subjects = items.flatMap((raw) => {
    const item = raw;
    const status = OLD_STATUS[String(item?.status)] ?? null;
    if (!status || typeof item?.text !== "string") return [];
    return [
      { status, name: clipWords(item.text, NAME_KEPT), text: typeof item.detail === "string" ? item.detail : "" }
    ];
  }).filter((s, n, all) => all.findIndex((t) => nameKey(t.name) === nameKey(s.name)) === n).slice(0, OPEN_SUBJECTS).map((s, n) => ({
    id: `s${n + 1}`,
    ...s,
    text: clipWords(s.text, TEXT_KEPT),
    was: null,
    merged: null,
    createdAt: lastLookAt,
    changedAt: lastLookAt,
    closedAt: null,
    into: null
  }));
  return {
    ...EMPTY_SESSION_STATUS,
    head: headOfGoal(o.headline),
    subjects,
    nextId: subjects.length + 1,
    lastLookAt
  };
}
function missedOf(saved, ids) {
  const entries = typeof saved === "object" && saved !== null ? Object.entries(saved) : [];
  return Object.fromEntries(entries.filter(([id, at]) => ids.has(id) && (at === null || time2(at) !== null)));
}
function newestEnd(children) {
  const ends = children.flatMap((c) => c.endedAt === null ? [] : [c.endedAt]);
  return ends.length === 0 ? null : Math.max(...ends);
}
function upgradeStatus(saved) {
  const o = saved;
  if (typeof o !== "object" || o === null) return null;
  if (typeof o.headline === "string") return fromLists(o);
  if (!Array.isArray(o.subjects)) return null;
  const subjects = o.subjects.map(subjectOf).filter((s) => s !== null);
  const children = Array.isArray(o.children) ? o.children.map(childOf).filter((c) => c !== null) : [];
  const savedLinks = typeof o.askSubjects === "object" && o.askSubjects !== null ? Object.entries(o.askSubjects) : [];
  const goal = goalFields(o, subjects);
  const dropped = droppedMilestoneIds(goal.milestones);
  const askLinks = savedLinks.map(([ask, to]) => [
    ask,
    [to].flat().filter((id) => typeof id === "string" && !dropped.has(id))
  ]);
  const askSubjects = Object.fromEntries(askLinks.filter(([, ids]) => ids.length > 0));
  const look = o.look;
  const lookAt = time2(look?.startedAt);
  return {
    head: "head" in o ? headOf(o.head) : headOfGoal(o.goal),
    subjects,
    children,
    askSubjects,
    nextId: Math.max(time2(o.nextId) ?? 1, subjects.length + 1),
    nextChildId: Math.max(time2(o.nextChildId) ?? 1, children.length + 1),
    lastLookAt: time2(o.lastLookAt),
    missedInLastLook: missedOf(o.missedInLastLook, new Set(subjects.map((s) => s.id))),
    look: lookAt === null ? null : { startedAt: lookAt },
    lastCallReadAt: "lastCallReadAt" in o ? time2(o.lastCallReadAt) : newestEnd(children),
    changedAt: time2(o.changedAt),
    quietCalls: time2(o.quietCalls) ?? 0,
    ...goal
  };
}

// ../core/domain/ledger.ts
var EMPTY = {
  overview: null,
  items: [],
  closed: [],
  findings: [],
  closedFindings: [],
  prs: [],
  prOrder: null,
  nextId: 1,
  turn: 0,
  batchTurn: 0,
  updates: 0
};
function upgradeLedger(ledger) {
  const {
    notes,
    decided,
    milestones: _milestones,
    card,
    ...rest
  } = ledger;
  const updates = typeof rest.updates === "number" ? rest.updates : card ? 1 : 0;
  return {
    ...rest,
    prOrder: rest.prOrder ? upgradePrOrder(rest.prOrder, rest.prs) : null,
    updates,
    overview: upgradeStatus(rest.overview),
    findings: [...rest.findings ?? [], ...notes ?? []],
    // reopenFinding puts these back, so a conversion added for findings must run on them too.
    closedFindings: (rest.closedFindings ?? []).map(upgradeClosedFinding),
    items: rest.items.map(upgradeItem),
    closed: (rest.closed ?? decided ?? []).map((d) => ({
      ...d,
      kind: readKind(d.kind),
      how: d.how ?? howFromOutcome(d.outcome),
      ...d.item ? { item: upgradeItem(d.item) } : {}
    }))
  };
}
function upgradePrOrder(order, prs) {
  return {
    ...order,
    why: order.why ?? null,
    statuses: order.statuses ?? null,
    dismissed: order.dismissed ?? order.refs.filter((ref) => !prs.includes(ref))
  };
}
var ASKED_AS = /^asked as (i\d+)$/;
function upgradeClosedFinding(f) {
  const asker = f.how === "update" ? ASKED_AS.exec(f.outcome)?.[1] : void 0;
  return asker && f.askedAs === void 0 ? { ...f, askedAs: asker } : f;
}
function upgradeItem(item) {
  return {
    ...item,
    kind: readKind(item.kind),
    at: item.at ?? null,
    rec: recommendedOption(item.options, item.rec),
    from: item.from ?? "update"
  };
}
function howFromOutcome(outcome) {
  if (outcome === "dismissed") return "dismissed";
  if (outcome === EXPIRED) return "expired";
  if (outcome === "done" || outcome === "you ran it") return "done";
  if (outcome.startsWith(CLOSED_BY_CLAUDE)) return "claude";
  return "update";
}
var CLOSED_BY_CLAUDE = "closed by Claude";

// ../core/domain/ledger-prompt.ts
var NL2 = "\n";
function outcomeText(d) {
  if (d.how === "dismissed") return "dismissed by the user";
  if (d.how === "expired") return "expired before the user answered";
  return d.outcome;
}

// ../core/domain/inbox-text.ts
var START_TITLE = 'inbox: where this session stands, as of the last reply. An "inbox:" text beside a later prompt replaces this.';
function surfaceAtStart(host) {
  return host.surface.charAt(0).toUpperCase() + host.surface.slice(1);
}
function latestBatch(ledger) {
  return ledger.batchTurn === 0 ? [] : ledger.items.filter((i) => i.turn === ledger.batchTurn);
}
function describe(item) {
  const parts = [`"${item.ask}"`];
  if (item.options.length > 0) parts.push(`options: ${item.options.join(" / ")}`);
  if (item.rec) parts.push(`recommended: ${item.rec}${item.recReason ? `, because ${item.recReason}` : ""}`);
  if (item.kind === "task") parts.push("an action for the user");
  return parts.join("; ");
}
function numberOf(label2) {
  const m = label2?.match(/(?:^|[^A-Za-z\d])(?:[QqDd#]\s?)?(\d{1,2})(?!\d)/);
  return m ? Number(m[1]) : null;
}
function answerableBatch(ledger, promptTurn) {
  return ledger.batchTurn === promptTurn - 1 ? latestBatch(ledger) : [];
}
function batchNumbers(batch) {
  const hasLabels = batch.some((i) => numberOf(i.label) !== null);
  const byNumber = /* @__PURE__ */ new Map();
  batch.forEach((item, at) => {
    const n = hasLabels ? numberOf(item.label) : at + 1;
    if (n !== null && !byNumber.has(n)) byNumber.set(n, item);
  });
  return byNumber;
}
function questionNumbers(ledger, promptTurn) {
  const numbers = /* @__PURE__ */ new Map();
  for (const [n, item] of batchNumbers(answerableBatch(ledger, promptTurn)))
    if (item.kind === "question") numbers.set(item.id, n);
  return numbers;
}
var LINE_ANSWER = /(?:^|\n)\s*(?:[QqDd#]\s?)?(\d{1,2})\s*[.):\-–]\s*\S/g;
var INLINE_ANSWER = /\s(?:[QqDd#]\s?)?(\d{1,2})\s*[.)]\s+\S/g;
var ACCEPT_ALL = /^\s*(go|go ahead|yes|yep|yeah|sure|ok|okay|sgtm|lgtm|sounds good|do it|proceed|all good|ship it)\s*[.!]*\s*$/i;
var ACCEPT_RECS = /\b(all|both|everything|your)\b[^.\n]{0,40}\b(recommend\w*|recs?|suggest\w*|picks?|calls?)\b/i;
function answerNote(ledger, text2) {
  const lines = [];
  const batch = answerableBatch(ledger, ledger.turn);
  if (batch.length > 0) {
    const numbers = /* @__PURE__ */ new Set();
    for (const m of text2.matchAll(LINE_ANSWER)) numbers.add(Number(m[1]));
    if (/^\s*(?:[QqDd#]\s?)?\d{1,2}\s*[.):\-–]\s/.test(text2)) {
      for (const m of text2.matchAll(INLINE_ANSWER)) numbers.add(Number(m[1]));
    }
    const byNumber = batchNumbers(batch);
    for (const n of [...numbers].sort((a, b) => a - b)) {
      const item = byNumber.get(n);
      if (item) lines.push(`- ${n} \u2192 ${describe(item)}`);
    }
    if (lines.length === 0 && (ACCEPT_ALL.test(text2) || ACCEPT_RECS.test(text2))) {
      const withRecs = batch.filter((i) => i.rec);
      if (withRecs.length > 0) {
        return [
          "inbox: if the user is accepting your recommendations, these are the open ones:",
          ...withRecs.map((i) => `- ${i.label ?? "\u2022"} \u2192 ${describe(i)}`)
        ].join(NL2);
      }
    }
  }
  return lines.length === 0 ? null : ["inbox: the user's message answers these open items from your earlier replies:", ...lines].join(NL2);
}
function itemLine(item) {
  return `- ${item.label ? `(${item.label}) ` : ""}${describe(item)} (close id: ${item.id})`;
}
function findingLine(finding) {
  return `- ${finding.kind}: ${finding.title} (close id: ${finding.id})`;
}
function statusSummaryLines(ledger) {
  const head = ledger.overview?.head ?? null;
  const focus = head ? [head.title, head.description].filter(Boolean).join(": ") : "";
  const open = (ledger.overview?.subjects ?? []).filter(isOpen);
  return [
    ...focus ? [`Working on: ${focus}`] : [],
    ...open.length > 0 ? ["Where it stands:", ...open.map((s) => `- ${s.name}: ${s.text || "-"} (${s.status})`)] : []
  ];
}
function carryText(ledger, title) {
  const findings = ledger.findings;
  const lines = statusSummaryLines(ledger);
  if (lines.length === 0 && ledger.items.length === 0 && findings.length === 0) return null;
  const out = [title, ...lines];
  if (ledger.items.length > 0) {
    out.push("Waiting on the user:");
    for (const item of ledger.items) out.push(itemLine(item));
  }
  if (findings.length > 0) {
    out.push("Findings you recorded, still open:");
    for (const f of findings) out.push(findingLine(f));
  }
  if (ledger.closed.length > 0) {
    out.push("Recently closed:");
    for (const d of ledger.closed) out.push(`- "${d.ask}" \u2192 ${outcomeText(d)}`);
  }
  return out.join(NL2);
}
var CLOSE_ID_RULE = "A close id is only for the close tool. Never write one in a reply.";
function inboxText(host, ledger, isOpen2) {
  const out = [
    `inbox: what waits on the user, as of your last reply. Anything not listed here is closed. ${CLOSE_ID_RULE}`
  ];
  if (ledger.items.length > 0) {
    out.push("Waiting on the user:");
    for (const item of ledger.items) out.push(itemLine(item));
  } else {
    out.push("Nothing is waiting on the user.");
  }
  if (ledger.findings.length > 0) {
    out.push("Findings you recorded, still open:");
    for (const f of ledger.findings) out.push(findingLine(f));
  }
  out.push(isOpen2 ? `The user has ${host.surface} open beside the conversation.` : `${surfaceAtStart(host)} is closed.`);
  return out.join(NL2);
}
function closedText(closed) {
  if (closed.length === 0) return null;
  const advice = (d) => d.how === "dismissed" ? ". Ask it again only if the user brings it up." : d.how === "expired" ? ". Ask it again if it still matters." : "";
  return [
    "Closed since you last read the inbox:",
    ...closed.map((d) => `- "${d.ask}" \u2192 ${outcomeText(d)}${advice(d)}`)
  ].join(NL2);
}
var TOLD_NOTHING = { inbox: null, closed: [] };
function promptNotes(host, ledger, prompt, told) {
  const notes = [];
  const answer = prompt.isPress ? null : answerNote(ledger, prompt.text);
  if (answer) notes.push(answer);
  const inbox = inboxText(host, ledger, prompt.isOpen);
  const toldClosed = new Set(told.closed);
  const closed = closedText(ledger.closed.filter((d) => !toldClosed.has(d.id)));
  const isEmpty = ledger.items.length === 0 && ledger.findings.length === 0;
  if (!closed && (inbox === told.inbox || isEmpty && told.inbox === null)) return { notes, told };
  notes.push(closed ? `${inbox}${NL2}${closed}` : inbox);
  return { notes, told: { inbox, closed: ledger.closed.map((d) => d.id) } };
}

// ../core/domain/last-actions.ts
function isAwaitingReply(last, turns) {
  const pressed2 = last?.delivery?.state !== "failed" ? last?.turnsStarted : void 0;
  return pressed2 !== void 0 && pressed2 <= turns.turnsStarted && turns.turnsApplied <= pressed2;
}
function repliedAtTurnEnd(lastActions, turns, endedAt) {
  return Object.fromEntries(
    Object.entries(lastActions).map(([id, last]) => {
      const isAnswered = last.kind === "handoff" && isPrRowId(id) && last.repliedAt === void 0 && last.turnsStarted !== void 0 && last.turnsStarted < turns.turnsStarted && isAwaitingReply(last, turns);
      return [id, isAnswered ? { ...last, repliedAt: Math.max(last.at, endedAt) } : last];
    })
  );
}
function isHandedOff(last, turns) {
  return last?.kind === "handoff" && isAwaitingReply(last, turns);
}
function isFoldingPress(id, last) {
  return !id.startsWith("pr:") && last?.kind === "handoff" && last.action !== "address";
}
function isFixSent(last) {
  return last?.action === "address" && !last.isKept && last.delivery?.state !== "failed";
}
var HANDOFF_IDS = /^(address|type|step-\d+|thread-address|pr-conflicts|pr-address-all)$/;
var PR_RENAMES = [
  [/^address-all-/, "pr-address-all"],
  [/^resolve-/, "pr-conflicts"]
];
var THREAD_RENAMES = [
  [/^address-/, "thread-address"],
  [/^draft-/, "thread-draft"],
  [/^discuss-/, "thread-discuss"]
];
var ROW_RENAMES = [
  [/^explain(-|$)/, "explain"],
  [/^(help-.+-|step-)\d+$/, (old) => `step-${old.split("-").pop()}`],
  [/^typed$/, "type"],
  [/^address(-|$)/, "address"],
  [/^discuss(-|$)/, "discuss"]
];
function upgradedLastAction(key, old) {
  const renames = key.startsWith("pr:") ? PR_RENAMES : key.includes(" thread ") ? THREAD_RENAMES : ROW_RENAMES;
  const found = renames.find(([pattern]) => pattern.test(old.action));
  const action = found ? typeof found[1] === "function" ? found[1](old.action) : found[1] : null;
  if (action === null) return null;
  const { isHandoff, ...kept } = old;
  const isHandedOff2 = isHandoff ?? HANDOFF_IDS.test(action);
  return {
    ...kept,
    kind: isHandedOff2 ? "handoff" : "talk",
    action,
    // Earlier builds saved "Explain sent" or "Sent to Claude to fix"; a last action is now the label pressed.
    text: /^Sent to (Claude|Codex) to /.test(old.text) ? "Address" : old.text.replace(/ sent$/, "")
  };
}
function upgradeLastActions(saved) {
  return Object.fromEntries(
    Object.entries(saved).flatMap(([key, entry]) => {
      const {
        tab: _tab,
        title: _title,
        index: _index,
        ...last
      } = entry;
      if ("kind" in last && last.kind) return [[key, last]];
      const upgraded2 = upgradedLastAction(key, last);
      return upgraded2 ? [[key, upgraded2]] : [];
    })
  );
}

// ../core/domain/host-tasks.ts
var STATUSES2 = {
  pending: "pending",
  in_progress: "in-progress",
  "in-progress": "in-progress",
  completed: "done",
  done: "done",
  abandoned: "dropped",
  blocked: "blocked"
};
var recordOf = (raw) => typeof raw === "object" && raw !== null && !Array.isArray(raw) ? raw : {};
function upgradeHostTasks(saved) {
  if (!Array.isArray(saved)) return [];
  return saved.flatMap((raw) => {
    const t = recordOf(raw);
    const status = STATUSES2[String(t.status)];
    return typeof t.id === "string" && typeof t.text === "string" && t.text !== "" && status ? [{ id: t.id, text: t.text, status }] : [];
  });
}

// ../core/domain/pr-checks.ts
function failingChecks(pr) {
  return pr.checks.filter((c) => c.bucket === "fail");
}
function cancelledChecks(pr) {
  return pr.checks.filter((c) => c.bucket === "cancelled");
}
var ACTIONS_RUN_URL = /^https:\/\/github\.com\/([\w.-]+\/[\w.-]+)\/actions\/runs\/(\d+)/;
var GITLAB_JOB_URL = /^https:\/\/([\w.-]+(?::\d+)?\/(?:[\w.-]+\/)+[\w.-]+)\/-\/jobs\/\d+/;
function runOf(c) {
  const job = c.run ? GITLAB_JOB_URL.exec(c.url ?? "") : null;
  if (job?.[1] && c.run) return { repo: job[1], run: c.run };
  const m = ACTIONS_RUN_URL.exec(c.url ?? "");
  return m?.[1] && m[2] ? { repo: m[1], run: m[2] } : null;
}
function isSameRun(a, b) {
  return b !== null && a.repo === b.repo && a.run === b.run;
}
function failedSibling(pr, c) {
  const run2 = c.bucket === "cancelled" ? runOf(c) : null;
  return run2 ? pr.checks.find((f) => f.bucket === "fail" && isSameRun(run2, runOf(f))) ?? null : null;
}
function listedChecks(pr) {
  return [...failingChecks(pr), ...cancelledChecks(pr)];
}
function blockingChecks(pr) {
  return listedChecks(pr).filter((c) => !failedSibling(pr, c));
}

// ../core/domain/prs.ts
function checkKey(c) {
  return drawableText(c.workflow ? `${c.workflow} / ${c.name}` : c.name);
}
function isKeptPr(pr) {
  return pr.isYours !== false && pr.wasSeenOpen;
}
function waitingThreads(pr) {
  return pr.threads.filter((t) => t.isWaiting);
}
function threadsOnYou(pr, isSent) {
  return waitingThreads(pr).filter((t) => !t.isLinesChanged && !isSent(pr, t));
}
function prNeedsYou(pr, isSent) {
  return pr.state === "OPEN" && (pr.mergeable === "CONFLICTING" || blockingChecks(pr).length > 0 || threadsOnYou(pr, isSent).length > 0);
}
function checkCounts(pr) {
  const counts = { pass: 0, fail: 0, cancelled: 0, pending: 0, skip: 0 };
  for (const c of pr.checks) counts[c.bucket] += 1;
  return counts;
}
function threadsWaiting(count) {
  return `${count} ${count === 1 ? "thread" : "threads"} waiting on you`;
}
function plural(count, one, many) {
  return `${count} ${count === 1 ? one : many}`;
}
function readiness(pr, isSent = () => false, agent = "Claude") {
  const result = (status, head, reasonList = [], joint = ": ") => {
    const reasons = reasonList.join(", ");
    const unlisted = status === "ready" ? [] : reasonList.filter((r) => !listed.includes(r));
    return { status, text: reasons ? `${head}${joint}${reasons}` : head, head, unlisted };
  };
  const listed = [];
  if (pr.state === "MERGED") return result("merged", "Merged");
  if (pr.state !== "OPEN") return result("closed", "Closed");
  const { pass: passing, fail: failing, pending } = checkCounts(pr);
  const cancelled = blockingChecks(pr).length - failing;
  const waiting = waitingThreads(pr);
  const open = threadsOnYou(pr, isSent).length;
  const sent = waiting.filter((t) => isSent(pr, t)).length;
  const changed = waiting.filter((t) => t.isLinesChanged && !isSent(pr, t)).length;
  const isPresent = (b) => b !== null;
  const row = (r) => r === null ? r : (listed.push(r), r);
  const blocker = pr.mergeBlocker;
  const checksAndConflicts = [
    pr.mergeable === "CONFLICTING" ? `conflicts with ${pr.base}` : null,
    row(failing > 0 ? plural(failing, "failing check", "failing checks") : null),
    row(cancelled > 0 ? plural(cancelled, "cancelled check", "cancelled checks") : null),
    blocker?.isOnPerson ? blocker.text : null
  ];
  const threadsOnPerson = row(open > 0 ? threadsWaiting(open) : null);
  const isChangesRequested = pr.reviewDecision === "CHANGES_REQUESTED";
  const isAnythingOnPerson = [...checksAndConflicts, threadsOnPerson].some(isPresent);
  const changes = isChangesRequested ? "changes requested" : null;
  const onYou = isAnythingOnPerson ? [...checksAndConflicts, changes, threadsOnPerson].filter(isPresent) : [];
  const onOthers = [
    row(sent > 0 ? `${plural(sent, "thread", "threads")} sent to ${agent}` : null),
    row(changed > 0 ? `${plural(changed, "thread", "threads")} on changed lines` : null),
    pr.reviewDecision === "REVIEW_REQUIRED" ? "needs approval" : null,
    pending > 0 ? `${pending} ${pending === 1 ? "check" : "checks"} running` : null,
    pr.mergeable === "UNKNOWN" ? `${forgeName(forgeOfRef(pr.ref))} is still checking for conflicts` : null,
    blocker && !blocker.isOnPerson ? blocker.text : null
  ].filter(isPresent);
  if (pr.isDraft)
    return result("draft", "Draft", [...isAnythingOnPerson ? onYou : [changes].filter(isPresent), ...onOthers]);
  if (onYou.length > 0) return result("blocked", "Blocked", onYou);
  if (isChangesRequested) return result("waiting", "Waiting on the reviewer", ["changes requested", ...onOthers]);
  if (onOthers.length > 0) return result("waiting", "Waiting", onOthers);
  const isApproved = pr.reviewDecision === "APPROVED";
  return result(
    "ready",
    "Ready to merge",
    [...isApproved ? ["approved"] : [], passing > 0 ? "checks pass" : "no checks ran", "no threads waiting on you"],
    isApproved ? ": " : ", "
  );
}
var STATUS_ORDER = { blocked: 0, ready: 1, draft: 2, waiting: 3, merged: 4, closed: 5 };
function rankOf(pr, ranked) {
  const at = ranked.indexOf(pr.ref);
  return at === -1 || pr.state !== "OPEN" ? null : at;
}
function inPrOrder(prs, ranked = []) {
  const place = (pr) => rankOf(pr, ranked) ?? Infinity;
  const status = new Map(prs.map((pr) => [pr, STATUS_ORDER[readiness(pr).status]]));
  const byPlace = (a, b) => {
    const [x, y] = [place(a), place(b)];
    return x === y ? 0 : x < y ? -1 : 1;
  };
  return [...prs].sort(
    (a, b) => byPlace(a, b) || status.get(a) - status.get(b) || b.number - a.number || a.ref.localeCompare(b.ref)
  );
}

// ../core/domain/mr-query.ts
var DISCUSSION_FIELDS = `fragment DiscussionFields on Discussion {
  id resolvable resolved
  notes(first: 1) { count nodes { author { username } body url createdAt system position { filePath newLine oldLine diffRefs { headSha } } } }
  last: notes(last: 1) { nodes { author { username } body url createdAt } }
}`;
var JOB_FIELDS = "name status allowFailure startedAt finishedAt webPath";
var PAGE_SIZE = 100;
var MR_FIELDS = `fragment MrFields on MergeRequest {
  iid title webUrl draft state targetBranch conflicts detailedMergeStatus diffHeadSha mergeable
  approvedBy { nodes { username } }
  reviewers { nodes { mergeRequestInteraction { reviewState } } }
  author { username }
  commits(first: 1) { nodes { committedDate } }
  headPipeline { id jobs(first: ${PAGE_SIZE}, retried: false) { pageInfo { hasNextPage endCursor } nodes { ${JOB_FIELDS} } } }
  discussions(first: ${PAGE_SIZE}) { pageInfo { hasNextPage endCursor } nodes { ...DiscussionFields } }
}
${DISCUSSION_FIELDS}`;

// ../core/domain/pr-fetch.ts
var MAX_PRS = 12;
var MAX_ORDERED_PRS = 30;
var PR_SHARED_MS = 12e4;
var PRS_REFRESH_MS = 12e4;
var PR_POLL_MS = 15e3;
var CLOSED_PR_REFRESH_MS = 60 * 6e4;
var LIMIT_RETRY_MS = 5 * 6e4;
function tabPrs(links) {
  const order = links.prOrder;
  const ranked = (order?.refs ?? []).filter((ref) => !links.prs.includes(ref) && !order?.dismissed.includes(ref));
  return [...links.prs, ...ranked];
}
function sessionPrs(s) {
  const { branchRef, views } = s.prViews;
  const linked = tabPrs(s.ledger);
  const refs = branchRef ? [...linked, branchRef] : linked;
  return {
    tracked: refs.map((ref) => ({ ref, url: views[ref]?.url ?? null })),
    repo: branchRef ? parseRef(branchRef).repo : s.place?.repo ?? null
  };
}
function isLeftOut(prState, ref) {
  const view = prState.views[ref];
  return view !== void 0 && !isKeptPr(view);
}
function splitLinked(prState, links) {
  const ranked = new Set(links.prOrder?.refs ?? []);
  const shown = tabPrs(links).filter((ref) => !isLeftOut(prState, ref));
  const unranked = shown.filter((ref) => !ranked.has(ref));
  const older = unranked.slice(0, Math.max(0, unranked.length - MAX_PRS));
  return { tracked: shown.filter((ref) => !older.includes(ref)), older };
}
function olderPrsText(prState, links) {
  const { older } = splitLinked(prState, links);
  if (older.length === 0) return null;
  const numbers = older.map((ref) => prNumberText(ref)).reverse();
  return `${older.length} older ${older.length === 1 ? "PR" : "PRs"} not shown: ${numbers.join(", ")}`;
}
function fetchFailureWords(f) {
  const forge = forgeName(f.forge ?? "github");
  switch (f.kind) {
    case "limit":
      return f.resetsAt === null ? `${forge}'s limit is used up` : `${forge}'s limit resets at ${clockTime(f.resetsAt)}`;
    case "unreachable":
      return `could not reach ${forge}`;
    case "timed-out":
      return timedOutText(f.forge ?? "github");
    case "error":
      return f.text;
  }
}
function timedOutText(forge) {
  return `${cliName(forge)} did not answer within ${GH_TIMEOUT_MS / 1e3} seconds`;
}
var GH_TIMED_OUT_TEXT = timedOutText("github");

// ../core/view/rows.ts
var OPTIONS_FOLD_AT = 5;
var DOT = "\u2007\xB7\u2002";
var NEEDS_YOU_GROUPS = [
  { kind: "question", title: "Questions", list: "questions", mark: NEEDS_YOU_MARKS.question },
  { kind: "task", title: "Tasks", list: "tasks", mark: NEEDS_YOU_MARKS.task }
];
function closedRowState(closed, at, now, settleWindowMs, delivery, isPressedAnswer = false) {
  const canUndoAnswer = isPressedAnswer && delivery === "held" && isUndoLeft(at, now, settleWindowMs);
  return {
    is: "settled",
    label: outcomeLabel(closed),
    at,
    canUndo: canUndoAnswer || canUndoClose(closed, at, now, settleWindowMs),
    offersUndo: isPressedAnswer || offersUndo(closed),
    closedAs: closedState(closed),
    delivery
  };
}
var ROW_COPY = {
  retry: "Try again",
  goToSession: "Go to session",
  send: "Send",
  cancel: "Cancel",
  /** The key hint that adds a line in a text field, where a look names the key. */
  newLine: "new line",
  discard: "Discard",
  clickField: "Click the field to type",
  relevantFile: "Relevant file: ",
  allOptions: (count) => `All ${count} options`,
  undo: "Undo",
  reopen: "Reopen"
};
function optionDescriptionsOf(item, actions) {
  const descriptions = item?.optionDescriptions;
  return actions.flatMap((a) => {
    if (a.press.action !== "answer") return [];
    const description = descriptions && Object.hasOwn(descriptions, a.press.option) ? descriptions[a.press.option] : null;
    const reason = item?.rec === a.press.option && item.recReason ? item.recReason : null;
    if (description === null && reason === null) return [];
    return [
      {
        option: a.press.option,
        description,
        reason,
        isFolded: a.isFolded
      }
    ];
  });
}
function isWaitingRow(row) {
  return row.state.is === "open";
}
var RUNNING_RESULT = { text: RUNNING_MARK, isRunning: true };
function allRows(v) {
  return [...v.needsYou.questions, ...v.needsYou.tasks, ...v.findings.rows];
}
function replyLine(words3) {
  return words3.replace(/\s+/g, " ").trim();
}
function deliveryLabel(step, label2, reply) {
  if (reply !== void 0) {
    const words3 = replyLine(reply);
    switch (step) {
      case "sending":
        return `Sending reply: ${words3}`;
      case "queued":
        return `Queued reply: ${words3}`;
      case "unconfirmed":
        return `Reply not confirmed: ${words3}`;
      case "arrived":
        return `Replied: ${words3}`;
    }
  }
  switch (step) {
    case "queued":
      return `Queued: ${label2}`;
    case "unconfirmed":
      return `Not confirmed: ${label2}`;
    default:
      return label2;
  }
}
var QUEUED_RESULT = { text: SUBJECT_MARKS.queued.mark, isRunning: false };
function closedMark(state, delivery) {
  if (delivery === "sending") return RUNNING_RESULT;
  if (delivery === "queued") return QUEUED_RESULT;
  return { text: delivery === null ? CLOSED_MARKS[state] : "", isRunning: false };
}
var MAX_OUTCOME_CHARS = 120;
function shortOutcome(outcome) {
  return cutLine(outcome, (t) => t.length <= MAX_OUTCOME_CHARS);
}
function outcomeLabel(c) {
  return c.askedAs ? "Now a question in Asks" : capitalized(shortOutcome(c.outcome));
}

// ../core/view/pr-rows.ts
function prThreadId(pr, t) {
  return threadRowId(pr.ref, t.id);
}
function prCheckId(pr, check) {
  return checkRowId(pr.ref, checkKey(check));
}
function threadRowId(ref, thread) {
  return `${ref} thread ${thread}`;
}
function checkRowId(ref, check) {
  return `${ref} check ${check}`;
}
function prMarkId(ref) {
  return `pr:${ref}`;
}
var RANK_AGAIN_ID = "pr:order";
var PR_REFRESH_ID = "pr:refresh";
function threadSentIn(lastActions) {
  return (pr, t) => {
    const last = lastActions[prThreadId(pr, t)];
    return last?.kind === "handoff" && last.delivery?.state !== "failed" && last.at > ((t.reply ?? t).at ?? 0);
  };
}

// ../core/view/saved-check-keys.ts
function savedCheckKey(checks, name) {
  if (checks.some((c) => checkKey(c) === name)) return name;
  const named = checks.filter((c) => c.name === name);
  return named.length === 1 ? checkKey(named[0]) : name;
}
var CHECK_ROW_ID = /^(\S+) check (.+)$/;
function savedRowId(id, views) {
  const m = CHECK_ROW_ID.exec(id);
  return m ? checkRowId(m[1], savedCheckKey(views[m[1]]?.checks ?? [], m[2])) : id;
}
function withCheckKeys(s, views) {
  const order = s.ledger.prOrder;
  const statuses = order?.statuses;
  const upgradedStatuses = statuses && Object.fromEntries(
    Object.entries(statuses).map(([ref, status]) => [
      ref,
      { ...status, failing: status.failing.map((name) => savedCheckKey(views[ref]?.checks ?? [], name)) }
    ])
  );
  return {
    ...s,
    ledger: order ? { ...s.ledger, prOrder: { ...order, statuses: upgradedStatuses } } : s.ledger,
    sent: s.sent.map((x) => x.row === null ? x : { ...x, row: savedRowId(x.row, views) }),
    lastActions: Object.fromEntries(
      Object.entries(s.lastActions).map(([id, last]) => {
        const upgraded2 = savedRowId(id, views);
        return [upgraded2 in s.lastActions ? id : upgraded2, last];
      })
    )
  };
}

// ../core/domain/stops.ts
function apiErrorOf(detail) {
  if (detail === "rate_limit") return { cause: "rate-limit", text: null };
  if (detail === "overloaded") return { cause: "overloaded", text: null };
  return { cause: "other", text: detail || null };
}
function withApiError(stop) {
  const apiError = stop.apiError === void 0 ? stop.kind === "api-error" ? apiErrorOf(stop.detail) : null : stop.apiError;
  return { ...stop, apiError };
}

// ../core/view/session-files.ts
var NO_PRS = { views: {}, branchRef: null, isFetching: false };
var NO_FAILURE = { lastFailure: null, recoveredAt: null };
var NO_CALL_FAILURES = { ledger: NO_FAILURE, status: NO_FAILURE };
var NO_ANSWERS = { ledger: null, status: null };
var NO_TURN = { person: null, trigger: null, activity: [], press: null };
function emptySession() {
  return {
    ledger: EMPTY,
    turn: NO_TURN,
    told: TOLD_NOTHING,
    presence: {
      turnsStarted: 0,
      turnsApplied: 0,
      ledgerState: "current",
      hasDroppedReply: false,
      failedAttempts: 0,
      isConversationUnreadable: false,
      isUpdating: false,
      isTurnRunning: false,
      turnStartedAt: null,
      lastReplyAt: null,
      lastTypedMessageAt: null
    },
    place: null,
    pending: [],
    sent: [],
    lastActions: {},
    remoteCommandFloor: 0,
    commandWrite: null,
    heldRows: [],
    collapsed: {},
    shownSince: null,
    prViews: NO_PRS,
    stop: null,
    overviewFailure: null,
    callFailures: NO_CALL_FAILURES,
    lastAnswers: NO_ANSWERS,
    lastOverviewCallAt: null,
    overviewTurn: 0,
    hostTasks: [],
    dialogQuestions: [],
    toolFields: null
  };
}
var SESSION_ID = /^[\w-]{1,100}$/;
function sessionFile(sessionId) {
  if (!SESSION_ID.test(sessionId)) throw new Error(`Not a session id: ${sessionId}`);
  return `${sessionId}.json`;
}
function missingAsNull(err) {
  if (err.code === "ENOENT") return null;
  throw err;
}
function savedToolFields(saved) {
  const isNames = (v) => Array.isArray(v) && v.every((f) => typeof f === "string");
  const fields = saved;
  return fields && isNames(fields.record) && isNames(fields.close) && isNames(fields.order_prs) ? fields : null;
}
function withoutStatedStep(presence) {
  const { statedStep: _statedStep, ...rest } = presence ?? {};
  return rest;
}
function upgradeSession(saved) {
  const views = saved.prViews?.views ?? {};
  return withCheckKeys(sessionFields(saved, views), views);
}
function sessionFields(saved, views) {
  const base = emptySession();
  return {
    ledger: saved.ledger ? { ...base.ledger, ...upgradeLedger({ ...saved.ledger, items: saved.ledger.items ?? [] }) } : base.ledger,
    turn: { ...base.turn, ...saved.turn },
    told: { ...base.told, ...saved.told },
    presence: { ...base.presence, ...withoutStatedStep(saved.presence) },
    place: saved.place ?? null,
    pending: (saved.pending ?? []).map((p) => ({ ...p, ex: { ...p.ex, tasks: p.ex.tasks ?? [] } })),
    sent: (saved.sent ?? []).map((x) => ({
      ...x,
      row: x.row ?? null,
      queuedId: x.queuedId ?? null,
      pressedAt: x.pressedAt ?? null,
      deliveryId: x.deliveryId ?? null,
      phase: x.phase ?? "accepted"
    })),
    lastActions: upgradeLastActions(saved.lastActions ?? {}),
    ...saved.remoteCommands && { remoteCommands: saved.remoteCommands },
    remoteCommandFloor: saved.remoteCommandFloor ?? 0,
    commandWrite: saved.commandWrite ?? null,
    ...saved.lastHerdrPress && { lastHerdrPress: saved.lastHerdrPress },
    heldRows: saved.heldRows ?? [],
    collapsed: saved.collapsed ?? {},
    shownSince: saved.shownSince ?? null,
    prViews: {
      ...NO_PRS,
      ...saved.prViews,
      // Views saved before `isYours` and `wasSeenOpen`, and threads saved before their times and `isLinesChanged` existed.
      views: Object.fromEntries(
        Object.entries(views).map(([ref, pr]) => [
          ref,
          {
            ...pr,
            isYours: pr.isYours ?? null,
            wasSeenOpen: pr.wasSeenOpen ?? pr.state === "OPEN",
            threads: pr.threads.map((t) => ({
              ...t,
              isLinesChanged: t.isLinesChanged ?? false,
              at: t.at ?? null,
              reply: t.reply && { ...t.reply, at: t.reply.at ?? null }
            }))
          }
        ])
      ),
      isFetching: false
    },
    stop: saved.stop ? withApiError(saved.stop) : null,
    overviewFailure: saved.overviewFailure ?? null,
    callFailures: { ...NO_CALL_FAILURES, ...saved.callFailures },
    lastAnswers: {
      ledger: savedAnswer(saved.lastAnswers?.ledger),
      status: savedAnswer(saved.lastAnswers?.status)
    },
    lastOverviewCallAt: saved.lastOverviewCallAt ?? null,
    overviewTurn: saved.overviewTurn ?? 0,
    hostTasks: upgradeHostTasks(saved.hostTasks),
    dialogQuestions: (saved.dialogQuestions ?? []).map((q) => ({ ...q, descriptions: q.descriptions ?? {} })),
    toolFields: savedToolFields(saved.toolFields)
  };
}
function savedAnswer(saved) {
  return saved ? { ...saved, startedAt: saved.startedAt ?? null } : null;
}

// ../core/remote/herdr-labels.ts
var SESSION_LABEL = "inbox.session";
var HOME_LABEL = "inbox.home";

// ../core/view/dialog-row.ts
function dialogTitle(dialog) {
  return drawableText(dialog.kind === "permission" ? `Allow ${dialog.text}?` : dialog.text);
}

// ../core/remote/herdr.ts
var STATUS_TOKEN = "inbox";
var STOP_TOKEN = "inbox-stop";
var FOCUS_TOKEN = "inbox-focus";
var HERDR_VALUE_CHARS = 80;
var COUNT_TOKENS = {
  needsYou: "inbox-needs-you",
  findings: "inbox-findings",
  prs: "inbox-prs"
};
var CLEARED_TOKENS = Object.fromEntries(
  [STATUS_TOKEN, STOP_TOKEN, FOCUS_TOKEN, ...Object.values(COUNT_TOKENS)].map((name) => [name, null])
);
function stopLine(stop) {
  switch (stop.kind) {
    case "sign-in":
      return "! Not signed in";
    case "billing":
      return "! Billing problem";
    case "usage-limit":
      return stop.resets ? `! Limit: resets ${stop.resets}` : "! Usage limit reached";
    default:
      return "! API error: resume";
  }
}
function statusLine(stop, dialogs, input) {
  if (stop) return stopLine(stop);
  const dialog = dialogs[0];
  if (dialog) return dialogTitle(dialog);
  const { firstAsk, asks, findings, focus, stale } = input;
  if (firstAsk !== null) return asks > 1 ? `${asks} \xB7 ${firstAsk}` : firstAsk;
  const findingsText = findings === 0 ? null : `${findings} finding${findings === 1 ? "" : "s"}`;
  return [stale, focus, findingsText].filter(Boolean).join(" \xB7 ");
}
function focusOf(head) {
  return head ? drawableText(head.description || head.title) : null;
}
function herdrTokens(ledger, stop, view, dialogs) {
  const input = {
    firstAsk: [...view.needsYou.questions, ...view.needsYou.tasks].find(isWaitingRow)?.title ?? null,
    asks: view.needsYou.count,
    findings: view.findings.count,
    focus: focusOf(ledger.overview?.head ?? null),
    stale: bandCounts(view).length === 0 && isMaybeStale(view.sync.ledger) ? MAYBE_STALE_TEXT : null
  };
  const focus = input.focus ? clipLabel(input.focus, HERDR_VALUE_CHARS) : null;
  const counts = ROW_TABS.map((t) => {
    const count = view[t.id].count;
    return [COUNT_TOKENS[t.id], stop || count === 0 ? null : String(count)];
  });
  return {
    [STATUS_TOKEN]: statusLine(stop, dialogs, input) || null,
    [STOP_TOKEN]: stop ? stopLine(stop) : null,
    [FOCUS_TOKEN]: focus,
    ...Object.fromEntries(counts)
  };
}
function paneReport(pane, tokens, seq) {
  return [
    "herdr",
    "pane",
    "report-metadata",
    pane,
    "--source",
    "inbox",
    ...Object.entries(tokens).flatMap(
      ([name, value]) => value === null ? ["--clear-token", name] : ["--token", `${name}=${value}`]
    ),
    ...seq === void 0 ? [] : ["--seq", String(seq)]
  ];
}
function reportCommand(r, hc = "hc") {
  if (r.target.kind === "pane") return paneReport(r.target.pane, r.tokens, r.seq);
  const home2 = r.session === null ? "" : r.target.appHome ?? "";
  const labels = { [SESSION_LABEL]: r.session ?? "", [HOME_LABEL]: home2, ...herdrLabels(r.tokens) };
  return [
    hc,
    "label",
    r.target.terminal,
    ...Object.entries(labels).map(([name, value]) => `${name}=${value.replace(new RegExp("\\p{Cc}", "gu"), " ")}`)
  ];
}
function herdrReportKey(r) {
  return reportCommand({ ...r, seq: void 0 }).join("\n");
}
function herdrAppHome(env) {
  const home2 = env.HOME?.startsWith("/") ? env.HOME : null;
  const named = env.HERDR_APP_HOME;
  return named ? named.startsWith("/") ? named : null : home2 && `${home2}/.config/herdr-app`;
}
function herdrTarget(env) {
  const pane = env.HERDR_PANE_ID;
  if (pane) return { kind: "pane", pane };
  const terminal = env.HC_TERMINAL_ID;
  if (!terminal) return null;
  const home2 = env.HOME?.startsWith("/") ? env.HOME : null;
  const appHome = herdrAppHome(env);
  const installed = (name) => home2 ? [name, `${home2}/.local/bin/${name}`] : [name];
  return { kind: "terminal", terminal, appHome, hc: installed("hc"), herdrApp: installed("herdr-app") };
}
function herdrLabels(tokens) {
  return Object.fromEntries(
    Object.entries(tokens).map(([name, value]) => [
      name === STATUS_TOKEN ? "inbox.status" : name.replace(/^inbox-/, "inbox."),
      value ?? ""
    ])
  );
}
var HERDR_FORMAT = 1;
function publishedSessionsFolder(appHome) {
  return `${appHome}/inbox/sessions`;
}
function publishedSessionPath(appHome, sessionId) {
  return `${publishedSessionsFolder(appHome)}/${sessionFile(sessionId)}`;
}
function pressFolder(appHome, sessionId) {
  sessionFile(sessionId);
  return `${appHome}/inbox/presses/${sessionId}`;
}

// ../core/domain/model-text.ts
function guidanceText(host) {
  return `# Inbox
${host.intro}

When a choice can be inferred from the work or is easy to undo, make it and say what you chose. When you ask the user to decide something, say which option you recommend and why, in one clause ("I'd go with B: it keeps the old API"). If you cannot recommend one, say what would decide it.

Before you hand the user a step, take it yourself when your tools reach it, such as running a command, reloading or checking a page, or reading a log. When the step changes something other people see, such as merging, releasing or messaging someone, ask for their OK as a question and take the step when they say yes. Record a task only for a step your tools cannot reach, and say in your reply why you cannot take it.

When you ask the user to do something, such as review a page, sign in or run a command, give them what they need in the same reply: the link, file path or command, what to do there, and how the result gets back to you. If the result would stay where you cannot read it, such as in their browser, give them a way to send it to you.

Ask in your reply as a direct question, and record the same ask in that turn with ${host.recordTool}, so it stays in the inbox after the conversation moves on. Record a decision, an approval or information you need as a question, with its options and the one you recommend. Record an act you hold until the user says so the same way.${host.heldActRule === null ? "" : ` ${host.heldActRule}`} Record a step only the user can take as a task, with steps and result options. Do not record rhetorical questions, offers to continue when continuing is the default, FYIs, or invitations to look at finished work.

A finding is something you noticed that deserves the user's attention but is outside the current task: a bug, a risk, missing tests, tech debt, or a chance to improve something. Record it with ${host.recordTool} as a finding, then go on with the task; fixing it waits until the user asks. Record one too when you work around a problem instead of fixing it, such as copying files by hand because a tool does not reach them, and when part of your change cannot be checked from where you are. State those in your reply as well. Mention any other finding only when it bears on what the user asked.

These are not findings. Handle them in the task and your reply instead:
- A problem in your own change or inside the task: fix it.
- A check you could run yourself: run it, or say in your reply that you have not.
- Progress, status, or an approach you tried and dropped: say it.
- Something only the user can do or decide, such as an approval, a sign-in or a choice: ask it, and record it as a question or task.

The latest "inbox:" text beside the user's prompt is the current state. It lists every open item and finding with its id, such as (close id: i35), and anything it does not list is closed. Check it before telling the user that something is open or waits on them. The user never sees the ids, so never write one to the user, not even in parentheses: name an item or finding by what it says, as "the deploy task" or "the migration finding".

Close with ${host.closeTool}:
- When the user's message answers an open item, close it first, before other work, with their answer, and say in your reply what you took their answer to be.
- When an item is done or no longer applies, close it with a short reason, without waiting to be asked. Close a finding only when a change fixed it, not when the user puts it off.
The answer to a question is the user's to give. Close a question with their answer, or once it no longer applies, and never with an answer of your own.`;
}
var CLAUDE_CODE2 = {
  agent: "Claude",
  surface: "the /inbox pane",
  band: "a band above their prompt",
  findingsIn: "the Finds tab of the /inbox pane",
  prsIn: "the PRs tab of the /inbox pane",
  recordTool: "mcp__inbox__record",
  closeTool: "mcp__inbox__close",
  splitsPlanIntoSubjects: false,
  keepsFollowUpsOutsideDoneMilestones: false,
  heldActRule: null,
  intro: "The inbox plugin shows the user what waits on them: your open questions and the tasks only they can do, in the /inbox pane, and your findings, in the pane's Finds tab. A band above their prompt shows only counts: one for your questions and their tasks together, one for your findings, and one for their PRs that wait on them."
};

// ../core/view/pr-views.ts
var PR_DISMISSED_LABEL = "Dismissed";
var PR_MERGED_LABEL = "Merged";
var PR_CLOSED_LABEL = "Closed";
function isTracked(prState, links, ref) {
  return splitLinked(prState, links).tracked.includes(ref) || prState.branchRef === ref;
}
function keepsView(prState, links, ref) {
  return isTracked(prState, links, ref) || tabPrs(links).includes(ref) && isLeftOut(prState, ref);
}
function dismissal(lastActions, ref) {
  const mark = lastActions[prMarkId(ref)];
  return mark?.action === "pr-dismiss" ? mark : null;
}
function dismissedAt(lastActions, ref) {
  return dismissal(lastActions, ref)?.at ?? null;
}
var DISMISSED_VIEW_KEPT_MS = 6e4;
function isViewKept(prState, links, lastActions, ref, shownSince, now) {
  const at = dismissedAt(lastActions, ref);
  const isDismissedLately = at !== null && (now - at < DISMISSED_VIEW_KEPT_MS || isShownSince(at, shownSince));
  return keepsView(prState, links, ref) || isDismissedLately;
}
function openPrViews(drawn) {
  return drawn.filter((d) => d.state.is === "open").map((d) => d.pr);
}
function prCloseOf(mark) {
  if (mark.text === PR_MERGED_LABEL) return { how: "update", outcome: PR_MERGED_LABEL };
  if (mark.text === PR_CLOSED_LABEL) return { how: "expired", outcome: PR_CLOSED_LABEL };
  return { how: "dismissed", outcome: PR_DISMISSED_LABEL };
}
function settledPrState(mark, now, settleWindowMs, isUndoOut) {
  const state = closedRowState(prCloseOf(mark), mark.at, now, settleWindowMs, null);
  return { ...state, canUndo: isUndoOut || isUndoLeft(mark.at, now, settleWindowMs), offersUndo: true };
}
function drawnPrs(prState, links, lastActions, placing) {
  const { now, settleWindowMs } = placing;
  const ranked = links.prOrder?.refs ?? [];
  const drawn = inPrOrder(Object.values(prState.views), ranked).flatMap((pr) => {
    if (isTracked(prState, links, pr.ref)) return [{ pr, state: { is: "open" } }];
    const mark = dismissal(lastActions, pr.ref);
    if (mark === null) return [];
    const state = settledPrState(mark, now, settleWindowMs, (placing.undoOut ?? []).includes(prMarkId(pr.ref)));
    return isSettledInPlace(state, placing, prMarkId(pr.ref)) ? [{ pr, state }] : [];
  });
  return drawn.map((d) => ({ ...d, isRanked: rankOf(d.pr, ranked) !== null }));
}

// ../core/view/press-reducer.ts
function isDoneNoticeDue(c, turn) {
  return c.how === "done" && c.outcome === "done" && !c.isSentToAgent && !c.doneNotification && c.item?.turn === turn;
}
function withArrival(lastActions, message, pressedAt, deliveryId) {
  const isWaiting = (a) => (a.delivery?.state === "queued" || a.delivery?.state === "unconfirmed") && a.delivery.message === message;
  const waiting = Object.values(lastActions).filter(
    (a) => isWaiting(a) && (deliveryId ? a.delivery?.id === deliveryId : a.delivery?.id === void 0)
  );
  if (waiting.length === 0) return lastActions;
  const at = pressedAt ?? Math.min(...waiting.map((a) => a.at));
  return Object.fromEntries(
    Object.entries(lastActions).map(([id, a]) => [
      id,
      isWaiting(a) && (deliveryId ? a.delivery?.id === deliveryId : a.delivery?.id === void 0 && a.at === at) ? { ...a, delivery: { state: "arrived" } } : a
    ])
  );
}
function withUnconfirmed(lastActions, message, pressedAt, deliveryId) {
  return Object.fromEntries(
    Object.entries(lastActions).map(([id, action]) => [
      id,
      action.delivery?.state === "queued" && action.delivery.message === message && (deliveryId ? action.delivery.id === deliveryId : pressedAt === void 0 || action.delivery.id === void 0 && action.at === pressedAt) ? { ...action, delivery: { ...action.delivery, state: "unconfirmed" } } : action
    ])
  );
}

// ../core/runtime/session-turns.ts
function startContext(host, s, source) {
  const carried = carryText(s.ledger, START_TITLE);
  const parts = [source === "resume" ? null : guidanceText(host), carried].filter((x) => x !== null);
  return parts.length > 0 ? parts.join("\n\n") : null;
}
function cleared(s) {
  const nextTurn = s.presence.turnsStarted + 1;
  return {
    ...s,
    hostTasks: [],
    ledger: EMPTY,
    turn: NO_TURN,
    told: { inbox: null, closed: [] },
    pending: [],
    presence: {
      ...s.presence,
      ledgerState: "current",
      hasDroppedReply: false,
      failedAttempts: 0,
      isConversationUnreadable: false,
      turnsStarted: nextTurn,
      turnsApplied: nextTurn,
      isTurnRunning: false,
      isUpdating: false
    },
    lastActions: {},
    stop: null,
    overviewFailure: null,
    overviewTurn: nextTurn,
    lastOverviewCallAt: null
  };
}
function notePrompt(host, s, text2, isOpen2) {
  const matched = matchSent(s, text2);
  return { ...recordPrompt(host, startTurn(matched.state), text2, isOpen2, matched.sentBy), sentBy: matched.sentBy };
}
function matchSent(s, text2) {
  const sameText = (a) => a.trim() === text2.trim();
  const matchingAt = s.sent.findIndex((x) => sameText(x.text));
  const matching = matchingAt >= 0 ? s.sent[matchingAt] : void 0;
  const isMatchable = matching !== void 0 && (matching.phase === void 0 || matching.phase === "accepted" || matching.phase === "attempting" && matching.deliveryId !== null);
  const sentAt = isMatchable ? matchingAt : -1;
  const sent = sentAt >= 0 ? s.sent[sentAt] : void 0;
  const eligible = sent?.deliveryId === null ? Object.fromEntries(
    Object.entries(s.lastActions).filter(
      ([_id, last]) => (last.delivery?.state === "queued" || last.delivery?.state === "unconfirmed") && last.delivery.id === void 0
    )
  ) : s.lastActions;
  const arrived = sent && sent.row !== null ? {
    ...s.lastActions,
    ...sent.deliveryId === null ? withUnconfirmed(eligible, sent.text) : withArrival(eligible, sent.text, sent.pressedAt ?? void 0, sent.deliveryId)
  } : s.lastActions;
  const lastActions = s.sent.slice(matchingAt + 1).reduce(
    (actions, later) => sameText(later.text) && later.row !== null ? withUnconfirmed(actions, later.text, later.pressedAt ?? void 0, later.deliveryId) : actions,
    arrived
  );
  return {
    state: {
      ...s,
      lastActions,
      sent: sent ? s.sent.filter((_x, i) => i !== sentAt) : s.sent
    },
    sentBy: sent ? { press: sent.press, deliveryId: sent.deliveryId } : null
  };
}
function turnStarted(s, at) {
  const startedAt = s.presence.isTurnRunning ? s.presence.turnStartedAt ?? at : at;
  const turn = s.turn.cutOff ? (({ cutOff: _cutOff, ...kept }) => kept)(s.turn) : s.turn;
  return { ...s, turn, presence: { ...s.presence, isTurnRunning: true, turnStartedAt: startedAt } };
}
function turnEnded(s, at, clock) {
  const lastReplyAt = at ?? s.presence.lastReplyAt;
  const endedAt = at ?? clock;
  return {
    ...s,
    lastActions: endedAt === void 0 ? s.lastActions : repliedAtTurnEnd(s.lastActions, s.presence, endedAt),
    presence: { ...s.presence, isTurnRunning: false, turnStartedAt: null, lastReplyAt }
  };
}
function messageTyped(s, at) {
  return { ...s, presence: { ...s.presence, lastTypedMessageAt: at } };
}
function withoutCutOffTurn(s) {
  const { cutOff } = s.turn;
  if (!cutOff) return s;
  const { ledgerState } = s.presence;
  const isBehind = ledgerState === "current" && !cutOff.isRead;
  return { ...s, turn: NO_TURN, presence: { ...s.presence, ledgerState: isBehind ? "behind" : ledgerState } };
}
function startTurn(s) {
  const turn = s.turn.cutOff?.isRead ? { ...NO_TURN, trigger: s.turn.trigger } : s.turn;
  return { ...s, turn, presence: { ...s.presence, turnsStarted: s.presence.turnsStarted + 1 }, stop: null };
}
function recordPrompt(host, current, text2, isOpen2, sentBy, personSource = "prompt") {
  const s = withoutCutOffTurn(current);
  const ledger = { ...s.ledger, turn: s.ledger.turn + 1 };
  const r = promptNotes(host, ledger, { text: text2, isPress: sentBy !== null, isOpen: isOpen2 }, s.told);
  const promptPerson = s.turn.person === null ? text2 : `${s.turn.person}

${text2}`;
  const person = personSource === "command" ? s.turn.person : promptPerson;
  return {
    state: {
      ...s,
      ledger,
      told: r.told,
      turn: { ...s.turn, person, trigger: null, press: sentBy?.press ?? s.turn.press }
    },
    notes: r.notes
  };
}

// ../.claude-plugin/plugin.json
var plugin_default = {
  name: "inbox",
  version: "0.9.3-fiddich.2",
  description: "Gathers the questions, tasks, findings and PRs waiting on you in a session",
  author: { name: "Pete Petrash" },
  repository: "https://github.com/petekp/inbox",
  homepage: "https://github.com/petekp/inbox",
  documentationUrl: "https://github.com/petekp/inbox#readme",
  supportUrl: "https://github.com/petekp/inbox/issues",
  privacyPolicyUrl: "https://github.com/petekp/inbox#what-it-runs-sends-and-changes",
  license: "MIT",
  engines: { "claude-code": ">=2.1.333" },
  types: "./types/index.d.ts"
};

// ../core/view/session-presentation.ts
var SESSION_FIELDS = Object.keys(emptySession()).filter(
  (field) => field !== "remoteCommandFloor" && field !== "commandWrite" && field !== "lastAnswers"
);
function presentedSession(session) {
  return Object.fromEntries(SESSION_FIELDS.map((field) => [field, session[field]]));
}

// ../core/remote/herdr-envelope.ts
function herdrEnvelope(source, session, isTrimmed = false) {
  const shared = presentedSession(session);
  const { lastHerdrPress } = session;
  const { projectFolder, isFetchingPrs, isReadFailed, isSendHeld, isNextBuild, ...rest } = source;
  return {
    format: HERDR_FORMAT,
    ...rest,
    ...projectFolder?.startsWith("/") && { projectFolder },
    ...isTrimmed && { trimmed: true },
    ...isFetchingPrs && { isFetchingPrs: true },
    ...isReadFailed && { isReadFailed: true },
    ...isSendHeld && { isSendHeld: true },
    ...isNextBuild && { isNextBuild: true },
    recordsLookCopies: true,
    ...lastHerdrPress && { lastPress: lastHerdrPress },
    session: shared
  };
}

// ../core/remote/remote-press.ts
var REMOTE_PR_ACTIONS = [
  "thread-address",
  "thread-draft",
  "thread-discuss",
  "pr-conflicts",
  "pr-address-all",
  "pr-merge",
  "pr-dismiss",
  "pr-undo",
  "check-fix",
  "check-rerun",
  "pr-rank-again",
  "pr-refresh",
  "pr-clear-finished"
];
var GITLAB_PART = String.raw`(?!-)(?!\.\.?(?:[/:!]|$))[A-Za-z0-9_.-]+`;
var GITLAB_REF = new RegExp(`^${GITLAB_PART}(?::[0-9]{1,5})?(?:/${GITLAB_PART}){2,}![1-9][0-9]{0,15}$`);

// ../core/domain/preconditions.ts
var PRESS_LIFETIME_MS = 24 * 60 * 6e4;
var REMOTE_PRESS_EXPIRY_MS = 2 * 6e4;
var isRecord = (x) => typeof x === "object" && x !== null && !Array.isArray(x);
function canonical(value) {
  if (Array.isArray(value)) return `[${value.map((v) => v === void 0 ? "null" : canonical(v)).join(",")}]`;
  if (!isRecord(value)) return JSON.stringify(value) ?? "null";
  const fields = Object.keys(value).filter((key) => value[key] !== void 0).sort().map((key) => `${JSON.stringify(key)}:${canonical(value[key])}`);
  return `{${fields.join(",")}}`;
}
function hash(text2) {
  let h1 = 3735928559;
  let h2 = 1103547991;
  for (let i = 0; i < text2.length; i++) {
    const c = text2.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 2654435761);
    h2 = Math.imul(h2 ^ c, 1597334677);
  }
  h1 = Math.imul(h1 ^ h1 >>> 16, 2246822507) ^ Math.imul(h2 ^ h2 >>> 13, 3266489909);
  h2 = Math.imul(h2 ^ h2 >>> 16, 2246822507) ^ Math.imul(h1 ^ h1 >>> 13, 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(16);
}
function rowFields(s, id) {
  const l = s.ledger;
  if (id === "goal") {
    const o = l.overview;
    return [o?.goal?.text ?? null, o?.goalRemoved?.goal.text ?? null, o?.suggestedGoal ?? null];
  }
  const item = l.items.find((row) => row.id === id);
  return [
    item ? { ...item, dialog: void 0 } : null,
    l.findings.find((row) => row.id === id) ?? null,
    l.closed.findLast((row) => row.id === id) ?? null,
    l.closedFindings.findLast((row) => row.id === id) ?? null
  ];
}
function rowVersion(s, id) {
  return hash(canonical(rowFields(s, id)));
}

// ../core/view/collapse.ts
var latest = (...times) => Math.max(-Infinity, ...times.filter((t) => typeof t === "number"));
function newsByRow({ ledger, prViews, lastActions }) {
  const pressed2 = (id) => lastActions[id]?.at;
  const prs = Object.values(prViews.views);
  const timed = (at, untimedUrl = null) => ({ at, untimedUrl, waiting: [] });
  return new Map([
    ...ledger.items.map((i) => [i.id, timed(latest(i.reportedAt, pressed2(i.id)))]),
    ...ledger.findings.map((f) => [f.id, timed(latest(f.reopenedAt, pressed2(f.id)))]),
    ...prs.flatMap(
      (pr) => waitingThreads(pr).map((t) => {
        const id = prThreadId(pr, t);
        const untimedUrl = t.reply && t.reply.at === null ? t.reply.url : null;
        return [id, timed(latest(t.reply?.at, pressed2(id)), untimedUrl)];
      })
    ),
    ...prs.flatMap(
      (pr) => listedChecks(pr).map((c) => {
        const id = prCheckId(pr, c);
        const untimedUrl = c.finishedAt === void 0 ? c.url ?? "" : null;
        return [id, timed(latest(c.finishedAt, pressed2(id)), untimedUrl)];
      })
    ),
    ...[...waitingUnderParents(ledger)].map(
      ([id, waiting]) => [id, { at: -Infinity, untimedUrl: null, waiting }]
    )
  ]);
}
var isUnchanged = (news, c) => news !== void 0 && news.at <= c.at && news.untimedUrl === (c.untimedUrl ?? null) && news.waiting.every((id) => c.waiting?.includes(id));
function collapsedRows(s) {
  const news = newsByRow(s);
  return Object.entries(s.collapsed ?? {}).flatMap(([id, c]) => isUnchanged(news.get(id), c) ? [id] : []);
}
function settledCollapses(s) {
  if (s.collapsed === void 0) return s;
  const news = newsByRow(s);
  let isChanged = false;
  const kept = Object.entries(s.collapsed).flatMap(([id, c]) => {
    const n = news.get(id);
    if (!isUnchanged(n, c)) {
      isChanged = true;
      return [];
    }
    const waiting = c.waiting?.filter((w) => n?.waiting.includes(w)) ?? [];
    if (waiting.length === (c.waiting?.length ?? 0)) return [[id, c]];
    isChanged = true;
    const settled = { at: c.at, ...c.untimedUrl !== void 0 && { untimedUrl: c.untimedUrl } };
    return [[id, waiting.length > 0 ? { ...settled, waiting } : settled]];
  });
  return isChanged ? { ...s, collapsed: Object.fromEntries(kept) } : s;
}

// ../core/runtime/remote-command-state.ts
function awaitsDoneNotice(c, s) {
  return c.doneNotification ? !c.doneNotification.error : isDoneNoticeDue(c, s.ledger.turn);
}
var isDoneAwaited = (s, row) => s.ledger.closed.some((c) => c.id === row && awaitsDoneNotice(c, s));
function pendingCommandRows(s) {
  const rows = Object.entries(s.lastActions).flatMap(([row, last]) => {
    const delivery = last.delivery;
    const isWaiting = delivery?.state === "held" || (delivery?.state === "queued" || delivery?.state === "unconfirmed") && delivery.id === void 0 || last.action === "done" && !delivery && isDoneAwaited(s, row);
    return last.commandId && isWaiting ? [row] : [];
  });
  const closed = s.ledger.closed.flatMap((c) => c.commandId && isDoneNoticeDue(c, s.ledger.turn) ? [c.id] : []);
  return [...rows, ...closed];
}

// ../core/view/feedback.ts
function pressUnderWaySince(f) {
  if (f?.is === "sending") return f.sentAt;
  if (f?.is === "working") return f.at;
  if (f?.is !== "local") return null;
  return f.talkOutSince ?? (f.result.state === "pending" ? f.result.at : null);
}
function prTabHoldSince(f) {
  return f?.is === "working" && f.isHandoff === true ? null : pressUnderWaySince(f);
}
function feedbackOf(id, last, note, turns, now, reportedAt) {
  const result = last?.result;
  if (note && now - note.at < SETTLED_MS && note.at >= Math.max(last?.at ?? 0, result?.at ?? 0))
    return { is: "note", note: note.note, at: note.at };
  if (result && (result.state !== "done" || now - result.at < SETTLED_MS)) {
    const under = last.kind === "talk" ? feedbackOf(id, { ...last, result: void 0 }, void 0, turns, now, reportedAt) : null;
    const isTalkOut = under?.is === "working" || under?.is === "sending" || under?.is === "queued";
    const talkOutSince = isTalkOut ? under.is === "sending" ? under.sentAt : under.at : void 0;
    return { is: "local", result, ...talkOutSince === void 0 ? {} : { talkOutSince } };
  }
  if (!last || last.kind === "local") return null;
  const delivery = last.delivery;
  const pending = pendingDeliveryAt(last, now);
  if (pending === "queued" || pending === "unconfirmed")
    return { is: pending, label: deliveryLabel(pending, last.text, last.reply), at: last.at };
  if (delivery?.state === "failed") return { is: "notSent", reason: delivery.reason, retry: retryOf(id, last) };
  const isAwaiting = isAwaitingReply(last, turns);
  const isUnreported = last.action === "compare" && !(reportedAt !== void 0 && reportedAt >= last.at);
  const isPastLimit = now - last.at >= COMPARE_LIMIT_MS;
  const working = WORKING_LABELS[last.action];
  const isHandoffWorking = last.kind === "handoff" && isPrRowId(id) && last.repliedAt === void 0;
  const isWorking = last.kind === "talk" || isHandoffWorking;
  if (isWorking && working && (isAwaiting || isUnreported && !isPastLimit))
    return {
      is: "working",
      label: working,
      at: last.at,
      ...last.kind === "handoff" ? { isHandoff: true } : {}
    };
  if (pending === "sending")
    return {
      is: "sending",
      label: deliveryLabel("sending", last.text, last.reply),
      at: last.at,
      sentAt: queuedSentAt(last)
    };
  if (isUnreported) return { is: "noComparison", at: last.at };
  if (!isAwaiting && !isPrRowId(id) && isFoldingPress(id, last)) return { is: "stillOpen", at: last.at };
  const isHandedStep = last.kind === "handoff" && last.action.startsWith("step-");
  return {
    is: "done",
    label: deliveryLabel("arrived", doneLabel(last), last.reply),
    at: last.at,
    ...isHandedStep ? { isHandedStep: true } : {},
    ...STILL_WAITING_AFTER.has(last.action) ? { isStillWaiting: true } : {}
  };
}
function feedbackIn(id, state, last, note, turns, now, reportedAt) {
  if (state.is === "settled") return null;
  const f = feedbackOf(id, last, note, turns, now, reportedAt);
  if (state.is !== "held") return f;
  const isFailedReply = f?.is === "notSent" && last?.action === "type" && last.at >= state.at;
  return f?.is === "note" || isFailedReply ? f : { is: "closed", label: state.label, at: state.at };
}
function pressFeedbackIn(id, state, last, turns, now, reportedAt) {
  return feedbackIn(id, state, last, void 0, turns, now, reportedAt);
}
var fixLabel = (f) => f.kind === "opportunity" ? "Do it" : "Fix";
var WORKING_LABELS = {
  explain: "Explaining\u2026",
  compare: "Comparing\u2026",
  discuss: "Discussing\u2026",
  "thread-discuss": "Discussing\u2026",
  "thread-draft": "Drafting a reply\u2026",
  "pr-rank-again": "Ranking\u2026",
  "pr-conflicts": "Resolving conflicts\u2026",
  "pr-address-all": "Addressing\u2026",
  "pr-merge": "Merging\u2026",
  "thread-address": "Addressing\u2026",
  "check-fix": "Fixing\u2026"
};
var DONE_LABELS = {
  address: () => "Handed off",
  issue: () => "Asked to file",
  discuss: () => "Discussed",
  explain: () => "Explained",
  compare: () => "Compared",
  dismiss: () => "Dismissed",
  type: () => "Replied",
  "thread-address": () => "Addressed",
  "thread-discuss": () => "Discussed",
  "thread-draft": () => "Drafted a reply",
  "pr-conflicts": () => "Asked to resolve conflicts",
  "pr-merge": () => "Asked to merge",
  "pr-address-all": (text2) => text2.replace(/^Address\b/, "Addressed"),
  "check-fix": () => "Asked to fix",
  "pr-rank-again": () => "Ranked"
};
function doneLabel(last) {
  return DONE_LABELS[last.action]?.(last.text) ?? last.text;
}
var STILL_WAITING_AFTER = /* @__PURE__ */ new Set(["check-fix"]);
function isPressOut(f) {
  return f?.is === "working" || f?.is === "sending" || f?.is === "queued" || f?.is === "unconfirmed" || f?.is === "local" && f.result.state === "pending";
}
function pressOutAction(last, f) {
  if (f?.is === "local" && f.result.state !== "pending" && f.talkOutSince !== void 0) return last?.action ?? null;
  if (!isPressOut(f)) return null;
  return (f?.is === "local" ? f.result.action : last?.action) ?? null;
}
function outAction(last, f) {
  const action = f?.is === "unconfirmed" ? null : pressOutAction(last, f);
  return action === "type" ? null : action;
}
function isAgain(last, action, isOut) {
  return isRepeatOf(last, action) && (!isOut || last?.isRepeat === true);
}

// ../core/view/pr-press.ts
var RERUN_LABEL = "Re-run";
var PR_FIX_LABELS = {
  "pr-conflicts": "Resolve conflicts",
  "check-fix": "Fix"
};
var PR_READ_FIRST_LABELS = {
  ...PR_FIX_LABELS,
  "check-rerun": RERUN_LABEL,
  "pr-address-all": "Address all",
  "pr-merge": "Merge",
  "thread-address": "Address"
};
function isViewBeforeReply(last, fetchedAt) {
  return last?.repliedAt !== void 0 && fetchedAt !== void 0 && fetchedAt <= last.repliedAt;
}
function isAwaitingFreshRead(last, fetchedAt, now) {
  return isViewBeforeReply(last, fetchedAt) && now - last.repliedAt < PR_READ_WAIT_MS;
}
function lastPressOf(presses, rowId, fetchedAt) {
  const last = presses.lastActions[rowId];
  const feedback = pressFeedbackIn(rowId, { is: "open" }, last, presses.turns, presses.now);
  const pressing = pressOutAction(last, feedback);
  const out = outAction(last, feedback);
  const isChecking = last?.kind === "handoff" && pressing === null && isAwaitingFreshRead(last, fetchedAt, presses.now);
  return isChecking ? { last, pressing: last.action, out: last.action } : { last, pressing, out };
}
function withOut(row, actions) {
  return actions.map((a) => ({ ...a, isOut: a.press.action === row.out }));
}

// ../core/runtime/remote-viewers.ts
function remoteHeldRows(leases, s, now) {
  return Object.values(leases).flatMap((viewer) => {
    if (viewer.released || viewer.expiresAt <= now) return [];
    const closed = viewer.tab === "needsYou" ? s.ledger.closed : viewer.tab === "findings" ? s.ledger.closedFindings : [];
    const viewed = closed.filter((row) => isShownSince(closedAt(row), viewer.shownSince)).map((row) => row.id);
    return [...Object.keys(viewer.replies), ...viewed];
  });
}

// ../core/view/pr-refresh.ts
var PR_REFRESH_LABEL = "Refresh PRs";
function tabWideProblem(prs) {
  if (prs.isGhMissing) return "gh was not found";
  if (prs.isGlabMissing) return "glab was not found";
  if (prs.isGhSignedOut) return "gh is not signed in";
  if (prs.isGlabSignedOut) return "glab is not signed in";
  return prs.failure ? fetchFailureWords(prs.failure) : null;
}
function unreadPrs(prs, links) {
  const { tracked } = splitLinked(prs, links);
  const refs = prs.branchRef && !tracked.includes(prs.branchRef) ? [...tracked, prs.branchRef] : tracked;
  return refs.flatMap((ref) => {
    const view = prs.views[ref];
    if (view?.error) return [{ ref, why: view.error, hasBlock: true }];
    const why = view ? null : prs.unread?.[ref];
    return why ? [{ ref, why, hasBlock: false }] : [];
  });
}
function refreshProblem(prs, links) {
  const tabWide = tabWideProblem(prs);
  if (tabWide) return tabWide;
  const unread = unreadPrs(prs, links);
  const [only] = unread;
  if (!only) return null;
  if (unread.length === 1) return `${prNumberText(only.ref)} could not be read${only.hasBlock ? "" : `: ${only.why}`}`;
  const numbers = unread.map((u) => prNumberText(u.ref));
  const last = numbers.pop();
  return `${numbers.join(", ")} and ${last} could not be read`;
}
function prRefreshView(prs, links, presses, shownSince) {
  const problem = refreshProblem(prs, links);
  const row = lastPressOf(presses, PR_REFRESH_ID);
  const feedback = pressFeedbackIn(PR_REFRESH_ID, { is: "open" }, row.last, presses.turns, presses.now);
  const isMadeGood = problem === null && feedback?.is === "local" && feedback.result.state === "failed";
  const isPressShown = feedback !== null && !isMadeGood && row.last !== void 0 && (row.pressing !== null || isShownSince(row.last.at, shownSince));
  if (problem === null && !isPressShown) return null;
  return {
    text: problem !== null && tabWideProblem(prs) === null ? problem : null,
    actions: problem === null && row.pressing === null ? [] : prRefreshActions(row),
    showsPress: isPressShown
  };
}
function prRefreshActions(row) {
  return withOut(row, [
    { press: { action: "pr-refresh" }, label: PR_REFRESH_LABEL, kind: "local", emphasis: "normal", icon: "retry" }
  ]);
}

// ../core/view/pr-closed.ts
var PR_REOPENING_LABEL = "Reopening\u2026";
var PR_REOPEN_FAILED_LABEL = "Could not reopen";
var PR_MARK_PREFIX = prMarkId("");
function lineTitle(ref, title) {
  const number = prNumberText(ref);
  return title ? `${number} ${title}` : number;
}
var prNotReturned = (ref) => `${forgeName(forgeOfRef(ref))} did not return it`;
function reopenFailure(last, prState, links, ref) {
  const isWithoutView = prState.views[ref] === void 0 && isTracked(prState, links, ref);
  if (last?.action !== "pr-undo" || !isWithoutView) return null;
  if (last.result?.state === "failed") return last.result.parts.find((p) => p.error !== null)?.error ?? "the read failed";
  return last.result?.state === "done" ? prNotReturned(ref) : null;
}
function isReopening(last, prState, links, ref) {
  return last.action === "pr-undo" && last.result?.state === "pending" && prState.views[ref] === void 0 && isTracked(prState, links, ref);
}
function closedPrOf(ref, last, prState, links) {
  const line = { id: prMarkId(ref), ref, delivery: null, reopen: { action: "pr-undo", ref }, isFailed: false };
  if (isReopening(last, prState, links, ref))
    return {
      ...line,
      how: "dismissed",
      outcomeLabel: PR_REOPENING_LABEL,
      mark: { text: RUNNING_MARK, isRunning: true },
      title: lineTitle(ref, last.prTitle),
      closedAt: last.dismissedAt ?? last.at,
      canRestore: false
    };
  const failure = reopenFailure(last, prState, links, ref);
  if (failure !== null)
    return {
      ...line,
      how: "dismissed",
      outcomeLabel: `${PR_REOPEN_FAILED_LABEL}: ${failure}`,
      isFailed: true,
      mark: closedMark("dismissed", null),
      title: lineTitle(ref, last.prTitle),
      closedAt: last.dismissedAt ?? last.at,
      canRestore: true
    };
  if (last.action !== "pr-dismiss" || isTracked(prState, links, ref)) return null;
  const close = prCloseOf(last);
  return {
    ...line,
    how: close.how,
    outcomeLabel: close.outcome,
    mark: closedMark(closedState(close), null),
    title: lineTitle(ref, last.prTitle ?? prState.views[ref]?.title),
    closedAt: last.at,
    canRestore: true
  };
}
function closedPrs(prState, links, lastActions) {
  const lines = Object.entries(lastActions).flatMap(([id, last]) => {
    const ref = id.startsWith(PR_MARK_PREFIX) ? id.slice(PR_MARK_PREFIX.length) : null;
    const line = ref === null ? null : closedPrOf(ref, last, prState, links);
    return line ? [line] : [];
  });
  const oldestFirst = lines.sort((a, b) => a.closedAt - b.closedAt);
  return oldestFirst.filter((l, n) => n >= oldestFirst.length - MAX_CLOSED || l.how === "dismissed").reverse();
}

// ../core/view/pr-order.ts
var RANK_AGAIN_LABEL = "Rank again";
function prOrderText(order, drawn, now) {
  const isRanking = drawn.some((d) => d.isRanked);
  if (!order || !isRanking) return null;
  return `${order.label ?? "Order"}${DOT}set by ${order.by} ${ago(now - order.at)}`;
}
function rankedStatusOf(pr) {
  return {
    status: readiness(pr).status,
    threads: waitingThreads(pr).map((t) => t.id),
    failing: blockingChecks(pr).map(checkKey)
  };
}
function hasChanged(was, is) {
  return is.status !== was.status || is.threads.some((id) => !was.threads.includes(id)) || is.failing.some((name) => !was.failing.includes(name));
}
function changedRankedPrs(order, prs) {
  const statuses = order.statuses ?? {};
  return inPrOrder(prs, order.refs).filter((pr) => {
    const was = statuses[pr.ref];
    return rankOf(pr, order.refs) !== null && was !== void 0 && hasChanged(was, rankedStatusOf(pr));
  });
}
function prOrderView(order, drawn, presses, shownSince) {
  const title = prOrderText(order, drawn, presses.now);
  if (!order || title === null) return null;
  const count = changedRankedPrs(order, openPrViews(drawn)).length;
  const row = lastPressOf(presses, RANK_AGAIN_ID);
  const last = row.last;
  const isPressShownHere = last !== void 0 && (row.pressing !== null || isShownSince(last.at, shownSince));
  const isForThisOrder = last !== void 0 && last.at >= order.at;
  const showsPress = row.pressing !== null || isForThisOrder || isPressShownHere && count === 0;
  const isChangedShown = count > 0 || isPressShownHere;
  return {
    title,
    why: order.why,
    changed: isChangedShown ? {
      text: count > 0 ? `${count} ${count === 1 ? "PR" : "PRs"} changed since` : null,
      actions: count > 0 ? prOrderActions(row) : [],
      showsPress
    } : null
  };
}
function prOrderActions(row) {
  return withOut(row, [
    {
      press: { action: "pr-rank-again" },
      label: RANK_AGAIN_LABEL,
      kind: "talk",
      emphasis: "normal",
      hotkey: "g"
    }
  ]);
}

// ../core/view/pr-tab.ts
function finishedTabPrs(prState, links) {
  return splitLinked(prState, links).tracked.filter((ref) => {
    const view = prState.views[ref];
    return view !== void 0 && view.state !== "OPEN" && ref !== prState.branchRef;
  });
}
function prClearActions(prState, links) {
  if (finishedTabPrs(prState, links).length === 0) return [];
  return [
    {
      press: { action: "pr-clear-finished" },
      label: "Clear merged and closed",
      kind: "mark",
      emphasis: "normal",
      hotkey: "m",
      isOut: false
    }
  ];
}

// ../core/domain/question-checks.ts
var REPORT_VERB = String.raw`\b(?:report|tell (?:me|us)|let (?:me|us) know)\b`;
var CONDITIONAL_VERB = String.raw`\b(?:confirm|answer|say|reply|tell \w+)\b`;
var SAME_CLAUSE = String.raw`(?:(?!\b(?:when|once|after)\b)(?:[^.;?!]|\.(?=\S)))*`;
var NAMED_RESULTS_ASK = new RegExp(
  String.raw`\bwhether\b|${REPORT_VERB}${SAME_CLAUSE}\bor\b|${CONDITIONAL_VERB}\s+if\b${SAME_CLAUSE}\bor\b`,
  "i"
);

// ../core/domain/field-limits.ts
var RECORD_LIMITS = {
  ask: 200,
  context: 200,
  options: 60,
  option_notes: 120,
  why: 120,
  steps: 4e3,
  title: 120,
  detail: 600,
  path: 300
};

// ../core/runtime/order-prs-tool.ts
var MAX_NAMED = Math.floor(MAX_ORDERED_PRS / 2);

// ../core/domain/earlier-answers.ts
var EARLIER_TEXT_CHARS = RECORD_LIMITS.ask;
var shortText = (text2) => cutLine(text2.trim(), (t) => t.length <= EARLIER_TEXT_CHARS);
var STOP_WORDS2 = new Set(
  `a an the and or of to in on for with at by from into onto is are was were be been being it its this that these
those i you we he she they me my your our their them as if then than so do does did done can could should would will
shall may might must not no yes now still also just again already instead yet any all some each per via up out over
about after before when while which what who whom why how where whether there here let lets get got have has had
pr prs`.split(/\s+/)
);
var DAY_MS2 = 24 * 60 * 6e4;
function agoText(ms) {
  const minutes = Math.max(1, Math.round(ms / 6e4));
  if (minutes < 60) return minutes === 1 ? "a minute ago" : `${minutes} minutes ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return hours === 1 ? "an hour ago" : `${hours} hours ago`;
  const days = Math.round(ms / DAY_MS2);
  return days === 1 ? "yesterday" : `${days} days ago`;
}
function earlierLineOf(earlier, now) {
  if (!earlier?.isShown) return null;
  const where = earlier.repo ? `, in ${earlier.repo},` : "";
  return {
    lead: "You answered ",
    answer: shortText(earlier.answer),
    rest: ` ${agoText(now - earlier.at)}${where} to \u201C${shortText(earlier.ask)}\u201D`
  };
}

// ../core/domain/tool-schemas.ts
function withLimits(properties) {
  const fields = Object.keys(RECORD_LIMITS);
  const limited = fields.map((name) => {
    const field = properties[name];
    const atMost = field.type === "array" ? "Each at most" : "At most";
    const description = `${field.description} ${atMost} ${RECORD_LIMITS[name]} characters.`;
    return [name, { ...field, description }];
  });
  return { ...properties, ...Object.fromEntries(limited) };
}
var RECORD_SCHEMA = {
  type: "object",
  properties: withLimits({
    kind: {
      type: "string",
      enum: ["question", "task", "finding"],
      description: "question: a decision only the user can make. task: a step only the user can do. finding: something outside the current task that deserves their attention."
    },
    ask: {
      type: "string",
      description: "For a question or task: what you need from the user, in at most 12 plain words, readable without your reply."
    },
    context: {
      type: "string",
      description: "For a question: why it came up, in at most 20 plain words, so the user can answer without reading back through the conversation."
    },
    options: {
      type: "array",
      items: { type: "string" },
      description: "For a question: the answers the user can pick, at most 5 words each, in words the user would say, without links, URL parameters, file paths or names from code. Give at least one. For a task that checks something whose outcome you need, such as whether a fix works on their screen: the outcomes the user can report, in the same form. Leave it out for a task you only need done, such as a sign-in."
    },
    option_notes: {
      type: "array",
      items: { type: "string" },
      description: "For a question: one note for each option, in the order of options, saying what picking it does, in at most 12 words each."
    },
    previews: {
      type: "array",
      items: { type: "string" },
      description: 'For a question: one image, page or file for each option, in the order of options, that shows what picking it looks like, each as an absolute file path or an https link. Give "" for an option with none. The user opens them side by side.'
    },
    rec: {
      type: "string",
      description: "For a question: the option you recommend, copied from options. Leave it out when you recommend none."
    },
    why: {
      type: "string",
      description: 'For a question with rec: why you recommend it, as a short clause of at most 12 words, such as "it keeps the old API".'
    },
    steps: {
      type: "array",
      items: { type: "string" },
      description: "For a task: up to 3 things the user can do in one press, each written bare as a command, a file path or an https link. For a question: up to 3 files or https links that help the user decide, such as a page comparing the options, each file as an absolute path."
    },
    design_choice: {
      type: "boolean",
      description: "For a question: true when its options are designs or approaches you could try and show side by side, such as two layouts or two ways to build a feature. The user can then ask you to compare them. Leave it out for a fact, an approval or a preference."
    },
    finding_kind: {
      type: "string",
      enum: ["issue", "opportunity"],
      description: "For a finding. issue: something wrong or risky. opportunity: something that could be better."
    },
    title: { type: "string", description: "For a finding: what it is, in at most 12 plain words." },
    detail: {
      type: "string",
      description: "For a finding: why it matters and what you would do, in one or two sentences."
    },
    path: { type: "string", description: "For a finding: the file it is about, if one." }
  }),
  required: ["kind"]
};
var CLOSE_SCHEMA = {
  type: "object",
  properties: {
    id: { type: "string", description: "The id of the open item or finding, such as i35 or f32." },
    answer: {
      type: "string",
      description: `The user's answer, at most 8 words, when their own message answered it. Use their words, but when they picked by position or pointing, as "the second one", give the option they picked.`
    },
    reason: {
      type: "string",
      description: 'Otherwise, why it is closed, in at most 8 words, such as "no longer applies: Inbox kept".'
    }
  },
  required: ["id"]
};
var ORDER_SCHEMA = {
  type: "object",
  properties: {
    repo: { type: "string", description: "The repository, as owner/name." },
    numbers: {
      type: "array",
      items: { type: "integer" },
      description: `The PR numbers, first to last, at most ${MAX_ORDERED_PRS}. Give an empty list to clear the order.`
    },
    label: {
      type: "string",
      description: 'What the user does with the order, in at most 4 words, such as "Merge in this order" or "Review in this order". Required to set an order.'
    },
    why: {
      type: "string",
      description: "The reason for this order, in one sentence, such as a PR that waits on another. Not a summary of each PR. Required to set an order."
    }
  },
  required: ["numbers"]
};
var TOOL_FIELDS = {
  record: Object.keys(RECORD_SCHEMA.properties),
  close: Object.keys(CLOSE_SCHEMA.properties),
  order_prs: Object.keys(ORDER_SCHEMA.properties)
};

// ../core/view/arrivals.ts
var ARRIVAL_TABS = ROW_TABS.map((t) => t.id);

// ../core/view/other-machine-last.ts
function lastThere(last, row) {
  const result = last?.result;
  if (last === void 0 || result === void 0 || row.otherMachine === null) return last;
  if (row.otherMachine.recordsLookCopies) return last;
  const action = result.action ?? last.action;
  const stepIndex = /^step-(\d+)$/.exec(action)?.[1];
  const step = stepIndex === void 0 ? null : Number(stepIndex);
  const hostLabel = step === null ? void 0 : row.steps[step]?.hostLabel;
  const matchesStep = hostLabel !== void 0 && (last.kind === "local" ? hostLabel === last.text : result.action === action && result.parts.some((p) => p.kind === "open"));
  const isDrawnOtherwise = action === "previews" || matchesStep;
  if (!isDrawnOtherwise) return last;
  const error = result.parts.find((p) => p.error !== null)?.error ?? null;
  const press = step === null ? { action: "previews" } : { action: "step", step };
  const parts = pendingResult(localEffects(row, press), result.at).parts.map((p) => ({ ...p, error }));
  return { ...last, result: { ...result, parts } };
}

// ../core/view/action-plan.ts
var CHOICE_KEYS = [..."abcfghilm"];
function showsCompare(item) {
  return item.kind === "question" && item.isDesignChoice === true && item.options.length >= 2;
}
function stepKind(step) {
  return step.step.some((h) => h.kind === "run") ? "handoff" : "local";
}
var FOLLOW_UPS = /* @__PURE__ */ new Set([
  "type",
  "show-explanation",
  "explain",
  "compare",
  "discuss",
  "dismiss",
  "discard"
]);
var ACTION_KEYS = {
  done: "d",
  address: "a",
  issue: "i",
  type: "t",
  "show-explanation": "s",
  explain: "e",
  compare: "p",
  previews: "o",
  discuss: "d",
  dismiss: "x",
  discard: "x"
};
function actionsOf(row, last, state, feedback, isUndoOut = false, canScrollConversation = false) {
  const { id, item, steps: steps2 } = row;
  const pressing = pressOutAction(last, feedback);
  const out = outAction(last, feedback);
  const isFirstExplanationOut = last?.explanation?.isFirstReply === true && pressing === "explain";
  const isExplanationShown = canScrollConversation && last?.explanation?.replyId !== void 0 && !isFirstExplanationOut;
  const action = (press, label2, kind, flags = {}) => {
    const pressAction = actionId(press);
    return {
      press,
      label: press.action !== "type" && isAgain(last, pressAction, pressing === pressAction) ? `${label2} again` : label2,
      kind,
      emphasis: flags.isPrimary || press.action === "address" ? "primary" : press.action === "type" || press.action === "discuss" || press.action === "explain" || press.action === "show-explanation" || press.action === "compare" || press.action === "dismiss" || press.action === "discard" ? "quiet" : "normal",
      ...press.action === "done" ? { icon: "done" } : press.action === "step" && stepIconKind(steps2[press.step]) ? { icon: stepIconKind(steps2[press.step]) } : {},
      isPrimary: flags.isPrimary ?? false,
      isFolded: flags.isFolded ?? false,
      isFollowUp: FOLLOW_UPS.has(press.action),
      ...ACTION_KEYS[press.action] ? { hotkey: ACTION_KEYS[press.action] } : {},
      isOut: out === pressAction || press.action === "undo" && isUndoOut
    };
  };
  if (state.is === "settled")
    return state.canUndo || state.offersUndo && isUndoOut ? [action({ action: "undo", id }, ROW_COPY.undo, "view")] : [];
  if (state.is === "held")
    return [
      action({ action: "type", id, text: "" }, "Reply", "handoff"),
      action({ action: "discard", id }, ROW_COPY.discard, "view")
    ];
  const stepActions = steps2.map(
    (s, n) => action({ action: "step", id, step: n, label: s.hostLabel ?? s.label }, s.label, stepKind(s))
  );
  const explainActions = [
    ...isExplanationShown ? [action({ action: "show-explanation", id }, SHOW_EXPLANATION_LABEL, "local")] : [],
    action({ action: "explain", id }, "Explain", "talk")
  ];
  if (!item)
    return [
      action({ action: "address", id }, row.finding ? fixLabel(row.finding) : "Fix", "handoff"),
      action({ action: "issue", id }, ISSUE_LABEL, "handoff"),
      action({ action: "type", id, text: "" }, "Reply", "handoff"),
      ...explainActions,
      action({ action: "discuss", id }, "Discuss", "talk"),
      action({ action: "dismiss", id }, "Dismiss", "mark")
    ];
  const isFolding = item.options.length > OPTIONS_FOLD_AT;
  if (item.kind === "task")
    return [
      ...stepActions,
      ...item.options.length > 0 ? item.options.map(
        (option, n) => action({ action: "answer", id, option }, option, "mark", {
          isFolded: isFolding && n >= OPTIONS_FOLD_AT - 1
        })
      ) : [action({ action: "done", id }, "Done", "mark")],
      action({ action: "type", id, text: "" }, "Reply", "handoff"),
      ...explainActions,
      action({ action: "dismiss", id }, "Dismiss", "mark")
    ];
  const options = item.rec && item.options.includes(item.rec) ? [item.rec, ...item.options.filter((o) => o !== item.rec)] : item.options;
  return [
    ...options.map(
      (option, n) => action({ action: "answer", id, option }, option, "mark", {
        isPrimary: option === item.rec,
        isFolded: isFolding && n >= OPTIONS_FOLD_AT - 1
      })
    ),
    ...item.previewPage ? [action({ action: "previews", id }, previewsLabel(row.otherMachine), "local")] : [],
    ...stepActions,
    action({ action: "type", id, text: "" }, "Reply", "mark"),
    ...explainActions,
    ...showsCompare(item) ? [action({ action: "compare", id }, "Compare", "talk")] : [],
    action({ action: "dismiss", id }, "Dismiss", "mark")
  ];
}

// ../core/view/view.ts
var HOLDS_UP_TEXT = "Holds up";
function needsYouOrder(ledger) {
  const newestReplyFirst = (kind) => ledger.items.filter((i) => i.kind === kind).sort((a, b) => b.turn - a.turn);
  return { questions: newestReplyFirst("question"), tasks: newestReplyFirst("task") };
}
var withSentAt = (state, send) => {
  const sentAt = send?.delivery?.state === "queued" ? send.delivery.sentAt : void 0;
  return sentAt !== void 0 ? { ...state, sentAt } : state;
};
function inboxView({
  ledger,
  lastActions,
  notes,
  turns,
  sessionPrs: sessionPrs2,
  settleWindowMs,
  status,
  now,
  replies,
  discarded,
  shownSince,
  lastTypedMessageAt,
  listInput,
  undoShown,
  undoOut = [],
  collapsed = [],
  canScrollConversation = false,
  otherMachine = null
}) {
  const isFindingId = (id) => ledger.findings.some((f) => f.id === id) || ledger.closedFindings.some((f) => f.id === id);
  const isItemId = (id) => ledger.items.some((i) => i.id === id) || ledger.closed.some((c) => c.id === id);
  const reportedAtOf = (id) => (ledger.items.find((i) => i.id === id) ?? ledger.closed.find((c) => c.id === id)?.item)?.reportedAt;
  const pressOutSinceWhere = (isOnTab) => earliestOf(
    Object.entries(lastActions).map(
      ([id, last]) => isOnTab(id) ? pressUnderWaySince(feedbackOf(id, last, void 0, turns, now, reportedAtOf(id))) : null
    )
  );
  const placingOn = (pressOutSince) => ({
    shownSince,
    lastTypedMessageAt,
    listInput,
    now,
    settleWindowMs,
    undoShown,
    pressOutSince
  });
  const placingFor = {
    needsYou: placingOn(pressOutSinceWhere(isItemId)),
    findings: placingOn(pressOutSinceWhere(isFindingId))
  };
  const isInPlace = (id, at, canUndo, last, sentAt) => isSettledInPlace(
    { at, canUndo, delivery: pendingDeliveryAt(last, now), ...sentAt !== void 0 && { sentAt } },
    isFindingId(id) ? placingFor.findings : placingFor.needsYou,
    id
  );
  const pressedSend = (c) => {
    const last = lastActions[c.id];
    return (c.how === "answered" || c.how === "done") && last?.kind === "mark" && last.at === closedAt(c) ? last : void 0;
  };
  const doneSentAt = (c) => {
    const delivery = c.how === "done" ? pressedSend(c)?.delivery : void 0;
    return delivery && "sentAt" in delivery ? delivery.sentAt : void 0;
  };
  const isOpen2 = (id) => ledger.items.some((i) => i.id === id) || ledger.findings.some((f) => f.id === id);
  const unconfirmedReply = (c) => {
    const last = lastActions[c.id];
    return last?.action === "type" && last.at >= closedAt(c) && last.delivery?.state === "unconfirmed" ? last : null;
  };
  const replyAfter = (c) => {
    const last = lastActions[c.id];
    return last?.action === "type" && last.at >= closedAt(c) && last.delivery?.state !== "failed" && !(unconfirmedReply(c) && isHeld(c)) && isInPlace(c.id, last.at, false, last) ? last : null;
  };
  const isPressedAnswer = (c) => c.how === "answered" && lastActions[c.id]?.kind === "mark" && lastActions[c.id]?.at === closedAt(c);
  const isOwnClose = (c) => c.how === "done" || c.how === "dismissed" || isPressedAnswer(c);
  const isAnswerHeld = (c) => isPressedAnswer(c) && isHeldSend(lastActions[c.id]) && isUndoLeft(closedAt(c), now, settleWindowMs);
  const isHeld = (c) => {
    const since = replies[c.id];
    return since !== void 0 && since <= closedAt(c) && !isOwnClose(c);
  };
  const isDiscarded = (c) => (discarded[c.id] ?? -Infinity) >= closedAt(c);
  const isPlaced = (c) => {
    const at = closedAt(c);
    return replyAfter(c) !== null || !isDiscarded(c) && (isHeld(c) || isInPlace(
      c.id,
      at,
      isAnswerHeld(c) || canUndoClose(c, at, now, settleWindowMs),
      pressedSend(c),
      doneSentAt(c)
    ));
  };
  const placedItems = new Map(
    ledger.closed.filter((d) => d.item && !isOpen2(d.id) && isPlaced(d)).map((d) => [d.id, d])
  );
  const isFixSettled = (id) => {
    const last = lastActions[id];
    return isFixSent(last) && !isInPlace(id, last.at, isUndoLeft(last.at, now, settleWindowMs), last);
  };
  const placedFindings = new Map(
    ledger.closedFindings.filter((f) => !isOpen2(f.id) && !isFixSettled(f.id) && isPlaced(f)).map((f) => [f.id, f])
  );
  const placed = [...placedFindings.keys()].reduce(reopenFinding, [...placedItems.keys()].reduce(reopenItem, ledger));
  const { questions, tasks } = needsYouOrder(placed);
  const numbers = questionNumbers(ledger, ledger.turn + 1);
  const stateOf = (id) => {
    const closed2 = placedItems.get(id) ?? placedFindings.get(id);
    if (closed2) {
      const at = closedAt(closed2);
      const reply = replyAfter(closed2);
      if (reply)
        return {
          is: "settled",
          label: doneLabel(reply),
          at: reply.at,
          canUndo: false,
          offersUndo: false,
          delivery: pendingDeliveryAt(reply, now),
          closedAs: closedState(closed2),
          ...reply.reply !== void 0 ? { reply: reply.reply } : {}
        };
      if (isHeld(closed2)) return { is: "held", label: heldLabel(closed2, unconfirmedReply(closed2)), at };
      const send = pressedSend(closed2);
      const state = closedRowState(
        closed2,
        at,
        now,
        settleWindowMs,
        "doneNotification" in closed2 && closed2.doneNotification?.error !== void 0 ? { error: closed2.doneNotification.error, canUndo: isUndoable(closed2) } : pendingDeliveryAt(send, now),
        isPressedAnswer(closed2)
      );
      return withSentAt(state, send);
    }
    const last = lastActions[id];
    const sent = ledger.findings.find((f) => f.id === id);
    if (sent && isFixSent(last))
      return withSentAt(
        {
          is: "settled",
          label: fixLabel(sent),
          at: last.at,
          canUndo: isUndoLeft(last.at, now, settleWindowMs),
          offersUndo: true,
          delivery: pendingDeliveryAt(last, now),
          closedAs: "handled"
        },
        last
      );
    return isHandedOff(last, turns) ? { is: "handedOff" } : { is: "open" };
  };
  const rowOf = (row) => {
    const state = stateOf(row.id);
    const last = lastThere(lastActions[row.id], row);
    const feedback = feedbackIn(row.id, state, last, notes[row.id], turns, now, row.item?.reportedAt);
    const actions = actionsOf(
      row,
      last,
      state,
      pressFeedbackIn(row.id, state, last, turns, now, row.item?.reportedAt),
      undoOut.includes(row.id),
      canScrollConversation
    );
    const held2 = state.is === "open" ? heldWorkOf(ledger.overview, row.id) : [];
    return {
      ...row,
      state,
      feedback,
      actions,
      optionDescriptions: optionDescriptionsOf(row.item, actions),
      holdsUpLine: held2.length > 0 ? `${HOLDS_UP_TEXT} ${held2.map((s) => s.name).join(", ")}` : null,
      contextLine: state.is === "open" ? row.item?.context ?? null : null,
      earlierLine: state.is === "open" ? earlierLineOf(row.item?.earlier, now) : null
    };
  };
  const itemRow = (item) => {
    const n = numbers.get(item.id);
    return rowOf({
      id: item.id,
      type: item.kind,
      number: n ?? null,
      title: item.ask,
      at: item.at,
      detail: null,
      fileName: null,
      replyKind: item.kind === "question" ? "answer" : "reply",
      item,
      finding: null,
      steps: stepsOf(item, sessionPrs2, otherMachine),
      otherMachine
    });
  };
  const questionRows = questions.map(itemRow);
  const taskRows = tasks.map(itemRow);
  const counted = [...questionRows, ...taskRows].filter(isWaitingRow);
  const kinds = Object.keys(FINDING_GROUPS);
  const byGroup = (a, b) => kinds.indexOf(a.kind) - kinds.indexOf(b.kind);
  const findingRows = [...placed.findings].filter((f) => !isFixSettled(f.id)).reverse().sort(byGroup).map(
    (finding) => rowOf({
      id: finding.id,
      type: "finding",
      number: null,
      title: finding.title,
      at: finding.at,
      detail: finding.detail,
      fileName: finding.path ? baseName(finding.path) : null,
      replyKind: "reply",
      item: null,
      finding,
      steps: [],
      otherMachine
    })
  );
  const held = new Set([...questionRows, ...taskRows, ...findingRows].filter((r) => r.state.is === "held").map((r) => r.id));
  const closed = [...ledger.closed].filter((d) => !held.has(d.id)).reverse().map((d) => {
    const delivery = d.doneNotification?.error !== void 0 ? { error: d.doneNotification.error, canUndo: isUndoable(d) } : (d.how === "answered" || d.how === "done") && lastActions[d.id]?.kind === "mark" && lastActions[d.id]?.at === d.at ? pendingDeliveryAt(lastActions[d.id], now) : null;
    return {
      ...d,
      canRestore: d.item !== void 0,
      outcomeLabel: outcomeLabel(d),
      delivery,
      mark: closedMark(closedState(d), delivery)
    };
  });
  const fixesSent = ledger.findings.filter((f) => isFixSent(lastActions[f.id])).map((f) => {
    const outcome = fixLabel(f);
    const delivery = pendingDeliveryAt(lastActions[f.id], now);
    return {
      ...f,
      canRestore: true,
      how: "answered",
      outcome,
      outcomeLabel: outcomeLabel({ ...f, outcome }),
      closedAt: lastActions[f.id].at,
      delivery,
      mark: closedMark(closedState({ how: "answered", outcome }), delivery)
    };
  });
  return {
    needsYou: {
      count: counted.length,
      questions: questionRows,
      tasks: taskRows,
      closed: { questions: closed.filter((d) => d.kind === "question"), tasks: closed.filter((d) => d.kind === "task") },
      pressOutSince: placingFor.needsYou.pressOutSince
    },
    findings: {
      count: findingRows.filter(isWaitingRow).length,
      pressOutSince: placingFor.findings.pressOutSince,
      rows: findingRows,
      closed: [
        ...ledger.closedFindings.filter((f) => !held.has(f.id)).map((f) => ({
          ...f,
          canRestore: true,
          outcomeLabel: outcomeLabel(f),
          delivery: null,
          mark: closedMark(closedState(f), null)
        })),
        ...fixesSent
      ].sort((a, b) => b.closedAt - a.closedAt)
    },
    status,
    collapsed
  };
}
function heldLabel(c, unconfirmed) {
  if (unconfirmed) return deliveryLabel("unconfirmed", doneLabel(unconfirmed), unconfirmed.reply);
  if (c.how === "answered") return `Answered: ${shortOutcome(c.outcome)}`;
  return c.how === "claude" ? capitalized(shortOutcome(c.outcome)) : `Closed: ${shortOutcome(c.outcome)}`;
}
var NEXT_TRY = " It tries again after the next reply.";
var FAILED_UPDATE_TEXT = {
  failed: `The inbox couldn't update from the agent's last reply. Questions, tasks and findings from it may be missing.${NEXT_TRY}`,
  "failed-again": `The inbox couldn't update from the agent's recent replies, even on a retry. Questions, tasks and findings from them may be missing.${NEXT_TRY}`,
  unreadable: `The inbox couldn't read this conversation. Questions, tasks and findings from the agent's last reply may be missing.${NEXT_TRY}`
};
function perTurnStatus(sync) {
  const why = sync.is === "stale" || sync.is === "unavailable" ? sync.why : null;
  const isQuiet = why === null || why === "read-failed" || why === "retrying" || why === "signed-out";
  const error = isQuiet ? null : FAILED_UPDATE_TEXT[why];
  return { error };
}

// ../core/view/sync-state.ts
var NO_SYNC_INPUTS = {
  isReadFailed: false,
  isFetchingPrs: false,
  turnReadFailedAt: null,
  isDemo: false
};
var FRESH = { is: "fresh" };
var PR_FRESH_MS = PR_SHARED_MS + PRS_REFRESH_MS + PR_POLL_MS + GH_TIMEOUT_MS;
function isRefusedForSignIn(record) {
  return record?.lastFailure?.cause === "sign-in" && record.recoveredAt === null;
}
function ledgerSync(s, inputs) {
  const p = s.presence;
  if (inputs.isReadFailed) return { is: "unavailable", why: "read-failed" };
  if (p.ledgerState === "current") return FRESH;
  const isUnreadable = !p.isUpdating && s.pending.length === 0 && p.isConversationUnreadable;
  if (isUnreadable) return { is: "unavailable", why: "unreadable" };
  if (p.ledgerState === "behind") return { is: "checking" };
  const isSignedOut = s.stop?.kind === "sign-in" || isRefusedForSignIn(s.callFailures.ledger);
  const why = p.isUpdating ? "retrying" : isSignedOut ? "signed-out" : p.failedAttempts > 1 ? "failed-again" : "failed";
  return { is: "stale", since: null, why };
}
function statusSync(s) {
  const isSignedOut = s.stop?.kind === "sign-in" || isRefusedForSignIn(s.callFailures?.status);
  if (s.overviewFailure && !isSignedOut) return { is: "stale", since: s.overviewFailure.at, why: "failed" };
  const o = s.ledger.overview;
  return o !== null && isStatusQuiet(o) ? { is: "stale", since: o.changedAt, why: "quiet" } : FRESH;
}
function turnSync(s, inputs) {
  const isUnknown = inputs.turnReadFailedAt !== null && s.presence.isTurnRunning;
  return isUnknown ? { is: "stale", since: inputs.turnReadFailedAt, why: "rollout-unread" } : FRESH;
}
function ghSync(prViews) {
  if (prViews.isGhMissing) return { is: "unavailable", why: "gh-missing" };
  if (prViews.isGlabMissing) return { is: "unavailable", why: "glab-missing" };
  if (prViews.isGhSignedOut) return { is: "unavailable", why: "gh-signed-out" };
  if (prViews.isGlabSignedOut) return { is: "unavailable", why: "glab-signed-out" };
  const { failure } = prViews;
  return failure ? { is: "stale", since: failure.at, why: { kind: "fetch-failed", failure } } : FRESH;
}
function prSync(view, failure, isFetching, now) {
  const readAt = view.fetchedAt ?? null;
  const isFailedSince = failure != null && (readAt === null || failure.at > readAt);
  const why = view.error ? "error" : isFailedSince ? "fetch-failed" : readAt === null || now - readAt >= PR_FRESH_MS ? "old" : null;
  if (why === null) return FRESH;
  return isFetching ? { is: "checking" } : { is: "stale", since: readAt, why };
}
function viewSync(s, now, inputs) {
  const isFetchingPrs = inputs.isFetchingPrs || s.prViews.isFetching === true;
  const prs = Object.fromEntries(
    Object.values(s.prViews.views).map((v) => [
      v.ref,
      inputs.isDemo ? FRESH : prSync(v, s.prViews.failure, isFetchingPrs, now)
    ])
  );
  return {
    ledger: ledgerSync(s, inputs),
    status: statusSync(s),
    turn: turnSync(s, inputs),
    gh: ghSync(s.prViews),
    prs
  };
}

// ../core/view/press-preconditions.ts
function drawnVersions(s, rowIds, prs) {
  return {
    rows: Object.fromEntries(rowIds.map((id) => [id, rowVersion(s, id)])),
    prHeads: Object.fromEntries(prs.flatMap((pr) => pr.headSha === void 0 ? [] : [[pr.ref, pr.headSha]]))
  };
}

// ../core/view/status-repeats.ts
function holdsEveryWordOf(text2, name) {
  const said = stems(text2);
  const words3 = stems(name);
  return words3.size > 0 && [...words3].every((w) => said.has(w));
}
function isNamedAlike(a, b) {
  const [x, y] = [stems(a), stems(b)];
  const [short, long] = x.size <= y.size ? [x, y] : [y, x];
  return short.size > 0 && [...short].every((w) => long.has(w));
}
function withoutRepeatedNow(page, o, isCollapsed) {
  const g = page.goal;
  const nowText = o?.head ? o.head.description || o.head.title : null;
  if (g === null || g.now === null || o === null || nowText === null) return page;
  const drawnIds = new Set(statusListRows(page, isCollapsed).flatMap((r) => r.kind === "subject" ? [r.id] : []));
  const isRepeated = o.subjects.some(
    (x) => drawnIds.has(x.id) && x.status === "working" && holdsEveryWordOf(nowText, x.name)
  );
  return isRepeated ? { ...page, goal: { ...g, now: null } } : page;
}
function subjectInPlaceOf(o, m, items) {
  if (m.status === "dropped") return null;
  const work = o.subjects.filter((x) => x.into === null && o.serves[x.id] === m.id);
  const [only] = work;
  if (work.length !== 1 || !only || only.status === "dropped" || isOpen(m) !== isOpen(only)) return null;
  const isAskedDirectly = items.some((i) => o.askSubjects[i.id]?.includes(m.id));
  return !isAskedDirectly && isNamedAlike(m.name, only.name) ? only : null;
}
function isTitleRepeated(title, subjects, rows) {
  const drawnIds = new Set(rows.flatMap((r) => r.kind === "subject" ? [r.id] : []));
  const work = subjects.filter((x) => x.into === null);
  if (work.filter(isOpen).length > 1) return false;
  return work.some(
    (x) => isOpen(x) ? isNamedAlike(title, x.name) : drawnIds.has(x.id) && holdsEveryWordOf(title, x.name)
  );
}
function headPart(head, goal, subjects, rows) {
  if (head === null || goal !== null && !goal.isMet) return [];
  const title = goal === null && isTitleRepeated(head.title, subjects, rows) ? null : head.title;
  const hasContentUnder = rows.length > 0 || goal === null && head.description !== null;
  return hasContentUnder && (title ?? head.description) !== null ? [{ kind: "part", id: "head", depth: 0, text: title, description: head.description, isTitle: true }] : [];
}
function milestoneAsSubject(m, subjectRows) {
  const [row, ...under] = subjectRows;
  if (row?.kind !== "subject") return m;
  const work = under.map(
    (r) => r.kind === "child" || r.kind === "more" || r.kind === "ask" ? { ...r, branch: null } : r
  );
  return {
    ...m,
    id: row.id,
    mark: row.mark,
    tone: row.tone,
    name: row.name,
    foldId: null,
    foldCount: work.length === 0 ? 0 : row.foldCount,
    text: row.text,
    was: row.was,
    rows: work,
    subject: row
  };
}

// ../core/view/status-page-build.ts
var NEW_CLOSED_ROWS = 2;
function openFoldRows(prefix, foldedOpen, ctx, depth) {
  if (foldedOpen.length === 0) return [];
  if (foldedOpen.length === 1) return partRows(foldedOpen, ctx, depth);
  return [
    {
      kind: "fold",
      id: `${prefix}open`,
      depth,
      ...SUBJECT_MARKS.queued,
      text: `${foldedOpen.length} more`,
      subjectIds: []
    }
  ];
}
function doneFoldRows(prefix, done, newClosed, foldCtx, depth, settled) {
  if (done.length + settled.length === 0) return [];
  if (done.length + settled.length === 1)
    return [
      ...partRows(done, foldCtx, depth),
      ...settled.map((c) => childRow(c, null, depth, finishedLine(c, foldCtx.now)))
    ];
  return [
    {
      kind: "done-fold",
      id: `${prefix}done`,
      depth,
      text: `${done.length + settled.length}${newClosed.some((x) => x.status === "done") ? " more" : ""} done`,
      rows: finishedRows(done, settled, foldCtx, depth + 1)
    }
  ];
}
function foldedPartRows(prefix, p, ctx, foldCtx, depth, settled = []) {
  return [
    ...partRows(
      p.shown,
      ctx,
      depth,
      openFoldRows(prefix, p.foldedOpen, ctx, depth),
      namedFolds(prefix, p.named, depth)
    ),
    ...doneFoldRows(prefix, p.foldedDone, p.newClosed, foldCtx, depth, settled)
  ];
}
function buildOtherRows(args) {
  const { hasMilestones, otherShown, otherFolded, otherUnseenClosed, otherNewClosed, settled, looseRows } = args;
  const { ctx, foldCtx, isUnneeded, pageOrder } = args;
  const otherCountedSubjects = otherFolded.filter((x) => isOpen(x) && isUnneeded(x) && isCounted(x));
  const otherCounts = countsByMark(otherCountedSubjects);
  const afterOtherOpen = [
    ...openFoldRows(
      "other-",
      otherFolded.filter((x) => isOpen(x) && !isUnneeded(x)),
      ctx,
      0
    ),
    ...otherCounts.length === 0 ? [] : [
      {
        kind: "counts",
        id: "other-counts",
        depth: 0,
        counts: otherCounts,
        rows: partRows([...otherCountedSubjects].sort(pageOrder), foldCtx, 1)
      }
    ]
  ];
  return [
    ...hasMilestones ? looseRows(null, 0) : [],
    ...partRows(otherShown, ctx, 0, afterOtherOpen, namedFolds("other-", otherUnseenClosed.slice(NEW_CLOSED_ROWS), 0)),
    ...doneFoldRows(
      "other-",
      otherFolded.filter((x) => x.status === "done"),
      otherNewClosed,
      foldCtx,
      0,
      hasMilestones ? settled : []
    )
  ];
}
function buildGoalWithRows(args) {
  const { o, items, g, underMilestones, loose, looseRows, running, look, now, isNew, ctx, foldCtx } = args;
  if (!g) return null;
  const isWorkClosed = (m, p) => p.foldedOpen.length === 0 && !p.shown.some(isOpen) && !running.some(
    (c) => isChildRunning(c, now) && (p.shown.some((x) => x.id === c.subjectId) || loose.some((l) => l.child === c && l.milestoneId === m.id))
  );
  const workCount = (p) => p.shown.length + p.named.length + p.foldedOpen.length + p.foldedDone.length;
  const isAllSeen = (m, p) => p.shown.length + p.named.length + p.foldedOpen.length === 0 && !loose.some((l) => l.milestoneId === m.id);
  const withRows = (m, p) => {
    const milestone = o?.milestones.find((x) => x.id === m.id);
    const hasLooseWork = loose.some((l) => l.milestoneId === m.id);
    const inPlace = o && milestone && !hasLooseWork ? subjectInPlaceOf(o, milestone, items) : null;
    if (inPlace) return milestoneAsSubject(m, partRows([inPlace], isNew(inPlace) || isOpen(inPlace) ? ctx : foldCtx, 0));
    const rows = [...m.rows, ...looseRows(m.id, 1), ...foldedPartRows(`${m.id}-`, p, ctx, foldCtx, 1)];
    const changedAt = milestone?.changedAt ?? Infinity;
    const isShrunk = m.place === "done" && look !== null && changedAt <= look && isAllSeen(m, p);
    return isShrunk ? {
      ...m,
      text: null,
      isMuted: true,
      foldId: p.foldedDone.length > 0 ? `${m.id}-done` : null,
      rows: finishedRows(p.foldedDone, [], foldCtx, 1)
    } : {
      ...m,
      rows,
      foldCount: rows.length === 0 ? 0 : workCount(p) + loose.filter((l) => l.milestoneId === m.id).length
    };
  };
  return {
    ...g,
    milestonesFold: o?.goal ? metMilestonesFold(o.goal, g.milestones, (m) => isWorkClosed(m, underMilestones[g.milestones.indexOf(m)])) : null,
    milestones: g.milestones.map((m, n) => withRows(m, underMilestones[n]))
  };
}

// ../core/view/status-page.ts
var OTHER_WORK = "Other work";
var WAS_LABEL = "Prev: ";
var WAS_MARK = "\u21A9";
var WAS_PREFIX = `${WAS_MARK} ${WAS_LABEL}`;
var STATUS_PLACES = ["held", "working", "waits-on-other", "queued", "closed"];
function statusPage(s, now, turn = { is: "fresh" }, collapsed = []) {
  const o = s.ledger.overview;
  const sync = statusSync(s);
  const look = o?.lastLookAt ?? null;
  const subjects = (o?.subjects ?? []).filter((x) => x.into === null);
  const isNew = (x) => o === null || !isSubjectSeen(o, x);
  const heldIds = new Set(s.ledger.items.flatMap((i) => o?.askSubjects[i.id] ?? []));
  const isHeld = (x) => isOpen(x) && heldIds.has(x.id);
  const holdKindsOf = (x) => s.ledger.items.filter((i) => o?.askSubjects[i.id]?.includes(x.id)).map((i) => i.kind);
  const askSettingMarkOf = (x) => isHeld(x) ? askSettingMark(asksLinkedTo(s.ledger.items, o?.askSubjects ?? {}, x.id)) : null;
  const placeOf = (x) => isHeld(x) ? "held" : x.status === "done" || x.status === "dropped" ? "closed" : x.status;
  const pageOrder = (x, y) => STATUS_PLACES.indexOf(placeOf(x)) - STATUS_PLACES.indexOf(placeOf(y)) || y.changedAt - x.changedAt;
  const goalParts = goalPage(o, s.ledger.items);
  const milestoneIds = new Set((goalParts.goal?.milestones ?? []).map((m) => m.id));
  const servedBy = (x) => o?.goal ? o.serves[x.id] : void 0;
  const milestoneOf2 = (x) => {
    const to = servedBy(x);
    return to !== void 0 && milestoneIds.has(to) ? to : null;
  };
  const hasMilestones = milestoneIds.size > 0;
  const isUnneeded = (x) => servedBy(x) === "none";
  const isOther = (x) => isUnneeded(x) || hasMilestones && milestoneOf2(x) === null;
  const running = (o?.children ?? []).filter((c) => isChildShown(c, now, look)).sort((x, y) => (y.lastActivityAt ?? y.startedAt) - (x.lastActivityAt ?? x.startedAt));
  const hasChildRow = (x) => running.some((c) => c.subjectId === x.id);
  const unseenClosedOf = (part) => part.filter((x) => !isOpen(x) && isNew(x)).sort((x, y) => (y.closedAt ?? 0) - (x.closedAt ?? 0));
  const needed = subjects.filter((x) => !isUnneeded(x));
  const main2 = needed.filter((x) => !isOther(x));
  const other = subjects.filter(isOther);
  const canFold = (x) => !isHeld(x) && !isNew(x) && !hasChildRow(x);
  const laterIds = new Set((goalParts.goal?.milestones ?? []).filter((m) => m.place === "later").map((m) => m.id));
  const isFoldedUnderLater = (x) => laterIds.has(milestoneOf2(x) ?? "") && canFold(x);
  const open = needed.filter((x) => isOpen(x) && !isFoldedUnderLater(x)).sort(pageOrder);
  const foldable = open.filter(canFold);
  const folded = foldable.slice(Math.max(0, OPEN_SUBJECTS - (open.length - foldable.length)));
  const split = (part, isLater = false) => {
    const unseenClosed = unseenClosedOf(part);
    const newClosed = unseenClosed.slice(0, NEW_CLOSED_ROWS);
    const isFoldedOpen = (x) => isOpen(x) && (folded.includes(x) || isLater && canFold(x));
    return {
      shown: [...part.filter((x) => isOpen(x) && !isFoldedOpen(x)), ...newClosed].sort(pageOrder),
      newClosed,
      named: unseenClosed.slice(NEW_CLOSED_ROWS),
      foldedOpen: part.filter(isFoldedOpen),
      foldedDone: part.filter((x) => x.status === "done" && !isNew(x))
    };
  };
  const top = split(main2.filter((x) => milestoneOf2(x) === null));
  const underMilestones = (goalParts.goal?.milestones ?? []).map(
    (m) => split(
      main2.filter((x) => milestoneOf2(x) === m.id),
      m.place === "later"
    )
  );
  const otherUnseenClosed = unseenClosedOf(other);
  const otherNewClosed = otherUnseenClosed.slice(0, NEW_CLOSED_ROWS);
  const isOtherFolded = (x) => !isOpen(x) ? x.status === "done" && !isNew(x) : isUnneeded(x) ? !isHeld(x) && !isNew(x) && !hasChildRow(x) : folded.includes(x);
  const otherFolded = other.filter(isOtherFolded);
  const otherShown = [...other.filter((x) => isOpen(x) && !otherFolded.includes(x)), ...otherNewClosed].sort(pageOrder);
  const shownIds = new Set([...top.shown, ...underMilestones.flatMap((p) => p.shown), ...otherShown].map((x) => x.id));
  const ctx = {
    isNew,
    isHeld,
    holdKindsOf,
    askSettingMarkOf,
    items: s.ledger.items,
    running,
    isTurnRunning: s.presence.isTurnRunning && turn.is === "fresh",
    now
  };
  const foldCtx = { ...ctx, running: [] };
  const { loose, settled } = unplacedChildren(o?.children ?? [], {
    subjects,
    shownIds,
    milestoneOf: milestoneOf2,
    isSettled: (c) => isChildSettled(c, now, look),
    running
  });
  const looseRows = (milestoneId, depth) => loose.filter((l) => l.milestoneId === milestoneId).map((l) => childRow(l.child, null, depth));
  const otherRows = buildOtherRows({
    hasMilestones,
    otherShown,
    otherFolded,
    otherUnseenClosed,
    otherNewClosed,
    settled,
    looseRows,
    ctx,
    foldCtx,
    isUnneeded,
    pageOrder
  });
  const head = o?.head ? { title: o.head.title, description: textBeyondName(o.head.title, o.head.description) } : null;
  const g = goalParts.goal;
  const listRows2 = [
    ...hasMilestones ? [] : looseRows(null, 0),
    ...foldedPartRows("", top, ctx, foldCtx, 0, hasMilestones ? [] : settled),
    ...otherRows.length > 0 ? [
      { kind: "part", id: "other", depth: 0, text: OTHER_WORK, description: null, isTitle: false },
      ...otherRows
    ] : []
  ];
  const headRows = headPart(head, g, subjects, listRows2);
  const rows = [
    ...headRows,
    ...headRows.length > 0 && listRows2[0]?.id === "other" ? listRows2.slice(1) : listRows2
  ];
  const goal = buildGoalWithRows({
    o,
    items: s.ledger.items,
    g,
    underMilestones,
    loose,
    looseRows,
    running,
    look,
    now,
    isNew,
    ctx,
    foldCtx
  });
  return withoutRepeatedNow(
    {
      isEmpty: rows.length === 0 && goal === null && !goalParts.canRestoreGoal,
      head,
      ...goalParts,
      goal,
      rows,
      sync,
      syncText: statusSyncText(sync, now)
    },
    o,
    (id) => collapsed.includes(id)
  );
}

// ../core/view/session-view.ts
var PRESS_TIMEOUT_MS = 6e4;
function withoutStaleResult(last, now) {
  if (last.result?.state !== "pending" || now - last.result.at < PRESS_TIMEOUT_MS) return last;
  const { result: _result, ...rest } = last;
  return rest;
}
function withoutStalePending(lastActions, now) {
  return Object.fromEntries(Object.entries(lastActions).map(([id, last]) => [id, withoutStaleResult(last, now)]));
}
var STORED_KEYS = /* @__PURE__ */ new Set([
  "id",
  "collapsed",
  "press",
  "drawnVersions",
  "item",
  "finding",
  "option"
]);
function sessionView(s, now, settleWindowMs, holds = NO_HOLDS, notes = {}, canScrollConversation = false, inputs = NO_SYNC_INPUTS, otherMachine = null) {
  const l = s.ledger;
  const lastActions = withoutStalePending(s.lastActions, now);
  const sync = viewSync(s, now, inputs);
  const collapsed = collapsedRows(s);
  const inbox = inboxView({
    ledger: l,
    lastActions,
    notes,
    turns: s.presence,
    sessionPrs: sessionPrs(s),
    settleWindowMs,
    status: perTurnStatus(sync.ledger),
    now,
    ...holds,
    lastTypedMessageAt: s.presence.lastTypedMessageAt,
    collapsed,
    canScrollConversation,
    otherMachine
  });
  const prs = prTabOf(s, lastActions, now, holds, settleWindowMs, sync.gh);
  const rowIds = [...allRows(inbox).map((r) => r.id), GOAL_KEYS_ID];
  const view = {
    ...inbox,
    lastActions,
    turns: { turnsStarted: s.presence.turnsStarted, turnsApplied: s.presence.turnsApplied },
    prs,
    statusPage: statusPage(s, now, sync.turn, collapsed),
    sync,
    drawnVersions: drawnVersions(
      s,
      rowIds,
      prs.drawn.map((d) => d.pr)
    )
  };
  return withDrawableText(view, (key) => STORED_KEYS.has(key));
}
function prTabOf(s, lastActions, now, { shownSince, listInput, undoShown, undoOut }, settleWindowMs, gh) {
  const pressOutSince = earliestOf(
    Object.entries(lastActions).map(
      ([id, last]) => isPrRowId(id) ? prTabHoldSince(feedbackOf(id, last, void 0, s.presence, now)) : null
    )
  );
  const drawn = drawnPrs(s.prViews, s.ledger, lastActions, {
    shownSince,
    lastTypedMessageAt: s.presence.lastTypedMessageAt,
    listInput,
    now,
    settleWindowMs,
    undoShown,
    undoOut,
    pressOutSince
  });
  const isSent = threadSentIn(lastActions);
  return {
    drawn,
    branchRef: s.prViews.branchRef,
    count: drawn.filter((d) => d.state.is === "open" && prNeedsYou(d.pr, isSent)).length,
    olderText: olderPrsText(s.prViews, s.ledger),
    order: prOrderView(
      s.ledger.prOrder,
      drawn,
      { lastActions, turns: { turnsStarted: s.presence.turnsStarted, turnsApplied: s.presence.turnsApplied }, now },
      shownSince
    ),
    gh,
    refresh: prRefreshView(
      { ...s.prViews, isGhMissing: s.prViews.isGhMissing === true },
      s.ledger,
      { lastActions, turns: { turnsStarted: s.presence.turnsStarted, turnsApplied: s.presence.turnsApplied }, now },
      shownSince
    ),
    clear: prClearActions(s.prViews, s.ledger),
    pressOutSince,
    closed: closedPrs(s.prViews, s.ledger, lastActions)
  };
}

// ../core/runtime/session-presses.ts
function rowsInPlace(s, now = Date.now(), viewers = {}) {
  const since = [
    ...Object.entries(s.lastActions).map(([id, a]) => ({ id, at: a.at })),
    ...[...s.ledger.closed, ...s.ledger.closedFindings].map((c) => ({ id: c.id, at: closedAt(c) }))
  ].flatMap((x) => isShownSince(x.at, s.shownSince) ? [x.id] : []);
  return /* @__PURE__ */ new Set([...s.heldRows, ...remoteHeldRows(viewers, s, now), ...pendingCommandRows(s), ...since]);
}
function pruned(s, now = Date.now(), viewers = {}) {
  const views = Object.fromEntries(
    Object.entries(s.prViews.views).filter(
      ([ref]) => isViewKept(s.prViews, s.ledger, s.lastActions, ref, s.shownSince, now)
    )
  );
  const isViewDropped = Object.keys(views).length < Object.keys(s.prViews.views).length;
  return settledCollapses({
    ...s,
    ledger: pruneClosed(s.ledger, rowsInPlace(s, now, viewers)),
    prViews: isViewDropped ? { ...s.prViews, views } : s.prViews
  });
}

// ../core/runtime/host-prs.ts
var PRS_HIDDEN_REFRESH_MS = 10 * 6e4;

// ../core/runtime/session-status.ts
var STATUS_REFRESH_MS = 10 * 6e4;

// ../core/remote/remote-commands.ts
var LEGACY_REMOTE_ACTIONS = [
  "type",
  "answer",
  "done",
  "address",
  "undo",
  "dismiss",
  "discuss",
  "explain",
  "issue",
  "discard"
];
var REMOTE_ACTIONS = [
  ...LEGACY_REMOTE_ACTIONS,
  ...REMOTE_PR_ACTIONS,
  "compare",
  "step",
  "remove-goal",
  "restore-goal",
  "take-goal",
  "resume"
];

// ../core/remote/herdr-app.ts
var PRESS_FILE_LIMIT_BYTES = 64 * 1024;
var PUBLISH_LIMIT_BYTES = 1024 * 1024;
function utf8Bytes(text2) {
  let bytes = 0;
  for (const char of text2) {
    const code = char.codePointAt(0) ?? 0;
    bytes += code < 128 ? 1 : code < 2048 ? 2 : code < 65536 ? 3 : 4;
  }
  return bytes;
}
var isOverLimit = (text2) => text2.length * 3 > PUBLISH_LIMIT_BYTES && utf8Bytes(text2) > PUBLISH_LIMIT_BYTES;
function withoutFoldedClosed(s, now, viewers) {
  const inPlace = rowsInPlace(s, now, viewers);
  const { closed, closedFindings } = s.ledger;
  return {
    ...s,
    ledger: {
      ...s.ledger,
      closed: closed.filter((c) => inPlace.has(c.id)),
      closedFindings: closedFindings.filter((f) => inPlace.has(f.id))
    }
  };
}
function publishedText(source, session, log) {
  const text2 = JSON.stringify(herdrEnvelope(source, session));
  if (!isOverLimit(text2)) return text2;
  const trimmed2 = JSON.stringify(
    herdrEnvelope(source, withoutFoldedClosed(session, source.writtenAt, source.viewers), true)
  );
  if (isOverLimit(trimmed2))
    log(`Herdr publish is over ${PUBLISH_LIMIT_BYTES} bytes after trimming, so the look cannot read it`);
  return trimmed2;
}
async function publishSession(files, appHome, source, session, log) {
  const path = publishedSessionPath(appHome, source.sessionId);
  const temporary = `${path}.${source.writtenAt}-${Math.random().toString(36).slice(2)}.tmp`;
  try {
    await files.write(temporary, publishedText(source, session, log));
    await files.move(temporary, path);
  } catch (err) {
    await files.remove(temporary).catch(() => void 0);
    throw err;
  }
}
function publishedSession(files, appHome, source, session, log) {
  if (!appHome) return Promise.resolve(false);
  return publishSession(files, appHome, source, session, log).then(
    () => true,
    (err) => {
      log(`Herdr publish failed: ${err instanceof Error ? err.message : String(err)}`);
      return false;
    }
  );
}
async function unpublishSession(files, appHome, sessionId) {
  await Promise.all([
    files.remove(publishedSessionPath(appHome, sessionId)),
    files.removeFolder(pressFolder(appHome, sessionId))
  ]);
}

// ../node-host/atomic-write.ts
import { mkdir, rename, rm, unlink, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
async function ensurePrivateDir(dir) {
  await mkdir(dir, { recursive: true, mode: 448 });
}
async function writePrivateFile(path, text2) {
  await ensurePrivateDir(dirname(path));
  await writeFile(path, text2, { mode: 384 });
}
async function removeFile(path) {
  await rm(path, { force: true });
}
var tmpCount = 0;
async function atomicWritePrivateFile(path, text2, tag = `${process.pid}-${++tmpCount}`) {
  const tmp = `${path}.${tag}.tmp`;
  await ensurePrivateDir(dirname(path));
  try {
    await writeFile(tmp, text2, { mode: 384 });
    await rename(tmp, path);
  } catch (error) {
    await unlink(tmp).catch(() => void 0);
    throw error;
  }
}
var nodePublishFiles = {
  write: writePrivateFile,
  move: (from, to) => rename(from, to),
  remove: removeFile,
  removeFolder: (path) => rm(path, { recursive: true, force: true })
};

// ../node-host/herdr-log.ts
import { appendFile, stat, writeFile as writeFile2 } from "node:fs/promises";
import { join as join2 } from "node:path";
var HERDR_LOG_BYTES = 64 * 1024;
function herdrLog(dir) {
  const path = join2(dir, "herdr.log");
  return (text2) => void (async () => {
    const size = await stat(path).then(
      (s) => s.size,
      () => 0
    );
    const line = `${(/* @__PURE__ */ new Date()).toISOString()} ${text2}
`;
    await ensurePrivateDir(dir);
    await (size > HERDR_LOG_BYTES ? writeFile2(path, line, { mode: 384 }) : appendFile(path, line, { mode: 384 }));
  })().catch(() => void 0);
}

// ../node-host/lock.ts
import { execFileSync } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { lstat, mkdir as mkdir2, readdir as readdir2, readlink, realpath, rename as rename2, rmdir, symlink, unlink as unlink2 } from "node:fs/promises";
import { basename as basename2, dirname as dirname2, isAbsolute, join as join3, resolve } from "node:path";
var LOCK_WAIT_MS = 1e4;
var LOCK_CHILD = "held";
var sleep = (ms) => new Promise((resolve2) => setTimeout(resolve2, ms));
var LockBusyError = class extends Error {
};
var bootSession = null;
var ownIdentity = null;
function lockOwner(suffix) {
  const match = /^(\d+)-[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}(?:-([a-f\d]{32}))?$/.exec(suffix);
  const pid = Number(match?.[1]);
  return Number.isSafeInteger(pid) && pid > 0 ? { pid, identity: match?.[2] ?? null } : null;
}
function processIdentity(pid) {
  if (pid === process.pid && ownIdentity) return ownIdentity;
  try {
    const options = {
      encoding: "utf8",
      env: { ...process.env, LC_ALL: "C", TZ: "UTC" },
      stdio: "pipe",
      timeout: 1e3
    };
    const isLinux = process.platform === "linux";
    const boot = bootSession ?? (isLinux ? readFileSync("/proc/sys/kernel/random/boot_id", "utf8") : execFileSync("/usr/sbin/sysctl", ["-n", "kern.bootsessionuuid"], options)).trim();
    const started = isLinux ? linuxStartTime(pid) : execFileSync("/bin/ps", ["-p", String(pid), "-o", "lstart="], options).trim();
    if (!boot || !started) return null;
    bootSession = boot;
    const identity = createHash("sha256").update(boot).update("\0").update(started).digest("hex").slice(0, 32);
    if (pid === process.pid) ownIdentity = identity;
    return identity;
  } catch {
    return null;
  }
}
function linuxStartTime(pid) {
  const stat2 = readFileSync(`/proc/${pid}/stat`, "utf8");
  return stat2.slice(stat2.lastIndexOf(")") + 2).split(" ")[19] ?? "";
}
function isLive(owner, generation, observedLiveAt) {
  try {
    process.kill(owner.pid, 0);
  } catch (err) {
    return err.code !== "ESRCH";
  }
  if (owner.identity === null) return true;
  const checkedAt = observedLiveAt.get(generation);
  if (checkedAt !== void 0 && Date.now() - checkedAt < 250) return true;
  const identity = processIdentity(owner.pid);
  if (identity !== null && identity !== owner.identity) return false;
  observedLiveAt.set(generation, Date.now());
  return true;
}
async function lockTarget(path) {
  return readlink(path).catch((err) => {
    if (err.code === "ENOENT" || err.code === "EINVAL") return null;
    throw err;
  });
}
async function removeOwnedLock(path, target, owner, source) {
  const identity = processIdentity(process.pid);
  const claimed = `${owner}.recover-${process.pid}-${randomUUID()}${identity ? `-${identity}` : ""}`;
  const isDirectory = await lstat(source).then(
    (s) => s.isDirectory(),
    (err) => {
      if (err.code === "ENOENT") return false;
      throw err;
    }
  );
  if (!isDirectory) return false;
  try {
    await rename2(source, claimed);
  } catch (err) {
    if (err.code === "ENOENT") return false;
    throw err;
  }
  if (await lockTarget(path) === target) await unlink2(path);
  await rmdir(claimed);
  return true;
}
async function recoverLock(path, observedLiveAt) {
  const target = await lockTarget(path);
  if (!target || !isAbsolute(target)) return false;
  const owner = basename2(target) === LOCK_CHILD ? dirname2(target) : target;
  if (target !== owner && target !== join3(owner, LOCK_CHILD)) return false;
  const prefix = `${basename2(path)}.owner-`;
  if (!basename2(owner).startsWith(prefix)) return false;
  if (await realpath(dirname2(owner)).catch(() => null) !== dirname2(path)) return false;
  const holder = lockOwner(basename2(owner).slice(prefix.length));
  if (!holder || isLive(holder, owner, observedLiveAt)) return false;
  if (await removeOwnedLock(path, target, owner, owner)) return true;
  const recoverPrefix = `${basename2(owner)}.recover-`;
  const entries = await readdir2(dirname2(path));
  for (const entry of entries) {
    if (!entry.startsWith(recoverPrefix)) continue;
    const recovering = lockOwner(entry.slice(recoverPrefix.length));
    if (!recovering || isLive(recovering, entry, observedLiveAt)) continue;
    if (await removeOwnedLock(path, target, owner, join3(dirname2(path), entry))) return true;
  }
  return false;
}
async function withLock(path, fn, waitMs = LOCK_WAIT_MS) {
  path = resolve(path);
  await mkdir2(dirname2(path), { recursive: true });
  path = join3(await realpath(dirname2(path)), basename2(path));
  const identity = processIdentity(process.pid);
  const owner = `${path}.owner-${process.pid}-${randomUUID()}${identity ? `-${identity}` : ""}`;
  const target = join3(owner, LOCK_CHILD);
  await mkdir2(owner);
  const until = Date.now() + waitMs;
  const observedLiveAt = /* @__PURE__ */ new Map();
  try {
    for (; ; ) {
      try {
        await symlink(target, path);
        break;
      } catch (err) {
        if (err.code !== "EEXIST") throw err;
        if (await recoverLock(path, observedLiveAt)) continue;
        if (Date.now() > until) throw new LockBusyError(`Timed out waiting for ${path}`);
        await sleep(15);
      }
    }
    return await fn();
  } finally {
    await removeOwnedLock(path, target, owner, owner);
  }
}

// src/run.ts
import { spawn } from "node:child_process";
var run = (args, { cwd, timeoutMs }) => new Promise((resolve2) => {
  const [file = "", ...rest] = args;
  let stdout = "";
  let stderr = "";
  let isTimedOut = false;
  const child = spawn(file, rest, { cwd, stdio: ["ignore", "pipe", "pipe"] });
  const timer = setTimeout(() => {
    isTimedOut = true;
    child.kill("SIGTERM");
  }, timeoutMs);
  child.stdout.on("data", (d) => stdout += d);
  child.stderr.on("data", (d) => stderr += d);
  child.on("error", (err) => {
    clearTimeout(timer);
    resolve2({ code: UNSTARTABLE_CODE, stdout, stderr: err.message });
  });
  child.on("close", (code) => {
    clearTimeout(timer);
    resolve2({ code: isTimedOut ? TIMED_OUT_CODE : code ?? 1, stdout, stderr });
  });
});

// src/state.ts
import { readFile as readFile2, rm as rm2 } from "node:fs/promises";
import { homedir as homedir2 } from "node:os";
import { join as join4 } from "node:path";

// ../core/domain/session-version.ts
var SESSION_VERSION = 1;
function checkVersion(saved) {
  const version = saved.version ?? 1;
  if (version !== SESSION_VERSION) throw new Error(`Unsupported inbox state version: ${version}`);
}

// src/state.ts
function dataDir(env = process.env) {
  if (env.INBOX_CHAT_DIR) return env.INBOX_CHAT_DIR;
  const state = env.XDG_STATE_HOME || join4(env.HOME || homedir2(), ".local", "state");
  return join4(state, "inbox", "claude-chat");
}
function statePath(dir, sessionId) {
  return join4(dir, "sessions", sessionFile(sessionId));
}
function emptyState(sessionId) {
  return { version: SESSION_VERSION, sessionId, root: "", herdrReportKey: null, ...emptySession() };
}
function upgraded(saved, sessionId) {
  checkVersion(saved);
  return {
    version: SESSION_VERSION,
    sessionId,
    root: saved.root ?? "",
    herdrReportKey: saved.herdrReportKey ?? null,
    ...upgradeSession(saved)
  };
}
async function readState(dir, sessionId) {
  const text2 = await readFile2(statePath(dir, sessionId), "utf8").catch(missingAsNull);
  return text2 === null ? emptyState(sessionId) : upgraded(JSON.parse(text2), sessionId);
}
async function updateState(dir, sessionId, change, now = Date.now) {
  const path = statePath(dir, sessionId);
  return withLock(`${path}.lock`, async () => {
    const current = await readState(dir, sessionId);
    const changed = await change(current);
    if (changed === current) return current;
    const next = pruned(changed, now());
    await atomicWritePrivateFile(path, JSON.stringify(next));
    return next;
  });
}
function claimPath(dir, terminal) {
  if (!/^[\w.-]+$/.test(terminal)) throw new Error(`unsafe terminal id: ${terminal}`);
  return join4(dir, "terminals", `${terminal}.json`);
}
async function readClaim(dir, terminal) {
  const text2 = await readFile2(claimPath(dir, terminal), "utf8").catch(missingAsNull);
  return text2 === null ? null : JSON.parse(text2);
}
async function writeClaim(dir, terminal, claim) {
  await atomicWritePrivateFile(claimPath(dir, terminal), JSON.stringify(claim));
}
async function removeClaim(dir, terminal) {
  await rm2(claimPath(dir, terminal), { force: true });
}

// src/texts.ts
var SERVER = "chat";
var CHAT = {
  ...CLAUDE_CODE2,
  surface: "the inbox pane beside this chat in Herdr",
  band: null,
  findingsIn: "the Finds tab of the inbox pane",
  prsIn: "the PRs tab of the inbox pane",
  recordTool: `mcp__plugin_inbox_${SERVER}__record`,
  closeTool: `mcp__plugin_inbox_${SERVER}__close`,
  intro: "The inbox plugin shows the user what waits on them: your open questions and the tasks only they can do, and your findings, in the inbox pane beside this chat in Herdr. The pane's buttons send the user's answer to you as their next message."
};

// src/publish.ts
var VERSION2 = plugin_default.version;
var HC_TIMEOUT_MS = 5e3;
async function label(target, command, log) {
  for (const hc of target.hc) {
    const r = await run([hc, ...command.slice(1)], { cwd: "/", timeoutMs: HC_TIMEOUT_MS });
    if (r.code === -1) continue;
    if (r.code !== 0) log(`hc label failed (${r.code}): ${r.stderr.trim().slice(0, 200)}`);
    return r.code === 0;
  }
  log("hc label failed: no hc started");
  return false;
}
async function report(dir, sessionId, target, now = Date.now) {
  const log = herdrLog(dir);
  await withLock(`${statePath(dir, sessionId)}.herdr`, async () => {
    const s = await readState(dir, sessionId);
    const at = now();
    const isPublished = await publishedSession(
      nodePublishFiles,
      target.appHome,
      {
        host: "claude-code",
        agent: CHAT.agent,
        sessionId,
        terminal: target.terminal,
        writtenAt: at,
        ...s.root.startsWith("/") ? { projectFolder: s.root } : {},
        version: VERSION2
      },
      s,
      log
    );
    const tokens = herdrTokens(s.ledger, s.stop, sessionView(s, at, SETTLED_MS), []);
    const key = herdrReportKey({ target, tokens, session: isPublished ? sessionId : null });
    if (key === s.herdrReportKey) return;
    if (!await label(target, key.split("\n"), log)) return;
    await updateState(dir, sessionId, (saved) => ({ ...saved, herdrReportKey: key }), now);
  }).catch((err) => log(`report failed: ${err instanceof Error ? err.message : String(err)}`));
}
async function reportEnded(dir, sessionId, target) {
  const log = herdrLog(dir);
  if (target.appHome) await unpublishSession(nodePublishFiles, target.appHome, sessionId).catch(() => void 0);
  const key = herdrReportKey({ target, tokens: CLEARED_TOKENS, session: null });
  await label(target, key.split("\n"), log);
  await updateState(dir, sessionId, (s) => s.herdrReportKey === null ? s : { ...s, herdrReportKey: null }).catch(
    () => void 0
  );
}

// src/hook.ts
function endedTurn(s, at) {
  const ended = turnEnded({ ...s, turn: NO_TURN }, at);
  return {
    ...ended,
    presence: { ...ended.presence, turnsApplied: Math.max(ended.presence.turnsApplied, ended.presence.turnsStarted) },
    overviewTurn: Math.max(ended.overviewTurn, ended.presence.turnsStarted)
  };
}
var context = (event, text2) => text2 ? { hookSpecificOutput: { hookEventName: event, additionalContext: text2 } } : null;
async function handleHook(input, env, chat, dir, now = Date.now) {
  const target = herdrTarget({ ...env, HERDR_PANE_ID: "", HC_TERMINAL_ID: chat.terminal });
  const id = input.session_id;
  if (target?.kind !== "terminal" || !id) return null;
  const terminal = target;
  const update = (fn) => updateState(dir, id, fn, now);
  const claim = async () => {
    const before = await readClaim(dir, terminal.terminal).catch(() => null);
    if (before?.sessionId === id) return false;
    if (before) await reportEnded(dir, before.sessionId, terminal);
    await writeClaim(dir, terminal.terminal, { sessionId: id, chat: chat.chat, cwd: input.cwd ?? "", at: now() });
    return true;
  };
  switch (input.hook_event_name) {
    case "SessionStart": {
      await claim();
      const s = await update((s2) => {
        const base = input.source === "clear" ? cleared(s2) : s2;
        const settled = base.presence.isTurnRunning ? endedTurn(base, now()) : base;
        return { ...settled, root: input.cwd ?? settled.root, herdrReportKey: null };
      });
      await report(dir, id, terminal, now);
      return context("SessionStart", startContext(CHAT, s, input.source));
    }
    case "UserPromptSubmit": {
      const isNew = await claim();
      let notes = [];
      const s = await update((s2) => {
        const r = notePrompt(CHAT, s2, input.prompt ?? "", true);
        notes = r.notes;
        const started = turnStarted(r.state, now());
        return r.sentBy === null ? messageTyped(started, now()) : started;
      });
      await report(dir, id, terminal, now);
      const start = isNew ? startContext(CHAT, s, void 0) : null;
      return context("UserPromptSubmit", [start, ...notes].filter(Boolean).join("\n\n"));
    }
    case "Stop": {
      await update((s) => endedTurn(s, now()));
      await report(dir, id, terminal, now);
      return null;
    }
    case "SessionEnd": {
      await reportEnded(dir, id, terminal);
      const held = await readClaim(dir, terminal.terminal).catch(() => null);
      if (held?.sessionId === id) await removeClaim(dir, terminal.terminal);
      return null;
    }
  }
  return null;
}

// src/hook-main.ts
async function main() {
  const chat = await chatOf(process.env, process.ppid, processCalls(run));
  if (!chat) return;
  let raw = "";
  for await (const chunk of process.stdin) raw += chunk;
  const out = await handleHook(JSON.parse(raw), process.env, chat, dataDir());
  if (out) process.stdout.write(JSON.stringify(out));
}
main().catch(() => process.exit(0));
