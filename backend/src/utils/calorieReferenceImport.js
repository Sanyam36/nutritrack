const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const zlib = require("zlib");

const DATASET_SOURCE = "external-calorie-dataset";
const DATASET_KEY = "external-calorie-dataset";
const DATASET_NAME = "External Calorie Reference Database";
const DATASET_DESCRIPTION =
  "Reference food database imported from external calories-only CSV/ZIP datasets.";

const CATEGORY_EMOJI_RULES = [
  { pattern: /fruit/, emoji: "🍎" },
  { pattern: /vegetable/, emoji: "🥦" },
  { pattern: /fish|seafood/, emoji: "🐟" },
  { pattern: /meat|poultry|sausage|ham|bacon/, emoji: "🍗" },
  { pattern: /egg/, emoji: "🥚" },
  { pattern: /milk|dairy|cheese|yogurt|curd/, emoji: "🥛" },
  { pattern: /bean|legume|lentil/, emoji: "🫘" },
  { pattern: /grain|bread|rice|pasta|cereal|oat/, emoji: "🍞" },
  { pattern: /cake|pastr|sweet|candy|dessert/, emoji: "🧁" },
  { pattern: /fast food|dish|meal|pizza|burger/, emoji: "🍔" },
  { pattern: /beer|wine|alcohol|cocktail/, emoji: "🍺" },
  { pattern: /drink|beverage|juice|smoothie|coffee|tea/, emoji: "🥤" },
  { pattern: /nut|seed/, emoji: "🥜" },
  { pattern: /sauce|dressing|oil/, emoji: "🥣" },
  { pattern: /baking|spice|herb/, emoji: "🌿" },
];

function normalizeWhitespace(value) {
  return String(value || "").replace(/\s+/g, " ").trim();
}

function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = "";
  let inQuotes = false;
  const source = String(text || "").replace(/^\uFEFF/, "");

  for (let index = 0; index < source.length; index += 1) {
    const char = source[index];

    if (inQuotes) {
      if (char === '"') {
        if (source[index + 1] === '"') {
          field += '"';
          index += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += char;
      }
      continue;
    }

    if (char === '"') {
      inQuotes = true;
    } else if (char === ",") {
      row.push(field);
      field = "";
    } else if (char === "\n") {
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else if (char !== "\r") {
      field += char;
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }

  return rows.filter((currentRow) => currentRow.some((value) => normalizeWhitespace(value)));
}

function parseCsvObjects(text) {
  const rows = parseCsv(text);

  if (rows.length < 2) {
    return [];
  }

  const headers = rows[0].map((header) => normalizeWhitespace(header));

  return rows.slice(1).map((values) => {
    return headers.reduce((record, header, index) => {
      record[header] = normalizeWhitespace(values[index]);
      return record;
    }, {});
  });
}

function findEndOfCentralDirectory(buffer) {
  const minOffset = Math.max(0, buffer.length - 0xffff - 22);

  for (let offset = buffer.length - 22; offset >= minOffset; offset -= 1) {
    if (buffer.readUInt32LE(offset) === 0x06054b50) {
      return offset;
    }
  }

  throw new Error("Could not locate the end of central directory in the ZIP file.");
}

function readZipEntryText(buffer, entry) {
  const localHeaderOffset = entry.localHeaderOffset;

  if (buffer.readUInt32LE(localHeaderOffset) !== 0x04034b50) {
    throw new Error(`Invalid local file header for ZIP entry: ${entry.fileName}`);
  }

  const fileNameLength = buffer.readUInt16LE(localHeaderOffset + 26);
  const extraFieldLength = buffer.readUInt16LE(localHeaderOffset + 28);
  const dataStart = localHeaderOffset + 30 + fileNameLength + extraFieldLength;
  const compressedData = buffer.subarray(dataStart, dataStart + entry.compressedSize);

  if (entry.compressionMethod === 0) {
    return compressedData.toString("utf8");
  }

  if (entry.compressionMethod === 8) {
    return zlib.inflateRawSync(compressedData).toString("utf8");
  }

  throw new Error(`Unsupported ZIP compression method: ${entry.compressionMethod}`);
}

function readZipCsvText(filePath) {
  const buffer = fs.readFileSync(filePath);
  const endOfCentralDirectoryOffset = findEndOfCentralDirectory(buffer);
  const totalEntries = buffer.readUInt16LE(endOfCentralDirectoryOffset + 10);
  const centralDirectoryOffset = buffer.readUInt32LE(endOfCentralDirectoryOffset + 16);
  const entries = [];
  let offset = centralDirectoryOffset;

  for (let index = 0; index < totalEntries; index += 1) {
    if (buffer.readUInt32LE(offset) !== 0x02014b50) {
      throw new Error("Invalid central directory record in ZIP file.");
    }

    const compressionMethod = buffer.readUInt16LE(offset + 10);
    const compressedSize = buffer.readUInt32LE(offset + 20);
    const uncompressedSize = buffer.readUInt32LE(offset + 24);
    const fileNameLength = buffer.readUInt16LE(offset + 28);
    const extraFieldLength = buffer.readUInt16LE(offset + 30);
    const fileCommentLength = buffer.readUInt16LE(offset + 32);
    const localHeaderOffset = buffer.readUInt32LE(offset + 42);
    const fileName = buffer
      .subarray(offset + 46, offset + 46 + fileNameLength)
      .toString("utf8");

    entries.push({
      fileName,
      compressionMethod,
      compressedSize,
      uncompressedSize,
      localHeaderOffset,
    });

    offset += 46 + fileNameLength + extraFieldLength + fileCommentLength;
  }

  const targetEntry =
    entries.find((entry) => /^calories\.csv$/i.test(path.basename(entry.fileName))) ||
    entries.find((entry) => /\.csv$/i.test(entry.fileName));

  if (!targetEntry) {
    throw new Error("No CSV file was found inside the ZIP archive.");
  }

  return readZipEntryText(buffer, targetEntry);
}

function readDatasetText(inputPath) {
  const resolvedPath = path.resolve(inputPath);

  if (!fs.existsSync(resolvedPath)) {
    throw new Error(`Dataset file not found: ${resolvedPath}`);
  }

  const extension = path.extname(resolvedPath).toLowerCase();

  if (extension === ".csv") {
    return fs.readFileSync(resolvedPath, "utf8");
  }

  if (extension === ".zip") {
    return readZipCsvText(resolvedPath);
  }

  throw new Error("Unsupported dataset format. Use a .csv or .zip file.");
}

function parseServing(rowValue) {
  const normalized = normalizeWhitespace(rowValue).toLowerCase();
  const match = normalized.match(/^(\d+(?:\.\d+)?)\s*(g|ml)$/i);

  if (match) {
    return {
      servingSize: Number(match[1]),
      servingUnit: match[2].toLowerCase(),
    };
  }

  return {
    servingSize: 100,
    servingUnit: normalized.includes("ml") ? "ml" : "g",
  };
}

function parseNumber(rowValue) {
  const match = normalizeWhitespace(rowValue).match(/-?\d+(?:\.\d+)?/);
  return match ? Number(match[0]) : null;
}

function toTitleCase(value) {
  return value
    .split(" ")
    .map((part) => {
      if (!part || part === "&") {
        return part;
      }

      return part.charAt(0).toUpperCase() + part.slice(1).toLowerCase();
    })
    .join(" ");
}

function humanizeCategory(rawCategory) {
  const expanded = normalizeWhitespace(rawCategory)
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/&/g, " & ")
    .replace(/,/g, ", ")
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  return expanded
    .split(",")
    .map((part) => toTitleCase(part.trim()))
    .join(", ");
}

function pickCategoryEmoji(category) {
  const normalized = category.toLowerCase();
  const match = CATEGORY_EMOJI_RULES.find((rule) => rule.pattern.test(normalized));
  return match ? match.emoji : "🍽️";
}

function buildExternalId({ datasetKey, rawCategory, name, servingSize, servingUnit }) {
  return crypto
    .createHash("sha1")
    .update([datasetKey, rawCategory, name, servingSize, servingUnit].join("|"))
    .digest("hex");
}

function normalizeLegacyCalorieReferenceRow(row, datasetKey, source) {
  const name = normalizeWhitespace(row.FoodItem);
  const rawCategory = normalizeWhitespace(row.FoodCategory);
  const calories = parseNumber(row.Cals_per100grams);

  if (!name || !rawCategory || !Number.isFinite(calories)) {
    return null;
  }

  const { servingSize, servingUnit } = parseServing(row.per100grams);
  const category = humanizeCategory(rawCategory);

  return {
    externalId: buildExternalId({ datasetKey, rawCategory, name, servingSize, servingUnit }),
    source,
    datasetKey,
    name,
    normalizedName: name.toLowerCase(),
    emoji: pickCategoryEmoji(category),
    category,
    rawCategory,
    servingSize,
    servingUnit,
    calories,
    kilojoules: parseNumber(row.KJ_per100grams),
    hasCompleteMacros: false,
  };
}

function extractSimpleCategoryDetails(rawCategoryValue) {
  const rawCategory = normalizeWhitespace(rawCategoryValue);
  const servingUnit = /\b100\s*ml\b/i.test(rawCategory) ? "ml" : "g";
  const category = rawCategory
    .replace(/\(\s*per\s*100\s*ml\s*\)/i, "")
    .replace(/\(\s*per\s*100\s*g\s*\)/i, "")
    .trim();

  return {
    rawCategory,
    category,
    servingUnit,
  };
}

function normalizeSimpleCalorieReferenceRow(row, datasetKey, source) {
  const name = normalizeWhitespace(row["Food Item"]);
  const categoryDetails = extractSimpleCategoryDetails(row.Category);
  const calorieColumn = Object.keys(row).find((key) => /^Calories\s*\(kcal per 100(?:g|ml)\)$/i.test(key));
  const calories = parseNumber(calorieColumn ? row[calorieColumn] : null);

  if (!name || !categoryDetails.rawCategory || !Number.isFinite(calories)) {
    return null;
  }

  return {
    externalId: buildExternalId({
      datasetKey,
      rawCategory: categoryDetails.rawCategory,
      name,
      servingSize: 100,
      servingUnit: categoryDetails.servingUnit,
    }),
    source,
    datasetKey,
    name,
    normalizedName: name.toLowerCase(),
    emoji: pickCategoryEmoji(categoryDetails.category),
    category: categoryDetails.category,
    rawCategory: categoryDetails.rawCategory,
    servingSize: 100,
    servingUnit: categoryDetails.servingUnit,
    calories,
    kilojoules: null,
    hasCompleteMacros: false,
  };
}

function normalizeCalorieReferenceRow(row, datasetKey, source) {
  if (Object.prototype.hasOwnProperty.call(row, "FoodItem")) {
    return normalizeLegacyCalorieReferenceRow(row, datasetKey, source);
  }

  if (
    Object.prototype.hasOwnProperty.call(row, "Category") &&
    Object.prototype.hasOwnProperty.call(row, "Food Item")
  ) {
    return normalizeSimpleCalorieReferenceRow(row, datasetKey, source);
  }

  return null;
}

function loadCalorieReferenceDocs(inputPath, options = {}) {
  const datasetKey = options.datasetKey || DATASET_KEY;
  const source = options.source || DATASET_SOURCE;
  const text = readDatasetText(inputPath);
  const rows = parseCsvObjects(text);
  const documentsByExternalId = new Map();
  const skippedRows = [];

  rows.forEach((row, index) => {
    const document = normalizeCalorieReferenceRow(row, datasetKey, source);

    if (!document) {
      skippedRows.push(index + 2);
      return;
    }

    documentsByExternalId.set(document.externalId, document);
  });

  const docs = Array.from(documentsByExternalId.values());
  const categoryCount = new Set(docs.map((doc) => doc.category)).size;
  const categories = Array.from(new Set(docs.map((doc) => doc.category))).sort((a, b) =>
    a.localeCompare(b)
  );
  const unitBreakdown = docs.reduce((result, doc) => {
    result[doc.servingUnit] = (result[doc.servingUnit] || 0) + 1;
    return result;
  }, {});

  return {
    docs,
    stats: {
      totalRows: rows.length,
      importedRows: docs.length,
      skippedRows,
      categoryCount,
      categories,
      unitBreakdown,
    },
  };
}

module.exports = {
  DATASET_DESCRIPTION,
  DATASET_KEY,
  DATASET_NAME,
  DATASET_SOURCE,
  loadCalorieReferenceDocs,
};
