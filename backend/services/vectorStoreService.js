const fs = require('fs');
const path = require('path');

// Base path for vector store
const VECTOR_STORE_DIR = path.join(__dirname, '..', 'vector_store');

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
 * Saves embeddings to a local JSON file under vector_store/user_id/document_id.json.
 * @param {string} userId 
 * @param {string} docId 
 * @param {Array<{chunk_id: number, text: string, embedding: Array<number>, pageNumber: string}>} chunksWithEmbeddings 
 */
const saveEmbeddings = async (userId, docId, chunksWithEmbeddings) => {
  const userDir = path.join(VECTOR_STORE_DIR, userId.toString());
  
  if (!fs.existsSync(userDir)) {
    fs.mkdirSync(userDir, { recursive: true });
  }

  const filePath = path.join(userDir, `${docId.toString()}.json`);
  fs.writeFileSync(filePath, JSON.stringify(chunksWithEmbeddings, null, 2), 'utf-8');
};

/**
 * Deletes local embeddings JSON file for a given document.
 * @param {string} userId 
 * @param {string} docId 
 */
const deleteEmbeddings = async (userId, docId) => {
  const filePath = path.join(VECTOR_STORE_DIR, userId.toString(), `${docId.toString()}.json`);
  if (fs.existsSync(filePath)) {
    fs.unlinkSync(filePath);
  }
};

/**
 * Searches across all JSON embedding files for a specific user and returns the top K most similar chunks.
 * @param {string} userId 
 * @param {Array<number>} queryEmbedding 
 * @param {Array<string>} [allowedDocIds] - Optional filter for specific documents
 * @param {number} [topK] 
 * @returns {Promise<Array<{chunk_id: number, text: string, score: number, docId: string, pageNumber: string}>>}
 */
const searchSimilarity = async (userId, queryEmbedding, allowedDocIds = null, topK = 5) => {
  const userDir = path.join(VECTOR_STORE_DIR, userId.toString());
  const results = [];

  if (!fs.existsSync(userDir)) {
    return results;
  }

  const files = fs.readdirSync(userDir).filter(file => file.endsWith('.json'));

  for (const file of files) {
    const docId = path.basename(file, '.json');
    
    // Filter if allowedDocIds is provided (to narrow down search to specific documents if desired)
    if (allowedDocIds && !allowedDocIds.includes(docId)) {
      continue;
    }

    const filePath = path.join(userDir, file);
    try {
      const content = fs.readFileSync(filePath, 'utf-8');
      const chunks = JSON.parse(content);

      for (const chunk of chunks) {
        const score = cosineSimilarity(queryEmbedding, chunk.embedding);
        results.push({
          chunk_id: chunk.chunk_id || chunk.chunkId,
          text: chunk.text,
          score: score,
          docId: docId,
          pageNumber: chunk.pageNumber || 'N/A'
        });
      }
    } catch (error) {
      console.error(`Error reading or parsing vector store file ${file}:`, error);
    }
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
