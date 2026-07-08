const { GoogleGenerativeAI } = require('@google/generative-ai');

const CLAUSE_KEYWORDS = [
  { title: 'Terms and Conditions', patterns: [/terms and conditions/i, /terms of use/i, /conditions of this agreement/i] },
  { title: 'Disclaimer', patterns: [/disclaimer/i, /no warranty/i, /without liability/i] },
  { title: 'Agreement / Contract', patterns: [/agreement/i, /contract/i, /this agreement/i] },
  { title: 'Termination', patterns: [/termination/i, /terminate/i, /expiry/i, /end of term/i] },
  { title: 'Confidentiality', patterns: [/confidential/i, /non-disclosure/i, /nda/i] },
  { title: 'Liability', patterns: [/liability/i, /limited liability/i, /indemn/i] },
  { title: 'Payment', patterns: [/payment/i, /fee/i, /invoice/i, /charges?/i] },
  { title: 'Governing Law', patterns: [/governing law/i, /jurisdiction/i, /venue/i] },
  { title: 'Dispute Resolution', patterns: [/arbitration/i, /mediation/i, /dispute resolution/i, /litigation/i] },
  { title: 'Force Majeure', patterns: [/force majeure/i] },
  { title: 'Assignment', patterns: [/assignment/i, /assign/i] },
  { title: 'Notice', patterns: [/notice/i, /written notice/i] },
  { title: 'Privacy / Data', patterns: [/privacy/i, /data protection/i, /personal data/i, /gdpr/i] }
];

const getGenAI = () => {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'YOUR_GEMINI_API_KEY_HERE' || apiKey.trim() === '') {
    throw new Error('Google Gemini API Key is missing. Please configure GEMINI_API_KEY in your .env file.');
  }

  return new GoogleGenerativeAI(apiKey);
};

const stripCodeFences = (text) => {
  if (!text) return '';
  return text
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim();
};

const safeParseJson = (text) => {
  const cleaned = stripCodeFences(text);
  return JSON.parse(cleaned);
};

const buildCandidateExcerpts = (chunks, maxCandidates = 8) => {
  const candidates = [];

  for (const chunk of chunks) {
    const matchedClause = CLAUSE_KEYWORDS.find(({ patterns }) => patterns.some((pattern) => pattern.test(chunk.text)));
    if (!matchedClause) {
      continue;
    }

    candidates.push({
      title: matchedClause.title,
      pageNumber: chunk.pageNumber || 'N/A',
      excerpt: chunk.text.slice(0, 1200)
    });

    if (candidates.length >= maxCandidates) {
      break;
    }
  }

  if (candidates.length === 0) {
    return chunks.slice(0, maxCandidates).map((chunk) => ({
      title: 'General Document Content',
      pageNumber: chunk.pageNumber || 'N/A',
      excerpt: chunk.text.slice(0, 1200)
    }));
  }

  return candidates;
};

const buildHeuristicInsights = (chunks) => {
  const extractedClauses = [];
  const seenTitles = new Set();

  for (const chunk of chunks) {
    for (const clause of CLAUSE_KEYWORDS) {
      if (seenTitles.has(clause.title)) {
        continue;
      }

      if (!clause.patterns.some((pattern) => pattern.test(chunk.text))) {
        continue;
      }

      seenTitles.add(clause.title);
      extractedClauses.push({
        title: clause.title,
        summary: `Relevant language was found in a section that appears to cover ${clause.title.toLowerCase()}.`,
        importance: 'medium',
        pageNumber: chunk.pageNumber || 'N/A',
        evidence: chunk.text.slice(0, 220)
      });

      if (extractedClauses.length >= 5) {
        break;
      }
    }

    if (extractedClauses.length >= 5) {
      break;
    }
  }

  return {
    documentType: extractedClauses.length > 0 ? 'Legal Document' : 'Unknown',
    overallSummary: extractedClauses.length > 0
      ? 'The document contains multiple legal-style clauses, including likely contractual and risk-related provisions.'
      : 'No obvious clause markers were detected in the uploaded text.',
    keyClauses: extractedClauses,
    keyRisks: [],
    source: 'heuristic',
    extractedAt: new Date().toISOString()
  };
};

const parseModelResponse = (rawText) => {
  const parsed = safeParseJson(rawText);

  return {
    documentType: parsed.documentType || 'Legal Document',
    overallSummary: parsed.overallSummary || parsed.summary || '',
    keyClauses: Array.isArray(parsed.keyClauses)
      ? parsed.keyClauses.map((clause) => ({
          title: clause.title || clause.name || 'Clause',
          summary: clause.summary || clause.description || '',
          importance: clause.importance || clause.riskLevel || 'medium',
          pageNumber: clause.pageNumber || clause.page || 'N/A',
          evidence: clause.evidence || clause.quote || ''
        }))
      : [],
    keyRisks: Array.isArray(parsed.keyRisks)
      ? parsed.keyRisks
      : Array.isArray(parsed.redFlags)
        ? parsed.redFlags
        : [],
    source: 'gemini',
    extractedAt: new Date().toISOString()
  };
};

const extractLegalInsights = async ({ originalName, fileType, chunks }) => {
  const excerptCandidates = buildCandidateExcerpts(chunks);
  const contextText = excerptCandidates
    .map((item, index) => `Excerpt ${index + 1}\nTitle Hint: ${item.title}\nPage: ${item.pageNumber}\nText:\n${item.excerpt}`)
    .join('\n\n---\n\n');

  const prompt = `You are a legal document ingestion engine for a lawyer-facing RAG system.

Task:
Analyze the uploaded document and extract the most important legal clauses or sections.

Document metadata:
- File name: ${originalName}
- File type: ${fileType}

Rules:
- Return ONLY valid JSON.
- Do not add markdown fences.
- Do not guess facts that are not present in the text.
- Prefer concise plain-English summaries.
- Highlight clauses such as terms and conditions, disclaimer, agreement, termination, liability, confidentiality, payment, governing law, arbitration, notice, force majeure, assignment, privacy, and similar legal risk sections.

JSON schema:
{
  "documentType": "string",
  "overallSummary": "string",
  "keyClauses": [
    {
      "title": "string",
      "summary": "string",
      "importance": "high|medium|low",
      "pageNumber": "string",
      "evidence": "string"
    }
  ],
  "keyRisks": ["string"]
}

Text to analyze:
${contextText}`;

  try {
    const genAI = getGenAI();
    const model = genAI.getGenerativeModel({
      model: 'gemini-3.1-flash-lite'
    });

    const result = await model.generateContent(prompt);
    const rawText = result.response.text();

    if (!rawText || !rawText.trim()) {
      throw new Error('Empty response from Gemini.');
    }

    return parseModelResponse(rawText);
  } catch (error) {
    console.warn(`Legal insight extraction fallback used for ${originalName}: ${error.message}`);
    return buildHeuristicInsights(chunks);
  }
};

module.exports = {
  extractLegalInsights
};