const Embedding = require('../models/Embedding');

/**
 * Calculates cosine similarity between two vectors.
 * @param {Array<number>} vecA 
 * @param {Array<number>} vecB 
 * @returns {number}
 */
const cosineSimilarity = (vecA, vecB) => {
  if (vecA.length !== vecB.length) {
    return 0;
  }
  let dotProduct = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < vecA.length; i++) {
    dotProduct += vecA[i] * vecB[i];
    normA += vecA[i] * vecA[i];
    normB += vecB[i] * vecB[i];
  }
  if (normA === 0 || normB === 0) {
    return 0;
  }
  return dotProduct / (Math.sqrt(normA) * Math.sqrt(normB));
};

/**
 * Saves embeddings to MongoDB.
 * @param {string} userId 
 * @param {string} docId 
 * @param {Array<{chunk_id: number, text: string, embedding: Array<number>, pageNumber: string}>} chunksWithEmbeddings 
 */
const saveEmbeddings = async (userId, docId, chunksWithEmbeddings) => {
  const docs = chunksWithEmbeddings.map((chunk) => ({
    document: docId,
    user: userId,
    chunkId: chunk.chunkId || chunk.chunk_id,
    text: chunk.text,
    pageNumber: chunk.pageNumber || 'N/A',
    embedding: chunk.embedding
  }));

  if (docs.length > 0) {
    await Embedding.insertMany(docs);
  }
};

/**
 * Deletes MongoDB embeddings for a given document.
 * @param {string} userId 
 * @param {string} docId 
 */
const deleteEmbeddings = async (userId, docId) => {
  await Embedding.deleteMany({ user: userId, document: docId });
};

/**
 * Searches MongoDB embeddings for a specific user and returns the top K most similar chunks.
 * @param {string} userId 
 * @param {Array<number>} queryEmbedding 
 * @param {Array<string>} [allowedDocIds] - Optional filter for specific documents
 * @param {number} [topK] 
 * @returns {Promise<Array<{chunk_id: number, text: string, score: number, docId: string, pageNumber: string}>>}
 */
const searchSimilarity = async (userId, queryEmbedding, allowedDocIds = null, topK = 5) => {
  const results = [];

  const filter = { user: userId };
  if (allowedDocIds && allowedDocIds.length > 0) {
    filter.document = { $in: allowedDocIds };
  }

  const chunks = await Embedding.find(filter).select('+embedding').lean();

  for (const chunk of chunks) {
    const score = cosineSimilarity(queryEmbedding, chunk.embedding);
    results.push({
      chunk_id: chunk.chunkId,
      text: chunk.text,
      score: score,
      docId: chunk.document.toString(),
      pageNumber: chunk.pageNumber || 'N/A'
    });
  }

  // Sort by score descending and return top K
  results.sort((a, b) => b.score - a.score);
  return results.slice(0, topK);
};

module.exports = {
  saveEmbeddings,
  deleteEmbeddings,
  searchSimilarity,
  cosineSimilarity
};
