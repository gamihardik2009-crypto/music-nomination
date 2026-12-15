const nominationKey = "gsat:nomination:";
const nominationIdPattern = /^[a-f0-9]{32}$/;
const improvementAreas = [
  "Emotional availability",
  "Communication skills",
  "Fear of commitment",
  "The art of apologizing"
];
const byId = id => document.getElementById(id);
let releasePhase = "before";

// Optional integration point. No network requests or user-entered values.
function recordAction(action) {
  const page = certificate ? "certificate" : byId("form-view").hidden ? "share" : "form";
  document.dispatchEvent(new CustomEvent("gsat:action", { detail: { action, page, phase: releasePhase } }));
}

const sampleNomination = {
  recipient: "Maya Lane",
  area: improvementAreas[0]
};

function validText(text, limit) {
  return typeof text === "string" && text.trim().length > 0 && text.length <= limit;
}

function isNomination(value) {
  if (!validText(value?.recipient, 80)) return false;
  if ("area" in value) return improvementAreas.includes(value.area);
  // Earlier V3 nominations included a sender and a personal note.
  return validText(value.sender, 80) && validText(value.message, 400);
}

function createNominationLink(nomination) {
  const { id, recipient, area } = nomination;
  const url = new URL("certificate.html", window.location.href);
  url.searchParams.set("nomination", id);

  // Keep the portable payload in the fragment, outside the HTTP request.
  const bytes = new TextEncoder().encode(JSON.stringify([2, id, recipient, area]));
  const payload = btoa(String.fromCharCode(...bytes))
    .replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
  url.hash = `note=${payload}`;
  return url.href;
}

function readSharedNomination(id) {
  const payload = new URLSearchParams(window.location.hash.slice(1)).get("note");
  if (!payload || payload.length > 6000 || !/^[A-Za-z0-9_-]+$/.test(payload)) return null;

  try {
    const bytes = Uint8Array.from(atob(payload.replaceAll("-", "+").replaceAll("_", "/")), char => char.charCodeAt(0));
    const [version, linkId, ...fields] = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
    if (linkId !== id) return null;
    let nomination;
    if (version === 2) {
      const [recipient, area] = fields;
      nomination = { recipient, area };
    } else if (version === 1) {
      const [sender, recipient, message] = fields;
      nomination = { sender, recipient, message };
    }
    return isNomination(nomination) ? nomination : null;
  } catch {
    return null;
  }
}

function findNomination(id) {
  if (id === "sample") return sampleNomination;
  if (!nominationIdPattern.test(id)) return null;

  if (location.hash) return readSharedNomination(id);

  // Read older browser-only nominations. New links need no persistent storage.
  try {
    const stored = JSON.parse(localStorage.getItem(nominationKey + id));
    if (stored?.id === id && isNomination(stored)) return stored;
  } catch {
    // Storage may be blocked.
  }
  return null;
}

function initializeReleasePrompt() {
  const prompt = document.querySelector(".release-prompt");
  const link = byId("release-link");
  const preview = byId("release-preview");
  const releaseTime = Date.parse(release.releaseAt);
  const phase = new URLSearchParams(location.search).get("release");
  const override = release.demo && (phase === "before" || phase === "after");
  let timer;

  function updatePrompt() {
    clearTimeout(timer);
    const remaining = releaseTime - Date.now();
    const released = override ? phase === "after" : remaining <= 0;
    releasePhase = released ? "after" : "before";
    const url = released ? release.streamUrl : release.preSaveUrl;
    const label = (released ? "Stream " : "Pre-save ") + release.title;
    let hasLink = false;
    try {
      hasLink = new URL(url).protocol === "https:";
    } catch {
      // The campaign may still be waiting for a destination.
    }

    prompt.hidden = !override && !hasLink;
    link.hidden = !hasLink;
    preview.hidden = hasLink || !override;
    if (hasLink) {
      link.href = url;
      link.querySelector("[data-release-label]").textContent = label;
    } else {
      link.removeAttribute("href");
      preview.textContent = label + " link coming soon. Listen to the preview for now.";
    }

    if (remaining > 0 && !override) {
      timer = setTimeout(updatePrompt, Math.min(remaining, 2147483647));
    }
  }

  link.addEventListener("click", () => {
    document.querySelector("audio").pause();
    recordAction("release_click");
  });
  window.addEventListener("pageshow", updatePrompt);
  updatePrompt();
}

// Both sharing paths have a selectable, plain-text fallback for restricted browsers.
function initializeSharing({ share, copy, field, status, message, type }) {
  const label = copy.querySelector("[data-copy-label]");
  const original = label.textContent;
  let timer;
  let request = 0;

  function announce(text, visible = false) {
    status.classList.toggle("visually-hidden", !visible);
    status.textContent = text;
  }

  function reset() {
    request++;
    clearTimeout(timer);
    label.textContent = original;
    copy.classList.remove("copied");
    announce("");
    field.hidden = true;
    if (type === "nomination") showFullLink(false);
    const data = { text: message, url: field.value };
    share.hidden = !navigator.share || (navigator.canShare && !navigator.canShare(data));
    copy.classList.toggle("button-outline", !share.hidden);
  }

  function selectField() {
    if (type === "nomination") showFullLink(true);
    field.hidden = false;
    field.focus();
    field.select();
  }

  field.addEventListener("click", selectField);
  share.addEventListener("click", async () => {
    const current = ++request;
    announce("");
    try {
      await navigator.share({ text: message, url: field.value });
      if (current === request) recordAction(type + "_share");
    } catch (error) {
      if (current === request && error.name !== "AbortError") {
        announce("Sharing is unavailable here. Use the copy button instead.", true);
      }
    }
  });

  copy.addEventListener("click", async () => {
    const current = ++request;
    const wasHidden = field.hidden;
    let copied = false;
    try {
      await navigator.clipboard.writeText(field.value);
      copied = true;
    } catch {
      if (current !== request) return;
      selectField();
      try {
        copied = document.execCommand("copy");
      } catch {
        // Leave the URL selected for manual copying.
      }
    }
    if (current !== request) return;
    if (!copied) {
      announce("Link selected. Copy it from the text field.", true);
      return;
    }
    if (document.activeElement === field) copy.focus();
    if (wasHidden) {
      field.hidden = true;
      if (type === "nomination") showFullLink(false);
    }
    announce("Link copied.");
    recordAction(type + "_copy");
    label.textContent = "Copied";
    copy.classList.add("copied");
    clearTimeout(timer);
    timer = setTimeout(() => {
      label.textContent = original;
      copy.classList.remove("copied");
    }, 2400);
  });
  return reset;
}

function initializeSongCard() {
  const dialog = byId("song-dialog");
  const field = byId("public-url");
  field.value = new URL("./", location.href).href;
  const reset = initializeSharing({
    share: byId("share-public"), copy: byId("copy-public"), field,
    status: byId("song-status"), message: "Good Songs Are Therapy · " + release.artist,
    type: "campaign"
  });

  byId("share-song").addEventListener("click", () => {
    reset();
    dialog.showModal();
  });
  byId("close-dialog").addEventListener("click", () => dialog.close());
  dialog.addEventListener("click", event => {
    if (event.target === dialog) dialog.close();
  });
  dialog.addEventListener("close", reset);
  dialog.querySelector("[download]").addEventListener("click", () => recordAction("story_download"));
}

function showFullLink(visible) {
  const toggle = byId("toggle-link");
  toggle.setAttribute("aria-expanded", String(visible));
  toggle.textContent = visible ? "Hide full link" : "Show full link";
  byId("share-url").hidden = !visible;
}

function setCertificateDownload(nomination) {
  const button = byId("download-certificate");
  const status = byId("download-status");
  status.textContent = "";
  button.disabled = !nomination;
  button.onclick = nomination ? download : null;

  async function download() {
    button.disabled = true;
    status.textContent = "Preparing PDF…";
    try {
      const { createCertificatePdf } = await import("./certificate-pdf.js?v=6");
      const pdf = await createCertificatePdf(nomination, release, document.querySelector(".disclaimer").textContent);
      // A different nomination may have replaced this one while the files loaded.
      if (button.onclick !== download) return;
      const link = document.createElement("a");
      link.href = URL.createObjectURL(pdf);
      link.download = "GSAT-certificate.pdf";
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(link.href), 60000);
      status.textContent = "";
      recordAction("certificate_download");
    } catch {
      if (button.onclick === download) status.textContent = "Couldn’t create the PDF. Please try again.";
    } finally {
      if (button.onclick === download) button.disabled = false;
    }
  }
}

function initializeForm(form) {
  const { recipient, area } = form.elements;
  const fields = [recipient, area];
  for (const choice of improvementAreas) area.add(new Option(choice, choice));
  const formView = byId("form-view");
  const shareView = byId("share-view");
  const linkField = byId("share-url");
  const copyStatus = byId("copy-status");
  const openCertificate = byId("open-certificate");
  const missingMessages = {
    recipient: "Enter their name.",
    area: "Select an area of improvement."
  };

  function validate(field) {
    const value = field.value.trim();
    const error = byId(`${field.id}-error`);
    let feedback = "";

    if ((field.required && !value) || (field === area && !improvementAreas.includes(value))) {
      feedback = missingMessages[field.name];
    } else if (field.maxLength > 0 && value.length > field.maxLength) {
      feedback = `Use ${field.maxLength} characters or fewer.`;
    }

    error.textContent = feedback;
    error.hidden = !feedback;
    if (feedback) field.setAttribute("aria-invalid", "true");
    else field.removeAttribute("aria-invalid");
    return !feedback;
  }

  const resetShare = initializeSharing({
    share: byId("share-nomination"), copy: byId("copy-link"),
    field: linkField, status: copyStatus,
    message: "A song has been prescribed for you.", type: "nomination"
  });

  byId("toggle-link").addEventListener("click", () => {
    showFullLink(linkField.hidden);
    if (!linkField.hidden) linkField.select();
  });
  openCertificate.addEventListener("click", () => document.querySelector("audio").pause());

  for (const field of fields) {
    field.addEventListener("input", () => {
      if (field.hasAttribute("aria-invalid")) validate(field);
    });
  }

  form.addEventListener("submit", event => {
    event.preventDefault();
    const invalid = fields.filter(field => !validate(field));
    if (invalid.length) {
      invalid[0].focus();
      return;
    }

    const randomBytes = crypto.getRandomValues(new Uint8Array(16));
    const id = Array.from(randomBytes, byte => byte.toString(16).padStart(2, "0")).join("");
    const nomination = {
      id,
      recipient: recipient.value.trim(),
      area: area.value
    };

    linkField.value = createNominationLink(nomination);
    openCertificate.href = linkField.value;
    setCertificateDownload(nomination);
    byId("share-recipient").textContent = nomination.recipient;
    byId("share-recipient").classList.toggle("long-name", nomination.recipient.length > 20);
    byId("share-area").textContent = nomination.area;
    resetShare();
    formView.hidden = true;
    shareView.hidden = false;
    shareView.parentElement.setAttribute("aria-labelledby", "share-title");
    byId("share-title").focus();
    recordAction("generated");
  });

  function showForm(startOver) {
    if (startOver) form.reset();
    resetShare();
    linkField.value = "";
    openCertificate.removeAttribute("href");
    setCertificateDownload(null);
    byId("share-recipient").textContent = "";
    byId("share-area").textContent = "";
    shareView.hidden = true;
    formView.hidden = false;
    formView.parentElement.setAttribute("aria-labelledby", "form-title");
    recipient.focus();
    recordAction(startOver ? "start_over" : "edit");
  }

  byId("edit-nomination").addEventListener("click", () => showForm(false));
  byId("start-over").addEventListener("click", () => showForm(true));
  form.querySelector('button[type="submit"]').disabled = false;
}

function renderCertificate(certificate) {
  const id = new URLSearchParams(window.location.search).get("nomination");
  const nomination = findNomination(id);
  const emptyState = byId("empty-state");

  if (!nomination) {
    byId("empty-message").textContent = id
      ? "Ask the sender to use Copy link and resend the complete nomination."
      : "Open the link from the person who sent you a song to see your certificate.";
    document.title = "Nomination unavailable · Good Songs Are Therapy";
    certificate.querySelector("audio").pause();
  } else {
    const recipient = byId("certificate-recipient");
    recipient.textContent = nomination.recipient;
    recipient.classList.toggle("long-name", nomination.recipient.length > 20);
    const hasArea = Boolean(nomination.area);
    byId("therapy-notice").hidden = !hasArea;
    byId("area-label").hidden = !hasArea;
    byId("sender-byline").hidden = hasArea;
    byId("certificate-sender").textContent = nomination.sender ?? "";
    byId("certificate-message").textContent = nomination.area ?? nomination.message;
    document.title = byId("certificate-title").textContent + " · Good Songs Are Therapy";
    if (id !== "sample") recordAction("certificate_open");
  }

  certificate.hidden = !nomination;
  setCertificateDownload(nomination);
  byId("certificate-footer").hidden = !nomination;
  emptyState.hidden = Boolean(nomination);
}

function initializePlayer(player) {
  const audio = player.querySelector("audio");
  const button = player.querySelector("[data-play]");
  const label = player.querySelector("[data-play-text]");
  const status = player.querySelector("[data-audio-status]");
  const progress = player.querySelector("[data-progress]");
  const elapsed = player.querySelector("[data-time]");
  let failed = false;
  let started = false;

  function formatTime(seconds) {
    return Math.floor(seconds / 60) + ":" + String(Math.floor(seconds % 60)).padStart(2, "0");
  }

  function showTime() {
    if (!Number.isFinite(audio.duration) || !audio.duration) return;
    const duration = Math.ceil(audio.duration);
    progress.value = audio.currentTime / audio.duration;
    elapsed.textContent = formatTime(audio.ended ? duration : audio.currentTime) + " / " + formatTime(duration);
    progress.setAttribute("aria-valuetext", elapsed.textContent);
  }

  function updateButton() {
    const playing = !failed && !audio.paused && !audio.ended;
    player.classList.toggle("is-playing", playing);
    player.classList.toggle("has-ended", audio.ended);
    if (failed) label.textContent = "Retry preview";
    else if (audio.ended) label.textContent = "Replay preview";
    else label.textContent = playing ? label.dataset.pauseLabel : label.dataset.playLabel;
  }

  function reportFailure() {
    failed = true;
    player.classList.remove("buffering");
    updateButton();
    status.classList.remove("visually-hidden");
    status.textContent = "Couldn’t load the music. Check your connection and try again.";
  }

  button.addEventListener("click", async () => {
    if (!failed && !audio.paused) {
      audio.pause();
      return;
    }

    status.textContent = "";
    status.classList.add("visually-hidden");
    if (failed || audio.error) {
      failed = false;
      audio.load();
      updateButton();
    }
    try {
      await audio.play();
    } catch (error) {
      if (error.name !== "AbortError") reportFailure();
    }
  });

  for (const event of ["play", "pause", "ended"]) audio.addEventListener(event, updateButton);
  for (const event of ["timeupdate", "durationchange", "ended"]) audio.addEventListener(event, showTime);
  audio.addEventListener("waiting", () => player.classList.add("buffering"));
  audio.addEventListener("playing", () => {
    player.classList.remove("buffering");
    if (!started) recordAction("preview_start");
    started = true;
  });
  audio.addEventListener("ended", () => {
    started = false;
    recordAction("preview_finish");
  });
  audio.addEventListener("error", reportFailure);
  byId("excerpt-description").textContent = release.audioDescription || "";
  audio.src = release.audio;
}

const form = byId("nomination-form");
const certificate = byId("certificate");
for (const element of document.querySelectorAll("[data-artist]")) element.textContent = release.artist;
for (const element of document.querySelectorAll("[data-track-title]")) element.textContent = release.title;
initializeReleasePrompt();
initializeSongCard();
if (form) initializeForm(form);
if (certificate) {
  renderCertificate(certificate);
  window.addEventListener("hashchange", () => renderCertificate(certificate));
}
initializePlayer(document.querySelector("[data-player]"));
