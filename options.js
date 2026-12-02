const $ = id => document.getElementById(id);
const clean = line => line.trim().toLowerCase().replace(/^(?:https?:\/\/)?(?:www\.)?twitch\.tv\//, "").replace(/[/?#].*$/, "").replace(/^@/, "");
const flash = t => { $("status").textContent = t; setTimeout(() => $("status").textContent = "", 2500); };
const settings = document.querySelector(".wrap");
function limitListHeight() {
  const list = $("list");
  const otherContentHeight = settings.getBoundingClientRect().height - list.getBoundingClientRect().height;
  const available = Math.floor(document.documentElement.clientHeight - otherContentHeight);
  list.style.maxHeight = Math.max(0, available) + "px";
}
if (window.frameElement && location.hash === "#popup") {
  document.documentElement.classList.add("in-popup");
} else {
  limitListHeight();
  new ResizeObserver(limitListHeight).observe(settings);
  window.addEventListener("resize", limitListHeight);
}

const inExtension = Boolean(extensionApi?.runtime?.id);
const openOptionsHint = "Ouvre les options de Twitch Live Tracker depuis la page Extensions de ton navigateur.";
let languageRevision = 0;
async function showLanguage(preference) {
  const revision = ++languageRevision;
  const locale = await getLocalization(preference);
  if (revision !== languageRevision) return;
  localizeDocument(locale);
  $("language").value = Object.hasOwn(languageNames, preference) ? preference : "auto";
  $("status").textContent = "";
  $("test-status").textContent = "";
}
if (inExtension) {
  for (const [value, name] of Object.entries(languageNames)) {
    const option = new Option(name, value);
    option.lang = value;
    $("language").add(option);
  }
  extensionApi.storage.local.get(["channels", "notify", "language"]).then(async ({ channels = [], notify = true, language }) => {
    await showLanguage(language);
    $("list").value = [...channels].sort(compareLogins).join("\n");
    $("notify").checked = notify;
    $("language").disabled = false;
  });
  $("language").onchange = () => extensionApi.storage.local.set({ language: $("language").value });
  extensionApi.storage.onChanged.addListener((changes, area) => {
    if (area === "local" && changes.language) showLanguage(changes.language.newValue);
  });
} else {
  $("save").disabled = $("notify").disabled = true;
  $("test-status").textContent = openOptionsHint;
}
$("save").onclick = async () => {
  const logins = $("list").value.split("\n").map(clean).filter(l => /^[a-z0-9_]{1,25}$/.test(l));
  const channels = [...new Set(logins)].sort(compareLogins);
  await extensionApi.storage.local.set({ channels, knownLive: null, streams: [], offline: [], failed: [] });
  $("list").value = channels.join("\n");
  flash(message("channelsSaved", numberFormat.format(channels.length)));
  extensionApi.runtime.sendMessage({ type: "refresh" });
};
$("notify").onchange = () => extensionApi.storage.local.set({ notify: $("notify").checked });
$("test").onclick = async () => {
  const status = $("test-status");
  if (!inExtension) {
    status.textContent = openOptionsHint;
    return;
  }
  $("test").disabled = true;
  status.textContent = "";
  try {
    const result = await extensionApi.runtime.sendMessage({ type: "test" });
    if (!result?.ok) throw new Error(result?.error || message("serviceNoResponse"));
  } catch (error) {
    status.textContent = message("sendFailed", error.message);
  } finally {
    $("test").disabled = false;
  }
};
