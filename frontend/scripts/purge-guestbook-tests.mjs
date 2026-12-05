import { fileURLToPath } from "node:url";
import { loadEnv } from "vite";
import { createGuestbookRedis, listGuestbookEntries, purgeGuestbookEntries } from "../api/guestbookStore.js";

const frontendDir = fileURLToPath(new URL("..", import.meta.url));
const env = loadEnv("development", frontendDir, "");
for (const [key, value] of Object.entries(env)) {
  if (value && !process.env[key]) process.env[key] = String(value).trim();
}

const TEST_PATTERN = /\btest(er)?\b/i;
const confirm = process.argv.includes("--confirm");

const redis = createGuestbookRedis();
if (!redis) {
  console.error("Redis not configured.");
  process.exit(1);
}

const isTestEntry = (entry) =>
  TEST_PATTERN.test(entry.name || "") || TEST_PATTERN.test(entry.message || "");

if (!confirm) {
  const entries = await listGuestbookEntries(redis);
  const matches = entries.filter(isTestEntry);
  console.log(`Dry run: ${matches.length} of ${entries.length} stamp(s) match TEST_PATTERN.`);
  matches.forEach((m) => console.log(`  - ${m.id} | ${m.name}: ${m.message}`));
  console.log("Re-run with --confirm to remove them.");
  process.exit(0);
}

const remaining = await purgeGuestbookEntries(redis, isTestEntry);
console.log(`Purged test entries. ${remaining.length} stamp(s) remain.`);
