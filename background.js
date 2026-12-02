importScripts("i18n.js");

const IVR_USERS = "https://api.ivr.fi/v2/twitch/user";
const BATCH_SIZE = 25;
const REQUEST_TIMEOUT_MS = 8000;

async function checkBatch(logins) {
  const url = new URL(IVR_USERS);
  url.searchParams.set("login", logins.join(","));
  const response = await fetch(url, { cache: "no-store", credentials: "omit", signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) });
  if (!response.ok) throw new Error("HTTP_" + response.status);
  const users = await response.json();
  if (!Array.isArray(users)) throw new Error("INVALID_RESPONSE");
  const results = new Map();
  for (const { login, banned, stream, logo } of users) {
    if (banned) continue;
    if (stream === null) results.set(login, { login, live: false });
    else if (stream?.id) results.set(login, {
      login, live: true, title: stream.title, game: stream.game?.displayName,
      viewers: Number.isFinite(stream.viewersCount) ? stream.viewersCount : null,
      startedAt: stream.createdAt,
      logo: typeof logo === "string" && logo.startsWith("https://static-cdn.jtvnw.net/") ? logo : null
    });
  }
  return results;
}

async function poll() {
  const { channels = [] } = await chrome.storage.local.get("channels");
  // IVR refuse tout le lot si un pseudo commence par un souligné.
  const logins = channels.filter(login => !login.startsWith("_"));
  const requests = [];
  for (let i = 0; i < logins.length; i += BATCH_SIZE) {
    requests.push(checkBatch(logins.slice(i, i + BATCH_SIZE)));
  }
  const batches = await Promise.allSettled(requests);
  const results = new Map();
  for (const batch of batches) {
    if (batch.status === "fulfilled") {
      for (const [login, result] of batch.value) results.set(login, result);
    }
  }
  const state = await chrome.storage.local.get(["channels", "knownLive", "notify", "language"]);
  if (JSON.stringify(channels) !== JSON.stringify(state.channels ?? [])) return false;
  const { knownLive, notify = true } = state;

  const streams = [], offline = [], failed = [];
  for (const login of channels) {
    const result = results.get(login);
    if (!result) failed.push(login);
    else if (result.live) streams.push(result);
    else offline.push(login);
  }

  if (batches.length && batches.every(batch => batch.status === "rejected")) {
    await chrome.storage.local.set({ error: "SERVICE_UNAVAILABLE" });
    chrome.action.setBadgeBackgroundColor({ color: "#d33" });
    chrome.action.setBadgeText({ text: "!" });
    return true;
  }

  const liveLogins = streams.map(s => s.login);
  // Les chaînes en échec gardent leur état précédent pour éviter de fausses notifications
  const keep = (knownLive || []).filter(l => failed.includes(l));
  if (knownLive && notify) {
    const { message } = await getLocalization(state.language);
    for (const s of streams.filter(s => !knownLive.includes(s.login))) {
      chrome.notifications.create("live-" + s.login, {
        type: "basic",
        iconUrl: "icons/icon128.png",
        title: message("liveAlertTitle", s.login),
        message: [s.game, s.title].filter(Boolean).join(" — ") || message("streamStarted"),
        contextMessage: message("clickToWatch"),
        priority: 2
      });
    }
  }
  await chrome.storage.local.set({
    knownLive: [...liveLogins, ...keep], streams,
    offline, failed, error: null, updatedAt: Date.now()
  });
  chrome.action.setBadgeBackgroundColor({ color: "#18181B" });
  chrome.action.setBadgeText({ text: streams.length ? String(streams.length) : "" });
  return true;
}

let pendingRefresh;
function refresh() {
  if (!pendingRefresh) {
    pendingRefresh = (async () => {
      while (!(await poll())) {
        // La liste a changé pendant la requête. Reprendre avec la nouvelle liste.
      }
    })().finally(() => { pendingRefresh = undefined; });
  }
  return pendingRefresh;
}

function schedule() { chrome.alarms.create("poll", { periodInMinutes: 0.5 }); }

chrome.runtime.onInstalled.addListener(async () => {
  schedule();
  await refresh();
});
chrome.runtime.onStartup.addListener(() => { schedule(); refresh(); });
chrome.alarms.onAlarm.addListener(a => { if (a.name === "poll") refresh(); });
chrome.notifications.onClicked.addListener(id => {
  if (id.startsWith("live-")) chrome.tabs.create({ url: "https://twitch.tv/" + id.slice(5) });
});
async function sendTestNotification(send) {
  const { language } = await chrome.storage.local.get("language");
  const { message } = await getLocalization(language);
  chrome.notifications.create({
    type: "basic", iconUrl: "icons/icon128.png", title: message("testAlertTitle"),
    message: message("testAlertMessage"), priority: 2
  }, id => {
    const error = chrome.runtime.lastError;
    send(id && !error ? { ok: true } : {
      ok: false, error: error?.message || message("createFailed")
    });
  });
}

chrome.runtime.onMessage.addListener((msg, _s, send) => {
  if (msg.type === "refresh") refresh().then(() => send({ ok: true }), () => send({ ok: false }));
  if (msg.type === "test") sendTestNotification(send).catch(error => send({ ok: false, error: error.message }));
  return msg.type === "refresh" || msg.type === "test";
});
