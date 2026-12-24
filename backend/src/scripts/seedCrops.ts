import { connectionDB, sequelize } from "../config/index.js";

const CROP_CATALOG: Array<{
  code: string;
  name: string;
  subjectType: "CROP" | "ANIMAL";
}> = [
  { code: "DHAN", name: "Dhan (Rice)", subjectType: "CROP" },
  { code: "MAKAI", name: "Makai (Maize)", subjectType: "CROP" },
  { code: "GEHU", name: "Gehu (Wheat)", subjectType: "CROP" },
  { code: "VEGETABLES", name: "Vegetables", subjectType: "CROP" },
  { code: "OTHER_CROP", name: "Other Crop", subjectType: "CROP" },
  { code: "COW", name: "Cow", subjectType: "ANIMAL" },
  { code: "BUFFALO", name: "Buffalo", subjectType: "ANIMAL" },
  { code: "GOAT", name: "Goat", subjectType: "ANIMAL" },
  { code: "POULTRY", name: "Poultry", subjectType: "ANIMAL" },
  { code: "OTHER_ANIMAL", name: "Other Animal", subjectType: "ANIMAL" },
];

async function seedCrops(): Promise<void> {
  await connectionDB();

  for (const item of CROP_CATALOG) {
    await sequelize.query(
      `
      INSERT INTO crops (id, code, name, subject_type, is_active, created_at)
      VALUES (gen_random_uuid(), :code, :name, :subjectType, true, NOW())
      ON CONFLICT (code) DO UPDATE
      SET name = EXCLUDED.name, subject_type = EXCLUDED.subject_type, is_active = true
      `,
      { replacements: item }
    );
  }

  console.log(`Seeded ${CROP_CATALOG.length} crop/animal catalog entries.`);
}

seedCrops()
  .then(async () => {
    await sequelize.close();
    process.exit(0);
  })
  .catch(async (error: unknown) => {
    console.error("Failed to seed crops:", error);
    await sequelize.close().catch(() => {});
    process.exit(1);
  });
