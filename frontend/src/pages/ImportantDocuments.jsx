import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useDispatch, useSelector } from 'react-redux';
import { Link } from 'react-router-dom';
import { fetchDocuments } from '../redux/documentSlice';
import api from '../services/api';
import {
  AlertCircle,
  ArrowRight,
  FileText,
  Loader2,
  Scale,
  ShieldCheck,
  Sparkles,
  X
} from 'lucide-react';

const ImportantDocuments = () => {
  const dispatch = useDispatch();
  const { documents, loading, error } = useSelector((state) => state.documents);
  const [selectedClause, setSelectedClause] = useState(null);

  const handleClauseClick = async (doc, clause) => {
    setSelectedClause({
      ...clause,
      documentName: doc.originalName,
      documentId: doc._id,
      evidenceLoading: true
    });

    try {
      const response = await api.get(`/api/documents/${doc._id}/clause-evidence`, {
        params: { title: clause.title }
      });

      const fullEvidence = response.data?.data?.evidence || clause.evidence || '';
      const pageNumber = response.data?.data?.pageNumber || clause.pageNumber || 'N/A';

      setSelectedClause((prev) => {
        if (!prev || prev.documentId !== doc._id || prev.title !== clause.title) {
          return prev;
        }

        return {
          ...prev,
          evidence: fullEvidence,
          pageNumber,
          evidenceLoading: false
        };
      });
    } catch (e) {
      setSelectedClause((prev) => {
        if (!prev || prev.documentId !== doc._id || prev.title !== clause.title) {
          return prev;
        }

        return {
          ...prev,
          evidenceLoading: false
        };
      });
    }
  };

  useEffect(() => {
    dispatch(fetchDocuments());
  }, [dispatch]);

  const analyzedDocuments = documents.filter((doc) => doc.legalInsights);
  const totalClauses = analyzedDocuments.reduce(
    (count, doc) => count + (doc.legalInsights?.keyClauses?.length || 0),
    0
  );

  const formatDate = (value) => {
    if (!value) return 'Unknown';
    return new Date(value).toLocaleDateString();
  };

  return (
    <div className="space-y-8 fade-in">
      <div className="rounded-3xl border border-navy-800 bg-gradient-to-br from-navy-900 via-navy-950 to-navy-900 p-7 shadow-xl shadow-black/20 relative overflow-hidden">
        <div className="absolute -right-10 -top-10 w-40 h-40 rounded-full bg-gold-500/10 blur-3xl" />
        <div className="relative space-y-4">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-gold-500/20 bg-gold-500/10 text-gold-400 text-[11px] font-semibold uppercase tracking-wider">
            <Sparkles className="w-3.5 h-3.5" />
            Important Documents
          </div>
          <div>
            <h1 className="font-serif text-4xl font-bold tracking-tight text-white">Automatically extracted legal highlights</h1>
            <p className="mt-3 text-sm text-slate-400 max-w-3xl leading-relaxed">
              Every upload now gets a clause extraction pass. This page surfaces the most important sections from the documents you uploaded,
              including agreements, terms, disclaimers, termination, liability, confidentiality, payment, governing law, dispute resolution,
              and privacy-related clauses.
            </p>
          </div>
          <div className="flex flex-wrap gap-3 text-xs text-slate-300">
            <div className="px-3 py-1.5 rounded-full border border-navy-800 bg-navy-950/60">
              {documents.length} uploaded documents
            </div>
            <div className="px-3 py-1.5 rounded-full border border-navy-800 bg-navy-950/60">
              {analyzedDocuments.length} analyzed documents
            </div>
            <div className="px-3 py-1.5 rounded-full border border-navy-800 bg-navy-950/60">
              {totalClauses} extracted clauses
            </div>
          </div>
        </div>
      </div>

      {error && (
        <div className="flex items-center gap-2 p-3 text-xs rounded-lg border border-red-500/20 bg-red-500/10 text-red-400">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6 items-start">
        <div className="xl:col-span-2 space-y-5">
          {loading ? (
            <div className="rounded-2xl border border-navy-800 bg-navy-900 p-8 text-center text-slate-400">
              <Loader2 className="w-6 h-6 mx-auto mb-3 animate-spin text-gold-500" />
              Loading extracted document intelligence...
            </div>
          ) : analyzedDocuments.length > 0 ? (
            analyzedDocuments.map((doc) => (
              <article key={doc._id} className="rounded-2xl border border-navy-800 bg-navy-900 p-6 space-y-5 shadow-lg shadow-black/10">
                <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-4">
                  <div className="space-y-2">
                    <div className="flex items-center gap-2 text-xs uppercase tracking-wider text-gold-400">
                      <ShieldCheck className="w-3.5 h-3.5" />
                      {doc.legalInsights?.documentType || 'Legal Document'}
                    </div>
                    <h2 className="font-serif text-2xl font-bold text-white break-words">{doc.originalName}</h2>
                    <p className="text-xs text-slate-500">
                      Uploaded {formatDate(doc.createdAt)} · {doc.fileType?.toUpperCase() || 'FILE'} · Source: {doc.legalInsights?.source || 'fallback'}
                    </p>
                  </div>
                  <Link
                    to="/chat"
                    className="inline-flex items-center gap-2 self-start px-4 py-2 rounded-lg border border-gold-500/20 bg-gold-500/10 text-gold-400 text-xs font-semibold hover:bg-gold-500/15 hover:border-gold-500/30 transition-all duration-200"
                  >
                    Ask AI Assistant
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  <div className="rounded-xl border border-navy-800 bg-navy-950/50 p-4 space-y-2">
                    <div className="text-[11px] uppercase tracking-wider text-slate-500">Overall Summary</div>
                    <p className="text-sm text-slate-300 leading-relaxed">
                      {doc.legalInsights?.overallSummary || 'No summary available for this document.'}
                    </p>
                  </div>

                  <div className="rounded-xl border border-navy-800 bg-navy-950/50 p-4 space-y-3">
                    <div className="text-[11px] uppercase tracking-wider text-slate-500">Key Risks</div>
                    {doc.legalInsights?.keyRisks?.length > 0 ? (
                      <div className="flex flex-wrap gap-2">
                        {doc.legalInsights.keyRisks.map((risk, index) => (
                          <span
                            key={`${doc._id}-risk-${index}`}
                            className="inline-flex items-start gap-1 px-2.5 py-1 rounded-full border border-red-500/20 bg-red-500/10 text-[11px] text-red-300"
                          >
                            <span className="mt-0.5">•</span>
                            <span>{risk}</span>
                          </span>
                        ))}
                      </div>
                    ) : (
                      <p className="text-sm text-slate-500">No explicit risk flags were returned for this document.</p>
                    )}
                  </div>
                </div>

                <div className="space-y-3">
                  <div className="flex items-center gap-2 text-xs uppercase tracking-wider text-gold-400">
                    <FileText className="w-3.5 h-3.5" />
                    Important Clauses
                  </div>
                  {doc.legalInsights?.keyClauses?.length > 0 ? (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {doc.legalInsights.keyClauses.map((clause, index) => (
                        <button
                          key={`${clause.title}-${index}`}
                          type="button"
                          onClick={() => handleClauseClick(doc, clause)}
                          className="text-left rounded-xl border border-navy-800 bg-navy-950/50 p-4 space-y-2 transition-all duration-200 hover:border-gold-500/30 hover:bg-navy-950 focus:outline-none focus:ring-2 focus:ring-gold-500/30"
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div>
                              <p className="text-sm font-semibold text-slate-100">{clause.title}</p>
                              <p className="text-[11px] text-slate-500">
                                {clause.pageNumber && clause.pageNumber !== 'N/A' ? `Page ${clause.pageNumber}` : 'Page reference unavailable'}
                              </p>
                            </div>
                            <span className="px-2 py-0.5 rounded-full border border-gold-500/20 bg-gold-500/10 text-[10px] uppercase tracking-wider text-gold-400">
                              {clause.importance || 'medium'}
                            </span>
                          </div>
                          <p className="text-sm text-slate-300 leading-relaxed">{clause.summary || 'No summary available.'}</p>
                          {clause.evidence ? (
                            <p className="text-[11px] text-slate-500 border-l border-gold-500/20 pl-3">
                              {clause.evidence.length > 180 ? `${clause.evidence.slice(0, 180)}...` : clause.evidence}
                            </p>
                          ) : null}
                        </button>
                      ))}
                    </div>
                  ) : (
                    <div className="rounded-xl border border-dashed border-navy-800 bg-navy-950/40 p-5 text-sm text-slate-500">
                      This document has not returned clause highlights yet.
                    </div>
                  )}
                </div>
              </article>
            ))
          ) : (
            <div className="rounded-2xl border border-dashed border-navy-800 bg-navy-900/60 p-8 text-center">
              <Scale className="w-10 h-10 mx-auto text-slate-600" />
              <h3 className="mt-3 font-serif text-xl font-bold text-white">No analyzed documents yet</h3>
              <p className="mt-2 text-sm text-slate-400 max-w-xl mx-auto">
                Upload a PDF, DOCX, or TXT file first. Once it is processed, this page will display the summary, clause list, and risk points automatically.
              </p>
              <div className="mt-5 flex justify-center gap-3">
                <Link
                  to="/documents"
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-gold-500 text-navy-950 text-sm font-semibold hover:bg-gold-400 transition-all duration-200"
                >
                  Go to Documents
                  <ArrowRight className="w-4 h-4" />
                </Link>
                <Link
                  to="/chat"
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-navy-800 text-sm text-slate-300 hover:text-gold-400 hover:border-gold-500/20 transition-all duration-200"
                >
                  Open AI Assistant
                </Link>
              </div>
            </div>
          )}
        </div>

        <aside className="space-y-6 xl:sticky xl:top-0">
          <div className="rounded-2xl border border-navy-800 bg-navy-900 p-5 space-y-3">
            <div className="flex items-center gap-2 text-white font-semibold">
              <Sparkles className="w-4 h-4 text-gold-400" />
              How this works
            </div>
            <div className="space-y-3 text-sm text-slate-400 leading-relaxed">
              <p>Each upload is analyzed once and the extracted legal highlights are stored with the document metadata.</p>
              <p>If Gemini is unavailable, the backend falls back to heuristic clause detection so the upload flow still produces useful highlights.</p>
              <p>The chat assistant still works for question answering, but this page is where the key clauses are shown automatically.</p>
            </div>
          </div>

          <div className="rounded-2xl border border-navy-800 bg-navy-900 p-5 space-y-3">
            <div className="flex items-center gap-2 text-white font-semibold">
              <ShieldCheck className="w-4 h-4 text-gold-400" />
              Included clause types
            </div>
            <div className="flex flex-wrap gap-2 text-xs text-slate-300">
              {[
                'Agreement',
                'Terms and Conditions',
                'Disclaimer',
                'Termination',
                'Confidentiality',
                'Liability',
                'Payment',
                'Governing Law',
                'Dispute Resolution',
                'Privacy and Data Protection'
              ].map((item) => (
                <span key={item} className="px-2.5 py-1 rounded-full border border-navy-800 bg-navy-950/60">
                  {item}
                </span>
              ))}
            </div>
          </div>
        </aside>
      </div>

      {selectedClause && createPortal(
        <div
          className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/80 px-4 py-6"
          onClick={() => setSelectedClause(null)}
        >
          <div
            className="relative w-full max-w-3xl max-h-[88vh] overflow-y-auto rounded-2xl border border-gold-500/30 bg-navy-950 p-6 shadow-2xl shadow-black"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <div className="space-y-1">
                <p className="text-[11px] uppercase tracking-wider text-gold-400">
                  {selectedClause.documentName}
                </p>
                <h2 className="font-serif text-2xl font-bold text-white">{selectedClause.title}</h2>
                <p className="text-xs text-slate-500">
                  {selectedClause.pageNumber && selectedClause.pageNumber !== 'N/A'
                    ? `Page ${selectedClause.pageNumber}`
                    : 'Page reference unavailable'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedClause(null)}
                className="rounded-lg border border-navy-800 p-2 text-slate-400 transition-all duration-200 hover:border-gold-500/30 hover:text-gold-400"
                aria-label="Close clause details"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-5 flex flex-wrap gap-2">
              <span className="px-2.5 py-1 rounded-full border border-gold-500/20 bg-gold-500/10 text-[10px] uppercase tracking-wider text-gold-400">
                {selectedClause.importance || 'medium'}
              </span>
            </div>

            <div className="mt-6 space-y-5">
              <section className="space-y-2">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">Summary</h3>
                <p className="text-sm leading-relaxed text-slate-200">
                  {selectedClause.summary || 'No summary available.'}
                </p>
              </section>

              {selectedClause.evidenceLoading ? (
                <section className="space-y-2">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">Full Evidence</h3>
                  <p className="rounded-xl border border-navy-800 bg-navy-900/70 p-4 text-sm leading-relaxed text-slate-400">
                    Fetching complete content...
                  </p>
                </section>
              ) : selectedClause.evidence ? (
                <section className="space-y-2">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">Full Evidence</h3>
                  <p className="whitespace-pre-wrap rounded-xl border border-navy-800 bg-navy-900/70 p-4 text-sm leading-relaxed text-slate-300">
                    {selectedClause.evidence}
                  </p>
                </section>
              ) : null}
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
};

export default ImportantDocuments;
