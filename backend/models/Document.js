const mongoose = require('mongoose');

const DocumentSchema = new mongoose.Schema({
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  originalName: {
    type: String,
    required: true
  },
  filename: {
    type: String,
    required: true
  },
  path: {
    type: String,
    default: ''
  },
  mimeType: {
    type: String,
    default: ''
  },
  data: {
    type: Buffer,
    required: true,
    select: false
  },
  fileType: {
    type: String,
    enum: ['pdf', 'docx', 'txt'],
    required: true
  },
  fileSize: {
    type: Number,
    required: true
  },
  tags: {
    type: [String],
    default: []
  },
  legalInsights: {
    documentType: {
      type: String,
      default: 'Unknown'
    },
    overallSummary: {
      type: String,
      default: ''
    },
    keyClauses: {
      type: [mongoose.Schema.Types.Mixed],
      default: []
    },
    keyRisks: {
      type: [mongoose.Schema.Types.Mixed],
      default: []
    },
    source: {
      type: String,
      default: 'fallback'
    },
    extractedAt: {
      type: Date,
      default: Date.now
    }
  },
  createdAt: {
    type: Date,
    default: Date.now
  }
});

module.exports = mongoose.model('Document', DocumentSchema);
