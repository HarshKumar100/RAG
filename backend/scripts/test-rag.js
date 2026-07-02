const { cleanText, chunkText } = require('../services/pdfProcessor');
const { cosineSimilarity } = require('../services/vectorStoreService');
const jsonDb = require('../utils/jsonDb');
const bcrypt = require('bcryptjs');
const fs = require('fs');
const path = require('path');

const runTests = async () => {
  console.log('--- STARTING LOCAL RAG ENGINE INTEGRITY TEST (LOCAL JSON DB) ---');

  // Test 1: Local JSON DB CRUD
  console.log('\n[Test 1] Local JSON DB Simulation:');
  
  // Clean tables first for isolation
  await jsonDb.deleteMany('users', { email: 'test_counsel@local.firm' });
  await jsonDb.deleteMany('documents', { originalName: 'test_agreement.pdf' });

  // Create user
  const salt = await bcrypt.genSalt(10);
  const hash = await bcrypt.hash('password123', salt);
  const user = await jsonDb.create('users', {
    name: 'Test Counselor',
    email: 'test_counsel@local.firm',
    password: hash
  });
  console.log(`- Created user in JSON DB: ${user.name} (${user.email}) - ID: ${user._id}`);

  // Find user
  const foundUser = await jsonDb.findOne('users', { email: 'test_counsel@local.firm' });
  console.log(`- FindOne User check: ${foundUser ? 'PASSED' : 'FAILED'}`);
  const passMatch = await bcrypt.compare('password123', foundUser.password);
  console.log(`- Cryptographic password check: ${passMatch ? 'PASSED' : 'FAILED'}`);

  // Create document metadata
  const doc = await jsonDb.create('documents', {
    user: user._id,
    originalName: 'test_agreement.pdf',
    filename: '12345_test_agreement.pdf',
    path: 'uploads/test/12345_test_agreement.pdf',
    fileType: 'pdf',
    fileSize: 1024,
    tags: ['NDA', 'Corporate']
  });
  console.log(`- Created document metadata: ${doc.originalName} - ID: ${doc._id}`);

  // Find document by tag filter (using $in check)
  const tagFilterDocs = await jsonDb.find('documents', { tags: { $in: ['NDA'] } });
  console.log(`- Tag search filter check ($in check): ${tagFilterDocs.length > 0 ? 'PASSED' : 'FAILED'}`);

  // Find document by ID filter (using $in check with array of IDs)
  const idFilterDocs = await jsonDb.find('documents', { _id: { $in: [doc._id] } });
  console.log(`- ID list filter check ($in check): ${idFilterDocs.length > 0 ? 'PASSED' : 'FAILED'}`);

  // Test 2: Text cleanup normalization
  console.log('\n[Test 2] Text Cleaning & Normalisation:');
  const dirtyText = 'This  is a   legal document. \r\n\r\nIt contains page 12  artifacts.\t\tNew line.';
  const cleaned = cleanText(dirtyText);
  console.log(`Dirty: "${dirtyText.replace(/\n/g, '\\n')}"`);
  console.log(`Cleaned: "${cleaned.replace(/\n/g, '\\n')}"`);

  // Test 3: Text Chunking
  console.log('\n[Test 3] Semantic Text Chunking:');
  const longText = 'A'.repeat(1500);
  const chunks = chunkText(longText, 1000, 200);
  console.log(`Original length: ${longText.length}`);
  console.log(`Number of chunks created: ${chunks.length}`);
  console.log(`Chunk 1 size: ${chunks[0].length}`);
  console.log(`Chunk 2 size: ${chunks[1].length}`);
  console.log(`Overlap matched (expected PASSED): ${chunks[0].substring(800) === chunks[1].substring(0, 200) ? 'PASSED' : 'FAILED'}`);

  // Test 4: Local Cosine Similarity
  console.log('\n[Test 4] Cosine Similarity Vector Search:');
  const vecA = [1, 2, 3, 4];
  const vecB = [1, 2, 3, 4];
  const simIdentical = cosineSimilarity(vecA, vecB);
  console.log(`Identical vectors similarity (expected 1): ${simIdentical}`);

  const vecC = [1, 0, 0, 0];
  const vecD = [0, 1, 0, 0];
  const simOrthogonal = cosineSimilarity(vecC, vecD);
  console.log(`Orthogonal vectors similarity (expected 0): ${simOrthogonal}`);

  // Cleanup test documents
  await jsonDb.findByIdAndDelete('documents', doc._id);
  await jsonDb.deleteMany('users', { email: 'test_counsel@local.firm' });
  console.log('\n- Cleaned up test database entries successfully.');

  console.log('\n--- ALL LOCAL RAG COMPONENT TESTS COMPLETED SUCCESSFULLY ---');
};

runTests().catch(err => {
  console.error('Test run failed:', err);
  process.exit(1);
});
