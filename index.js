// index.js — Exercise Tracker (FCC)
// Env + Core
require('dotenv').config();
const express = require('express');
const cors = require('cors');
const mongoose = require('mongoose');
const path = require('path');

const app = express();

// ----- Middleware
app.use(cors());
app.use(express.urlencoded({ extended: false })); // form posts
app.use(express.json());
app.use('/public', express.static(path.join(__dirname, 'public')));

// ----- DB
const MONGO_URI = process.env.MONGO_URI;
if (!MONGO_URI) {
  console.warn('⚠️  MONGO_URI not set in .env — set it before running tests.');
}
mongoose
  .connect(MONGO_URI, { useNewUrlParser: true, useUnifiedTopology: true })
  .then(() => console.log('✅ MongoDB connected'))
  .catch((e) => console.error('❌ MongoDB connection error:', e));

// ----- Schemas
const userSchema = new mongoose.Schema({
  username: { type: String, required: true }
});

const exerciseSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', index: true },
  description: { type: String, required: true },
  duration: { type: Number, required: true },
  date: { type: Date, required: true }
});

const User = mongoose.model('User', userSchema);
const Exercise = mongoose.model('Exercise', exerciseSchema);

// ----- Helpers
const toDateString = (d) => new Date(d).toDateString(); // "Mon Jan 01 1990"
const isValidDate = (d) => d instanceof Date && !isNaN(d.valueOf());

// ----- Routes
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'views', 'index.html'));
});

// 1) Create User
//   POST /api/users  (form field: username)
//   -> { username, _id }
app.post('/api/users', async (req, res) => {
  try {
    const { username } = req.body;
    const user = await User.create({ username });
    res.json({ username: user.username, _id: user._id });
  } catch (err) {
    res.status(500).json({ error: 'Could not create user' });
  }
});

// 2) List Users
//   GET /api/users
//   -> [ { username, _id }, ... ]
app.get('/api/users', async (_req, res) => {
  const users = await User.find({}, 'username _id').lean();
  res.json(users);
});

// 3) Add Exercise
//   POST /api/users/:_id/exercises  (fields: description, duration, date?)
//   If no date provided -> use current date
//   -> { username, description, duration, date, _id }
app.post('/api/users/:_id/exercises', async (req, res) => {
  try {
    const { _id } = req.params;
    const { description, duration, date } = req.body;

    const user = await User.findById(_id).lean();
    if (!user) return res.status(404).json({ error: 'User not found' });

    let exerciseDate = date ? new Date(date) : new Date();
    if (!isValidDate(exerciseDate)) return res.json({ error: 'Invalid Date' });

    const ex = await Exercise.create({
      userId: _id,
      description: String(description),
      duration: Number(duration),
      date: exerciseDate
    });

    res.json({
      username: user.username,
      description: ex.description,
      duration: ex.duration,
      date: toDateString(ex.date),
      _id: user._id
    });
  } catch (err) {
    res.status(500).json({ error: 'Could not add exercise' });
  }
});

// 4) Get Logs
//   GET /api/users/:_id/logs?from=yyyy-mm-dd&to=yyyy-mm-dd&limit=integer
//   -> { username, count, _id, log: [ { description, duration, date } ] }
app.get('/api/users/:_id/logs', async (req, res) => {
  try {
    const { _id } = req.params;
    const { from, to, limit } = req.query;

    const user = await User.findById(_id).lean();
    if (!user) return res.status(404).json({ error: 'User not found' });

    const q = { userId: _id };
    const dateFilter = {};

    if (from) {
      const fromDate = new Date(from);
      if (isValidDate(fromDate)) dateFilter.$gte = fromDate;
    }
    if (to) {
      const toDate = new Date(to);
      if (isValidDate(toDate)) dateFilter.$lte = toDate;
    }
    if (Object.keys(dateFilter).length) q.date = dateFilter;

    let query = Exercise.find(q).select('description duration date').sort({ date: 1 });

    const lim = parseInt(limit, 10);
    if (!isNaN(lim) && lim > 0) query = query.limit(lim);

    const docs = await query.lean();

    const log = docs.map((d) => ({
      description: d.description,
      duration: d.duration,
      date: toDateString(d.date)
    }));

    res.json({
      username: user.username,
      count: log.length,
      _id: user._id,
      log
    });
  } catch (err) {
    res.status(500).json({ error: 'Could not get logs' });
  }
});

// ----- Start
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Listening on port ${PORT}`));
