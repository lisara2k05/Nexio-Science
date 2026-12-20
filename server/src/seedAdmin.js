import "dotenv/config";
import bcrypt from "bcryptjs";
import { randomUUID } from "node:crypto";
import { appendUnique, readSheet, updateRecord } from "./sheets.js";

const { ADMIN_NAME, ADMIN_EMAIL, ADMIN_PASSWORD } = process.env;
if (!ADMIN_NAME || !ADMIN_EMAIL || !ADMIN_PASSWORD || ADMIN_PASSWORD.length < 12 || ADMIN_PASSWORD.length > 72) {
  throw new Error("Set ADMIN_NAME, ADMIN_EMAIL, and an ADMIN_PASSWORD between 12 and 72 characters.");
}

const email = ADMIN_EMAIL.trim().toLowerCase();
const users = await readSheet("Users");
const existing = users.find((user) => String(user.email || "").toLowerCase() === email);
const conflict = users.find((user) => user.id !== existing?.id
  && (String(user.username || "").toLowerCase() === email || String(user.email || "").toLowerCase() === email));
if (conflict) throw new Error("The admin email or username is already assigned to another account.");
const record = {
  id: existing?.id || randomUUID(),
  name: ADMIN_NAME.trim(),
  email,
  username: email,
  passwordHash: await bcrypt.hash(ADMIN_PASSWORD, 12),
  role: "admin",
  createdAt: existing?.createdAt || new Date().toISOString(),
};

if (existing) {
  await updateRecord("Users", record);
} else {
  const result = await appendUnique("Users", record, ["email", "username"], "any");
  if (result.duplicate) throw new Error("An account already uses the admin email or username.");
}
console.log(`Admin account ready for ${email}`);
