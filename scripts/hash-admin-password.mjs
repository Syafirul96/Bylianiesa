import crypto from "node:crypto";
import readline from "node:readline/promises";
import { stdin as input, stdout as output } from "node:process";

function hashScrypt(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, Buffer.from(salt, "hex"), 64);
  return `scrypt$${salt}$${derived.toString("hex")}`;
}

async function main() {
  let password = process.argv[2] || "";
  if (!password) {
    const rl = readline.createInterface({ input, output });
    try {
      password = await rl.question("Enter admin bootstrap password (min 12 chars): ");
    } finally {
      rl.close();
    }
  }

  const clean = password.trim();
  if (clean.length < 12) {
    console.error("Error: Admin password must be at least 12 characters.");
    process.exit(1);
  }

  console.log("\nAdd this to Vercel Environment Variables and remove ADMIN_PASSWORD:");
  console.log(`ADMIN_PASSWORD_HASH=${hashScrypt(clean)}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
