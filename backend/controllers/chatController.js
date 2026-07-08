const Document = require('../models/Document');
const Conversation = require('../models/Conversation');
const Message = require('../models/Message');
const { getEmbedding, generateAnswerStream } = require('../services/hfService');
const { searchSimilarity } = require('../services/vectorStoreService');

// @desc    Query the RAG engine and stream responses
// @route   POST /api/chat/query
// @access  Private
const queryRAG = async (req, res) => {
  const userId = req.user._id;
  const { question, conversationId } = req.body;

  if (!question) {
    return res.status(400).json({ success: false, message: 'Please provide a question.' });
  }

  try {
    // 1. Get or Create Conversation
    let conversation;
    let isNewConversation = false;

    if (conversationId) {
      conversation = await Conversation.findOne({ _id: conversationId, user: userId });
      if (!conversation) {
        return res.status(404).json({ success: false, message: 'Conversation not found.' });
      }
    } else {
      // Create new conversation
      const title = question.length > 45 ? `${question.substring(0, 45)}...` : question;
      conversation = await Conversation.create({
        user: userId,
        title: title,
        updatedAt: new Date()
      });
      isNewConversation = true;
    }

    // 2. Generate Query Embedding
    const queryEmbed = await getEmbedding(question);

    // 3. Search local vector store for top 5 chunks
    const topChunks = await searchSimilarity(userId, queryEmbed, null, 5);

    // 4. If no documents have been processed, return grounded fallback answer via SSE
    if (topChunks.length === 0) {
      // Create User message
      await Message.create({
        conversation: conversation._id,
        sender: 'user',
        text: question
      });

      const fallbackText = "I could not find this information in the uploaded documents because no documents have been uploaded yet.";

      // Setup SSE Stream headers
      res.writeHead(200, {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        'Connection': 'keep-alive',
        'X-Accel-Buffering': 'no'
      });

      // Send metadata payload
      res.write(`data: ${JSON.stringify({
        type: 'metadata',
        conversationId: conversation._id,
        title: conversation.title,
        isNewConversation,
        citations: []
      })}\n\n`);

      // Stream fallback text
      res.write(`data: ${JSON.stringify({ type: 'token', text: fallbackText })}\n\n`);

      // Create Assistant message
      await Message.create({
        conversation: conversation._id,
        sender: 'assistant',
        text: fallbackText,
        citations: []
      });

      // Update conversation timestamp
      await Conversation.updateOne({ _id: conversation._id }, { $set: { updatedAt: new Date() } });

      res.write(`data: ${JSON.stringify({ type: 'done' })}\n\n`);
      return res.end();
    }

    // 5. Gather unique Document names for citations
    const docIds = [...new Set(topChunks.map(c => c.docId))];
    const docs = await Document.find({ _id: { $in: docIds } }).select('originalName').lean();
    const docMap = {};
    docs.forEach(d => {
      docMap[d._id.toString()] = d.originalName;
    });

    // 6. Format context chunks & citation tags
    let retrievedChunksText = '';
    const citations = [];

    topChunks.forEach((chunk, index) => {
      const docName = docMap[chunk.docId] || 'Unknown Document';
      
      retrievedChunksText += `--- Chunk ${index + 1} (Source: ${docName}, Page: ${chunk.pageNumber}) ---\n${chunk.text}\n\n`;
      
      citations.push({
        docId: chunk.docId,
        docName: docName,
        page: chunk.pageNumber,
        snippet: chunk.text.substring(0, 200) + (chunk.text.length > 200 ? '...' : '')
      });
    });

    // 7. Save User Message in local database
    await Message.create({
      conversation: conversation._id,
      sender: 'user',
      text: question
    });

    // 8. Setup SSE Stream headers
    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      'Connection': 'keep-alive',
      'X-Accel-Buffering': 'no'
    });

    // Send metadata payload
    res.write(`data: ${JSON.stringify({
      type: 'metadata',
      conversationId: conversation._id,
      title: conversation.title,
      isNewConversation,
      citations
    })}\n\n`);

    // 9. Call HuggingFace LLM Stream (async generator yielding plain token strings)
    const hfStream = generateAnswerStream(retrievedChunksText, question);
    let fullResponseText = '';

    for await (const token of hfStream) {
      fullResponseText += token;
      res.write(`data: ${JSON.stringify({ type: 'token', text: token })}\n\n`);
    }

    // 10. Save Assistant message in database
    await Message.create({
      conversation: conversation._id,
      sender: 'assistant',
      text: fullResponseText,
      citations: citations
    });

    // Update conversation timestamp
    await Conversation.updateOne({ _id: conversation._id }, { $set: { updatedAt: new Date() } });

    res.write(`data: ${JSON.stringify({ type: 'done' })}\n\n`);
    res.end();

  } catch (error) {
    console.error('Chat error:', error);
    if (res.headersSent) {
      res.write(`data: ${JSON.stringify({ type: 'error', error: error.message })}\n\n`);
      res.end();
    } else {
      res.status(500).json({ success: false, message: `Chat query failed: ${error.message}` });
    }
  }
};

// @desc    Get user's chat conversations & message history
// @route   GET /api/chat/history
// @access  Private
const getChatHistory = async (req, res) => {
  try {
    const userId = req.user._id;
    const { conversationId } = req.query;

    if (conversationId) {
      const conversation = await Conversation.findOne({ _id: conversationId, user: userId }).lean();
      if (!conversation) {
        return res.status(404).json({ success: false, message: 'Conversation not found.' });
      }

      const messages = await Message.find({ conversation: conversationId }).sort({ createdAt: 1 }).lean();

      return res.status(200).json({
        success: true,
        data: {
          conversation,
          messages
        }
      });
    } else {
      const conversations = await Conversation.find({ user: userId }).sort({ updatedAt: -1 }).lean();

      return res.status(200).json({
        success: true,
        data: conversations
      });
    }

  } catch (error) {
    console.error('Error fetching chat history:', error);
    res.status(500).json({ success: false, message: 'Server error fetching chat history.' });
  }
};

module.exports = {
  queryRAG,
  getChatHistory
};
