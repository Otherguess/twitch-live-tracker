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
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;" }[c]));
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
  const label = esc(message("removeChannel", login));
  return `<button type="button" data-rm="${esc(login)}" title="${label}" aria-label="${label}">×</button>`;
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
  const state = await chrome.storage.local.get(["channels", "streams", "offline", "error", "updatedAt", "language"]);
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
    main.innerHTML = `<div class="empty"><span class="big">⚠️</span>${esc(message("serviceUnavailable"))}<br>${esc(message("retryLater"))}</div>`;
    return;
  }
  if (!updatedAt) { main.innerHTML = `<div class="empty"><span class="big">⏳</span>${esc(message("loading"))}</div>`; return; }

  let html = streams.length ? streams.map(s => {
    const thumb = `https://static-cdn.jtvnw.net/previews-ttv/live_user_${encodeURIComponent(s.login)}-440x248.jpg?t=${Math.floor(Date.now() / 60000)}`;
    const up = streamUptime(s);
    return `<div class="card"><a class="stream-link" target="_blank" href="https://twitch.tv/${esc(s.login)}">
      <div id="preview-${esc(s.login)}" class="thumb"><img src="${esc(thumb)}" alt="">
        <span class="badge live">${esc(message("liveBadge"))}</span>
        ${s.viewers != null ? `<span class="badge view">👁 ${numberFormat.format(s.viewers)}</span>` : ""}
        ${up ? `<span class="badge up">${esc(up)}</span>` : ""}</div>
      <div class="info">
        ${s.logo ? `<img class="channel-logo" src="${esc(s.logo)}" alt="">` : ""}
        <div class="name">${esc(s.login)}</div>
        <div class="game" data-empty-label="${esc(message("noGame"))}">${esc(s.game)}</div>
        <div class="ttl" data-empty-label="${esc(message("noTitle"))}" title="${esc(s.title)}">${esc(s.title)}</div></div></a>
      <button type="button" data-preview="${esc(s.login)}" aria-controls="preview-${esc(s.login)}"></button>
      ${removeButton(s.login)}</div>`;
  }).join("") : `<div class="empty"><span class="big">😴</span>${esc(message("nobodyLive"))}</div>`;

  const chip = l => `<span class="chip"><a target="_blank" href="https://twitch.tv/${esc(l)}"><span>${esc(l)}</span></a>${removeButton(l)}</span>`;
  if (offline.length) html += `<div class="section offline-heading">${esc(message("offline"))}</div><div class="chips">${offline.map(chip).join("")}</div>`;
  main.innerHTML = html;
  sizeChipLabels(main.querySelectorAll(".chip a span"));
  if (streams.length >= 2) {
    pairSizeObserver.observe(main.children[0]);
    pairSizeObserver.observe(main.children[1]);
  }
  const offlineHeading = main.querySelector(".offline-heading");
  if (offlineHeading) offlineHeadingObserver.observe(offlineHeading);

  for (const logo of main.querySelectorAll(".channel-logo")) {
    logo.addEventListener("error", () => logo.remove(), { once: true });
  }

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
    const { channels = [] } = await chrome.storage.local.get("channels");
    await chrome.storage.local.set({ channels: channels.filter(c => c !== b.dataset.rm) });
    localStorage.removeItem("compact:" + b.dataset.rm);
    chrome.runtime.sendMessage({ type: "refresh" });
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
  const { channels = [] } = await chrome.storage.local.get("channels");
  if (!channels.includes(name)) await chrome.storage.local.set({ channels: [...channels, name] });
  $("addInput").value = "";
  chrome.runtime.sendMessage({ type: "refresh" });
};
chrome.storage.onChanged.addListener(render);
render();
chrome.runtime.sendMessage({ type: "refresh" });
