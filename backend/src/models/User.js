const bcrypt = require("bcrypt");
const mongoose = require("mongoose");

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 80,
    },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    password: {
      type: String,
      required: true,
      minlength: 8,
      select: false,
    },
    age: {
      type: Number,
      required: true,
      min: 10,
      max: 100,
    },
    weight: {
      type: Number,
      required: true,
      min: 20,
      max: 350,
    },
    height: {
      type: Number,
      required: true,
      min: 100,
      max: 260,
    },
    gender: {
      type: String,
      required: true,
      enum: ["male", "female"],
    },
    activityLevel: {
      type: String,
      required: true,
      enum: ["sedentary", "light", "moderate", "active", "veryActive"],
    },
    goal: {
      type: String,
      required: true,
      enum: ["lose", "maintain", "gain"],
    },
    calorieGoal: {
      type: Number,
      required: true,
      min: 1000,
    },
    avatarId: {
      type: String,
      default: "nova",
      trim: true,
    },
  },
  {
    timestamps: true,
  }
);

userSchema.pre("save", async function hashPassword(next) {
  if (!this.isModified("password")) {
    return next();
  }

  const saltRounds = Number(process.env.BCRYPT_SALT_ROUNDS) || 12;
  this.password = await bcrypt.hash(this.password, saltRounds);
  return next();
});

userSchema.methods.comparePassword = function comparePassword(candidatePassword) {
  return bcrypt.compare(candidatePassword, this.password);
};

userSchema.methods.toSafeObject = function toSafeObject() {
  return {
    id: this._id,
    name: this.name,
    email: this.email,
    age: this.age,
    weight: this.weight,
    height: this.height,
    gender: this.gender,
    activityLevel: this.activityLevel,
    goal: this.goal,
    calorieGoal: this.calorieGoal,
    avatarId: this.avatarId,
    createdAt: this.createdAt,
    updatedAt: this.updatedAt,
  };
};

module.exports = mongoose.model("User", userSchema);
