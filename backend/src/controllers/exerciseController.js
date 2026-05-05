const ExerciseLog = require("../models/ExerciseLog");
const asyncHandler = require("../middleware/asyncHandler");
const { resolveDate } = require("../utils/date");
const { syncDailyProgress } = require("../utils/progress");
const { AppError, sendSuccess } = require("../utils/response");

const getExerciseLogs = asyncHandler(async (req, res) => {
  const date = resolveDate(req.query.date);

  if (!date) {
    throw new AppError("Date must use YYYY-MM-DD format.", 400);
  }

  const logs = await ExerciseLog.find({ userId: req.user._id, date }).sort({ createdAt: -1 });

  return sendSuccess(res, { date, logs }, "Exercise logs fetched successfully.");
});

const createExerciseLog = asyncHandler(async (req, res) => {
  const date = resolveDate(req.body.date);

  if (!date) {
    throw new AppError("Date must use YYYY-MM-DD format.", 400);
  }

  const exerciseLog = await ExerciseLog.create({
    userId: req.user._id,
    date,
    exercises: req.body.exercises,
  });

  const progress = await syncDailyProgress(req.user._id, date);

  return sendSuccess(
    res,
    { exerciseLog, progress },
    "Exercise session logged successfully.",
    201
  );
});

const deleteExerciseLog = asyncHandler(async (req, res) => {
  const exerciseLog = await ExerciseLog.findOne({
    _id: req.params.id,
    userId: req.user._id,
  });

  if (!exerciseLog) {
    throw new AppError("Exercise log not found.", 404);
  }

  const { date } = exerciseLog;
  await exerciseLog.deleteOne();
  const progress = await syncDailyProgress(req.user._id, date);

  return sendSuccess(res, { progress }, "Exercise log deleted successfully.");
});

module.exports = {
  createExerciseLog,
  deleteExerciseLog,
  getExerciseLogs,
};
