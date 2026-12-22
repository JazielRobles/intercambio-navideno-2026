"use strict";

const hero = document.querySelector("#hero");
const artwork = document.querySelector(".artwork");
const access = document.querySelector("#access");
const claim = document.querySelector("#claim");
const codeEntry = document.querySelector("#code-entry");
const codeInput = document.querySelector("#code");
const codeLabel = document.querySelector("#code-label");
const intro = document.querySelector("#intro");
const help = document.querySelector("#help");
const openButton = document.querySelector("#open-button");
const openLabel = document.querySelector("#open-label");
const formMessage = document.querySelector("#form-message");
const soundButton = document.querySelector("#sound");
const result = document.querySelector("#result");
const recipient = document.querySelector("#recipient");
const greeting = document.querySelector("#result-greeting");
const closeResult = document.querySelector("#close-result");
const canvas = document.querySelector("#confetti");
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
const mobileLayout = matchMedia("(max-width: 730px)");
const envelopes = window.sorteoNavidad ?? [];
const validator = document.querySelector('meta[name="validador"]').content;
const defaultIntro = intro.textContent;
const Audio = window.AudioContext || window.webkitAudioContext;
const decoder = new TextDecoder();
let audio;
let soundEnabled = false;
let confettiFrame;

function decodeCode(value) {
  const code = value.replace(/\s/gu, "").replace(/[‐‑–—]/gu, "-");
  // A 16-byte key leaves two bits in the final Base64url character.
  if (/^[A-Za-z0-9_-]{21}[AQgw]$/u.test(code)) {
    return fromBase64(code.replaceAll("-", "+").replaceAll("_", "/") + "==");
  }

  const hex = code.replaceAll("-", "");
  if (!/^[0-9a-f]{32}$/iu.test(hex)) return null;
  return Uint8Array.from(hex.match(/../gu), (pair) => Number.parseInt(pair, 16));
}

function fromBase64(value) {
  return Uint8Array.from(atob(value), (character) => character.charCodeAt(0));
}

async function openEnvelope(keyBytes) {
  const key = await crypto.subtle.importKey("raw", keyBytes, "AES-GCM", false, ["decrypt"]);

  for (const envelope of envelopes) {
    try {
      const plaintext = await crypto.subtle.decrypt(
        { name: "AES-GCM", iv: fromBase64(envelope.iv) },
        key,
        fromBase64(envelope.data)
      );
      return JSON.parse(decoder.decode(plaintext));
    } catch (error) {
      if (error.name !== "OperationError") throw error;
    }
  }
  return null;
}

async function validateShortCode(code) {
  const response = await fetch(validator, {
    method: "POST",
    headers: { "X-Codigo": code },
    cache: "no-store",
    signal: AbortSignal.timeout?.(9000)
  });
  if (response.status === 404) return { keyBytes: null };
  if (response.status === 429) {
    return { message: "Hubo varios intentos. Espera un momento o abre el enlace personal de tu invitación." };
  }
  if (!response.ok) throw new Error("El validador no está disponible.");
  const { invitation } = await response.json();
  return { keyBytes: decodeCode(invitation) };
}

function showManualCode() {
  codeEntry.hidden = false;
  help.hidden = false;
  intro.textContent = defaultIntro;
}

function setMessage(message = "", kind = "error") {
  formMessage.textContent = message;
  formMessage.dataset.kind = kind;
  formMessage.hidden = message === "";
  if (message && kind === "error") {
    showManualCode();
    codeInput.setAttribute("aria-invalid", "true");
  } else {
    codeInput.removeAttribute("aria-invalid");
  }
}

function setBusy(busy) {
  claim.setAttribute("aria-busy", String(busy));
  codeInput.disabled = busy;
  openButton.disabled = busy;
  openLabel.textContent = busy ? "Abriendo tu regalo…" : "Abrir mi regalo";
}

function updateAudio() {
  if (!soundEnabled || !Audio) return;
  try {
    audio ??= new Audio();
    audio.resume().catch(() => {});
  } catch {
    soundEnabled = false;
    soundButton.setAttribute("aria-pressed", "false");
  }
}

function playChime() {
  if (!soundEnabled || audio?.state !== "running") return;
  const start = audio.currentTime;
  const notes = [523.25, 659.25, 783.99, 1046.5, 1318.51];

  notes.forEach((note, index) => {
    const time = start + index * .105;
    const tone = audio.createOscillator();
    const volume = audio.createGain();
    tone.type = "sine";
    tone.frequency.value = note;
    volume.gain.setValueAtTime(.001, time);
    volume.gain.exponentialRampToValueAtTime(.065, time + .025);
    volume.gain.exponentialRampToValueAtTime(.001, time + .65);
    tone.connect(volume).connect(audio.destination);
    tone.start(time);
    tone.stop(time + .68);
  });
}

function stopConfetti() {
  cancelAnimationFrame(confettiFrame);
  canvas.hidden = true;
}

function celebrate() {
  if (reducedMotion.matches) return;
  stopConfetti();
  const context = canvas.getContext("2d");
  if (!context) return;

  const width = window.innerWidth;
  const height = window.innerHeight;
  const scale = Math.min(window.devicePixelRatio || 1, 2);
  const scene = artwork.getBoundingClientRect();
  const originX = scene.left + scene.width * .5;
  const originY = scene.top + scene.height * .48;
  const colors = ["#b9793f", "#ffefd1", "#db8b78", "#a23748", "#d8ae72", "#a48559"];
  const particles = Array.from({ length: 105 }, (_, index) => {
    const angle = -Math.PI * (.07 + Math.random() * .86);
    const speed = (110 + Math.random() * 430) * Math.min(1, width / 700 + .32);
    return {
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      size: 3 + Math.random() * 7,
      spin: (Math.random() - .5) * 12,
      delay: Math.random() * .46,
      color: colors[index % colors.length]
    };
  });

  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  context.setTransform(scale, 0, 0, scale, 0, 0);
  canvas.hidden = false;
  const start = performance.now();

  function draw(now) {
    const elapsed = (now - start) / 1000;
    if (elapsed > 2.8 || reducedMotion.matches) {
      stopConfetti();
      return;
    }
    context.clearRect(0, 0, width, height);
    for (const particle of particles) {
      const time = elapsed - particle.delay;
      if (time < 0 || time > 2.3) continue;
      const x = originX + particle.vx * time * (1 - .14 * time);
      const y = originY + particle.vy * time + 220 * time * time;
      const flutter = Math.cos(time * particle.spin);
      context.save();
      context.translate(x, y);
      context.rotate(time * particle.spin);
      context.globalAlpha = Math.min(1, (2.3 - time) * 2.5);
      context.fillStyle = particle.color;
      context.fillRect(-particle.size / 2, -particle.size / 2, particle.size, particle.size * (.28 + .62 * Math.abs(flutter)));
      context.restore();
    }
    confettiFrame = requestAnimationFrame(draw);
  }

  confettiFrame = requestAnimationFrame(draw);
}

function reveal({ giver, receiver }) {
  codeInput.blur();
  hero.dataset.stage = "opening";
  if (mobileLayout.matches) {
    artwork.scrollIntoView({ block: "nearest", behavior: reducedMotion.matches ? "auto" : "smooth" });
  }

  function showResult() {
    hero.dataset.stage = "revealed";
    greeting.textContent = giver + ", tu regalo es para";
    recipient.textContent = receiver;
    access.hidden = true;
    result.hidden = false;
    codeInput.value = "";
    setMessage();
    setBusy(false);
    recipient.focus({ preventScroll: true });
    result.scrollIntoView({ block: "nearest", behavior: reducedMotion.matches ? "auto" : "smooth" });
  }

  if (reducedMotion.matches) {
    playChime();
    showResult();
    return;
  }

  window.setTimeout(() => {
    playChime();
    celebrate();
  }, 560);
  window.setTimeout(showResult, 1350);
}

claim.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (openButton.disabled) return;

  const code = codeInput.value.trim();
  const isShortCode = validator && /^[0-9]{6}$/u.test(code);
  const keyBytes = decodeCode(code);
  if (!keyBytes && !isShortCode) {
    setMessage(validator ? "Escribe los seis dígitos de tu invitación o abre tu enlace personal." : "Pega el código completo o abre el enlace que recibiste.");
    codeInput.focus();
    return;
  }

  updateAudio();
  setMessage("Abriendo tu invitación…", "progress");
  setBusy(true);
  try {
    const validation = isShortCode ? await validateShortCode(code) : { keyBytes };
    const assignment = validation.keyBytes && await openEnvelope(validation.keyBytes);
    if (assignment) {
      reveal(assignment);
      return;
    }
    setMessage(validation.message ?? "Ese código no abre ningún regalo. Revisa tu invitación.");
  } catch {
    setMessage("No se pudo abrir el regalo. Inténtalo de nuevo o abre tu enlace personal.");
  }
  setBusy(false);
  codeInput.focus();
});

closeResult.addEventListener("click", () => {
  stopConfetti();
  hero.dataset.stage = "sealed";
  result.hidden = true;
  recipient.textContent = "";
  greeting.textContent = "";
  access.hidden = false;
  showManualCode();
  if (location.hash) history.replaceState(null, "", location.href.split("#")[0]);
  codeInput.focus();
});

codeInput.addEventListener("input", () => setMessage());

soundButton.addEventListener("click", () => {
  soundEnabled = !soundEnabled;
  soundButton.setAttribute("aria-pressed", String(soundEnabled));
  updateAudio();
});

soundButton.hidden = !Audio;
document.querySelector("#participant-count").textContent = envelopes.length + " participantes";

if (validator) {
  codeLabel.textContent = "Tu código de 6 dígitos";
  codeInput.inputMode = "numeric";
}

const inviteCode = new URLSearchParams(location.hash.slice(1)).get("codigo");
if (inviteCode && decodeCode(inviteCode)) {
  codeInput.value = inviteCode;
  codeEntry.hidden = true;
  help.hidden = true;
  intro.textContent = "Tu invitación está lista. Abre el regalo para ver a quién te tocó.";
}

window.addEventListener("hashchange", () => location.reload());

if (!envelopes.length) {
  setMessage("El sorteo todavía no está disponible.");
} else if (!window.crypto?.subtle) {
  setMessage("Abre el enlace HTTPS de la invitación para participar.");
} else {
  openButton.disabled = false;
}
