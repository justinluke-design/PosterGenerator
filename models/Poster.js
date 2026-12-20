const mongoose = require('mongoose');

// A "schema" describes what one poster looks like in the database.
const posterSchema = new mongoose.Schema(
  {
    ownerId: { type: String, required: true, index: true },   // which browser made it
    title:   { type: String, required: true, trim: true, maxlength: 80 },
    date:    { type: String, trim: true, maxlength: 40, default: '' },
    time:    { type: String, trim: true, maxlength: 40, default: '' },
    cost:    { type: String, trim: true, maxlength: 40, default: '' },
    extra:   { type: String, trim: true, maxlength: 400, default: '' },

    // Three numbers recreate the exact 3D scene
    scene: {
      seed: {
        type: Number,
        required: true,
        min: 0,
        validate: { validator: Number.isInteger, message: 'seed must be a whole number' }
      },
      color: { type: String, required: true, match: /^#[0-9a-fA-F]{6}$/ },
      pose:  { type: Number, default: 0, min: 0 }
    },

    thumbnail: { type: String, maxlength: 100000, default: '' }  // small preview image
  },
  { timestamps: true }   // MongoDB adds createdAt and updatedAt automatically
);

module.exports = mongoose.model('Poster', posterSchema);
