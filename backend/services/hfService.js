const { HfInference } = require('@huggingface/inference');

// Chat model: Llama 3.3 70B
const CHAT_MODEL = 'meta-llama/Llama-3.3-70B-Instruct';
// Embedding model: fast, accurate sentence-transformer
const EMBED_MODEL = 'sentence-transformers/all-MiniLM-L6-v2';

// Helper to get HF client
const getHF = () => {
  const token = process.env.HF_TOKEN || process.env.HUGGINGFACEHUB_API_TOKEN;
  if (!token || token.trim() === '') {
    throw new Error('HuggingFace API token is missing. Please set HF_TOKEN in your .env file.');
  }
  return new HfInference(token);
};

/**
 * Generate a single vector embedding using HuggingFace sentence-transformers.
 * @param {string} text
 * @returns {Promise<Array<number>>}
 */
const getEmbedding = async (text) => {
  try {
    const hf = getHF();
    // featureExtraction returns a 2D array for batches, 1D for single
    const result = await hf.featureExtraction({
      model: EMBED_MODEL,
      inputs: text
    });
    // result can be a 1D array (single input) or 2D (batch)
    if (Array.isArray(result[0])) {
      return result[0]; // First (only) embedding
    }
    return result;
  } catch (error) {
    console.error('Error generating embedding:', error.message);
    throw new Error(`Failed to generate embedding: ${error.message}`);
  }
};

/**
 * Generate embeddings for multiple texts in batches with retry/backoff.
 * @param {Array<string>} texts
 * @returns {Promise<Array<Array<number>>>}
 */
const getBatchEmbeddings = async (texts) => {
  const hf = getHF();
  const results = [];
  const batchSize = 64; // safe batch size for HF Inference API

  console.log(`Generating HF batch embeddings for ${texts.length} chunks (batch size: ${batchSize})...`);

  for (let i = 0; i < texts.length; i += batchSize) {
    const batch = texts.slice(i, i + batchSize);
    let retries = 5;
    let delay = 3000;
    let success = false;
    let embeddings = null;

    while (!success && retries > 0) {
      try {
        const result = await hf.featureExtraction({
          model: EMBED_MODEL,
          inputs: batch
        });
        // result is 2D array: [[...], [...], ...]
        embeddings = Array.isArray(result[0]) ? result : [result];
        success = true;
      } catch (error) {
        retries--;
        const isRateLimit =
          error.message?.includes('429') ||
          error.message?.includes('Rate limit') ||
          error.message?.includes('Too Many Requests') ||
          error.message?.includes('overloaded') ||
          error.status === 429;

        if (retries > 0) {
          console.warn(`HF Embedding rate limit/error. Retrying in ${delay}ms... (${retries} retries left): ${error.message}`);
          await new Promise(resolve => setTimeout(resolve, delay));
          delay = Math.min(delay * 2, 60000); // exponential backoff, cap at 60s
        } else {
          throw new Error(`Failed to generate batch embeddings: ${error.message}`);
        }
      }
    }

    if (!embeddings) {
      throw new Error('Failed to generate batch embeddings: max retries exceeded');
    }

    results.push(...embeddings);
    console.log(`  Embedded ${Math.min(i + batchSize, texts.length)} / ${texts.length} chunks`);

    // Small pause between batches to avoid rate limits
    if (i + batchSize < texts.length) {
      await new Promise(resolve => setTimeout(resolve, 1000));
    }
  }

  return results;
};

/**
 * Generate a streaming chat answer using Llama 3.3 70B via HuggingFace Inference API.
 * Returns an async generator of token strings.
 * @param {string} retrievedChunks - RAG context formatted as text
 * @param {string} userQuestion - The lawyer's question
 * @returns {AsyncGenerator<string>}
 */
const generateAnswerStream = async function* (retrievedChunks, userQuestion) {
  try {
    const hf = getHF();

    const systemPrompt = `You are a legal document assistant.

Answer ONLY using the provided document context.

If the answer does not exist in the provided context, respond:

'I could not find this information in the uploaded documents.'

Never use your own knowledge.
Never guess.
Never fabricate information.
Never create legal advice.`;

    const userContent = `Context:
${retrievedChunks}

Question:
${userQuestion}

Instructions:
* Answer only from context.
* If information is missing, say that it is not present.
* Quote relevant text where useful.
* Keep answers concise and professional.`;

    const stream = hf.chatCompletionStream({
      model: CHAT_MODEL,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userContent }
      ],
      max_tokens: 1024,
      temperature: 0.1
    });

    for await (const chunk of stream) {
      const token = chunk.choices?.[0]?.delta?.content;
      if (token) {
        yield token;
      }
    }
  } catch (error) {
    console.error('Error generating answer stream:', error.message);
    throw new Error(`HF Stream Error: ${error.message}`);
  }
};

module.exports = {
  getEmbedding,
  getBatchEmbeddings,
  generateAnswerStream
};
