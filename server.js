require('dotenv').config();
const path = require('path');
const express = require('express');
const mongoose = require('mongoose');
const Poster = require('./models/Poster');

const app = express();
app.use(express.json({ limit: '1mb' }));                    // lets the server read JSON sent by the page
app.use(express.static(path.join(__dirname, 'public')));    // serves index.html, style.css, poster.js

// Connect to MongoDB once, then reuse the connection.
let connection;
app.use(async (req, res, next) => {
  try {
    connection = connection || mongoose.connect(process.env.MONGODB_URI);
    await connection;
    next();
  } catch (err) {
    connection = null;
    next(err);
  }
});

const wrap = (fn) => (req, res, next) => fn(req, res, next).catch(next);
const EDITABLE = ['title', 'date', 'time', 'cost', 'extra', 'scene', 'thumbnail'];
const pick = (obj, keys) =>
  Object.fromEntries(keys.filter((k) => obj[k] !== undefined).map((k) => [k, obj[k]]));

// Quick check that the database is connected: http://localhost:3000/api/health
app.get('/api/health', (req, res) => {
  res.json({ ok: true, database: mongoose.connection.readyState === 1 ? 'connected' : 'not connected' });
});

// READ all of one person's posters
app.get('/api/posters', wrap(async (req, res) => {
  const posters = await Poster.find({ ownerId: String(req.query.owner || '') })
    .sort({ updatedAt: -1 })
    .limit(50);
  res.json(posters);
}));

// READ one poster
app.get('/api/posters/:id', wrap(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ error: 'Bad id' });
  const poster = await Poster.findById(req.params.id);
  if (!poster) return res.status(404).json({ error: 'Not found' });
  res.json(poster);
}));

// CREATE a poster
app.post('/api/posters', wrap(async (req, res) => {
  const poster = await Poster.create({
    ownerId: String(req.body.ownerId || ''),
    ...pick(req.body, EDITABLE)
  });
  res.status(201).json(poster);
}));

// UPDATE a poster
app.put('/api/posters/:id', wrap(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ error: 'Bad id' });
  const poster = await Poster.findOneAndUpdate(
    { _id: req.params.id, ownerId: String(req.body.ownerId || '') },
    pick(req.body, EDITABLE),
    { returnDocument: 'after', runValidators: true }
  );
  if (!poster) return res.status(404).json({ error: 'Not found' });
  res.json(poster);
}));

// DELETE a poster
app.delete('/api/posters/:id', wrap(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ error: 'Bad id' });
  const result = await Poster.deleteOne({
    _id: req.params.id,
    ownerId: String(req.query.owner || '')
  });
  if (!result.deletedCount) return res.status(404).json({ error: 'Not found' });
  res.status(204).end();
}));

// Any error ends up here
app.use((err, req, res, next) => {
  if (err.name === 'ValidationError' || err.name === 'CastError') {
    return res.status(400).json({ error: err.message });
  }
  console.error(err);
  res.status(500).json({ error: 'Server error' });
});

if (require.main === module) {
  const port = process.env.PORT || 3000;
  app.listen(port, () => console.log(`Running at http://localhost:${port}`));
}
module.exports = app;
