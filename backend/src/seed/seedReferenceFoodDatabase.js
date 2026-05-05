const path = require("path");

require("dotenv").config({ path: path.join(__dirname, "..", "..", ".env") });

const connectDB = require("../config/db");
const FoodReferenceDataset = require("../models/FoodReferenceDataset");
const FoodReferenceItem = require("../models/FoodReferenceItem");
const { loadCalorieReferenceDocs } = require("../utils/calorieReferenceImport");

const DATASET_KEY = "nutritrack-reference-database";
const DATASET_SOURCE = "nutritrack-curated-dataset";
const DATASET_NAME = "NutriTrack Reference Food Database";
const DATASET_DESCRIPTION =
  "Curated bilingual calorie reference database for NutriTrack with cereals, pulses, vegetables, fruits, meats, dairy, oils, snacks, condiments, beverages, and global dishes.";

async function seedReferenceFoodDatabase() {
  const datasetPath = path.join(__dirname, "referenceFoodDatabase.csv");
  const isDryRun = process.argv.includes("--dry-run");
  const shouldAppend = process.argv.includes("--append");

  const { docs, stats } = loadCalorieReferenceDocs(datasetPath, {
    datasetKey: DATASET_KEY,
    source: DATASET_SOURCE,
  });

  console.log(`Prepared ${docs.length} reference foods from ${path.basename(datasetPath)}.`);
  console.log(`Categories: ${stats.categoryCount}`);
  console.log(`Unit breakdown: ${JSON.stringify(stats.unitBreakdown)}`);

  if (isDryRun) {
    console.log("Dry run complete. No database changes were made.");
    process.exit(0);
  }

  await connectDB();

  if (!shouldAppend) {
    await FoodReferenceItem.deleteMany({ datasetKey: DATASET_KEY });
  }

  if (docs.length > 0) {
    await FoodReferenceItem.bulkWrite(
      docs.map((doc) => ({
        updateOne: {
          filter: { externalId: doc.externalId },
          update: { $set: doc },
          upsert: true,
        },
      })),
      { ordered: false }
    );
  }

  await FoodReferenceDataset.findOneAndUpdate(
    { datasetKey: DATASET_KEY },
    {
      datasetKey: DATASET_KEY,
      name: DATASET_NAME,
      description: DATASET_DESCRIPTION,
      source: DATASET_SOURCE,
      format: "csv",
      sourceFileName: path.basename(datasetPath),
      sourcePath: datasetPath,
      nutritionCompleteness: "calories_only",
      totalRows: stats.totalRows,
      importedRows: docs.length,
      skippedRows: stats.skippedRows.length,
      categoryCount: stats.categoryCount,
      categories: stats.categories,
      unitBreakdown: stats.unitBreakdown,
      lastImportedAt: new Date(),
    },
    {
      upsert: true,
      new: true,
      setDefaultsOnInsert: true,
    }
  );

  console.log(`Seeded ${docs.length} foods into the reference database.`);
  process.exit(0);
}

seedReferenceFoodDatabase().catch((error) => {
  console.error("Failed to seed the reference food database:", error);
  process.exit(1);
});
