import { randomBytes, randomInt } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";

const privateDirectory = new URL("../privado/", import.meta.url);
const originalCodes = new URL("codigos.json", privateDirectory);
const shortCodes = new URL("codigos-cortos.json", privateDirectory);
const workerSecrets = new URL("worker-secrets.json", privateDirectory);

async function readExisting(path) {
  try {
    return JSON.parse(await readFile(path, "utf8"));
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
    return null;
  }
}

const invitations = await readExisting(originalCodes);
if (!Array.isArray(invitations) || !invitations.length) throw new Error("Primero genera el sorteo.");

const previous = new Map((await readExisting(shortCodes) ?? []).map(({ name, code }) => [name, code]));
const usedCodes = new Set(previous.values());
const codes = invitations.map(({ name }) => {
  if (previous.has(name)) return { name, code: previous.get(name) };
  let code;
  do {
    code = String(randomInt(1_000_000)).padStart(6, "0");
  } while (usedCodes.has(code));
  usedCodes.add(code);
  return { name, code };
});

if (new Set(codes.map(({ code }) => code)).size !== codes.length ||
    codes.some(({ code }) => !/^[0-9]{6}$/u.test(code))) {
  throw new Error("La lista de códigos cortos debe contener un código distinto de seis dígitos por persona.");
}

const byName = new Map(codes.map(({ name, code }) => [name, code]));
const mapping = Object.fromEntries(invitations.map(({ name, code }) => {
  const hex = code.replaceAll("-", "");
  const key = /^[0-9a-f]{32}$/iu.test(hex) ? Buffer.from(hex, "hex").toString("base64url") : code;
  return [byName.get(name), key];
}));

const previousSecrets = await readExisting(workerSecrets);
const secrets = {
  INVITACIONES: JSON.stringify(mapping),
  LIMITE_SAL: previousSecrets?.LIMITE_SAL ?? randomBytes(32).toString("base64url")
};
await writeFile(shortCodes, JSON.stringify(codes, null, 2) + "\n", { mode: 0o600 });
await writeFile(workerSecrets, JSON.stringify(secrets, null, 2) + "\n", { mode: 0o600 });
console.log("Códigos de seis dígitos preparados para " + codes.length + " participantes.");
