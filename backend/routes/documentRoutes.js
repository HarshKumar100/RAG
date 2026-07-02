const express = require('express');
const { uploadDocument, getDocuments, deleteDocument } = require('../controllers/documentController');
const { protect } = require('../middleware/auth');
const upload = require('../middleware/upload');
const { apiLimiter } = require('../middleware/rateLimiter');

const router = express.Router();

router.use(protect); // Apply JWT protection to all routes in this router

// POST /api/documents/upload - handles single file field named 'file'
router.post('/upload', apiLimiter, upload.single('file'), uploadDocument);

// GET /api/documents - gets all documents, stats, and search filtering
router.get('/', getDocuments);

// DELETE /api/documents/:id - deletes a specific document
router.delete('/:id', deleteDocument);

module.exports = router;
