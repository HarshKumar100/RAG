const { cleanText, chunkText } = require('./pdfProcessor');

/**
 * Process a TXT document into structured chunks
 * @param {Buffer} buffer 
 * @returns {Promise<Array<{text: string, pageNumber: string}>>}
 */
const processTxt = async (buffer) => {
  const rawText = buffer.toString('utf-8');
  
  const cleanedText = cleanText(rawText);
  if (!cleanedText) return [];

  const chunks = chunkText(cleanedText, 1000, 200);
  return chunks.map((chunk) => ({
    text: chunk,
    pageNumber: 'N/A'
  }));
};

module.exports = {
  processTxt
};
