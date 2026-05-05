const path = require("path");

require("dotenv").config({ path: path.join(__dirname, "..", "..", ".env") });

const connectDB = require("../config/db");
const FoodItem = require("../models/FoodItem");

function food({
  name,
  emoji,
  category,
  calories,
  protein,
  carbs,
  fat,
  servingUnit = "g",
}) {
  return {
    name,
    emoji,
    category,
    calories,
    protein,
    carbs,
    fat,
    servingSize: 100,
    servingUnit,
    isCustom: false,
    createdBy: null,
  };
}

const defaultFoods = [
  food({ name: "Chicken Breast", emoji: "🍗", category: "Non-Veg", calories: 165, protein: 31, carbs: 0, fat: 3.6 }),
  food({ name: "Chicken Thigh", emoji: "🍗", category: "Non-Veg", calories: 209, protein: 26, carbs: 0, fat: 11 }),
  food({ name: "Salmon", emoji: "🐟", category: "Non-Veg", calories: 208, protein: 20, carbs: 0, fat: 13 }),
  food({ name: "Tuna (Canned)", emoji: "🐠", category: "Non-Veg", calories: 116, protein: 25, carbs: 0, fat: 1 }),
  food({ name: "Ground Beef (Lean)", emoji: "🥩", category: "Non-Veg", calories: 215, protein: 26, carbs: 0, fat: 12 }),
  food({ name: "Mutton / Lamb", emoji: "🥩", category: "Non-Veg", calories: 258, protein: 25, carbs: 0, fat: 17 }),
  food({ name: "Egg", emoji: "🥚", category: "Non-Veg", calories: 155, protein: 13, carbs: 1.1, fat: 11 }),
  food({ name: "Egg White", emoji: "🥚", category: "Non-Veg", calories: 52, protein: 11, carbs: 0.7, fat: 0.2 }),
  food({ name: "Shrimp / Prawns", emoji: "🦐", category: "Non-Veg", calories: 99, protein: 24, carbs: 0.2, fat: 0.3 }),
  food({ name: "Sardines", emoji: "🐟", category: "Non-Veg", calories: 208, protein: 25, carbs: 0, fat: 11 }),
  food({ name: "Turkey Breast", emoji: "🦃", category: "Non-Veg", calories: 135, protein: 30, carbs: 0, fat: 1 }),
  food({ name: "Rohu Fish", emoji: "🐟", category: "Non-Veg", calories: 97, protein: 17, carbs: 0, fat: 2.7 }),
  food({ name: "Chicken Curry", emoji: "🍛", category: "Non-Veg", calories: 180, protein: 18, carbs: 5, fat: 9 }),
  food({ name: "Mutton Biryani", emoji: "🍛", category: "Non-Veg", calories: 290, protein: 14, carbs: 35, fat: 10 }),
  food({ name: "Boiled Chicken", emoji: "🍗", category: "Non-Veg", calories: 150, protein: 28, carbs: 0, fat: 3.5 }),

  food({ name: "Broccoli", emoji: "🥦", category: "Vegetables", calories: 34, protein: 2.8, carbs: 7, fat: 0.4 }),
  food({ name: "Spinach", emoji: "🥬", category: "Vegetables", calories: 23, protein: 2.9, carbs: 3.6, fat: 0.4 }),
  food({ name: "Sweet Potato", emoji: "🍠", category: "Vegetables", calories: 86, protein: 1.6, carbs: 20, fat: 0.1 }),
  food({ name: "Potato", emoji: "🥔", category: "Vegetables", calories: 77, protein: 2, carbs: 17, fat: 0.1 }),
  food({ name: "Carrot", emoji: "🥕", category: "Vegetables", calories: 41, protein: 0.9, carbs: 10, fat: 0.2 }),
  food({ name: "Tomato", emoji: "🍅", category: "Vegetables", calories: 18, protein: 0.9, carbs: 3.9, fat: 0.2 }),
  food({ name: "Cauliflower", emoji: "🥦", category: "Vegetables", calories: 25, protein: 1.9, carbs: 5, fat: 0.3 }),
  food({ name: "Bottle Gourd (Lauki)", emoji: "🥒", category: "Vegetables", calories: 14, protein: 0.6, carbs: 3.4, fat: 0.1 }),
  food({ name: "Bitter Gourd (Karela)", emoji: "🥒", category: "Vegetables", calories: 17, protein: 1, carbs: 3.7, fat: 0.2 }),
  food({ name: "Peas (Green)", emoji: "🟢", category: "Vegetables", calories: 81, protein: 5.4, carbs: 14, fat: 0.4 }),
  food({ name: "Mushroom", emoji: "🍄", category: "Vegetables", calories: 22, protein: 3.1, carbs: 3.3, fat: 0.3 }),
  food({ name: "Cabbage", emoji: "🥬", category: "Vegetables", calories: 25, protein: 1.3, carbs: 5.8, fat: 0.1 }),
  food({ name: "Eggplant (Baingan)", emoji: "🍆", category: "Vegetables", calories: 25, protein: 1, carbs: 6, fat: 0.2 }),
  food({ name: "Cucumber", emoji: "🥒", category: "Vegetables", calories: 16, protein: 0.7, carbs: 3.6, fat: 0.1 }),
  food({ name: "Capsicum / Bell Pepper", emoji: "🫑", category: "Vegetables", calories: 31, protein: 1, carbs: 6, fat: 0.3 }),

  food({ name: "Banana", emoji: "🍌", category: "Fruit", calories: 89, protein: 1.1, carbs: 23, fat: 0.3 }),
  food({ name: "Apple", emoji: "🍎", category: "Fruit", calories: 52, protein: 0.3, carbs: 14, fat: 0.2 }),
  food({ name: "Mango", emoji: "🥭", category: "Fruit", calories: 60, protein: 0.8, carbs: 15, fat: 0.4 }),
  food({ name: "Papaya", emoji: "🍈", category: "Fruit", calories: 43, protein: 0.5, carbs: 11, fat: 0.3 }),
  food({ name: "Guava", emoji: "🟢", category: "Fruit", calories: 68, protein: 2.6, carbs: 14, fat: 1 }),
  food({ name: "Watermelon", emoji: "🍉", category: "Fruit", calories: 30, protein: 0.6, carbs: 8, fat: 0.2 }),
  food({ name: "Orange", emoji: "🍊", category: "Fruit", calories: 47, protein: 0.9, carbs: 12, fat: 0.1 }),
  food({ name: "Avocado", emoji: "🥑", category: "Fruit", calories: 160, protein: 2, carbs: 9, fat: 15 }),
  food({ name: "Pomegranate", emoji: "🍎", category: "Fruit", calories: 83, protein: 1.7, carbs: 19, fat: 1.2 }),

  food({ name: "Brown Rice", emoji: "🍚", category: "Grains", calories: 216, protein: 5, carbs: 45, fat: 1.8 }),
  food({ name: "White Rice", emoji: "🍚", category: "Grains", calories: 130, protein: 2.7, carbs: 28, fat: 0.3 }),
  food({ name: "Oatmeal", emoji: "🥣", category: "Grains", calories: 389, protein: 17, carbs: 66, fat: 7 }),
  food({ name: "Quinoa", emoji: "🌾", category: "Grains", calories: 120, protein: 4.4, carbs: 22, fat: 1.9 }),
  food({ name: "Whole Wheat Bread", emoji: "🍞", category: "Grains", calories: 247, protein: 13, carbs: 41, fat: 3.4 }),
  food({ name: "Pasta (Whole Wheat)", emoji: "🍝", category: "Grains", calories: 124, protein: 5, carbs: 24, fat: 1 }),
  food({ name: "Roti / Chapati", emoji: "🫓", category: "Grains", calories: 297, protein: 9, carbs: 55, fat: 4 }),
  food({ name: "Poha", emoji: "🍚", category: "Grains", calories: 333, protein: 6.5, carbs: 68, fat: 3.8 }),
  food({ name: "Idli", emoji: "🥟", category: "Grains", calories: 58, protein: 1.9, carbs: 12, fat: 0.1 }),
  food({ name: "Dosa", emoji: "🫓", category: "Grains", calories: 133, protein: 3.5, carbs: 22, fat: 3.7 }),

  food({ name: "Lentils (Dal)", emoji: "🫘", category: "Legumes", calories: 116, protein: 9, carbs: 20, fat: 0.4 }),
  food({ name: "Chickpeas (Chhole)", emoji: "🫘", category: "Legumes", calories: 164, protein: 8.9, carbs: 27, fat: 2.6 }),
  food({ name: "Black Beans", emoji: "🫘", category: "Legumes", calories: 132, protein: 8.9, carbs: 24, fat: 0.5 }),
  food({ name: "Rajma (Kidney Beans)", emoji: "🫘", category: "Legumes", calories: 127, protein: 8.7, carbs: 22.8, fat: 0.5 }),
  food({ name: "Moong Dal (Sprouts)", emoji: "🌱", category: "Legumes", calories: 105, protein: 7, carbs: 19, fat: 0.6 }),
  food({ name: "Soybean", emoji: "🫘", category: "Legumes", calories: 173, protein: 16.6, carbs: 10, fat: 9 }),
  food({ name: "Tofu", emoji: "🟨", category: "Legumes", calories: 76, protein: 8, carbs: 1.9, fat: 4.8 }),
  food({ name: "Paneer (Cottage Cheese)", emoji: "🧀", category: "Dairy", calories: 265, protein: 18, carbs: 3.4, fat: 20 }),

  food({ name: "Whole Milk", emoji: "🥛", category: "Dairy", calories: 61, protein: 3.2, carbs: 4.8, fat: 3.3, servingUnit: "ml" }),
  food({ name: "Greek Yogurt", emoji: "🥣", category: "Dairy", calories: 59, protein: 10, carbs: 3.6, fat: 0.4 }),
  food({ name: "Curd / Dahi", emoji: "🥣", category: "Dairy", calories: 61, protein: 3.5, carbs: 4.7, fat: 3.3 }),
  food({ name: "Lassi (Plain)", emoji: "🥛", category: "Dairy", calories: 70, protein: 3.5, carbs: 8, fat: 3, servingUnit: "ml" }),
  food({ name: "Buttermilk (Chaas)", emoji: "🥛", category: "Dairy", calories: 40, protein: 3.3, carbs: 4.8, fat: 0.9, servingUnit: "ml" }),
  food({ name: "Orange Juice", emoji: "🍊", category: "Beverages", calories: 45, protein: 0.7, carbs: 10, fat: 0.2, servingUnit: "ml" }),
  food({ name: "Coconut Water", emoji: "🥥", category: "Beverages", calories: 19, protein: 0.7, carbs: 3.7, fat: 0.2, servingUnit: "ml" }),
  food({ name: "Green Tea", emoji: "🍵", category: "Beverages", calories: 2, protein: 0.2, carbs: 0.4, fat: 0, servingUnit: "ml" }),

  food({ name: "Almonds", emoji: "🌰", category: "Nuts", calories: 579, protein: 21, carbs: 22, fat: 50 }),
  food({ name: "Walnuts", emoji: "🌰", category: "Nuts", calories: 654, protein: 15, carbs: 14, fat: 65 }),
  food({ name: "Peanut Butter", emoji: "🥜", category: "Nuts", calories: 588, protein: 25, carbs: 20, fat: 50 }),
  food({ name: "Chia Seeds", emoji: "🌱", category: "Nuts", calories: 486, protein: 17, carbs: 42, fat: 31 }),
  food({ name: "Flaxseeds", emoji: "🌱", category: "Nuts", calories: 534, protein: 18, carbs: 29, fat: 42 }),
  food({ name: "Cashews", emoji: "🌰", category: "Nuts", calories: 553, protein: 18, carbs: 30, fat: 44 }),

  food({ name: "Peanut Chaat", emoji: "🥜", category: "Snacks", calories: 318, protein: 14, carbs: 18, fat: 22 }),
  food({ name: "Hummus", emoji: "🫘", category: "Snacks", calories: 166, protein: 8, carbs: 14, fat: 10 }),
  food({ name: "Granola", emoji: "🥣", category: "Snacks", calories: 471, protein: 10, carbs: 64, fat: 20 }),
  food({ name: "Protein Shake", emoji: "🥤", category: "Beverages", calories: 120, protein: 24, carbs: 3, fat: 1.5, servingUnit: "ml" }),
  food({ name: "Soya Chunks", emoji: "🫘", category: "Legumes", calories: 345, protein: 52, carbs: 33, fat: 0.5 }),
  food({ name: "Upma", emoji: "🍲", category: "Grains", calories: 230, protein: 6, carbs: 34, fat: 8 }),
];

async function seedFoods() {
  try {
    await connectDB();
    await FoodItem.deleteMany({ isCustom: false });
    await FoodItem.insertMany(defaultFoods);
    console.log(`Seeded ${defaultFoods.length} default food items.`);
    process.exit(0);
  } catch (error) {
    console.error("Failed to seed foods:", error);
    process.exit(1);
  }
}

seedFoods();
