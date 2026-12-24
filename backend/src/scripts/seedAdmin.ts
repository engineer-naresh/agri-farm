import bcrypt from "bcryptjs";
import { connectionDB, sequelize } from "../config/index.js";
import { User } from "../feature/auth/user.model.js";
import { env } from "../shared/env.js";

const GMAIL_REGEX = /^[^\s@]+@gmail\.com$/i;

async function seedAdmin(): Promise<void> {
  const name = env.SEED_ADMIN_NAME ?? "Platform Admin";
  const email = env.SEED_ADMIN_EMAIL?.trim().toLowerCase();
  const password = env.SEED_ADMIN_PASSWORD;

  if (!email || !password) {
    throw new Error(
      "Missing SEED_ADMIN_EMAIL or SEED_ADMIN_PASSWORD in backend/.env"
    );
  }
  if (!GMAIL_REGEX.test(email)) {
    throw new Error("SEED_ADMIN_EMAIL must be a valid @gmail.com address.");
  }
  if (password.length < 8) {
    throw new Error("SEED_ADMIN_PASSWORD must be at least 8 characters long.");
  }

  await connectionDB();

  const passwordHash = await bcrypt.hash(password, 12);

  const [user, created] = await User.findOrCreate({
    where: { email },
    defaults: {
      name,
      email,
      passwordHash,
      role: "ADMIN",
      isActive: true,
    },
  });

  if (created) {
    console.log(`Seeded ADMIN account: ${user.email} (${user.id})`);
  } else {
    console.log(`ADMIN account already exists: ${user.email} (role=${user.role})`);
  }
}

seedAdmin()
  .then(async () => {
    await sequelize.close();
    process.exit(0);
  })
  .catch(async (error: unknown) => {
    console.error("Failed to seed admin:", error);
    await sequelize.close().catch(() => {});
    process.exit(1);
  });
