// Create or reset a volunteer login with a strong password.
// Usage:
//   npx tsx scripts/create-volunteer.ts "<name>" "<password, min 8 chars>"
// Example:
//   npx tsx scripts/create-volunteer.ts "rahul" "SuperSecretPass2027!"
// (There is no admin volunteer: the dashboard uses ADMIN_MASTER_KEY.)

import { db, type VolunteerDoc } from "../lib/db";
import { hashPassword } from "../lib/pin";
import { newId } from "../lib/ids";

async function main() {
  const [name, password] = process.argv.slice(2);
  if (!name || !password) {
    console.error(
      'usage: npx tsx scripts/create-volunteer.ts "<name>" "<strong-password, min 8 chars>"',
    );
    process.exit(1);
  }

  if (password.length < 8) {
    console.error("Password must be at least 8 characters long for security.");
    process.exit(1);
  }

  const d = await db();
  const vols = d.collection<VolunteerDoc>("volunteers");
  await vols.createIndex({ name: 1 }, { unique: true });

  const normName = name.toLowerCase().trim();
  const hashedPassword = hashPassword(password);

  await vols.updateOne(
    { name: normName },
    {
      $set: {
        passwordHash: hashedPassword,
        role: "volunteer",
        active: true,
      },
      $setOnInsert: { _id: newId() },
    },
    { upsert: true },
  );

  console.log(`\nVolunteer account successfully created!`);
  console.log(`  Volunteer Name: ${normName}`);
  console.log(`  Password:       [Securely hashed with bcrypt]`);
  console.log(
    `\nThey can now sign in at the scanner app with this username and password.`,
  );
  process.exit(0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
