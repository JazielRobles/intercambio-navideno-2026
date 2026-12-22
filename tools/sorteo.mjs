import { randomBytes, randomInt, webcrypto } from "node:crypto";
import { access, mkdir, readFile, unlink, writeFile } from "node:fs/promises";

const privateDirectory = new URL("../privado/", import.meta.url);
const namesFile = new URL("participantes.txt", privateDirectory);
const codesFile = new URL("codigos.json", privateDirectory);
const invitationsFile = new URL("invitaciones.txt", privateDirectory);
const drawFile = new URL("../docs/sorteo.js", import.meta.url);

function shuffle(items) {
  const shuffled = [...items];
  for (let index = shuffled.length - 1; index > 0; index -= 1) {
    const other = randomInt(index + 1);
    [shuffled[index], shuffled[other]] = [shuffled[other], shuffled[index]];
  }
  return shuffled;
}

function drawRecipients(names) {
  let recipients;
  do {
    recipients = shuffle(names);
  } while (recipients.some((name, index) => name === names[index]));
  return recipients;
}

async function seal(giver, receiver, keyBytes) {
  const iv = randomBytes(12);
  const key = await webcrypto.subtle.importKey("raw", keyBytes, "AES-GCM", false, ["encrypt"]);
  const payload = Buffer.from(JSON.stringify({ giver, receiver }), "utf8");
  const padded = Buffer.alloc(256, 0x20);
  if (payload.length > padded.length) throw new Error("Uno de los nombres es demasiado largo.");
  payload.copy(padded);
  const data = await webcrypto.subtle.encrypt({ name: "AES-GCM", iv }, key, padded);
  return { iv: iv.toString("base64"), data: Buffer.from(data).toString("base64") };
}

async function generate() {
  const drawExists = await access(drawFile).then(() => true, (error) => {
    if (error.code === "ENOENT") return false;
    throw error;
  });
  if (drawExists) throw new Error("Ya existe un sorteo. Conserva el archivo público y los códigos que corresponden a ese sorteo.");

  const names = (await readFile(namesFile, "utf8")).split(/\r?\n/u).map((name) => name.trim()).filter(Boolean);
  if (names.length < 2 || new Set(names.map((name) => name.normalize("NFC").toLocaleLowerCase("es"))).size !== names.length) {
    throw new Error("La lista debe tener dos o más nombres distintos.");
  }
  const recipients = drawRecipients(names);
  const codes = [];
  const envelopes = [];
  const usedCodes = new Set();

  for (const [index, name] of names.entries()) {
    let bytes;
    let code;
    do {
      bytes = randomBytes(16);
      code = bytes.toString("base64url");
    } while (usedCodes.has(code));

    usedCodes.add(code);
    codes.push({ name, code });
    envelopes.push(await seal(name, recipients[index], bytes));
  }

  await writeFile(codesFile, JSON.stringify(codes, null, 2) + "\n", { flag: "wx", mode: 0o600 });
  try {
    await writeFile(drawFile, "window.sorteoNavidad = " + JSON.stringify(shuffle(envelopes), null, 2) + ";\n", { flag: "wx" });
  } catch (error) {
    await unlink(codesFile);
    throw error;
  }
  await writeInvitations();
  console.log("Sorteo generado para " + names.length + " participantes.");
}

async function writeInvitations(siteAddress, useShortCodes = false) {
  const codes = JSON.parse(await readFile(codesFile, "utf8"));
  const site = siteAddress ? new URL(siteAddress) : null;
  if (site && (site.protocol !== "https:" || site.username || site.password || site.hash)) {
    throw new Error("Usa la dirección HTTPS pública de la página, sin un código de invitación.");
  }
  const shortCodes = useShortCodes
    ? new Map(JSON.parse(await readFile(new URL("codigos-cortos.json", privateDirectory), "utf8")).map(({ name, code }) => [name, code]))
    : new Map();
  if (useShortCodes && (!site || codes.some(({ name }) => !/^[0-9]{6}$/u.test(shortCodes.get(name) ?? "")))) {
    throw new Error("Falta la página publicada o un código de seis dígitos.");
  }
  const lines = [
    "INVITACIONES PRIVADAS · INTERCAMBIO DE NAVIDAD 2026",
    "",
    "Envía a cada persona únicamente su propio bloque por mensaje privado.",
    ...(site ? ["Enlace común para compartir en el grupo", site.href] : ["Cuando tengas el enlace público, puedes compartirlo en el grupo y enviar cada código por privado."]),
    ""
  ];

  for (const { name, code: storedCode } of codes) {
    const hex = storedCode.replaceAll("-", "");
    const code = /^[0-9a-f]{32}$/iu.test(hex) ? Buffer.from(hex, "hex").toString("base64url") : storedCode;
    lines.push("────────────────────────────────────────", "¡Hola, " + name + "! 🎄");
    const shortCode = shortCodes.get(name);
    if (shortCode) {
      lines.push("Abre la página del intercambio", site.href, "Tu código de 6 dígitos", shortCode);
    }
    if (site) {
      const invitation = new URL(site);
      invitation.hash = new URLSearchParams({ codigo: code }).toString();
      lines.push("Tu enlace personal para abrir el regalo", invitation.href);
    }
    if (!shortCode) lines.push("Tu código personal", code);
    lines.push("");
  }

  await writeFile(invitationsFile, lines.join("\n") + "\n", { mode: 0o600 });
}

try {
  const [command, siteAddress, option] = process.argv.slice(2);
  if (command === "generar") {
    await mkdir(privateDirectory, { recursive: true });
    await generate();
  } else if (command === "invitar" && siteAddress) {
    await writeInvitations(siteAddress, option === "--cortos");
    console.log("Invitaciones actualizadas con el enlace público.");
  } else {
    throw new Error("Usa: node tools/sorteo.mjs generar | node tools/sorteo.mjs invitar https://... [--cortos]");
  }
} catch (error) {
  console.error(error.code === "EEXIST" ? "Ya existe un sorteo o un archivo de códigos. Conserva ambos para mantener las asignaciones." : error.message);
  process.exitCode = 1;
}
