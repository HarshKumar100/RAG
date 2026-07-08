import React, { useEffect, useRef, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { fetchDocuments, uploadDocument, clearDocError } from '../redux/documentSlice';
import {
  FileText,
  UploadCloud,
  AlertCircle,
  Loader2,
  ShieldCheck,
  Scale,
  CheckCircle2,
  Sparkles,
  ArrowRight,
  X
} from 'lucide-react';
import { Link } from 'react-router-dom';

const focusAreas = [
  'Agreement / Contract',
  'Terms and Conditions',
  'Disclaimer',
  'Termination',
  'Confidentiality',
  'Liability',
  'Payment',
  'Governing Law'
];

const LegalInsights = () => {
  const dispatch = useDispatch();
  const { documents, uploading, uploadProgress, error } = useSelector((state) => state.documents);
  const fileInputRef = useRef(null);

  const [selectedFileName, setSelectedFileName] = useState('');
  const [uploadTags, setUploadTags] = useState([]);
  const [tagInput, setTagInput] = useState('');

  useEffect(() => {
    dispatch(fetchDocuments());
  }, [dispatch]);

  const triggerFileInput = () => {
    fileInputRef.current?.click();
  };

  const handleFileInputChange = async (e) => {
    if (e.target.files && e.target.files[0]) {
      await handleFileUpload(e.target.files[0]);
      e.target.value = '';
    }
  };

  const handleFileUpload = async (file) => {
    dispatch(clearDocError());
    setSelectedFileName(file.name);

    const ext = file.name.substring(file.name.lastIndexOf('.')).toLowerCase();
    if (!['.pdf', '.docx', '.txt'].includes(ext)) {
      alert(`File ${file.name} has an unsupported format. Only PDF, DOCX, and TXT are supported.`);
      return;
    }

    if (file.size > 10 * 1024 * 1024) {
      alert(`File ${file.name} exceeds the 10MB limit.`);
      return;
    }

    const isDuplicate = documents.some((doc) => doc.originalName === file.name);
    if (isDuplicate) {
      alert(`A file named "${file.name}" has already been uploaded.`);
      return;
    }

    await dispatch(uploadDocument({ file, tags: uploadTags }));
    setUploadTags([]);
  };

  const addUploadTag = (e) => {
    e.preventDefault();
    if (tagInput.trim() && !uploadTags.includes(tagInput.trim())) {
      setUploadTags([...uploadTags, tagInput.trim()]);
      setTagInput('');
    }
  };

  const removeUploadTag = (tagToRemove) => {
    setUploadTags(uploadTags.filter((tag) => tag !== tagToRemove));
  };

  const latestDoc = documents[0];
  const latestClauses = latestDoc?.legalInsights?.keyClauses || [];

  return (
    <div className="space-y-8 fade-in">
      <div className="grid grid-cols-1 xl:grid-cols-5 gap-6">
        <div className="xl:col-span-3 space-y-6">
          <div className="rounded-3xl border border-navy-800 bg-gradient-to-br from-navy-900 via-navy-950 to-navy-900 p-7 shadow-xl shadow-black/20 relative overflow-hidden">
            <div className="absolute -right-10 -top-10 w-40 h-40 rounded-full bg-gold-500/10 blur-3xl" />
            <div className="relative space-y-4">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-gold-500/20 bg-gold-500/10 text-gold-400 text-[11px] font-semibold uppercase tracking-wider">
                <Sparkles className="w-3.5 h-3.5" />
                Document Intelligence
              </div>
              <div>
                <h1 className="font-serif text-4xl font-bold tracking-tight text-white">Legal Clause Extractor</h1>
                <p className="mt-3 text-sm text-slate-400 max-w-2xl leading-relaxed">
                  Upload a legal document and extract the important parts automatically. The system highlights agreements,
                  terms and conditions, disclaimers, termination clauses, confidentiality, liability, and other risk-heavy sections.
                </p>
              </div>
              <div className="flex flex-wrap gap-2 text-[11px] text-slate-300">
                {focusAreas.map((item) => (
                  <span key={item} className="px-2.5 py-1 rounded-full border border-navy-800 bg-navy-950/60">
                    {item}
                  </span>
                ))}
              </div>
            </div>
          </div>

          {error && (
            <div className="flex items-center gap-2 p-3 text-xs rounded-lg border border-red-500/20 bg-red-500/10 text-red-400">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div
            className="rounded-3xl border-2 border-dashed border-navy-800 bg-navy-900/70 p-8 md:p-10 text-center hover:border-gold-500/30 transition-all duration-200 cursor-pointer"
            onClick={triggerFileInput}
          >
            <input
              ref={fileInputRef}
              type="file"
              className="hidden"
              accept=".pdf,.docx,.txt"
              onChange={handleFileInputChange}
            />
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl border border-gold-500/20 bg-gold-500/10 text-gold-400">
              <UploadCloud className="w-8 h-8" />
            </div>
            <h2 className="mt-5 font-serif text-2xl font-bold text-white">Upload a document for clause extraction</h2>
            <p className="mt-2 text-sm text-slate-400 max-w-lg mx-auto">
              The upload pipeline will clean the text, generate embeddings, and extract important legal clauses in one flow.
            </p>
            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                className="px-4 py-2 rounded-lg bg-gradient-to-r from-gold-600 to-gold-500 text-navy-950 text-sm font-semibold hover:from-gold-500 hover:to-gold-400 transition-all duration-200"
              >
                Choose File
              </button>
              <Link
                to="/documents"
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-navy-800 text-sm text-slate-300 hover:text-gold-400 hover:border-gold-500/20 transition-all duration-200"
              >
                Open Documents Vault
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
              {selectedFileName ? (
                <p className="mt-4 text-xs text-slate-500">
                  Selected file: <span className="text-slate-300 font-medium">{selectedFileName}</span>
                </p>
              ) : null}
          </div>

          {uploading && (
            <div className="rounded-2xl border border-navy-800 bg-navy-900 p-5">
              <div className="flex justify-between text-xs font-semibold text-slate-400">
                <span className="flex items-center gap-1">
                  <Loader2 className="w-3 h-3 animate-spin text-gold-500" />
                  Extracting clauses, text & vectors...
                </span>
                <span>{uploadProgress}%</span>
              </div>
              <div className="mt-3 h-1.5 w-full rounded-full bg-navy-850 overflow-hidden">
                <div className="h-full rounded-full bg-gradient-to-r from-gold-600 to-gold-400 transition-all duration-300" style={{ width: `${uploadProgress}%` }} />
              </div>
            </div>
          )}

          <div className="rounded-2xl border border-navy-800 bg-navy-900 p-6 space-y-4">
            <div className="flex items-center gap-2 text-white font-semibold">
              <Scale className="w-4 h-4 text-gold-400" />
              Optional Tags
            </div>
            <form onSubmit={addUploadTag} className="flex gap-2">
              <input
                type="text"
                placeholder="e.g. NDA, Lease, Vendor Contract"
                value={tagInput}
                onChange={(e) => setTagInput(e.target.value)}
                className="flex-1 rounded-lg border border-navy-800 bg-navy-950 px-3 py-2 text-xs text-white placeholder-slate-500 focus:border-gold-500 focus:outline-none"
              />
              <button
                type="submit"
                className="px-3 py-2 rounded-lg bg-navy-800 hover:bg-navy-700 text-gold-400 border border-navy-850 hover:border-gold-500/20 text-xs font-semibold"
              >
                Apply
              </button>
            </form>
            {uploadTags.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {uploadTags.map((tag) => (
                  <span key={tag} className="flex items-center gap-1 px-2 py-0.5 rounded bg-gold-500/10 border border-gold-500/25 text-[10px] text-gold-400">
                    <span>{tag}</span>
                    <button type="button" onClick={() => removeUploadTag(tag)} className="text-gold-500 hover:text-gold-300">
                      <X className="w-2.5 h-2.5" />
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="xl:col-span-2 space-y-6">
          <div className="rounded-3xl border border-navy-800 bg-navy-900 p-6 space-y-4">
            <div className="flex items-center gap-2 text-white font-semibold">
              <ShieldCheck className="w-4 h-4 text-gold-400" />
              Extraction Results
            </div>

            {latestDoc?.legalInsights ? (
              <div className="space-y-4">
                <div className="rounded-xl border border-navy-800 bg-navy-950/50 p-4">
                  <p className="text-[11px] uppercase tracking-wider text-slate-500">Document Type</p>
                  <p className="mt-1 text-sm text-gold-400 font-semibold">{latestDoc.legalInsights.documentType || 'Legal Document'}</p>
                </div>

                <div className="rounded-xl border border-navy-800 bg-navy-950/50 p-4">
                  <p className="text-[11px] uppercase tracking-wider text-slate-500">Summary</p>
                  <p className="mt-1 text-sm text-slate-300 leading-relaxed">{latestDoc.legalInsights.overallSummary || 'No summary available yet.'}</p>
                </div>

                <div className="rounded-xl border border-navy-800 bg-navy-950/50 p-4">
                  <p className="text-[11px] uppercase tracking-wider text-slate-500 mb-3">Key Clauses</p>
                  <div className="space-y-2">
                    {latestClauses.length > 0 ? (
                      latestClauses.slice(0, 5).map((clause, index) => (
                        <div key={`${clause.title}-${index}`} className="flex items-start gap-2 text-xs text-slate-300">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 mt-0.5 shrink-0" />
                          <div>
                            <p className="font-semibold text-slate-100">{clause.title}</p>
                            <p className="text-slate-500">{clause.summary}</p>
                          </div>
                        </div>
                      ))
                    ) : (
                      <p className="text-xs text-slate-500">Uploaded documents will appear here after analysis.</p>
                    )}
                  </div>
                </div>
              </div>
            ) : (
              <div className="rounded-xl border border-dashed border-navy-800 bg-navy-950/40 p-6 text-center">
                <FileText className="w-10 h-10 mx-auto text-slate-600" />
                <p className="mt-3 text-sm text-slate-400">No analyzed document yet.</p>
                <p className="mt-1 text-xs text-slate-500">Upload a file to generate legal insights automatically.</p>
              </div>
            )}
          </div>

          <div className="rounded-3xl border border-navy-800 bg-navy-900 p-6 space-y-4">
            <div className="flex items-center gap-2 text-white font-semibold">
              <Sparkles className="w-4 h-4 text-gold-400" />
              What This Page Extracts
            </div>
            <div className="space-y-3 text-sm text-slate-400 leading-relaxed">
              <p>The page is designed for legal document intake and clause detection, not just semantic search.</p>
              <p>It helps lawyers quickly find agreements, terms and conditions, disclaimers, and other high-risk sections before doing a deeper RAG query.</p>
              <p>The existing chat assistant remains available for grounded Q&amp;A over the uploaded corpus.</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default LegalInsights;
