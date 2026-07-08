const mongoose = require('mongoose');

const EmbeddingSchema = new mongoose.Schema({
  document: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Document',
    required: true
  },
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  chunkId: {
    type: Number,
    required: true
  },
  text: {
    type: String,
    required: true
  },
  pageNumber: {
    type: String,
    default: 'N/A'
  },
  embedding: {
    type: [Number],
    required: true,
    select: false
  },
  createdAt: {
    type: Date,
    default: Date.now
  }
});

EmbeddingSchema.index({ user: 1, document: 1 });

module.exports = mongoose.model('Embedding', EmbeddingSchema);
