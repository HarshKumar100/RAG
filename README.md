# Legal RAG + Document Intelligence

This project is a legal document assistant for lawyers and legal teams. It supports two related workflows:

1. A standard RAG workflow for asking questions over uploaded documents.
2. A document intelligence workflow that extracts important legal clauses such as agreements, terms and conditions, disclaimers, termination, liability, confidentiality, and governing law.

## What the system does

- Users upload PDF, DOCX, or TXT files.
- The backend extracts raw text from each file.
- The text is cleaned and split into chunks.
- Chunk embeddings are generated and stored in the local vector store.
- A legal extraction pipeline analyzes the uploaded document and detects important legal sections.
- The extracted result is saved with the document metadata and displayed in the UI.
- Users can still ask questions through the RAG chat assistant for grounded answers from the uploaded documents.

## Pipeline Overview

### 1. Upload
A lawyer uploads a document through the document intelligence page.

### 2. Text Extraction
The backend reads the file and extracts readable text:
- PDF files are parsed page by page.
- DOCX files are converted to raw text.
- TXT files are cleaned directly.

### 3. Chunking
The extracted text is normalized and divided into overlapping chunks so that large documents can be searched effectively.

### 4. Vector Embedding
Each chunk is converted into embeddings using Gemini embedding models and saved into the local vector store.

### 5. Legal Clause Extraction
A separate legal analysis step reviews the document text and identifies important sections such as:
- Agreement / Contract
- Terms and Conditions
- Disclaimer
- Termination
- Confidentiality
- Liability
- Payment
- Governing Law
- Dispute Resolution
- Privacy and Data Protection

The extractor returns:
- Document type
- Overall summary
- Key clauses with page references
- Important risk points, when available

### 6. Storage
The system stores:
- Document metadata in the local JSON database
- Chunk embeddings in the local vector store
- Clause extraction results inside the document record

### 7. UI Presentation
The new document intelligence page shows:
- Upload controls
- Processing progress
- Extracted legal highlights
- A preview of important clauses

### 8. RAG Chat
The existing chat assistant uses the stored document vectors to answer user questions with grounded context from the uploaded files.

## Suggested User Flow

1. Open the Document Intelligence page.
2. Upload a legal document.
3. Review the extracted clauses and summary.
4. Open the Documents page to manage the archive.
5. Use the AI Assistant page to ask specific questions about the uploaded documents.

## Supported File Types

- PDF
- DOCX
- TXT

## Notes

- The system is designed to keep the original RAG workflow intact.
- Clause extraction is best-effort and should be reviewed by a lawyer before relying on it for legal decisions.
- If Gemini is unavailable, the backend falls back to heuristic extraction so the upload flow still works.
