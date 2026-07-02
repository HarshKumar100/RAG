const fs = require('fs');
const path = require('path');
const jsonDb = require('../utils/jsonDb');
const { processPdf } = require('../services/pdfProcessor');
const { processDocx } = require('../services/docxProcessor');
const { processTxt } = require('../services/txtProcessor');
const { getEmbedding, getBatchEmbeddings } = require('../services/geminiService');
const { saveEmbeddings, deleteEmbeddings } = require('../services/vectorStoreService');

// Batch processing helper using Gemini batch API to respect rate limits
const batchEmbeddings = async (chunks) => {
  const texts = chunks.map(c => c.text);
  console.log(`Generating batch embeddings for ${texts.length} chunks using Gemini Batch API...`);
  const embeddings = await getBatchEmbeddings(texts);
  
  return chunks.map((chunk, index) => ({
    chunkId: index + 1,
    text: chunk.text,
    pageNumber: chunk.pageNumber || 'N/A',
    embedding: embeddings[index]
  }));
};

// @desc    Upload & process a document
// @route   POST /api/documents/upload
// @access  Private
const uploadDocument = async (req, res) => {
  if (!req.file) {
    return res.status(400).json({ success: false, message: 'Please upload a file' });
  }

  const userId = req.user._id;
  const originalName = req.file.originalname;
  const filePath = req.file.path;
  const fileSize = req.file.size;
  const extension = path.extname(originalName).toLowerCase();
  
  let tempCreatedDoc = null;

  try {
    // 1. Duplicate Detection
    const duplicate = await jsonDb.findOne('documents', { user: userId, originalName: originalName });
    if (duplicate) {
      if (fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
      }
      return res.status(400).json({
        success: false,
        message: `A document named "${originalName}" has already been uploaded. Please delete it first or rename the file.`
      });
    }

    // Determine type
    let fileType = '';
    let rawChunks = [];

    if (extension === '.pdf') {
      fileType = 'pdf';
      const fileBuffer = fs.readFileSync(filePath);
      rawChunks = await processPdf(fileBuffer);
    } else if (extension === '.docx') {
      fileType = 'docx';
      const fileBuffer = fs.readFileSync(filePath);
      rawChunks = await processDocx(fileBuffer);
    } else if (extension === '.txt') {
      fileType = 'txt';
      const fileBuffer = fs.readFileSync(filePath);
      rawChunks = await processTxt(fileBuffer);
    } else {
      if (fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
      }
      return res.status(400).json({ success: false, message: 'Unsupported file type' });
    }

    if (rawChunks.length === 0) {
      if (fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
      }
      return res.status(400).json({ success: false, message: 'No readable text found in document.' });
    }

    // 2. Parse Tags (if any are sent in req.body)
    let tags = [];
    if (req.body.tags) {
      try {
        tags = JSON.parse(req.body.tags);
      } catch (e) {
        tags = req.body.tags.split(',').map(t => t.trim()).filter(Boolean);
      }
    }

    // 3. Save Document Metadata in Local JSON DB
    const doc = await jsonDb.create('documents', {
      user: userId,
      originalName,
      filename: req.file.filename,
      path: filePath,
      fileType,
      fileSize,
      tags
    });
    tempCreatedDoc = doc;

    // 4. Generate Embeddings using Gemini with batching
    console.log(`Generating embeddings for ${rawChunks.length} chunks...`);
    const chunksWithEmbeddings = await batchEmbeddings(rawChunks, 5);

    // 5. Store embeddings locally on disk (vector_store/user_id/document_id.json)
    await saveEmbeddings(userId, doc._id, chunksWithEmbeddings);

    // 6. Save Chunk metadata in Local JSON DB (embeddings table)
    const mongoEmbeddings = chunksWithEmbeddings.map(chunk => ({
      document: doc._id,
      user: userId,
      chunkId: chunk.chunkId,
      text: chunk.text,
      pageNumber: chunk.pageNumber
    }));
    await jsonDb.insertMany('embeddings', mongoEmbeddings);

    res.status(201).json({
      success: true,
      message: 'Document uploaded and processed successfully.',
      data: doc
    });

  } catch (error) {
    console.error('Document processing error:', error);
    
    // Clean up uploaded file if processing failed
    if (fs.existsSync(filePath)) {
      try { fs.unlinkSync(filePath); } catch (e) {}
    }
    
    // Clean up DB document if created
    if (tempCreatedDoc) {
      try {
        await jsonDb.findByIdAndDelete('documents', tempCreatedDoc._id);
        await jsonDb.deleteMany('embeddings', { document: tempCreatedDoc._id });
        await deleteEmbeddings(userId, tempCreatedDoc._id);
      } catch (e) {}
    }

    res.status(500).json({
      success: false,
      message: `Failed to process document: ${error.message}`
    });
  }
};

// @desc    Get user's documents with search and statistics
// @route   GET /api/documents
// @access  Private
const getDocuments = async (req, res) => {
  try {
    const userId = req.user._id;
    const { name, tag, startDate, endDate } = req.query;

    // Build filter
    const filter = { user: userId };

    if (name) {
      filter.originalName = { $regex: name, $options: 'i' };
    }

    if (tag) {
      filter.tags = { $in: [tag] };
    }

    if (startDate || endDate) {
      // jsonDb search supports dates checking
      filter.createdAt = {};
      if (startDate) {
        filter.createdAt.$gte = startDate;
      }
      if (endDate) {
        filter.createdAt.$lte = endDate;
      }
    }

    const rawDocuments = await jsonDb.find('documents', filter);
    // Sort descending by date
    const documents = rawDocuments.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

    // Compute stats
    const allUserDocs = await jsonDb.find('documents', { user: userId });
    const totalDocs = allUserDocs.length;
    const totalSize = allUserDocs.reduce((acc, doc) => acc + doc.fileSize, 0);

    // Count chats (conversations)
    const totalChats = await jsonDb.countDocuments('conversations', { user: userId });

    res.status(200).json({
      success: true,
      data: documents,
      stats: {
        totalDocuments: totalDocs,
        totalChats: totalChats,
        storageUsedBytes: totalSize,
        storageUsedFormatted: `${(totalSize / (1024 * 1024)).toFixed(2)} MB`
      }
    });

  } catch (error) {
    console.error('Error fetching documents:', error);
    res.status(500).json({ success: false, message: 'Server error fetching documents' });
  }
};

// @desc    Delete document
// @route   DELETE /api/documents/:id
// @access  Private
const deleteDocument = async (req, res) => {
  try {
    const userId = req.user._id;
    const docId = req.params.id;

    // Find and check ownership
    const doc = await jsonDb.findOne('documents', { _id: docId, user: userId });
    if (!doc) {
      return res.status(404).json({ success: false, message: 'Document not found or unauthorized' });
    }

    // 1. Remove local file
    if (fs.existsSync(doc.path)) {
      fs.unlinkSync(doc.path);
    }

    // 2. Remove embeddings local json file
    await deleteEmbeddings(userId, docId);

    // 3. Remove DB embeddings
    await jsonDb.deleteMany('embeddings', { document: docId });

    // 4. Remove citations or references in messages
    // Update matching entries in local messages
    await jsonDb.updateMany(
      'messages',
      { 'citations.docId': docId },
      {
        $set: { 'citations.$[elem].docName': `${doc.originalName} (Deleted)` }
      },
      {
        arrayFilters: [{ 'elem.docId': docId }]
      }
    );

    // 5. Delete document metadata
    await jsonDb.findByIdAndDelete('documents', docId);

    res.status(200).json({
      success: true,
      message: 'Document and associated vectors deleted successfully.'
    });

  } catch (error) {
    console.error('Error deleting document:', error);
    res.status(500).json({ success: false, message: 'Server error during document deletion' });
  }
};

module.exports = {
  uploadDocument,
  getDocuments,
  deleteDocument
};
