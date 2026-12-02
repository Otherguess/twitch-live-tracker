const $ = id => document.getElementById(id);
const isMac = navigator.platform.startsWith("Mac");
document.documentElement.classList.toggle("mac", isMac);
const offlineHeadingObserver = new IntersectionObserver(entries => {
  for (const entry of entries) {
    entry.target.classList.toggle("fully-visible", entry.intersectionRatio >= 1);
  }
}, { root: $("content"), threshold: 1 });
const pairSizeObserver = new ResizeObserver(() => {
  const main = $("content");
  const cards = main.querySelectorAll(":scope > .card:nth-child(-n+2)");
  if (cards.length === 2) {
    const height = cards[0].getBoundingClientRect().height + cards[1].getBoundingClientRect().height;
    main.style.setProperty("--pair-height", height + "px");
  }
});
const clean = l => l.trim().toLowerCase().replace(/^(?:https?:\/\/)?(?:www\.)?twitch\.tv\//, "").replace(/[/?#].*$/, "").replace(/^@/, "");

let durationFormats;

function fmtUptime(t) {
  const parts = [...String(t).matchAll(/(\d+)\s*(day|hour|minute|second)/g)]
    .slice(0, 2).map(m => durationFormats[m[2]].format(Number(m[1])));
  return parts.join(" ");
}

function streamUptime(stream) {
  const started = Date.parse(stream.startedAt);
  if (!Number.isFinite(started)) return fmtUptime(stream.uptime);
  const seconds = Math.max(0, Math.floor((Date.now() - started) / 1000));
  const minutes = Math.floor(seconds / 60);
  const hours = Math.floor(minutes / 60);
  if (hours >= 24) return durationFormats.day.format(Math.floor(hours / 24)) + " " + durationFormats.hour.format(hours % 24);
  if (hours) return durationFormats.hour.format(hours) + " " + durationFormats.minute.format(minutes % 60);
  return minutes ? durationFormats.minute.format(minutes) : durationFormats.second.format(seconds);
}

function removeButton(login) {
  const button = document.createElement("button");
  button.type = "button";
  button.dataset.rm = login;
  button.textContent = "×";
  button.title = message("removeChannel", login);
  button.setAttribute("aria-label", button.title);
  return button;
}

function emptyState(icon, text, detail) {
  const box = document.createElement("div");
  box.className = "empty";
  const symbol = document.createElement("span");
  symbol.className = "big";
  symbol.textContent = icon;
  box.append(symbol, text);
  if (detail) box.append(document.createElement("br"), detail);
  return box;
}

const cardTemplate = document.createElement("template");
cardTemplate.innerHTML = `
  <div class="card">
    <a class="stream-link" target="_blank">
      <div class="thumb"><img alt="">
        <span class="badge live"></span><span class="badge view"></span><span class="badge up"></span>
      </div>
      <div class="info"><div class="name"></div><div class="game"></div><div class="ttl"></div></div>
    </a>
    <button type="button" data-preview></button>
  </div>`;

function streamCard(stream) {
  const card = cardTemplate.content.firstElementChild.cloneNode(true);
  const { login } = stream;
  const encoded = encodeURIComponent(login);
  card.querySelector("a").href = "https://twitch.tv/" + encoded;
  const preview = card.querySelector(".thumb");
  preview.id = "preview-" + login;
  preview.querySelector("img").src = `https://static-cdn.jtvnw.net/previews-ttv/live_user_${encoded}-440x248.jpg?t=${Math.floor(Date.now() / 60000)}`;
  card.querySelector(".live").textContent = message("liveBadge");
  const viewers = card.querySelector(".view");
  if (stream.viewers == null) viewers.remove();
  else viewers.textContent = "👁 " + numberFormat.format(stream.viewers);
  const uptime = card.querySelector(".up");
  uptime.textContent = streamUptime(stream);
  if (!uptime.textContent) uptime.remove();

  if (stream.logo) {
    const logo = document.createElement("img");
    logo.className = "channel-logo";
    logo.src = stream.logo;
    logo.alt = "";
    logo.addEventListener("error", () => logo.remove(), { once: true });
    card.querySelector(".info").prepend(logo);
  }
  card.querySelector(".name").textContent = login;
  const game = card.querySelector(".game");
  game.textContent = stream.game ?? "";
  game.dataset.emptyLabel = message("noGame");
  const title = card.querySelector(".ttl");
  title.title = title.textContent = stream.title ?? "";
  title.dataset.emptyLabel = message("noTitle");
  const toggle = card.querySelector("[data-preview]");
  toggle.dataset.preview = login;
  toggle.setAttribute("aria-controls", preview.id);
  card.append(removeButton(login));
  return card;
}

function offlineChip(login) {
  const chip = document.createElement("span");
  chip.className = "chip";
  const link = document.createElement("a");
  link.href = "https://twitch.tv/" + encodeURIComponent(login);
  link.target = "_blank";
  const label = document.createElement("span");
  label.textContent = login;
  link.append(label);
  chip.append(link, removeButton(login));
  return chip;
}

function sizeChipLabels(labels) {
  if (!labels.length) return;
  const context = document.createElement("canvas").getContext("2d");
  if (!context) return;
  const style = getComputedStyle(labels[0]);
  const inkHeight = parseFloat(style.getPropertyValue("--chip-ink-height"));
  context.font = `100px ${style.fontFamily}`;
  const reference = isMac || navigator.platform.startsWith("Win") ? context.measureText("etoiles") : null;
  for (const label of labels) {
    const metrics = reference ?? context.measureText(label.textContent);
    const ascent = metrics.actualBoundingBoxAscent;
    const descent = metrics.actualBoundingBoxDescent;
    if (ascent + descent <= 0) continue;
    const scale = inkHeight / (ascent + descent);
    label.style.fontSize = (100 * scale) + "px";
    const offset = (ascent - descent - metrics.fontBoundingBoxAscent + metrics.fontBoundingBoxDescent) / 2;
    label.style.top = (offset * scale) + "px";
  }
}

function setPreviewExpanded(button, expanded) {
  const label = message(expanded ? "collapsePreview" : "expandPreview", button.dataset.preview);
  button.setAttribute("aria-expanded", String(expanded));
  button.setAttribute("aria-label", label);
  button.title = label;
  button.textContent = expanded ? "−" : "+";
}

let renderRevision = 0;
async function render() {
  const revision = ++renderRevision;
  const state = await extensionApi.storage.local.get(["channels", "streams", "offline", "error", "updatedAt", "language"]);
  const locale = await getLocalization(state.language);
  if (revision !== renderRevision) return;
  if (localizeDocument(locale)) {
    durationFormats = Object.fromEntries(["day", "hour", "minute", "second"].map(unit =>
      [unit, new Intl.NumberFormat(locale.format, { style: "unit", unit, unitDisplay: "narrow" })]
    ));
  }
  if ($("trackerView").inert) return;
  const { error, updatedAt } = state;
  const followed = new Set(state.channels ?? []);
  const streams = (state.streams ?? [])
    .filter(stream => followed.has(stream.login))
    .sort((a, b) => (Date.parse(b.startedAt) || 0) - (Date.parse(a.startedAt) || 0));
  const offline = (state.offline ?? []).filter(login => followed.has(login)).sort(compareLogins);
  const main = $("content");
  offlineHeadingObserver.disconnect();
  pairSizeObserver.disconnect();
  main.style.removeProperty("--pair-height");
  $("count").textContent = streams.length ? message("liveCount", numberFormat.format(streams.length)) : "";

  if (error === "SERVICE_UNAVAILABLE") {
    main.replaceChildren(emptyState("⚠️", message("serviceUnavailable"), message("retryLater")));
    return;
  }
  if (!updatedAt) {
    main.replaceChildren(emptyState("⏳", message("loading")));
    return;
  }

  const content = document.createDocumentFragment();
  for (const stream of streams) content.append(streamCard(stream));
  if (!streams.length) content.append(emptyState("😴", message("nobodyLive")));
  if (offline.length) {
    const heading = document.createElement("div");
    heading.className = "section offline-heading";
    heading.textContent = message("offline");
    const chips = document.createElement("div");
    chips.className = "chips";
    for (const login of offline) chips.append(offlineChip(login));
    content.append(heading, chips);
  }
  main.replaceChildren(content);
  sizeChipLabels(main.querySelectorAll(".chip a span"));
  if (streams.length >= 2) {
    pairSizeObserver.observe(main.children[0]);
    pairSizeObserver.observe(main.children[1]);
  }
  const offlineHeading = main.querySelector(".offline-heading");
  if (offlineHeading) offlineHeadingObserver.observe(offlineHeading);

  for (const button of main.querySelectorAll("[data-preview]")) {
    const key = "compact:" + button.dataset.preview;
    setPreviewExpanded(button, localStorage.getItem(key) === null);
    button.onclick = () => {
      const expand = button.getAttribute("aria-expanded") === "false";
      if (expand) localStorage.removeItem(key);
      else localStorage.setItem(key, "1");
      setPreviewExpanded(button, expand);
    };
  }

  main.querySelectorAll("[data-rm]").forEach(b => b.onclick = async () => {
    const { channels = [] } = await extensionApi.storage.local.get("channels");
    await extensionApi.storage.local.set({ channels: channels.filter(c => c !== b.dataset.rm) });
    localStorage.removeItem("compact:" + b.dataset.rm);
    extensionApi.runtime.sendMessage({ type: "refresh" });
  });
}

$("opts").onclick = () => {
  $("trackerView").inert = true;
  $("settingsView").hidden = false;
  $("settingsFrame").src = "options.html#popup";
  $("back").focus();
};
$("back").onclick = () => {
  $("settingsView").hidden = true;
  $("settingsFrame").removeAttribute("src");
  $("trackerView").inert = false;
  $("opts").focus();
  render();
};
$("addForm").onsubmit = async e => {
  e.preventDefault();
  const name = clean($("addInput").value);
  if (!/^[a-z0-9_]{1,25}$/.test(name)) return;
  const { channels = [] } = await extensionApi.storage.local.get("channels");
  if (!channels.includes(name)) await extensionApi.storage.local.set({ channels: [...channels, name] });
  $("addInput").value = "";
  extensionApi.runtime.sendMessage({ type: "refresh" });
};
extensionApi.storage.onChanged.addListener(render);
render();
extensionApi.runtime.sendMessage({ type: "refresh" });
