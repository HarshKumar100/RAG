import React, { useState, useEffect, useRef } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { fetchDocuments, uploadDocument, deleteDocument, clearDocError } from '../redux/documentSlice';
import { 
  FileText, 
  UploadCloud, 
  Search, 
  Trash2, 
  Tag as TagIcon, 
  Calendar, 
  AlertCircle, 
  X, 
  Plus,
  Loader2,
  HardDrive
} from 'lucide-react';

const Documents = () => {
  const dispatch = useDispatch();
  const { documents, loading, uploading, uploadProgress, error } = useSelector((state) => state.documents);

  // Search & Filter state
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedTag, setSelectedTag] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  // Drag and Drop / Upload states
  const [dragActive, setDragActive] = useState(false);
  const [uploadTags, setUploadTags] = useState([]);
  const [tagInput, setTagInput] = useState('');
  const fileInputRef = useRef(null);

  useEffect(() => {
    dispatch(fetchDocuments());
  }, [dispatch]);

  // Handle Search Debounce / Triggers
  const handleFilterSearch = (e) => {
    e.preventDefault();
    dispatch(fetchDocuments({
      name: searchTerm,
      tag: selectedTag,
      startDate,
      endDate
    }));
  };

  const handleResetFilters = () => {
    setSearchTerm('');
    setSelectedTag('');
    setStartDate('');
    setEndDate('');
    dispatch(fetchDocuments());
  };

  // Drag handlers
  const handleDrag = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === "dragenter" || e.type === "dragover") {
      setDragActive(true);
    } else if (e.type === "dragleave") {
      setDragActive(false);
    }
  };

  // Drop handler
  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);

    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleFilesUpload(e.dataTransfer.files);
    }
  };

  const handleFileInputChange = (e) => {
    if (e.target.files && e.target.files[0]) {
      handleFilesUpload(e.target.files);
    }
  };

  // Process files
  const handleFilesUpload = async (filesList) => {
    dispatch(clearDocError());
    
    for (let i = 0; i < filesList.length; i++) {
      const file = filesList[i];
      
      // File Size Check (10MB)
      if (file.size > 10 * 1024 * 1024) {
        alert(`File ${file.name} exceeds the 10MB limit.`);
        continue;
      }

      // File Extension check
      const ext = file.name.substring(file.name.lastIndexOf('.')).toLowerCase();
      if (!['.pdf', '.docx', '.txt'].includes(ext)) {
        alert(`File ${file.name} has an unsupported format. Only PDF, DOCX, and TXT are supported.`);
        continue;
      }

      // Duplicate Check (Local state check against already loaded documents)
      const isDuplicate = documents.some(doc => doc.originalName === file.name);
      if (isDuplicate) {
        alert(`A file named "${file.name}" has already been uploaded. Delete it first if you want to overwrite.`);
        continue;
      }

      // Dispatch Upload
      await dispatch(uploadDocument({ file, tags: uploadTags }));
    }
    
    // Clear upload tags after process completes
    setUploadTags([]);
  };

  const triggerFileInput = () => {
    fileInputRef.current.click();
  };

  // Tags input helper
  const addUploadTag = (e) => {
    e.preventDefault();
    if (tagInput.trim() && !uploadTags.includes(tagInput.trim())) {
      setUploadTags([...uploadTags, tagInput.trim()]);
      setTagInput('');
    }
  };

  const removeUploadTag = (tagToRemove) => {
    setUploadTags(uploadTags.filter(t => t !== tagToRemove));
  };

  // Format bytes helper
  const formatBytes = (bytes) => {
    if (bytes === 0) return '0.00 B';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  // Get unique tags list from loaded documents for the filter dropdown
  const uniqueTagsList = [...new Set(documents.flatMap(doc => doc.tags || []))];

  return (
    <div className="space-y-8 fade-in">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <h1 className="font-serif text-3xl font-bold tracking-tight text-white">Document Vault</h1>
          <p className="text-sm text-slate-400">
            Upload legal agreements, briefs, or affidavits. Supported formats: PDF, DOCX, TXT.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        
        {/* Upload panel (Left) */}
        <div className="bg-navy-900 border border-navy-800 rounded-2xl p-6 space-y-6 self-start">
          <h3 className="font-serif text-lg font-bold text-white flex items-center gap-2">
            <UploadCloud className="w-5 h-5 text-gold-500" />
            <span>Ingest Document</span>
          </h3>

          {error && (
            <div className="flex items-center gap-2 p-3 text-xs rounded-lg border border-red-500/20 bg-red-500/10 text-red-400">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Drag & Drop Zone */}
          <div 
            onDragEnter={handleDrag}
            onDragOver={handleDrag}
            onDragLeave={handleDrag}
            onDrop={handleDrop}
            className={`border-2 border-dashed rounded-xl p-8 text-center cursor-pointer transition-all duration-200 flex flex-col items-center justify-center min-h-[180px] ${
              dragActive 
                ? 'border-gold-500 bg-gold-500/5' 
                : 'border-navy-850 hover:border-gold-500/30 bg-navy-950/40'
            }`}
            onClick={triggerFileInput}
          >
            <input 
              ref={fileInputRef}
              type="file"
              multiple
              className="hidden"
              onChange={handleFileInputChange}
              accept=".pdf,.docx,.txt"
            />
            <UploadCloud className="w-10 h-10 text-slate-500 group-hover:text-slate-400 mb-4" />
            <p className="text-sm font-semibold text-slate-300">Drag & drop files here</p>
            <p className="text-xs text-slate-500 mt-1.5">or browse files from system</p>
            <p className="text-[10px] text-slate-500 mt-3 uppercase tracking-wider">PDF, DOCX, TXT up to 10MB</p>
          </div>

          {/* Upload Progress */}
          {uploading && (
            <div className="space-y-2">
              <div className="flex justify-between text-xs font-semibold text-slate-400">
                <span className="flex items-center gap-1">
                  <Loader2 className="w-3 h-3 animate-spin text-gold-500" />
                  Extracting clauses, text & vectors...
                </span>
                <span>{uploadProgress}%</span>
              </div>
              <div className="w-full h-1.5 rounded-full bg-navy-850 overflow-hidden">
                <div 
                  className="h-full rounded-full bg-gradient-to-r from-gold-600 to-gold-400 transition-all duration-300"
                  style={{ width: `${uploadProgress}%` }}
                ></div>
              </div>
            </div>
          )}

          {/* Ingest Tags (Optional tags to apply to the document during upload) */}
          <div className="space-y-3.5 pt-4 border-t border-navy-850">
            <div>
              <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">
                Ingest Tags (Optional)
              </label>
              <form onSubmit={addUploadTag} className="flex gap-2">
                <input 
                  type="text"
                  placeholder="e.g. NDA, Lease, FY26"
                  value={tagInput}
                  onChange={(e) => setTagInput(e.target.value)}
                  className="flex-1 rounded-lg border border-navy-800 bg-navy-950 px-3 py-1.5 text-xs text-white placeholder-slate-500 focus:border-gold-500 focus:outline-none"
                />
                <button 
                  type="submit"
                  className="px-3 py-1.5 rounded-lg bg-navy-800 hover:bg-navy-700 text-gold-400 border border-navy-850 hover:border-gold-500/20 text-xs font-semibold"
                >
                  Apply
                </button>
              </form>
            </div>

            {/* List of tags to be uploaded */}
            {uploadTags.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {uploadTags.map(tag => (
                  <span 
                    key={tag} 
                    className="flex items-center gap-1 px-2 py-0.5 rounded bg-gold-500/10 border border-gold-500/25 text-[10px] text-gold-400"
                  >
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

        {/* Vault Table & Filters (Right) */}
        <div className="lg:col-span-2 space-y-6">
          
          {/* Filters card */}
          <form onSubmit={handleFilterSearch} className="bg-navy-900 border border-navy-800 rounded-2xl p-6 space-y-4 shadow-sm">
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
              
              {/* Name search */}
              <div className="relative">
                <span className="absolute inset-y-0 left-0 flex items-center pl-3 text-slate-500">
                  <Search className="w-4 h-4" />
                </span>
                <input 
                  type="text"
                  placeholder="Search file name..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="w-full rounded-lg border border-navy-800 bg-navy-950 py-2 pl-9 pr-3 text-xs text-white placeholder-slate-500 focus:border-gold-500 focus:outline-none"
                />
              </div>

              {/* Tag search */}
              <div className="relative">
                <span className="absolute inset-y-0 left-0 flex items-center pl-3 text-slate-500">
                  <TagIcon className="w-4 h-4" />
                </span>
                <select
                  value={selectedTag}
                  onChange={(e) => setSelectedTag(e.target.value)}
                  className="w-full rounded-lg border border-navy-800 bg-navy-950 py-2 pl-9 pr-3 text-xs text-slate-300 focus:border-gold-500 focus:outline-none appearance-none"
                >
                  <option value="">Filter by Tag</option>
                  {uniqueTagsList.map(tag => (
                    <option key={tag} value={tag}>{tag}</option>
                  ))}
                </select>
              </div>

              {/* Start Date */}
              <div className="relative">
                <span className="absolute inset-y-0 left-0 flex items-center pl-3 text-slate-500">
                  <Calendar className="w-4 h-4" />
                </span>
                <input 
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="w-full rounded-lg border border-navy-800 bg-navy-950 py-2 pl-9 pr-3 text-xs text-slate-300 focus:border-gold-500 focus:outline-none"
                />
              </div>

              {/* End Date */}
              <div className="relative">
                <span className="absolute inset-y-0 left-0 flex items-center pl-3 text-slate-500">
                  <Calendar className="w-4 h-4" />
                </span>
                <input 
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="w-full rounded-lg border border-navy-800 bg-navy-950 py-2 pl-9 pr-3 text-xs text-slate-300 focus:border-gold-500 focus:outline-none"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2.5">
              <button 
                type="button"
                onClick={handleResetFilters}
                className="px-3.5 py-1.5 rounded-lg border border-navy-800 text-slate-400 hover:text-slate-200 text-xs font-semibold transition-all duration-200"
              >
                Reset
              </button>
              <button 
                type="submit"
                className="px-4 py-1.5 rounded-lg bg-navy-800 hover:bg-navy-750 text-gold-400 border border-navy-850 hover:border-gold-500/20 text-xs font-semibold transition-all duration-200"
              >
                Search Vault
              </button>
            </div>
          </form>

          {/* Table list */}
          <div className="bg-navy-900 border border-navy-800 rounded-2xl overflow-hidden shadow-sm">
            {loading ? (
              <div className="flex flex-col items-center justify-center py-20 gap-3">
                <Loader2 className="w-8 h-8 animate-spin text-gold-500" />
                <p className="text-sm text-slate-500">Inspecting document archives...</p>
              </div>
            ) : documents.length === 0 ? (
              <div className="text-center py-20 space-y-3">
                <FileText className="w-12 h-12 text-slate-600 mx-auto" />
                <h3 className="font-serif text-base font-semibold text-slate-300">No Documents Found</h3>
                <p className="text-xs text-slate-500 max-w-[280px] mx-auto leading-relaxed">
                  No files matched the current vault filter. Try resetting search criteria or upload files.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-navy-850 bg-navy-950/40 text-slate-400 uppercase tracking-wider font-semibold">
                      <th className="px-6 py-4">Document Title</th>
                      <th className="px-6 py-4">Format</th>
                      <th className="px-6 py-4">Tags</th>
                      <th className="px-6 py-4">Legal Insights</th>
                      <th className="px-6 py-4">File Size</th>
                      <th className="px-6 py-4">Uploaded</th>
                      <th className="px-6 py-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-navy-850">
                    {documents.map((doc) => (
                      <tr key={doc._id} className="text-slate-300 hover:bg-navy-950/10 group">
                        <td className="px-6 py-4 font-medium text-slate-100 max-w-[180px] truncate">
                          {doc.originalName}
                        </td>
                        <td className="px-6 py-4 text-slate-400 uppercase">{doc.fileType}</td>
                        <td className="px-6 py-4">
                          <div className="flex flex-wrap gap-1">
                            {doc.tags && doc.tags.length > 0 ? (
                              doc.tags.map(t => (
                                <span key={t} className="px-1.5 py-0.5 rounded bg-navy-800 text-[10px] text-slate-400">
                                  {t}
                                </span>
                              ))
                            ) : (
                              <span className="text-[10px] text-slate-600">-</span>
                            )}
                          </div>
                        </td>
                        <td className="px-6 py-4 max-w-[260px]">
                          <div className="space-y-2">
                            <div className="text-[10px] uppercase tracking-wider text-gold-400">
                              {doc.legalInsights?.documentType || 'Not analyzed'}
                            </div>
                            <div className="flex flex-wrap gap-1">
                              {doc.legalInsights?.keyClauses && doc.legalInsights.keyClauses.length > 0 ? (
                                doc.legalInsights.keyClauses.slice(0, 2).map((clause, index) => (
                                  <span
                                    key={`${clause.title}-${index}`}
                                    className="px-1.5 py-0.5 rounded bg-gold-500/10 border border-gold-500/20 text-[10px] text-gold-400"
                                  >
                                    {clause.title}
                                  </span>
                                ))
                              ) : (
                                <span className="text-[10px] text-slate-600">-</span>
                              )}
                            </div>
                            {doc.legalInsights?.overallSummary ? (
                              <p className="text-[10px] leading-relaxed text-slate-500">
                                {doc.legalInsights.overallSummary.length > 120
                                  ? `${doc.legalInsights.overallSummary.slice(0, 120)}...`
                                  : doc.legalInsights.overallSummary}
                              </p>
                            ) : null}
                          </div>
                        </td>
                        <td className="px-6 py-4 text-slate-400">{formatBytes(doc.fileSize)}</td>
                        <td className="px-6 py-4 text-slate-500">
                          {new Date(doc.createdAt).toLocaleDateString()}
                        </td>
                        <td className="px-6 py-4 text-right">
                          <button
                            onClick={() => {
                              if (confirm(`Confirm permanent deletion of document "${doc.originalName}" and its vectors?`)) {
                                dispatch(deleteDocument(doc._id));
                              }
                            }}
                            className="p-1.5 rounded-lg border border-navy-850 hover:border-red-500/20 text-slate-500 hover:text-red-400 hover:bg-red-500/5 transition-all duration-200"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>

      </div>
    </div>
  );
};

export default Documents;
