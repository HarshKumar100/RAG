const express = require('express');
const { queryRAG, getChatHistory } = require('../controllers/chatController');
const { protect } = require('../middleware/auth');
const { apiLimiter } = require('../middleware/rateLimiter');

const router = express.Router();

router.use(protect); // Apply JWT protection to all routes in this router

// POST /api/chat/query - query the RAG and streams response
router.post('/query', apiLimiter, queryRAG);

// GET /api/chat/history - fetch chats list or message history
router.get('/history', getChatHistory);

module.exports = router;
