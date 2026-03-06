import React, { useState, useRef, useEffect } from 'react';
import { GoogleGenAI, Type, Modality } from "@google/genai";
import { 
  Mic, 
  MicOff, 
  Send, 
  FileText, 
  Database as DbIcon, 
  Globe, 
  Languages, 
  Upload,
  Volume2,
  Loader2,
  User,
  Bot,
  Trash2
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

// --- Types ---
interface Message {
  id: string;
  role: 'user' | 'system';
  content: string;
  originalContent?: string;
  language: string;
  pipeline?: 'document' | 'database' | 'internet';
  timestamp: number;
}

const LANGUAGES = [
  { code: 'en', name: 'English' },
  { code: 'hi', name: 'Hindi' },
  { code: 'ta', name: 'Tamil' },
  { code: 'te', name: 'Telugu' },
  { code: 'kn', name: 'Kannada' },
  { code: 'ml', name: 'Malayalam' },
  { code: 'es', name: 'Spanish' },
  { code: 'fr', name: 'French' },
];

export default function App() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [selectedLang, setSelectedLang] = useState('en');
  const [isRecording, setIsRecording] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [pdfContent, setPdfContent] = useState<string | null>(null);
  const [pdfName, setPdfName] = useState<string | null>(null);
  
  const [showHelp, setShowHelp] = useState(false);
  
  const chatEndRef = useRef<HTMLDivElement>(null);
  const recognitionRef = useRef<any>(null);

  const SUGGESTIONS = [
    { label: "Price of Laptop?", pipeline: 'database' },
    { label: "What's in the news?", pipeline: 'internet' },
    { label: "Summarize PDF", pipeline: 'document', disabled: !pdfName },
    { label: "Electronics category products", pipeline: 'database' },
    { label: "Weather in Tokyo", pipeline: 'internet' },
  ];

  // Initialize Gemini
  const genAI = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY! });

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  // --- Speech to Text ---
  const startRecording = () => {
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) {
      alert("Speech recognition not supported in this browser.");
      return;
    }

    const recognition = new SpeechRecognition();
    recognition.lang = selectedLang === 'en' ? 'en-US' : 
                      selectedLang === 'hi' ? 'hi-IN' : 
                      selectedLang === 'ta' ? 'ta-IN' : 
                      selectedLang === 'te' ? 'te-IN' : 'en-US';
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;

    recognition.onstart = () => setIsRecording(true);
    recognition.onend = () => setIsRecording(false);
    recognition.onresult = (event: any) => {
      const transcript = event.results[0][0].transcript;
      setInput(transcript);
    };

    recognition.start();
    recognitionRef.current = recognition;
  };

  const stopRecording = () => {
    if (recognitionRef.current) {
      recognitionRef.current.stop();
    }
  };

  // --- PDF Upload ---
  const handlePdfUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const formData = new FormData();
    formData.append('pdf', file);

    try {
      setIsProcessing(true);
      const res = await fetch('/api/upload-pdf', {
        method: 'POST',
        body: formData,
      });
      const data = await res.json();
      if (data.text) {
        setPdfContent(data.text);
        setPdfName(file.name);
        alert(`PDF "${file.name}" uploaded and processed!`);
      }
    } catch (err) {
      console.error(err);
      alert("Failed to upload PDF");
    } finally {
      setIsProcessing(false);
    }
  };

  // --- Core Pipeline Logic ---
  const handleSendMessage = async () => {
    if (!input.trim() || isProcessing) return;

    const userMsg: Message = {
      id: Date.now().toString(),
      role: 'user',
      content: input,
      language: selectedLang,
      timestamp: Date.now(),
    };

    setMessages(prev => [...prev, userMsg]);
    setInput('');
    setIsProcessing(true);

    try {
      // 1. Translate to English if needed
      let englishQuery = input;
      if (selectedLang !== 'en') {
        const translationRes = await genAI.models.generateContent({
          model: "gemini-3-flash-preview",
          contents: `Translate the following ${selectedLang} text to English: "${input}". Return only the translation.`,
        });
        englishQuery = translationRes.text || input;
      }

      // 2. Pipeline Selection (SLM Classification)
      const classificationRes = await genAI.models.generateContent({
        model: "gemini-3-flash-preview",
        contents: `Classify the following query into one of these categories: "document", "database", or "internet".
        - "document": If it asks about specific information likely found in a PDF or document (Current PDF: ${pdfName || 'None'}).
        - "database": If it asks for structured data like product prices, stock, or categories.
        - "internet": For general knowledge, news, or broad information.
        
        Query: "${englishQuery}"
        Return ONLY the category name.`,
      });
      const pipeline = (classificationRes.text?.toLowerCase().trim() || 'internet') as 'document' | 'database' | 'internet';

      let finalEnglishResponse = "";

      // 3. Execute Pipeline
      if (pipeline === 'document' && pdfContent) {
        const docRes = await genAI.models.generateContent({
          model: "gemini-3-flash-preview",
          contents: `Context from PDF: ${pdfContent.substring(0, 10000)}
          
          User Query: ${englishQuery}
          
          Answer the query based ONLY on the provided context. If the answer isn't there, say you don't know.`,
        });
        finalEnglishResponse = docRes.text || "I couldn't find an answer in the document.";
      } 
      else if (pipeline === 'database') {
        const sqlGenRes = await genAI.models.generateContent({
          model: "gemini-3-flash-preview",
          contents: `Database Schema: Table "products" with columns (id, name, price, category, stock).
          Convert this natural language query to a valid SQLite SELECT statement: "${englishQuery}"
          Return ONLY the SQL code.`,
        });
        const sql = sqlGenRes.text?.replace(/```sql|```/g, '').trim();
        
        if (sql) {
          const dbRes = await fetch('/api/query-db', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ sql }),
          });
          const dbData = await dbRes.json();
          
          const interpretationRes = await genAI.models.generateContent({
            model: "gemini-3-flash-preview",
            contents: `The user asked: "${englishQuery}"
            The database returned: ${JSON.stringify(dbData.results)}
            Explain these results to the user in a friendly, human-readable way.`,
          });
          finalEnglishResponse = interpretationRes.text || "I found some data but couldn't interpret it.";
        } else {
          finalEnglishResponse = "I couldn't generate a database query for that.";
        }
      } 
      else {
        // Internet / General Query
        const searchRes = await genAI.models.generateContent({
          model: "gemini-3-flash-preview",
          contents: englishQuery,
          config: {
            tools: [{ googleSearch: {} }],
          },
        });
        finalEnglishResponse = searchRes.text || "I'm sorry, I couldn't find information on that.";
      }

      // 4. Translate back to user's language
      let finalResponse = finalEnglishResponse;
      if (selectedLang !== 'en') {
        const backTranslationRes = await genAI.models.generateContent({
          model: "gemini-3-flash-preview",
          contents: `Translate the following English text to ${selectedLang}: "${finalEnglishResponse}". Return only the translation.`,
        });
        finalResponse = backTranslationRes.text || finalEnglishResponse;
      }

      const systemMsg: Message = {
        id: (Date.now() + 1).toString(),
        role: 'system',
        content: finalResponse,
        originalContent: finalEnglishResponse,
        language: selectedLang,
        pipeline,
        timestamp: Date.now(),
      };

      setMessages(prev => [...prev, systemMsg]);

    } catch (err) {
      console.error(err);
      setMessages(prev => [...prev, {
        id: Date.now().toString(),
        role: 'system',
        content: "An error occurred while processing your request.",
        language: 'en',
        timestamp: Date.now(),
      }]);
    } finally {
      setIsProcessing(false);
    }
  };

  const handleTTS = async (text: string) => {
    try {
      const response = await genAI.models.generateContent({
        model: "gemini-2.5-flash-preview-tts",
        contents: [{ parts: [{ text }] }],
        config: {
          responseModalities: [Modality.AUDIO],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: 'Kore' },
            },
          },
        },
      });

      const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
      if (base64Audio) {
        const audio = new Audio(`data:audio/mp3;base64,${base64Audio}`);
        audio.play();
      }
    } catch (err) {
      console.error("TTS Error:", err);
    }
  };

  return (
    <div className="flex flex-col h-screen bg-[#F5F5F0] text-[#1A1A1A] font-sans">
      {/* Header */}
      <header className="flex items-center justify-between px-6 py-4 bg-white border-b border-[#1A1A1A]/10">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-[#1A1A1A] rounded-xl flex items-center justify-center text-white">
            <Bot size={24} />
          </div>
          <div>
            <h1 className="text-xl font-semibold tracking-tight">LinguistQuery AI</h1>
            <p className="text-xs text-[#1A1A1A]/50 uppercase tracking-widest font-medium">Multilingual Intelligent System</p>
          </div>
        </div>

        <div className="flex items-center gap-4">
          <button 
            onClick={() => setShowHelp(true)}
            className="text-sm font-medium text-[#1A1A1A]/60 hover:text-[#1A1A1A] transition-colors"
          >
            How to use?
          </button>

          <div className="flex items-center gap-2 bg-[#F5F5F0] px-3 py-1.5 rounded-lg border border-[#1A1A1A]/5">
            <Languages size={16} className="text-[#1A1A1A]/60" />
            <select 
              value={selectedLang} 
              onChange={(e) => setSelectedLang(e.target.value)}
              className="bg-transparent text-sm font-medium focus:outline-none cursor-pointer"
            >
              {LANGUAGES.map(lang => (
                <option key={lang.code} value={lang.code}>{lang.name}</option>
              ))}
            </select>
          </div>
          
          <label className="flex items-center gap-2 bg-[#1A1A1A] text-white px-4 py-2 rounded-lg cursor-pointer hover:bg-[#333] transition-colors text-sm font-medium">
            <Upload size={16} />
            <span>{pdfName ? 'PDF Loaded' : 'Upload PDF'}</span>
            <input type="file" accept=".pdf" onChange={handlePdfUpload} className="hidden" />
          </label>
          
          {pdfName && (
            <button 
              onClick={() => { setPdfContent(null); setPdfName(null); }}
              className="p-2 text-red-500 hover:bg-red-50 rounded-lg transition-colors"
              title="Clear PDF"
            >
              <Trash2 size={18} />
            </button>
          )}
        </div>
      </header>

      {/* Chat Area */}
      <main className="flex-1 overflow-y-auto p-6 space-y-6">
        {messages.length === 0 && (
          <div className="h-full flex flex-col items-center justify-center text-center space-y-8">
            <div className="space-y-4 opacity-40">
              <div className="w-20 h-20 bg-[#1A1A1A]/5 rounded-full flex items-center justify-center mx-auto">
                <Globe size={40} />
              </div>
              <div>
                <h2 className="text-2xl font-light italic serif">How can I help you today?</h2>
                <p className="max-w-md mx-auto text-sm">
                  Ask me anything in your preferred language. I can analyze documents, query databases, or search the web.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-3 gap-3 max-w-2xl">
              {SUGGESTIONS.map((s, i) => (
                <button
                  key={i}
                  disabled={s.disabled}
                  onClick={() => setInput(s.label)}
                  className={`px-4 py-3 rounded-xl text-xs font-medium border transition-all text-left flex flex-col gap-2 ${
                    s.disabled 
                      ? 'opacity-30 cursor-not-allowed bg-gray-100 border-gray-200' 
                      : 'bg-white border-[#1A1A1A]/5 hover:border-[#1A1A1A]/20 hover:shadow-sm'
                  }`}
                >
                  <span className="opacity-40 uppercase tracking-tighter flex items-center gap-1">
                    {s.pipeline === 'database' && <DbIcon size={10} />}
                    {s.pipeline === 'internet' && <Globe size={10} />}
                    {s.pipeline === 'document' && <FileText size={10} />}
                    {s.pipeline}
                  </span>
                  {s.label}
                </button>
              ))}
            </div>
          </div>
        )}

        <AnimatePresence initial={false}>
          {messages.map((msg) => (
            <motion.div
              key={msg.id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
            >
              <div className={`max-w-[80%] flex gap-3 ${msg.role === 'user' ? 'flex-row-reverse' : 'flex-row'}`}>
                <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                  msg.role === 'user' ? 'bg-[#1A1A1A] text-white' : 'bg-white border border-[#1A1A1A]/10 text-[#1A1A1A]'
                }`}>
                  {msg.role === 'user' ? <User size={16} /> : <Bot size={16} />}
                </div>
                
                <div className="space-y-1">
                  <div className={`px-4 py-3 rounded-2xl shadow-sm ${
                    msg.role === 'user' 
                      ? 'bg-[#1A1A1A] text-white rounded-tr-none' 
                      : 'bg-white text-[#1A1A1A] rounded-tl-none border border-[#1A1A1A]/5'
                  }`}>
                    <p className="text-[15px] leading-relaxed whitespace-pre-wrap">{msg.content}</p>
                    
                    {msg.role === 'system' && msg.pipeline && (
                      <div className="mt-2 pt-2 border-t border-[#1A1A1A]/5 flex items-center gap-2 text-[10px] uppercase tracking-widest font-bold opacity-40">
                        {msg.pipeline === 'document' && <><FileText size={10} /> Document Pipeline</>}
                        {msg.pipeline === 'database' && <><DbIcon size={10} /> Database Pipeline</>}
                        {msg.pipeline === 'internet' && <><Globe size={10} /> Internet Pipeline</>}
                      </div>
                    )}
                  </div>
                  
                  {msg.role === 'system' && (
                    <div className="flex items-center gap-2 px-1">
                      <button 
                        onClick={() => handleTTS(msg.content)}
                        className="p-1.5 hover:bg-[#1A1A1A]/5 rounded-full transition-colors text-[#1A1A1A]/40 hover:text-[#1A1A1A]"
                        title="Listen"
                      >
                        <Volume2 size={14} />
                      </button>
                      <span className="text-[10px] text-[#1A1A1A]/30 font-mono">
                        {new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </span>
                    </div>
                  )}
                </div>
              </div>
            </motion.div>
          ))}
        </AnimatePresence>
        
        {isProcessing && (
          <div className="flex justify-start">
            <div className="flex gap-3">
              <div className="w-8 h-8 rounded-lg bg-white border border-[#1A1A1A]/10 flex items-center justify-center">
                <Loader2 size={16} className="animate-spin text-[#1A1A1A]/40" />
              </div>
              <div className="px-4 py-3 bg-white border border-[#1A1A1A]/5 rounded-2xl rounded-tl-none shadow-sm italic text-sm text-[#1A1A1A]/40">
                Thinking...
              </div>
            </div>
          </div>
        )}
        <div ref={chatEndRef} />
      </main>

      {/* Input Area */}
      <footer className="p-6 bg-white border-t border-[#1A1A1A]/10">
        <div className="max-w-4xl mx-auto relative">
          <div className="flex items-center gap-2 bg-[#F5F5F0] rounded-2xl p-2 border border-[#1A1A1A]/5 focus-within:border-[#1A1A1A]/20 transition-all shadow-inner">
            <button 
              onClick={isRecording ? stopRecording : startRecording}
              className={`p-3 rounded-xl transition-all ${
                isRecording 
                  ? 'bg-red-500 text-white animate-pulse' 
                  : 'text-[#1A1A1A]/40 hover:text-[#1A1A1A] hover:bg-[#1A1A1A]/5'
              }`}
            >
              {isRecording ? <MicOff size={20} /> : <Mic size={20} />}
            </button>
            
            <textarea
              rows={1}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  handleSendMessage();
                }
              }}
              placeholder={`Ask in ${LANGUAGES.find(l => l.code === selectedLang)?.name}...`}
              className="flex-1 bg-transparent py-3 px-2 focus:outline-none text-[15px] resize-none max-h-32"
            />
            
            <button 
              onClick={handleSendMessage}
              disabled={!input.trim() || isProcessing}
              className={`p-3 rounded-xl transition-all ${
                !input.trim() || isProcessing
                  ? 'text-[#1A1A1A]/20'
                  : 'bg-[#1A1A1A] text-white hover:bg-[#333]'
              }`}
            >
              <Send size={20} />
            </button>
          </div>
          
          <div className="mt-3 flex justify-center gap-6 text-[10px] uppercase tracking-widest font-bold text-[#1A1A1A]/30">
            <span className="flex items-center gap-1"><Mic size={10} /> Voice Support</span>
            <span className="flex items-center gap-1"><FileText size={10} /> PDF Analysis</span>
            <span className="flex items-center gap-1"><DbIcon size={10} /> SQL Integration</span>
            <span className="flex items-center gap-1"><Globe size={10} /> Web Search</span>
          </div>
        </div>
      </footer>

      {/* Help Modal */}
      <AnimatePresence>
        {showHelp && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/40 backdrop-blur-sm z-50 flex items-center justify-center p-6"
            onClick={() => setShowHelp(false)}
          >
            <motion.div 
              initial={{ scale: 0.9, y: 20 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.9, y: 20 }}
              className="bg-white rounded-3xl max-w-2xl w-full max-h-[80vh] overflow-y-auto p-8 shadow-2xl"
              onClick={e => e.stopPropagation()}
            >
              <div className="flex justify-between items-start mb-6">
                <div>
                  <h2 className="text-3xl font-bold tracking-tight">How to use LinguistQuery AI</h2>
                  <p className="text-[#1A1A1A]/50">Master the multilingual intelligent query system.</p>
                </div>
                <button onClick={() => setShowHelp(false)} className="p-2 hover:bg-[#1A1A1A]/5 rounded-full transition-colors">
                  <Trash2 size={24} className="rotate-45" />
                </button>
              </div>

              <div className="grid md:grid-cols-2 gap-8">
                <section className="space-y-4">
                  <h3 className="text-lg font-semibold flex items-center gap-2">
                    <Languages size={20} className="text-blue-500" />
                    Multilingual Support
                  </h3>
                  <p className="text-sm text-[#1A1A1A]/70 leading-relaxed">
                    Select your language from the dropdown. You can type or speak in Hindi, Tamil, Telugu, etc. 
                    The system internally translates everything to English to maintain high accuracy.
                  </p>
                  <div className="bg-[#F5F5F0] p-3 rounded-xl border border-[#1A1A1A]/5">
                    <p className="text-[10px] uppercase font-bold opacity-40 mb-1">Try this:</p>
                    <p className="text-xs italic">"लैपटॉप की कीमत क्या है?" (Hindi)</p>
                  </div>
                </section>

                <section className="space-y-4">
                  <h3 className="text-lg font-semibold flex items-center gap-2">
                    <FileText size={20} className="text-emerald-500" />
                    Document Analysis
                  </h3>
                  <p className="text-sm text-[#1A1A1A]/70 leading-relaxed">
                    Upload a PDF using the button in the header. Once loaded, ask questions about its content. 
                    The system will use the PDF as its primary source of truth.
                  </p>
                  <div className="bg-[#F5F5F0] p-3 rounded-xl border border-[#1A1A1A]/5">
                    <p className="text-[10px] uppercase font-bold opacity-40 mb-1">Try this:</p>
                    <p className="text-xs italic">"What are the key takeaways from this document?"</p>
                  </div>
                </section>

                <section className="space-y-4">
                  <h3 className="text-lg font-semibold flex items-center gap-2">
                    <DbIcon size={20} className="text-purple-500" />
                    Database Queries
                  </h3>
                  <p className="text-sm text-[#1A1A1A]/70 leading-relaxed">
                    The system can query a structured database of products. Ask about prices, categories, or stock levels.
                  </p>
                  <div className="bg-[#F5F5F0] p-3 rounded-xl border border-[#1A1A1A]/5">
                    <p className="text-[10px] uppercase font-bold opacity-40 mb-1">Try this:</p>
                    <p className="text-xs italic">"List all electronics under $1000."</p>
                  </div>
                </section>

                <section className="space-y-4">
                  <h3 className="text-lg font-semibold flex items-center gap-2">
                    <Globe size={20} className="text-orange-500" />
                    Internet Search
                  </h3>
                  <p className="text-sm text-[#1A1A1A]/70 leading-relaxed">
                    For general knowledge or real-time info, the system searches the web.
                  </p>
                  <div className="bg-[#F5F5F0] p-3 rounded-xl border border-[#1A1A1A]/5">
                    <p className="text-[10px] uppercase font-bold opacity-40 mb-1">Try this:</p>
                    <p className="text-xs italic">"Who won the Oscars last night?"</p>
                  </div>
                </section>
              </div>

              <div className="mt-10 p-6 bg-[#1A1A1A] text-white rounded-3xl">
                <h4 className="font-bold mb-2">Pro Tip: Voice Interaction</h4>
                <p className="text-sm opacity-70 leading-relaxed">
                  Use the microphone button to speak your queries. After receiving a response, 
                  click the volume icon to hear the AI speak back to you in a natural voice.
                </p>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
