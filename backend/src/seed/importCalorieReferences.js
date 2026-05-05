const path = require("path");

require("dotenv").config({ path: path.join(__dirname, "..", "..", ".env") });

const connectDB = require("../config/db");
const FoodReferenceDataset = require("../models/FoodReferenceDataset");
const FoodReferenceItem = require("../models/FoodReferenceItem");
const {
  DATASET_DESCRIPTION,
  DATASET_KEY,
  DATASET_NAME,
  DATASET_SOURCE,
  loadCalorieReferenceDocs,
} = require("../utils/calorieReferenceImport");

function getInputPathFromArgs(argv) {
  return argv.find((arg) => !arg.startsWith("--"));
}

async function importCalorieReferences() {
  const args = process.argv.slice(2);
  const inputPath = getInputPathFromArgs(args) || process.env.CALORIE_REFERENCE_PATH;
  const shouldAppend = args.includes("--append");
  const isDryRun = args.includes("--dry-run");

  if (!inputPath) {
    throw new Error(
      "Missing dataset path. Pass a .csv/.zip path or set CALORIE_REFERENCE_PATH in the environment."
    );
  }

  const { docs, stats } = loadCalorieReferenceDocs(inputPath);

  console.log(`Parsed ${stats.totalRows} rows from ${inputPath}.`);
  console.log(
    `Prepared ${stats.importedRows} reference foods across ${stats.categoryCount} categories.`
  );
  console.log(`Unit breakdown: ${JSON.stringify(stats.unitBreakdown)}`);

  if (stats.skippedRows.length > 0) {
    console.log(`Skipped rows: ${stats.skippedRows.join(", ")}`);
  }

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
      format: path.extname(inputPath).toLowerCase() === ".zip" ? "zip" : "csv",
      sourceFileName: path.basename(inputPath),
      sourcePath: path.resolve(inputPath),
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

  console.log(`Imported ${docs.length} calorie reference foods successfully.`);
  process.exit(0);
}

importCalorieReferences().catch((error) => {
  console.error("Failed to import calorie reference foods:", error);
  process.exit(1);
});
