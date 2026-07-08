const path = require('path');
const Document = require('../models/Document');
const Embedding = require('../models/Embedding');
const Message = require('../models/Message');
const Conversation = require('../models/Conversation');
const { processPdf } = require('../services/pdfProcessor');
const { processDocx } = require('../services/docxProcessor');
const { processTxt } = require('../services/txtProcessor');
const { getBatchEmbeddings } = require('../services/hfService');
const { saveEmbeddings, deleteEmbeddings } = require('../services/vectorStoreService');
const { extractLegalInsights } = require('../services/legalExtractionService');

const CLAUSE_HINT_PATTERNS = {
  'Terms and Conditions': [/terms and conditions/i, /terms of use/i, /conditions of this agreement/i],
  Disclaimer: [/disclaimer/i, /no warranty/i, /without liability/i],
  'Agreement / Contract': [/agreement/i, /contract/i, /this agreement/i],
  Termination: [/termination/i, /terminate/i, /expiry/i, /end of term/i],
  Confidentiality: [/confidential/i, /non-disclosure/i, /nda/i],
  Liability: [/liability/i, /limited liability/i, /indemn/i],
  Payment: [/payment/i, /fee/i, /invoice/i, /charges?/i],
  'Governing Law': [/governing law/i, /jurisdiction/i, /venue/i],
  'Dispute Resolution': [/arbitration/i, /mediation/i, /dispute resolution/i, /litigation/i],
  'Privacy / Data': [/privacy/i, /data protection/i, /personal data/i, /gdpr/i]
};

const getClauseRegexes = (title = '') => {
  const fallback = title
    .split(/\s|\//)
    .map((part) => part.trim())
    .filter((part) => part.length > 2)
    .map((part) => new RegExp(part, 'i'));

  if (CLAUSE_HINT_PATTERNS[title]) {
    return [...CLAUSE_HINT_PATTERNS[title], ...fallback];
  }

  return fallback;
};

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
  const fileSize = req.file.size;
  const extension = path.extname(originalName).toLowerCase();
  
  let tempCreatedDoc = null;

  try {
    // 1. Duplicate Detection
    const duplicate = await Document.findOne({ user: userId, originalName: originalName });
    if (duplicate) {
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
      rawChunks = await processPdf(req.file.buffer);
    } else if (extension === '.docx') {
      fileType = 'docx';
      rawChunks = await processDocx(req.file.buffer);
    } else if (extension === '.txt') {
      fileType = 'txt';
      rawChunks = await processTxt(req.file.buffer);
    } else {
      return res.status(400).json({ success: false, message: 'Unsupported file type' });
    }

    if (rawChunks.length === 0) {
      return res.status(400).json({ success: false, message: 'No readable text found in document.' });
    }

    const documentText = rawChunks.map((chunk) => chunk.text).join('\n\n');

    let legalInsights = {
      documentType: 'Unknown',
      overallSummary: '',
      keyClauses: [],
      keyRisks: [],
      source: 'fallback',
      extractedAt: new Date().toISOString()
    };

    try {
      legalInsights = await extractLegalInsights({
        originalName,
        fileType,
        chunks: rawChunks,
        text: documentText
      });
    } catch (analysisError) {
      console.warn(`Legal insight extraction failed for ${originalName}: ${analysisError.message}`);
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

    // 3. Save Document and original file bytes in MongoDB
    const cleanFileName = originalName.replace(/\s+/g, '_');
    const doc = await Document.create({
      user: userId,
      originalName,
      filename: `${Date.now()}_${cleanFileName}`,
      path: '',
      mimeType: req.file.mimetype,
      data: req.file.buffer,
      fileType,
      fileSize,
      tags,
      legalInsights
    });
    tempCreatedDoc = doc;

    // 4. Generate Embeddings using Gemini with batching
    console.log(`Generating embeddings for ${rawChunks.length} chunks...`);
    const chunksWithEmbeddings = await batchEmbeddings(rawChunks, 5);

    // 5. Store embeddings in MongoDB
    await saveEmbeddings(userId, doc._id, chunksWithEmbeddings);

    res.status(201).json({
      success: true,
      message: 'Document uploaded and processed successfully.',
      data: doc.toObject({ versionKey: false, transform: (_document, returnedDoc) => {
        delete returnedDoc.data;
        return returnedDoc;
      }})
    });

  } catch (error) {
    console.error('Document processing error:', error);
    
    // Clean up DB document if created
    if (tempCreatedDoc) {
      try {
        await Document.findByIdAndDelete(tempCreatedDoc._id);
        await Embedding.deleteMany({ document: tempCreatedDoc._id });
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
      filter.createdAt = {};
      if (startDate) {
        filter.createdAt.$gte = startDate;
      }
      if (endDate) {
        filter.createdAt.$lte = endDate;
      }
    }

    const documents = await Document.find(filter).select('-data').sort({ createdAt: -1 }).lean();

    // Compute stats
    const allUserDocs = await Document.find({ user: userId }).select('fileSize').lean();
    const totalDocs = allUserDocs.length;
    const totalSize = allUserDocs.reduce((acc, doc) => acc + doc.fileSize, 0);

    // Count chats (conversations)
    const totalChats = await Conversation.countDocuments({ user: userId });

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
    const doc = await Document.findOne({ _id: docId, user: userId });
    if (!doc) {
      return res.status(404).json({ success: false, message: 'Document not found or unauthorized' });
    }

    // 1. Remove embeddings
    await deleteEmbeddings(userId, docId);

    // 2. Remove citations or references in messages
    await Message.updateMany(
      { 'citations.docId': docId },
      {
        $set: { 'citations.$[elem].docName': `${doc.originalName} (Deleted)` }
      },
      {
        arrayFilters: [{ 'elem.docId': docId }]
      }
    );

    // 3. Delete document metadata and file bytes
    await Document.findByIdAndDelete(docId);

    res.status(200).json({
      success: true,
      message: 'Document and associated vectors deleted successfully.'
    });

  } catch (error) {
    console.error('Error deleting document:', error);
    res.status(500).json({ success: false, message: 'Server error during document deletion' });
  }
};

// @desc    Get full clause evidence for a document
// @route   GET /api/documents/:id/clause-evidence
// @access  Private
const getClauseEvidence = async (req, res) => {
  try {
    const userId = req.user._id;
    const docId = req.params.id;
    const title = (req.query.title || '').trim();

    const doc = await Document.findOne({ _id: docId, user: userId }).select('_id').lean();
    if (!doc) {
      return res.status(404).json({ success: false, message: 'Document not found or unauthorized' });
    }

    const chunks = await Embedding.find({ document: docId, user: userId })
      .select('text pageNumber chunkId')
      .sort({ chunkId: 1 })
      .lean();

    if (!chunks.length) {
      return res.status(404).json({ success: false, message: 'No evidence chunks found for this document.' });
    }

    const regexes = getClauseRegexes(title);
    const matchingChunk = regexes.length
      ? chunks.find((chunk) => regexes.some((pattern) => pattern.test(chunk.text)))
      : null;

    const selectedChunk = matchingChunk || chunks[0];

    res.status(200).json({
      success: true,
      data: {
        title,
        chunkId: selectedChunk.chunkId,
        pageNumber: selectedChunk.pageNumber || 'N/A',
        evidence: selectedChunk.text
      }
    });
  } catch (error) {
    console.error('Error fetching clause evidence:', error);
    res.status(500).json({ success: false, message: 'Server error fetching clause evidence' });
  }
};

module.exports = {
  uploadDocument,
  getDocuments,
  deleteDocument,
  getClauseEvidence
};
