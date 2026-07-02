const { GoogleGenerativeAI } = require('@google/generative-ai');

// Helper to initialize GenAI safely
const getGenAI = () => {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'YOUR_GEMINI_API_KEY_HERE' || apiKey.trim() === '') {
    throw new Error('Google Gemini API Key is missing. Please configure GEMINI_API_KEY in your .env file.');
  }
  return new GoogleGenerativeAI(apiKey);
};

/**
 * Generate vector embeddings for a given text.
 * @param {string} text 
 * @returns {Promise<Array<number>>}
 */
const getEmbedding = async (text) => {
  try {
    const genAI = getGenAI();
    const model = genAI.getGenerativeModel({ model: 'gemini-embedding-2' });
    const result = await model.embedContent(text);
    return result.embedding.values;
  } catch (error) {
    console.error('Error generating embedding:', error);
    throw new Error(`Failed to generate embedding: ${error.message}`);
  }
};

/**
 * Generate vector embeddings for multiple texts in batches, with rate limit handling and retries.
 * @param {Array<string>} texts 
 * @returns {Promise<Array<Array<number>>>}
 */
const getBatchEmbeddings = async (texts) => {
  try {
    const genAI = getGenAI();
    const model = genAI.getGenerativeModel({ model: 'gemini-embedding-2' });
    const results = [];
    const batchSize = 100; // 100 texts per batch request (maximum allowed by Gemini API)
    
    for (let i = 0; i < texts.length; i += batchSize) {
      const batchTexts = texts.slice(i, i + batchSize);
      
      // Retry mechanism
      let retries = 6;
      let delay = 5000; // start with 5 seconds retry delay
      let success = false;
      let embeddings = null;
      
      while (!success && retries > 0) {
        try {
          const response = await model.batchEmbedContents({
            requests: batchTexts.map(text => ({
              content: { parts: [{ text }] }
            }))
          });
          embeddings = response.embeddings.map(e => e.values);
          success = true;
        } catch (error) {
          retries--;
          const isRateLimit = error.message?.includes('429') || error.message?.includes('Quota exceeded') || error.message?.includes('Too Many Requests');
          if (isRateLimit && retries > 0) {
            console.warn(`Gemini Embedding rate limit hit. Retrying in ${delay}ms... (${retries} retries left)`);
            await new Promise(resolve => setTimeout(resolve, delay));
            delay *= 2; // exponential backoff
          } else {
            throw new Error(`Failed to generate batch embeddings: ${error.message}`);
          }
        }
      }
      
      if (!embeddings) {
        throw new Error(`Failed to generate batch embeddings: Max retries exceeded`);
      }
      
      results.push(...embeddings);
      
      // Put a 7 seconds delay between successful batches to respect overall rate limits (15 RPM)
      if (i + batchSize < texts.length) {
        await new Promise(resolve => setTimeout(resolve, 7000));
      }
    }
    
    return results;
  } catch (error) {
    console.error('Error generating batch embeddings:', error);
    throw error;
  }
};

/**
 * Generate a streaming response from Gemini 1.5 Flash using the RAG prompt instructions.
 * @param {string} retrievedChunks - The RAG context chunks formatted as text.
 * @param {string} userQuestion - The question asked by the lawyer.
 * @returns {Promise<AsyncGenerator<any, void, unknown>>}
 */
const generateAnswerStream = async (retrievedChunks, userQuestion) => {
  try {
    const genAI = getGenAI();
    const model = genAI.getGenerativeModel({
      model: 'gemini-3.1-flash-lite',
      systemInstruction: `You are a legal document assistant.

Answer ONLY using the provided document context.

If the answer does not exist in the provided context, respond:

'I could not find this information in the uploaded documents.'

Never use your own knowledge.
Never guess.
Never fabricate information.
Never create legal advice.`
    });

    const prompt = `Context:
${retrievedChunks}

Question:
${userQuestion}

Instructions:
* Answer only from context.
* If information is missing, say that it is not present.
* Quote relevant text where useful.
* Keep answers concise and professional.`;

    const result = await model.generateContentStream(prompt);
    return result.stream;
  } catch (error) {
    console.error('Error initiating chat stream:', error);
    throw new Error(`Gemini Stream Error: ${error.message}`);
  }
};

module.exports = {
  getEmbedding,
  getBatchEmbeddings,
  generateAnswerStream
};
