import React, { useState, useEffect, useRef } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import ReactMarkdown from 'react-markdown';
import { 
  fetchConversations, 
  fetchMessages, 
  setActiveConversationId,
  startStream,
  appendStreamToken,
  setStreamMetadata,
  finishStream,
  cancelStream,
  clearChatError
} from '../redux/chatSlice';
import { 
  MessageSquare, 
  Send, 
  Scale, 
  Plus, 
  Copy, 
  Check, 
  Loader2, 
  AlertCircle,
  FileText, 
  BookOpen, 
  ChevronDown, 
  ChevronUp 
} from 'lucide-react';

const Chat = () => {
  const dispatch = useDispatch();
  const { 
    conversations, 
    activeConversationId, 
    messages, 
    citations, 
    streamingMessageText, 
    loadingHistory, 
    sendingQuery, 
    error 
  } = useSelector((state) => state.chat);
  const { token } = useSelector((state) => state.auth);

  const [inputMessage, setInputMessage] = useState('');
  const [copiedId, setCopiedId] = useState(null);
  const [expandedCitationIndex, setExpandedCitationIndex] = useState(null);

  const messagesEndRef = useRef(null);

  useEffect(() => {
    dispatch(fetchConversations());
  }, [dispatch]);

  // Scroll to bottom when messages or streaming text changes
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, streamingMessageText]);

  const handleSelectConversation = (id) => {
    dispatch(setActiveConversationId(id));
    dispatch(fetchMessages(id));
  };

  const handleNewConversation = () => {
    dispatch(setActiveConversationId(null));
  };

  // Copy text to clipboard helper
  const handleCopyText = (text, id) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  // Query SSE stream runner
  const handleSendMessage = async (e) => {
    e.preventDefault();
    if (!inputMessage.trim() || sendingQuery) return;

    const question = inputMessage.trim();
    setInputMessage('');
    
    // Dispatch start stream state
    dispatch(startStream({ question }));

    try {
      const response = await fetch('/api/chat/query', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ 
          question, 
          conversationId: activeConversationId || undefined 
        })
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || 'Failed to submit query.');
      }

      // Reader setup for SSE stream
      const reader = response.body.getReader();
      const decoder = new TextDecoder('utf-8');
      let buffer = '';
      let fullResponseText = '';
      let finalConvId = activeConversationId;

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');

        // Retain last incomplete line in buffer
        buffer = lines.pop();

        for (const line of lines) {
          const cleanLine = line.trim();
          if (!cleanLine.startsWith('data: ')) continue;

          const eventStr = cleanLine.substring(6);
          try {
            const eventData = JSON.parse(eventStr);
            if (eventData.type === 'metadata') {
              dispatch(setStreamMetadata({
                conversationId: eventData.conversationId,
                citations: eventData.citations
              }));
              finalConvId = eventData.conversationId;
            } else if (eventData.type === 'token') {
              dispatch(appendStreamToken(eventData.text));
              fullResponseText += eventData.text;
            } else if (eventData.type === 'error') {
              throw new Error(eventData.error);
            }
          } catch (e) {
            console.warn("SSE Event parsing error:", e);
          }
        }
      }

      // Finalise stream in state
      dispatch(finishStream({ text: fullResponseText }));
      dispatch(fetchConversations());
      
      if (finalConvId) {
        dispatch(fetchMessages(finalConvId)); // Synchronise history with MongoDB values
      }

    } catch (err) {
      console.error('Streaming error:', err);
      dispatch(cancelStream());
      // Handle local error notification
      alert(`Query failed: ${err.message}`);
    }
  };

  return (
    <div className="flex h-[calc(100vh-8rem)] bg-navy-900 border border-navy-800 rounded-2xl overflow-hidden shadow-xl fade-in">
      
      {/* Chats History Sidebar (Left) */}
      <aside className="w-64 border-r border-navy-800 bg-navy-950/40 flex flex-col shrink-0 hidden md:flex">
        <div className="p-4 border-b border-navy-800">
          <button 
            onClick={handleNewConversation}
            className="w-full flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-gold-500/10 text-gold-400 border border-gold-500/20 hover:bg-gold-500/15 transition-all duration-200 text-xs font-semibold"
          >
            <Plus className="w-4 h-4" />
            <span>New Consultation</span>
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-3 space-y-1">
          {loadingHistory && conversations.length === 0 ? (
            <div className="flex justify-center py-8">
              <Loader2 className="w-5 h-5 animate-spin text-slate-500" />
            </div>
          ) : conversations.length === 0 ? (
            <div className="text-center py-8 text-xs text-slate-500">
              No previous chats
            </div>
          ) : (
            conversations.map((conv) => {
              const isActive = conv._id === activeConversationId;
              return (
                <button
                  key={conv._id}
                  onClick={() => handleSelectConversation(conv._id)}
                  className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-left text-xs font-medium transition-all truncate ${
                    isActive 
                      ? 'bg-navy-800 text-white border-l-2 border-gold-500' 
                      : 'text-slate-400 hover:bg-navy-850 hover:text-slate-200'
                  }`}
                >
                  <MessageSquare className="w-3.5 h-3.5 shrink-0 text-slate-500" />
                  <span className="truncate flex-1">{conv.title}</span>
                </button>
              );
            })
          )}
        </div>
      </aside>

      {/* Main Chat Interface (Right) */}
      <div className="flex-1 flex flex-col bg-navy-900/60 relative overflow-hidden">
        
        {/* Active chat header */}
        <div className="flex items-center justify-between h-14 px-6 border-b border-navy-800 bg-navy-950/20">
          <div className="flex items-center gap-2">
            <Scale className="w-4 h-4 text-gold-500" />
            <h3 className="text-sm font-semibold font-serif text-slate-200">
              {activeConversationId 
                ? conversations.find(c => c._id === activeConversationId)?.title || 'Secure AI Consult' 
                : 'New Secure Consult'}
            </h3>
          </div>
          <div className="text-[10px] text-slate-500 bg-navy-950 px-2 py-1 rounded border border-navy-850">
            Strict grounded mode
          </div>
        </div>

        {/* Message Panel */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {messages.length === 0 && !streamingMessageText && (
            <div className="h-full flex flex-col items-center justify-center text-center space-y-4 max-w-md mx-auto">
              <div className="w-12 h-12 rounded-full bg-gold-500/10 border border-gold-500/20 text-gold-500 flex items-center justify-center">
                <Scale className="w-6 h-6" />
              </div>
              <h2 className="font-serif text-lg font-bold text-slate-200">RAG Legal Intelligence</h2>
              <p className="text-xs text-slate-400 leading-relaxed">
                Consult case files, analyze contracts, or retrieve clause references. Answers are compiled strictly from your uploaded files with zero hallucination.
              </p>
            </div>
          )}

          {/* Chat bubbles */}
          {messages.map((msg, index) => {
            const isUser = msg.sender === 'user';
            return (
              <div 
                key={msg._id || index}
                className={`flex gap-4 max-w-4xl ${isUser ? 'ml-auto flex-row-reverse' : ''}`}
              >
                {/* Avatar */}
                <div className={`w-8 h-8 rounded-full flex items-center justify-center font-serif text-xs font-semibold shrink-0 ${
                  isUser 
                    ? 'bg-beige-200 text-navy-950' 
                    : 'bg-gold-500/10 border border-gold-500/20 text-gold-400'
                }`}>
                  {isUser ? 'U' : <Scale className="w-3.5 h-3.5" />}
                </div>

                {/* Message Bubble Container */}
                <div className={`flex flex-col space-y-2 max-w-[85%] ${isUser ? 'items-end' : 'items-start'}`}>
                  
                  {/* Bubble text */}
                  <div className={`rounded-2xl px-4 py-3 text-xs leading-relaxed ${
                    isUser 
                      ? 'bg-beige-100 text-navy-950 rounded-tr-none' 
                      : 'bg-navy-950 border border-navy-850 text-slate-200 rounded-tl-none shadow-sm'
                  }`}>
                    {isUser ? (
                      <p className="whitespace-pre-wrap">{msg.text}</p>
                    ) : (
                      <div className="prose prose-invert max-w-none text-xs">
                        <ReactMarkdown>{msg.text}</ReactMarkdown>
                      </div>
                    )}
                  </div>

                  {/* Actions & citations (AI only) */}
                  {!isUser && (
                    <div className="w-full space-y-2">
                      {/* Copy action */}
                      <div className="flex gap-2">
                        <button
                          onClick={() => handleCopyText(msg.text, msg._id)}
                          className="flex items-center gap-1 text-[10px] text-slate-500 hover:text-gold-400 transition"
                        >
                          {copiedId === msg._id ? (
                            <>
                              <Check className="w-3 h-3 text-emerald-500" />
                              <span className="text-emerald-500">Copied</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3 h-3" />
                              <span>Copy</span>
                            </>
                          )}
                        </button>
                      </div>

                      {/* Citations list */}
                      {msg.citations && msg.citations.length > 0 && (
                        <div className="bg-navy-950/40 border border-navy-850 rounded-xl p-3 space-y-2 w-full">
                          <p className="text-[10px] font-semibold text-slate-500 flex items-center gap-1.5 uppercase tracking-wider">
                            <BookOpen className="w-3.5 h-3.5 text-gold-500" />
                            <span>Source Citations ({msg.citations.length})</span>
                          </p>
                          <div className="space-y-1.5">
                            {msg.citations.map((cite, cIdx) => {
                              const isExpanded = expandedCitationIndex === `${index}-${cIdx}`;
                              return (
                                <div key={cIdx} className="text-[11px] border border-navy-900 rounded bg-navy-950/70 p-2">
                                  <div className="flex justify-between items-center">
                                    <span className="font-medium text-slate-300 flex items-center gap-1 truncate max-w-[70%]">
                                      <FileText className="w-3 h-3 text-gold-500 shrink-0" />
                                      <span className="truncate">{cite.docName}</span>
                                    </span>
                                    <span className="text-[10px] text-slate-500">
                                      {cite.page && cite.page !== 'N/A' ? `Page ${cite.page}` : 'Paragraph'}
                                    </span>
                                  </div>
                                  
                                  {/* Toggle Snippet button */}
                                  <button
                                    onClick={() => setExpandedCitationIndex(isExpanded ? null : `${index}-${cIdx}`)}
                                    className="mt-1 flex items-center gap-0.5 text-[9px] text-gold-500/70 hover:text-gold-400"
                                  >
                                    <span>{isExpanded ? 'Hide context snippet' : 'Show context snippet'}</span>
                                    {isExpanded ? <ChevronUp className="w-2.5 h-2.5" /> : <ChevronDown className="w-2.5 h-2.5" />}
                                  </button>

                                  {isExpanded && (
                                    <p className="mt-1.5 p-1.5 border-l-2 border-gold-500/30 bg-navy-900/60 rounded text-[10px] text-slate-400 italic font-mono leading-relaxed fade-in">
                                      {cite.snippet}
                                    </p>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Timestamp */}
                  <span className="text-[9px] text-slate-500 px-1 mt-0.5">
                    {new Date(msg.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </span>
                </div>
              </div>
            );
          })}

          {/* Streaming Assistant Response Bubble */}
          {sendingQuery && streamingMessageText && (
            <div className="flex gap-4 max-w-4xl mr-auto fade-in">
              {/* Avatar */}
              <div className="w-8 h-8 rounded-full bg-gold-500/10 border border-gold-500/20 text-gold-400 flex items-center justify-center font-serif text-xs font-semibold shrink-0">
                <Scale className="w-3.5 h-3.5" />
              </div>
              <div className="flex flex-col space-y-2 max-w-[85%] items-start">
                <div className="rounded-2xl rounded-tl-none px-4 py-3 text-xs leading-relaxed bg-navy-950 border border-navy-850 text-slate-200 shadow-sm relative">
                  <div className="prose prose-invert max-w-none text-xs">
                    <ReactMarkdown>{streamingMessageText}</ReactMarkdown>
                  </div>
                  {/* Blinking block indicator at the end */}
                  <span className="inline-block w-1.5 h-3 bg-gold-500 ml-1 animate-pulse"></span>
                </div>
                
                {/* Citations display in real-time if metadata arrives first */}
                {citations && citations.length > 0 && (
                  <div className="bg-navy-950/40 border border-navy-850 rounded-xl p-3 space-y-2 w-full">
                    <p className="text-[10px] font-semibold text-slate-500 flex items-center gap-1.5 uppercase tracking-wider">
                      <BookOpen className="w-3.5 h-3.5 text-gold-500" />
                      <span>Context Sources ({citations.length})</span>
                    </p>
                    <div className="flex flex-wrap gap-1">
                      {citations.map((cite, idx) => (
                        <span key={idx} className="flex items-center gap-1 px-1.5 py-0.5 rounded bg-navy-800 text-[9px] text-slate-400 border border-navy-850">
                          <FileText className="w-2.5 h-2.5 text-gold-500" />
                          <span>{cite.docName} {cite.page !== 'N/A' ? `(Page ${cite.page})` : ''}</span>
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Loader when response is initiated but no tokens yet */}
          {sendingQuery && !streamingMessageText && (
            <div className="flex gap-4 max-w-4xl mr-auto">
              <div className="w-8 h-8 rounded-full bg-gold-500/10 border border-gold-500/20 text-gold-400 flex items-center justify-center font-serif text-xs font-semibold shrink-0">
                <Scale className="w-3.5 h-3.5" />
              </div>
              <div className="flex items-center gap-2 text-xs text-slate-500 p-3 bg-navy-950 border border-navy-850 rounded-2xl rounded-tl-none">
                <Loader2 className="w-3.5 h-3.5 animate-spin text-gold-500" />
                <span>Searching local vector index & consulting AI...</span>
              </div>
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>

        {/* Query Input Box */}
        <div className="p-4 border-t border-navy-800 bg-navy-950/20">
          <form onSubmit={handleSendMessage} className="relative flex items-center bg-navy-950 border border-navy-800 rounded-xl focus-within:border-gold-500/50 shadow-inner px-3 py-1">
            <input 
              type="text"
              placeholder="Ask a question about the uploaded legal documents..."
              value={inputMessage}
              onChange={(e) => setInputMessage(e.target.value)}
              disabled={sendingQuery}
              className="flex-1 bg-transparent py-3 px-2 text-xs text-white placeholder-slate-500 focus:outline-none disabled:opacity-50"
            />
            <button
              type="submit"
              disabled={!inputMessage.trim() || sendingQuery}
              className="p-2 rounded-lg bg-gold-500 hover:bg-gold-400 text-navy-950 disabled:bg-navy-900 disabled:text-slate-600 transition duration-200"
            >
              <Send className="w-3.5 h-3.5" />
            </button>
          </form>
        </div>

      </div>
    </div>
  );
};

export default Chat;
