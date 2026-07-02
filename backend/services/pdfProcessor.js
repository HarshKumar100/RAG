const pdfParse = require('pdf-parse');

/**
 * Extracts text page-by-page from a PDF buffer.
 * @param {Buffer} buffer 
 * @returns {Promise<Array<{pageNumber: number, text: string}>>}
 */
const extractPagesFromPdf = async (buffer) => {
  const pages = [];

  const pagerender = async (pageData) => {
    const textContent = await pageData.getTextContent();
    let lastY, text = '';
    for (let item of textContent.items) {
      if (lastY === item.transform[5] || !lastY) {
        text += item.str;
      } else {
        text += '\n' + item.str;
      }
      lastY = item.transform[5];
    }
    
    pages.push({
      pageNumber: pageData.pageIndex + 1,
      text: text
    });
    
    return text;
  };

  const options = {
    pagerender: pagerender
  };

  await pdfParse(buffer, options);

  // Ensure pages are sorted in order
  pages.sort((a, b) => a.pageNumber - b.pageNumber);
  return pages;
};

/**
 * Clean text: remove extra spaces, remove page number artifacts if any, normalize line breaks
 * @param {string} text 
 * @returns {string}
 */
const cleanText = (text) => {
  if (!text) return '';
  return text
    .replace(/\r\n/g, '\n')       // Normalize line breaks
    .replace(/\r/g, '\n')
    .replace(/[ \t]+/g, ' ')      // Clean horizontal spaces
    .replace(/\n\s*\n/g, '\n\n')  // Max two consecutive line breaks
    .trim();
};

/**
 * Split text into chunks of specified size and overlap.
 * @param {string} text 
 * @param {number} size 
 * @param {number} overlap 
 * @returns {Array<string>}
 */
const chunkText = (text, size = 1000, overlap = 200) => {
  const chunks = [];
  if (!text) return chunks;

  let index = 0;
  while (index < text.length) {
    const chunk = text.substring(index, index + size);
    chunks.push(chunk);
    
    // Increment index by (size - overlap)
    index += (size - overlap);

    // Guard against infinite loop if overlap >= size
    if (size <= overlap) {
      break;
    }
  }
  return chunks;
};

/**
 * Process a PDF document into structured chunks
 * @param {Buffer} buffer 
 * @returns {Promise<Array<{text: string, pageNumber: string}>>}
 */
const processPdf = async (buffer) => {
  const pages = await extractPagesFromPdf(buffer);
  const processedChunks = [];

  for (const page of pages) {
    const cleanedText = cleanText(page.text);
    if (!cleanedText) continue;

    const chunks = chunkText(cleanedText, 1000, 200);
    chunks.forEach((chunkText) => {
      processedChunks.push({
        text: chunkText,
        pageNumber: page.pageNumber.toString()
      });
    });
  }

  return processedChunks;
};

module.exports = {
  processPdf,
  cleanText,
  chunkText
};
