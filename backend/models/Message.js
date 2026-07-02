const mongoose = require('mongoose');

const MessageSchema = new mongoose.Schema({
  conversation: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Conversation',
    required: true
  },
  sender: {
    type: String,
    enum: ['user', 'assistant'],
    required: true
  },
  text: {
    type: String,
    required: true
  },
  citations: [
    {
      docId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Document'
      },
      docName: {
        type: String,
        required: true
      },
      page: {
        type: String,
        default: 'N/A'
      },
      snippet: {
        type: String,
        required: true
      }
    }
  ],
  createdAt: {
    type: Date,
    default: Date.now
  }
});

module.exports = mongoose.model('Message', MessageSchema);
