import React, { useEffect } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { fetchDocuments } from '../redux/documentSlice';
import { Link } from 'react-router-dom';
import { 
  FileText, 
  MessageSquare, 
  HardDrive, 
  ArrowRight, 
  Clock, 
  Plus, 
  Scale 
} from 'lucide-react';

const Dashboard = () => {
  const dispatch = useDispatch();
  const { documents, stats, loading } = useSelector((state) => state.documents);
  const { user } = useSelector((state) => state.auth);

  useEffect(() => {
    dispatch(fetchDocuments());
  }, [dispatch]);

  // Format bytes helper
  const formatBytes = (bytes) => {
    if (bytes === 0) return '0.00 B';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  const storageLimitBytes = 50 * 1024 * 1024; // 50MB local limit for mock
  const storagePercentage = Math.min(((stats.storageUsedBytes || 0) / storageLimitBytes) * 100, 100);

  return (
    <div className="space-y-8 fade-in">
      {/* Welcome banner */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 bg-gradient-to-r from-navy-900 to-navy-950 p-6 rounded-2xl border border-navy-800 shadow-md">
        <div className="space-y-1">
          <h1 className="font-serif text-3xl font-bold tracking-tight text-white">
            Welcome back, Counselor {user?.name}
          </h1>
          <p className="text-sm text-slate-400">
            Search, process, and analyze your corporate filings using our secure RAG intelligence engine.
          </p>
        </div>
        <div className="flex gap-3 shrink-0">
          <Link 
            to="/documents" 
            className="flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-medium border border-navy-700 bg-navy-900 text-slate-200 hover:border-gold-500/30 hover:text-gold-400 transition-all duration-200"
          >
            <Plus className="w-4 h-4" />
            <span>Upload File</span>
          </Link>
          <Link 
            to="/chat" 
            className="flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-semibold bg-gradient-to-r from-gold-600 to-gold-500 text-navy-950 hover:from-gold-550 hover:to-gold-450 transition-all duration-200 shadow-md shadow-gold-900/10"
          >
            <MessageSquare className="w-4 h-4" />
            <span>Consult AI</span>
          </Link>
        </div>
      </div>

      {/* Stats Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* Total Documents Card */}
        <div className="bg-navy-900 border border-navy-800 rounded-2xl p-6 relative overflow-hidden group hover:border-gold-500/20 transition-all duration-200">
          <div className="absolute top-0 right-0 p-4 opacity-5 text-slate-400 group-hover:scale-110 transition-transform duration-300">
            <FileText className="w-24 h-24" />
          </div>
          <div className="flex items-center gap-4">
            <div className="flex items-center justify-center w-12 h-12 rounded-xl bg-gold-500/10 border border-gold-500/20 text-gold-500">
              <FileText className="w-6 h-6" />
            </div>
            <div>
              <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Active Documents</p>
              <h3 className="text-3xl font-serif font-bold text-white mt-1">
                {loading ? '...' : stats.totalDocuments || 0}
              </h3>
            </div>
          </div>
          <div className="mt-4 pt-4 border-t border-navy-800 flex justify-between items-center text-xs text-slate-400">
            <span>Cleaned & chunked</span>
            <Link to="/documents" className="text-gold-400 hover:text-gold-300 flex items-center gap-1">
              <span>Manage</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>

        {/* Total Chats Card */}
        <div className="bg-navy-900 border border-navy-800 rounded-2xl p-6 relative overflow-hidden group hover:border-gold-500/20 transition-all duration-200">
          <div className="absolute top-0 right-0 p-4 opacity-5 text-slate-400 group-hover:scale-110 transition-transform duration-300">
            <MessageSquare className="w-24 h-24" />
          </div>
          <div className="flex items-center gap-4">
            <div className="flex items-center justify-center w-12 h-12 rounded-xl bg-gold-500/10 border border-gold-500/20 text-gold-500">
              <MessageSquare className="w-6 h-6" />
            </div>
            <div>
              <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Consultation Chats</p>
              <h3 className="text-3xl font-serif font-bold text-white mt-1">
                {loading ? '...' : stats.totalChats || 0}
              </h3>
            </div>
          </div>
          <div className="mt-4 pt-4 border-t border-navy-800 flex justify-between items-center text-xs text-slate-400">
            <span>Conversations saved</span>
            <Link to="/chat" className="text-gold-400 hover:text-gold-300 flex items-center gap-1">
              <span>Open Chat</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>

        {/* Storage Volume Meter Card */}
        <div className="bg-navy-900 border border-navy-800 rounded-2xl p-6 relative overflow-hidden group hover:border-gold-500/20 transition-all duration-200">
          <div className="absolute top-0 right-0 p-4 opacity-5 text-slate-400 group-hover:scale-110 transition-transform duration-300">
            <HardDrive className="w-24 h-24" />
          </div>
          <div className="flex items-center gap-4">
            <div className="flex items-center justify-center w-12 h-12 rounded-xl bg-gold-500/10 border border-gold-500/20 text-gold-500">
              <HardDrive className="w-6 h-6" />
            </div>
            <div>
              <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Storage Capacity</p>
              <h3 className="text-2xl font-serif font-bold text-white mt-1">
                {loading ? '...' : formatBytes(stats.storageUsedBytes || 0)}
              </h3>
            </div>
          </div>
          
          {/* Progress bar */}
          <div className="mt-5 space-y-1.5">
            <div className="w-full h-1.5 rounded-full bg-navy-850 overflow-hidden">
              <div 
                className="h-full rounded-full bg-gradient-to-r from-gold-600 to-gold-400 transition-all duration-500"
                style={{ width: `${storagePercentage}%` }}
              ></div>
            </div>
            <div className="flex justify-between text-[10px] text-slate-500">
              <span>{storagePercentage.toFixed(1)}% of 50.0 MB Limit</span>
              <span>Local storage</span>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Panel: Recent Documents & Quick System Stats */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Recent Uploads Table */}
        <div className="lg:col-span-2 bg-navy-900 border border-navy-800 rounded-2xl p-6 space-y-4">
          <div className="flex justify-between items-center">
            <h3 className="font-serif text-lg font-bold text-white">Recent Case Files</h3>
            <Link to="/documents" className="text-xs font-semibold text-gold-400 hover:text-gold-300 flex items-center gap-1">
              <span>View All Documents</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          <div className="overflow-x-auto">
            {documents.length === 0 ? (
              <div className="text-center py-8 text-sm text-slate-500 border border-dashed border-navy-800 rounded-xl">
                No legal files uploaded yet.
              </div>
            ) : (
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-navy-800 text-slate-400 uppercase tracking-wider font-semibold">
                    <th className="pb-3">Name</th>
                    <th className="pb-3">Type</th>
                    <th className="pb-3">Size</th>
                    <th className="pb-3">Added</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-navy-850">
                  {documents.slice(0, 4).map((doc) => (
                    <tr key={doc._id} className="text-slate-300 hover:bg-navy-950/20 group">
                      <td className="py-3 font-medium text-slate-200 max-w-[200px] truncate pr-4">
                        {doc.originalName}
                      </td>
                      <td className="py-3 text-slate-400 uppercase">{doc.fileType}</td>
                      <td className="py-3 text-slate-400">{formatBytes(doc.fileSize)}</td>
                      <td className="py-3 text-slate-500">
                        {new Date(doc.createdAt).toLocaleDateString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>

        {/* System integrity checklist */}
        <div className="bg-navy-900 border border-navy-800 rounded-2xl p-6 space-y-4">
          <h3 className="font-serif text-lg font-bold text-white">System Environment</h3>
          
          <div className="space-y-3.5 text-xs text-slate-300">
            <div className="flex justify-between items-center py-2 border-b border-navy-850">
              <span className="text-slate-400">Database Engine</span>
              <span className="font-mono text-emerald-400 font-semibold flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
                MongoDB Connected
              </span>
            </div>
            
            <div className="flex justify-between items-center py-2 border-b border-navy-850">
              <span className="text-slate-400">Vector Search</span>
              <span className="font-mono text-gold-500 font-semibold">Local Cosine</span>
            </div>

            <div className="flex justify-between items-center py-2 border-b border-navy-850">
              <span className="text-slate-400">AI LLM Model</span>
              <span className="font-mono text-gold-500 font-semibold">Gemini 1.5 Flash</span>
            </div>

            <div className="flex justify-between items-center py-2">
              <span className="text-slate-400">Secure Protocol</span>
              <span className="font-mono text-emerald-400 font-semibold flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
                Active isolation
              </span>
            </div>
          </div>

          <div className="bg-navy-950/40 p-4 rounded-xl border border-navy-850 text-slate-400 text-[11px] leading-relaxed flex gap-2">
            <Scale className="w-4 h-4 text-gold-500 shrink-0 mt-0.5" />
            <span>
              All data vectors are stored locally on this machine. Only matched semantic context chunks are forwarded to the Gemini API for strict generation grounding.
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Dashboard;
