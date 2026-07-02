const mammoth = require('mammoth');
const { cleanText, chunkText } = require('./pdfProcessor');

/**
 * Process a DOCX document into structured chunks
 * @param {Buffer} buffer 
 * @returns {Promise<Array<{text: string, pageNumber: string}>>}
 */
const processDocx = async (buffer) => {
  const result = await mammoth.extractRawText({ buffer });
  const rawText = result.value;
  
  const cleanedText = cleanText(rawText);
  if (!cleanedText) return [];

  const chunks = chunkText(cleanedText, 1000, 200);
  return chunks.map((chunk) => ({
    text: chunk,
    pageNumber: 'N/A'
  }));
};

module.exports = {
  processDocx
};
