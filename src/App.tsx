import { useState, useCallback, useEffect } from 'react';
import { 
  Bot, 
  MessageSquare, 
  FileCheck, 
  ClipboardList, 
  Globe, 
  Send, 
  Loader2, 
  Copy, 
  CheckCircle,
  LayoutDashboard,
  LogOut,
  ChevronRight,
  Zap,
  Upload,
  FileText,
  X,
  Palette,
  Briefcase,
  Layers,
  Award,
  PlayCircle,
  RotateCcw,
  Settings,
  Columns,
  Maximize2,
  Minimize2,
  TableProperties
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import ReactMarkdown from 'react-markdown';
import { useDropzone } from 'react-dropzone';
import { geminiService, FileData } from './services/geminiService';
import { db, auth } from './lib/firebase';
import { collection, addDoc, serverTimestamp, query, where, getDocs, orderBy } from 'firebase/firestore';
import { signInWithPopup, GoogleAuthProvider, onAuthStateChanged, User } from 'firebase/auth';

type Module = 'submissions' | 'whatsapp' | 'summarizer' | 'curriculum' | 'scrum' | 'scorecards';

export default function App() {
  const [isDark, setIsDark] = useState(() => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem('theme') === 'dark';
    }
    return false;
  });

  useEffect(() => {
    localStorage.setItem('theme', isDark ? 'dark' : 'light');
    if (isDark) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [isDark]);

  const toggleTheme = () => setIsDark(!isDark);

  const [activeModule, setActiveModule] = useState<Module>('whatsapp');
  const [loading, setLoading] = useState(false);
  const [response, setResponse] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [user, setUser] = useState<User | null>(null);

  // Quiz State
  const [quizData, setQuizData] = useState<any[] | null>(null);
  const [currentQuizIndex, setCurrentQuizIndex] = useState(-1);
  const [quizScore, setQuizScore] = useState(0);
  const [quizResults, setQuizResults] = useState<any[]>([]);
  const [quizCompleted, setQuizCompleted] = useState(false);

  // Scorecards State
  const [scorecards, setScorecards] = useState<any[]>([]);

  // Form states
  const [task, setTask] = useState('');
  const [taskFiles, setTaskFiles] = useState<{file: File, base64: string}[]>([]);
  const [submissionText, setSubmissionText] = useState('');
  const [submissionFiles, setSubmissionFiles] = useState<{file: File, base64: string}[]>([]);
  const [attachedFiles, setAttachedFiles] = useState<{file: File, base64: string}[]>([]);
  
  const [eodText, setEodText] = useState('');
  const [tone, setTone] = useState('Professional & Motivating');
  
  const [sessionContent, setSessionContent] = useState('');
  const [sessionType, setSessionType] = useState('Plain Text');
  
  // Summarizer Chat States
  const [summaryTab, setSummaryTab] = useState<'document' | 'chat'>('document');
  const [summaryChatHistory, setSummaryChatHistory] = useState<{role: 'user' | 'model', text: string}[]>([]);
  const [summaryChatInput, setSummaryChatInput] = useState('');
  const [isChatLoading, setIsChatLoading] = useState(false);
  
  const [topic, setTopic] = useState('');
  const [curriculum, setCurriculum] = useState('');
  const [minYears, setMinYears] = useState(0);
  const [maxYears, setMaxYears] = useState(2);

  const [scrumConcepts, setScrumConcepts] = useState('');
  const [scrumNumQuestions, setScrumNumQuestions] = useState(10);
  const [scrumDifficulty, setScrumDifficulty] = useState('moderate');

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (u) => {
      setUser(u);
      if (u) fetchScorecards();
    });
    return () => unsubscribe();
  }, []);

  const login = async () => {
    try {
      const provider = new GoogleAuthProvider();
      provider.addScope('https://www.googleapis.com/auth/forms.body');
      const result = await signInWithPopup(auth, provider);
      const credential = GoogleAuthProvider.credentialFromResult(result);
      if (credential?.accessToken) {
        // Store token in memory if needed, but for now we'll just use it in the session
        // Actually, let's keep it in a state or ref as suggested by skill
      }
    } catch (err) {
      console.error("Login failed", err);
    }
  };

  const fetchScorecards = async () => {
    try {
      const q = query(collection(db, 'scorecards'), orderBy('timestamp', 'desc'));
      const querySnapshot = await getDocs(q);
      const docs = querySnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      setScorecards(docs);
    } catch (err) {
      console.error("Error fetching scorecards", err);
    }
  };

  const saveScorecard = async (finalScore: number) => {
    if (!user) return;
    try {
      await addDoc(collection(db, 'scorecards'), {
        traineeId: user.uid,
        traineeName: user.displayName || 'Anonymous',
        quizTitle: topic || scrumConcepts.slice(0, 30) || 'Scrum Quiz',
        score: finalScore,
        total: quizData?.length || 0,
        timestamp: serverTimestamp(),
        answers: quizResults
      });
      fetchScorecards();
    } catch (err) {
      console.error("Error saving scorecard", err);
    }
  };

  const [isCreatingForm, setIsCreatingForm] = useState(false);
  const [formUrl, setFormUrl] = useState<string | null>(null);
  const [editUrl, setEditUrl] = useState<string | null>(null);

  const createGoogleForm = async () => {
    if (!quizData || !user) {
      if (!user) login();
      return;
    }
    setIsCreatingForm(true);
    setFormUrl(null);
    try {
      const provider = new GoogleAuthProvider();
      provider.addScope('https://www.googleapis.com/auth/forms.body');
      const result = await signInWithPopup(auth, provider);
      const credential = GoogleAuthProvider.credentialFromResult(result);
      
      if (!credential?.accessToken) {
        throw new Error("No access token obtained");
      }

      const res = await fetch('/api/create-google-form', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: topic || scrumConcepts.slice(0, 30) || 'Scrum Quiz',
          questions: quizData,
          accessToken: credential.accessToken
        })
      });
      const data = await res.json();
      if (data.error) throw new Error(data.error);
      setFormUrl(data.formUrl);
      setEditUrl(data.editUrl);
    } catch (err: any) {
      console.error("Error creating Google Form", err);
      alert("Failed to create Google Form: " + err.message);
    } finally {
      setIsCreatingForm(false);
    }
  };

  const downloadCSV = () => {
    if (!quizData) return;
    
    const headers = ['Question', 'Option A', 'Option B', 'Option C', 'Option D', 'Correct Answer Index'];
    const rows = quizData.map(q => [
      q.question,
      q.options[0] || '',
      q.options[1] || '',
      q.options[2] || '',
      q.options[3] || '',
      q.answer
    ]);

    const csvContent = [
      headers.join(','),
      ...rows.map(e => e.map(val => `"${val.toString().replace(/"/g, '""')}"`).join(","))
    ].join("\n");

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);
    link.setAttribute("download", `quiz_${Date.now()}.csv`);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const onDrop = useCallback(async (acceptedFiles: File[]) => {
    const newFiles = await Promise.all(acceptedFiles.map(async file => {
      const mimeType = file.type || (file.name.endsWith('.csv') ? 'text/csv' : 
                                    file.name.endsWith('.xlsx') ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' : 
                                    file.name.endsWith('.xls') ? 'application/vnd.ms-excel' : 'application/octet-stream');
      return new Promise<{file: File, base64: string, detectedMime: string}>((resolve) => {
        const reader = new FileReader();
        reader.onload = () => {
          const base64 = (reader.result as string).split(',')[1];
          resolve({ file, base64, detectedMime: mimeType });
        };
        reader.readAsDataURL(file);
      });
    }));
    setAttachedFiles(prev => [...prev, ...newFiles as any]);
  }, []);

  const onDropTask = useCallback(async (acceptedFiles: File[]) => {
    const newFiles = await Promise.all(acceptedFiles.map(async file => {
      const mimeType = file.type || (file.name.endsWith('.csv') ? 'text/csv' : 
                                    file.name.endsWith('.xlsx') ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' : 
                                    file.name.endsWith('.xls') ? 'application/vnd.ms-excel' : 'application/octet-stream');
      return new Promise<{file: File, base64: string, detectedMime: string}>((resolve) => {
        const reader = new FileReader();
        reader.onload = () => {
          const base64 = (reader.result as string).split(',')[1];
          resolve({ file, base64, detectedMime: mimeType });
        };
        reader.readAsDataURL(file);
      });
    }));
    setTaskFiles(prev => [...prev, ...newFiles as any]);
  }, []);

  const onDropSubmission = useCallback(async (acceptedFiles: File[]) => {
    const newFiles = await Promise.all(acceptedFiles.map(async file => {
      const mimeType = file.type || (file.name.endsWith('.csv') ? 'text/csv' : 
                                    file.name.endsWith('.xlsx') ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' : 
                                    file.name.endsWith('.xls') ? 'application/vnd.ms-excel' : 'application/octet-stream');
      return new Promise<{file: File, base64: string, detectedMime: string}>((resolve) => {
        const reader = new FileReader();
        reader.onload = () => {
          const base64 = (reader.result as string).split(',')[1];
          resolve({ file, base64, detectedMime: mimeType });
        };
        reader.readAsDataURL(file);
      });
    }));
    setSubmissionFiles(prev => [...prev, ...newFiles as any]);
  }, []);

  const { getRootProps, getInputProps, isDragActive } = useDropzone({ onDrop });
  const taskDropzone = useDropzone({ onDrop: onDropTask });
  const submissionDropzone = useDropzone({ onDrop: onDropSubmission });

  const removeFile = (index: number) => {
    setAttachedFiles(prev => prev.filter((_, i) => i !== index));
  };

  const removeTaskFile = (index: number) => {
    setTaskFiles(prev => prev.filter((_, i) => i !== index));
  };

  const removeSubmissionFile = (index: number) => {
    setSubmissionFiles(prev => prev.filter((_, i) => i !== index));
  };

  const handleCopy = () => {
    if (response) {
      navigator.clipboard.writeText(response);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setResponse(null);
    try {
      const gFiles: FileData[] = attachedFiles.map((f: any) => ({
        inlineData: {
          mimeType: f.detectedMime || f.file.type || 'application/octet-stream',
          data: f.base64
        }
      }));

      const gTaskFiles: FileData[] = taskFiles.map((f: any) => ({
        inlineData: {
          mimeType: f.detectedMime || f.file.type || 'application/octet-stream',
          data: f.base64
        }
      }));

      const gSubmissionFiles: FileData[] = submissionFiles.map((f: any) => ({
        inlineData: {
          mimeType: f.detectedMime || f.file.type || 'application/octet-stream',
          data: f.base64
        }
      }));

      let res = '';
      switch (activeModule) {
        case 'submissions':
          if (!task && taskFiles.length === 0) {
            setResponse("### Error\nPlease provide either a Task Objective description or attach a task specification file.");
            setLoading(false);
            return;
          }
          res = await geminiService.reviewSubmission(task, gTaskFiles, submissionText, gSubmissionFiles) ?? '';
          break;
        case 'whatsapp':
          if (!eodText) {
            setResponse("### Error\nPlease provide the WhatsApp update text.");
            setLoading(false);
            return;
          }
          res = await geminiService.respondToEOD(eodText, tone) ?? '';
          break;
        case 'summarizer':
          if (!sessionContent && attachedFiles.length === 0) {
            setResponse("### Error\nPlease provide either session content or attach a file.");
            setLoading(false);
            return;
          }
          res = await geminiService.summarizeSession(sessionContent, sessionType, gFiles) ?? '';
          setSummaryChatHistory([]);
          setSummaryTab('document');
          break;
        case 'curriculum':
          if (!topic) {
            setResponse("### Error\nPlease provide a Target Technology.");
            setLoading(false);
            return;
          }
          res = await geminiService.alignCurriculum(topic, curriculum, minYears, maxYears, gFiles) ?? '';
          break;
        case 'scrum':
          if (!scrumConcepts) {
            setResponse("### Error\nPlease provide Scrum Planning Concepts.");
            setLoading(false);
            return;
          }
          res = await geminiService.generateScrumPlanner(scrumConcepts, scrumNumQuestions, scrumDifficulty) ?? '';
          
          // Parse Quiz Data if hidden in response
          const quizMatch = res.match(/<quiz_data>([\s\S]*?)<\/quiz_data>/);
          if (quizMatch) {
            try {
              const data = JSON.parse(quizMatch[1]);
              setQuizData(data);
              setCurrentQuizIndex(0);
              setQuizScore(0);
              setQuizResults([]);
              setQuizCompleted(false);
            } catch (e) {
              console.error("Failed to parse quiz JSON", e);
            }
          }
          break;
      }
      setResponse(res.replace(/<quiz_data>[\s\S]*?<\/quiz_data>/, ''));
    } catch (error: any) {
      console.error(error);
      let errorMessage = "Something went wrong while processing your request. Please try again.";
      
      if (error.message?.includes("too many tokens") || error.message?.includes("large payload")) {
        errorMessage = "The combined size of the attached files is too large for the AI to process at once. Please try reducing the number of files or using smaller files (e.g., CSV instead of large Excel files).";
      } else if (error.message?.includes("Quota exceeded")) {
        errorMessage = "The AI quota has been reached for today. Please try again later.";
      } else if (error.message?.includes("Safety")) {
        errorMessage = "The request was flagged by the AI safety filters. Please try rephrasing the content.";
      }
      
      setResponse(`### Error\n${errorMessage}\n\n*Technical details: ${error.message || "Unknown error"}*`);
    } finally {
      setLoading(false);
    }
  };

  const handleSummaryChatSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!summaryChatInput.trim() || !response) return;

    const userMsg = summaryChatInput.trim();
    setSummaryChatInput('');
    
    const updatedHistory = [...summaryChatHistory, { role: 'user' as const, text: userMsg }];
    setSummaryChatHistory(updatedHistory);
    setIsChatLoading(true);

    try {
      const gres = await geminiService.chatSummary(response, summaryChatHistory, userMsg);
      if (gres) {
        setSummaryChatHistory([...updatedHistory, { role: 'model' as const, text: gres }]);
      }
    } catch (err: any) {
      console.error("Summary chat error", err);
      setSummaryChatHistory([...updatedHistory, { role: 'model' as const, text: `⚠️ Error: ${err.message || 'Unable to fetch response from Botbro. Please try again.'}` }]);
    } finally {
      setIsChatLoading(false);
    }
  };

  const modules = [
    { id: 'submissions', label: 'In-Review', icon: FileCheck, description: 'AI-powered code & logic review (Style, efficiency, and bug analysis)' },
    { id: 'whatsapp', label: 'WhatsApp EOD', icon: MessageSquare, description: 'Respond to WhatsApp EOD updates with tone variants' },
    { id: 'summarizer', label: 'Session Summaries', icon: ClipboardList, description: 'Title-based summaries with clickable resources' },
    { id: 'curriculum', label: 'Market Aligner', icon: Globe, description: 'Review tech & align curriculum with suggested requirements' },
    { id: 'scrum', label: 'Scrum Planner', icon: Layers, description: 'Interviews, scenarios & interactive quizzes' },
    { id: 'scorecards', label: 'Report Cards', icon: Award, description: 'View tracked scores and trainee performance' },
  ];

  return (
    <div className={`flex h-screen ${isDark ? 'bg-[#0a0a05] text-white' : 'bg-[#FDFCFB] text-[#1A1A1A]'} transition-colors duration-500 overflow-hidden font-sans`}>
      {/* Sidebar / Navigation */}
      <aside className={`${isDark ? 'bg-[#1c1e11]' : 'bg-[#343823]'} text-white w-80 flex flex-col relative z-20 shadow-2xl overflow-hidden shrink-0 transition-all duration-500`}>
        <div className="p-8 flex items-center justify-between relative">
          <div className="flex items-center gap-4">
            <div className={`w-10 h-10 bg-olive-500 rounded-xl flex items-center justify-center rotate-6 shadow-2xl transition-transform hover:rotate-0 duration-300 shrink-0`}>
              <Bot className="w-5 h-5 text-white" />
            </div>
            <div>
              <h1 className="text-lg font-black tracking-tighter leading-tight font-display">Scrum Planner</h1>
              <p className="text-[8px] font-bold opacity-40 uppercase tracking-[0.2em]">Interviews & Quizzes</p>
            </div>
          </div>
        </div>
        
        <nav className="flex-1 px-4 py-8 space-y-2 overflow-y-auto custom-scrollbar">
          <div className="text-[10px] uppercase tracking-[0.3em] font-black mb-4 px-4 opacity-40">Workspace</div>
          {modules.map((mod) => (
            <button
              key={mod.id}
              onClick={() => {
                setActiveModule(mod.id as Module);
                setResponse(null);
                setQuizData(null);
              }}
              className={`w-full flex items-center gap-4 px-4 py-4 rounded-xl transition-all duration-400 group relative overflow-hidden ${
                activeModule === mod.id 
                ? 'bg-white/10 shadow-lg translate-x-1' 
                : 'text-gray-400 hover:text-white hover:bg-white/5'
              }`}
            >
              {activeModule === mod.id && (
                <div className={`absolute left-0 top-0 bottom-0 w-1 bg-olive-500`} />
              )}
              <mod.icon className={`w-4 h-4 transition-all duration-300 shrink-0 ${activeModule === mod.id ? 'text-white scale-110' : 'opacity-30 group-hover:opacity-100 group-hover:scale-110'}`} />
              <span className={`font-semibold text-[11px] uppercase tracking-[0.15em] ${activeModule === mod.id ? 'translate-x-1' : ''}`}>
                {mod.label}
              </span>
            </button>
          ))}
        </nav>
        
        {user && (
          <div className="p-8 border-t border-white/5 bg-white/5">
            <div className="flex items-center gap-4 group">
              <div className="w-10 h-10 rounded-xl bg-olive-500 flex items-center justify-center text-sm font-black shadow-lg">
                {user.email?.[0].toUpperCase()}
              </div>
              <div className="flex-1 min-w-0">
                <p className="font-bold text-xs truncate uppercase tracking-tighter">{user.displayName || user.email?.split('@')[0].toUpperCase()}</p>
                <button onClick={() => auth.signOut()} className="text-[10px] font-bold text-white/40 hover:text-olive-400 transition-colors uppercase tracking-widest">Sign Out</button>
              </div>
              <LogOut className="w-4 h-4 text-white/20 group-hover:text-white transition-colors" />
            </div>
          </div>
        )}
      </aside>

      {/* Main Content */}
      <main className="flex-1 flex flex-col overflow-hidden relative transition-all duration-500">
        {/* Auth Overlay if not logged in */}
        {!user && (
          <div className="absolute inset-0 z-50 bg-black/60 backdrop-blur-md flex items-center justify-center p-8 text-center">
            <motion.div 
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              className={`max-w-md p-12 rounded-[40px] ${isDark ? 'bg-[#1c1e11] border-white/10' : 'bg-white border-gray-100'} shadow-2xl`}
            >
              <Bot className={`w-16 h-16 mx-auto mb-8 text-olive-500 animate-bounce`} />
              <h2 className={`text-2xl font-display font-bold mb-4 ${isDark ? 'text-white' : 'text-gray-900'}`}>Welcome to Botbro</h2>
              <p className="text-gray-400 mb-10 text-sm font-medium">Please sign in to track your scores, access the intelligence core, and manage training assets.</p>
              <button 
                onClick={login}
                className="w-full py-4 rounded-2xl font-bold flex items-center justify-center gap-4 transition-all shadow-xl hover:scale-105 active:scale-95 bg-olive-500 text-white"
              >
                <Globe className="w-5 h-5" />
                Sign in with Google
              </button>
            </motion.div>
          </div>
        )}

        {/* Header */}
        <header className={`h-22 px-12 border-b ${isDark ? 'bg-[#0a0a05]/80 border-white/5' : 'bg-white/80 border-gray-100'} backdrop-blur-xl z-10 flex items-center justify-between shrink-0`}>
          <div className="flex items-center gap-6">
            <div className="p-2.5 rounded-xl bg-black/5 shadow-inner">
              <LayoutDashboard className={`w-5 h-5 text-olive-500`} />
            </div>
            <div>
              <h2 className={`text-base font-display font-bold tracking-tight ${isDark ? 'text-white' : 'text-gray-900'}`}>
                {modules.find(m => m.id === activeModule)?.label}
              </h2>
              <div className="flex items-center gap-2">
                <div className="w-1.5 h-1.5 rounded-full bg-green-500 animate-pulse" />
                <span className="text-[9px] font-bold opacity-40 uppercase tracking-[0.2em]">Module Active</span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-8">
            <button 
              onClick={toggleTheme}
              className={`p-3 rounded-2xl transition-all ${isDark ? 'bg-white/5 text-olive-400' : 'bg-black/5 text-gray-400'} hover:scale-110 active:scale-95`}
            >
              {isDark ? <Palette className="w-5 h-5" /> : <Settings className="w-5 h-5" />}
            </button>
            <div className="w-px h-10 bg-gray-200" />
            <button className="flex items-center gap-3 px-6 py-3 rounded-2xl text-sm font-bold transition-all shadow-2xl hover:scale-105 active:scale-95 bg-olive-500 text-white shadow-olive-500/20">
              <Zap className="w-4 h-4 fill-current" />
              Pro Access
            </button>
          </div>
        </header>

        {/* Action Center - Forms & Output */}
        <div className="flex-1 overflow-y-auto p-12 custom-scrollbar">
          <div className="max-w-6xl mx-auto space-y-12">
            <AnimatePresence mode="wait">
              <motion.div
                key={activeModule}
                initial={{ opacity: 0, scale: 0.98, y: 20 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.98, y: -20 }}
                transition={{ duration: 0.4 }}
                className="grid grid-cols-1 xl:grid-cols-12 gap-12"
              >
                {/* Form Side */}
                <div className="xl:col-span-12 lg:col-span-5 space-y-8">
                  <div className="p-10 border transition-all duration-700 bg-white border-gray-100 shadow-xl rounded-[32px]">
                    <form onSubmit={handleSubmit} className="space-y-8">
                      {activeModule === 'submissions' && (
                        <>
                          <FormField label="Task Objective" icon={Briefcase}>
                            <textarea
                              placeholder="Describe the task instructions given to trainees (Upload specs below if needed)..."
                              className={`input-base ${isDark ? 'bg-white/5 border-white/10' : 'bg-gray-50 shadow-sm border-gray-100'}`}
                              value={task}
                              onChange={(e) => setTask(e.target.value)}
                              required
                            />
                            <div className="mt-2 text-[10px] font-bold opacity-30 uppercase tracking-widest pl-1">Attach Task Specs/Docs</div>
                            <FileDropSection 
                              onDrop={taskDropzone.getRootProps} 
                              getInput={taskDropzone.getInputProps} 
                              files={taskFiles} 
                              onRemove={removeTaskFile} 
                              isDragActive={taskDropzone.isDragActive} 
                              isDark={isDark} 
                            />
                          </FormField>
                          
                          <FormField label="Submission Analysis" icon={FileText}>
                            <textarea
                              placeholder="Paste text, code, or describe the work..."
                              className={`input-base font-mono ${isDark ? 'bg-white/5 border-white/10' : 'bg-gray-50 shadow-sm border-gray-100'}`}
                              value={submissionText}
                              onChange={(e) => setSubmissionText(e.target.value)}
                            />
                            <div className="mt-2 text-[10px] font-bold opacity-30 uppercase tracking-widest pl-1">Attach Submission Work/Screenshots</div>
                            <FileDropSection 
                              onDrop={submissionDropzone.getRootProps} 
                              getInput={submissionDropzone.getInputProps} 
                              files={submissionFiles} 
                              onRemove={removeSubmissionFile} 
                              isDragActive={submissionDropzone.isDragActive} 
                              isDark={isDark} 
                            />
                          </FormField>
                        </>
                      )}

                      {activeModule === 'whatsapp' && (
                        <>
                          <FormField label="WhatsApp Update" icon={MessageSquare}>
                            <textarea
                              placeholder="Paste the EOD update text here..."
                              className={`input-base min-h-[200px] ${isDark ? 'bg-white/5 border-white/10' : 'bg-gray-50 shadow-sm border-gray-100'}`}
                              value={eodText}
                              onChange={(e) => setEodText(e.target.value)}
                              required
                            />
                          </FormField>
                          <FormField label="Preferred Tone" icon={Palette}>
                            <select className={`select-base ${isDark ? 'bg-[#1c1e11] border-white/10' : 'bg-gray-50 shadow-sm border-gray-100'}`} value={tone} onChange={(e) => setTone(e.target.value)}>
                              <option>Professional & Motivating</option>
                              <option>Human Training Coordinator</option>
                              <option>Casual & Friendly</option>
                              <option>Strict & Authoritative</option>
                              <option>Empathetic & Supportive</option>
                              <option>Minimal & Direct</option>
                            </select>
                          </FormField>
                        </>
                      )}

                      {activeModule === 'summarizer' && (
                        <>
                          <FormField label="Session Content Source" icon={Layers}>
                            <select className={`select-base ${isDark ? 'bg-[#1c1e11] border-white/10' : 'bg-gray-50 shadow-sm border-gray-100'}`} value={sessionType} onChange={(e) => setSessionType(e.target.value)}>
                              <option>Plain Text Notes</option>
                              <option>Recording Transcript</option>
                              <option>Recording Link (Youtube/GDrive)</option>
                              <option>Attached File (Word/PDF)</option>
                            </select>
                          </FormField>
                          <FormField label="Content Details" icon={FileText}>
                            <textarea
                              placeholder="Paste content, notes, or links (Optional if files are attached)..."
                              className={`input-base min-h-[200px] ${isDark ? 'bg-white/5 border-white/10' : 'bg-gray-50 shadow-sm border-gray-100'}`}
                              value={sessionContent}
                              onChange={(e) => setSessionContent(e.target.value)}
                            />
                          </FormField>
                          <FileDropSection onDrop={getRootProps} getInput={getInputProps} files={attachedFiles} onRemove={removeFile} isDragActive={isDragActive} isDark={isDark} />
                        </>
                      )}

                      {activeModule === 'curriculum' && (
                        <>
                          <FormField label="Target Technology / Topic" icon={Globe}>
                            <input
                              type="text"
                              placeholder="e.g. AWS Cloud Engineer, PowerBI Analytics"
                              className={`input-base ${isDark ? 'bg-white/5 border-white/10' : 'bg-gray-50 shadow-sm border-gray-100'}`}
                              value={topic}
                              onChange={(e) => setTopic(e.target.value)}
                              required
                            />
                          </FormField>
                          <FormField label="Experience Level Bracket" icon={Briefcase}>
                            <div className="space-y-6">
                              <div className="grid grid-cols-2 gap-4">
                                <div className="space-y-2">
                                  <label className="text-[10px] font-bold opacity-40 uppercase">Min Years</label>
                                  <input
                                    type="number"
                                    min="0"
                                    max="15"
                                    className={`w-full p-3 rounded-xl text-xs font-bold border border-white/10 ${isDark ? 'bg-white/5' : 'bg-gray-50 border-gray-100'}`}
                                    value={minYears}
                                    onChange={(e) => setMinYears(Number(e.target.value))}
                                  />
                                </div>
                                <div className="space-y-2">
                                  <label className="text-[10px] font-bold opacity-40 uppercase">Max Years</label>
                                  <input
                                    type="number"
                                    min="0"
                                    max="20"
                                    className={`w-full p-3 rounded-xl text-xs font-bold border border-white/10 ${isDark ? 'bg-white/5' : 'bg-gray-50 border-gray-100'}`}
                                    value={maxYears}
                                    onChange={(e) => setMaxYears(Number(e.target.value))}
                                  />
                                </div>
                              </div>
                              <p className="text-[10px] text-gray-500 italic">Targeting a 2-year range is recommended for precision alignment.</p>
                            </div>
                          </FormField>
                          <FormField label="Existing Curriculum" icon={ClipboardList}>
                            <textarea
                              placeholder="Paste the current syllabus modules here..."
                              className={`input-base min-h-[150px] ${isDark ? 'bg-white/5 border-white/10' : 'bg-gray-50 shadow-sm border-gray-100'}`}
                              value={curriculum}
                              onChange={(e) => setCurriculum(e.target.value)}
                              required
                            />
                          </FormField>
                          <FileDropSection onDrop={getRootProps} getInput={getInputProps} files={attachedFiles} onRemove={removeFile} isDragActive={isDragActive} isDark={isDark} />
                        </>
                      )}

                      {activeModule === 'scrum' && (
                        <div className="space-y-8">
                          <FormField label="Scrum Planning Concepts" icon={Layers}>
                            <textarea
                              placeholder="Enter concepts like 'React Hooks', 'SQL Indexing', or 'Agile Velocity'..."
                              className={`input-base min-h-[200px] ${isDark ? 'bg-white/5 border-white/10' : 'bg-gray-50 shadow-sm border-gray-100'}`}
                              value={scrumConcepts}
                              onChange={(e) => setScrumConcepts(e.target.value)}
                              required
                            />
                          </FormField>

                          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                            <FormField label={`Questions: ${scrumNumQuestions}`} icon={Award}>
                              <div className="flex items-center gap-4 py-2">
                                <input
                                  type="range"
                                  min="5"
                                  max="30"
                                  step="5"
                                  className={`flex-1 h-2 rounded-lg appearance-none cursor-pointer ${isDark ? 'bg-white/10' : 'bg-gray-200'}`}
                                  value={scrumNumQuestions}
                                  onChange={(e) => setScrumNumQuestions(Number(e.target.value))}
                                />
                                <span className={`text-lg font-black tracking-tighter text-olive-500`}>{scrumNumQuestions}</span>
                              </div>
                            </FormField>
                            <FormField label="Difficulty Range" icon={Zap}>
                              <select 
                                className={`select-base ${isDark ? 'bg-[#1c1e11] border-white/10' : 'bg-gray-50 shadow-sm border-gray-100'}`} 
                                value={scrumDifficulty} 
                                onChange={(e) => setScrumDifficulty(e.target.value)}
                              >
                                <option value="easy">Easy (Fundamentals)</option>
                                <option value="easy-to-moderate">Easy to Moderate</option>
                                <option value="moderate">Moderate (Standard)</option>
                                <option value="moderate-to-hard">Moderate to Hard</option>
                                <option value="hard">Hard (Advanced Patterns)</option>
                                <option value="mixed">Mixed (All Levels)</option>
                              </select>
                            </FormField>
                          </div>
                        </div>
                      )}

                      {activeModule === 'scorecards' && (
                        <div className="space-y-8">
                          <div className="flex items-center justify-between px-4">
                            <h3 className="text-sm font-black uppercase tracking-widest opacity-40">Recent Activity</h3>
                            <button onClick={fetchScorecards} className="p-2 hover:bg-white/5 rounded-xl transition-colors">
                              <RotateCcw className="w-4 h-4 opacity-40 hover:opacity-100" />
                            </button>
                          </div>
                          
                          {scorecards.length === 0 ? (
                            <div className="p-20 text-center border-2 border-dashed border-white/5 rounded-[40px] opacity-40">
                              <Award className="w-12 h-12 mx-auto mb-4" />
                              <p className="text-sm font-bold">No scorecards found yet.</p>
                            </div>
                          ) : (
                            <div className="space-y-4">
                              {scorecards.map((sc) => (
                                <div key={sc.id} className="p-6 rounded-3xl bg-white/5 border border-white/10 hover:bg-white/10 transition-all group">
                                  <div className="flex items-start justify-between">
                                    <div className="space-y-1">
                                      <h4 className="font-display font-bold text-lg">{sc.quizTitle}</h4>
                                      <p className="text-xs text-gray-500 font-medium">Trainee: <span className="text-olive-500">{sc.traineeName}</span> • {sc.timestamp?.toDate().toLocaleString() || 'Just now'}</p>
                                    </div>
                                    <div className="text-right">
                                      <p className={`text-2xl font-display font-bold text-olive-500`}>{sc.score}/{sc.total}</p>
                                      <p className="text-[10px] font-black uppercase tracking-widest opacity-40 opacity-0 group-hover:opacity-100 transition-opacity">Passed</p>
                                    </div>
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      )}

                      <button
                        type="submit"
                        disabled={loading}
                        className={`w-full py-6 rounded-3xl font-display font-bold text-lg flex items-center justify-center gap-3 transition-all duration-300 shadow-2xl active:scale-[0.98] ${
                          loading 
                          ? 'bg-gray-500 opacity-50' 
                          : `bg-olive-500 text-white hover:brightness-110 shadow-2xl`
                        }`}
                      >
                        {loading ? (
                          <Loader2 className="w-6 h-6 animate-spin" />
                        ) : (
                          <>
                            <span>{activeModule === 'submissions' ? 'Analyze Code & Logic' : 'Run AI Analysis'}</span>
                            <Zap className="w-5 h-5 fill-current" />
                          </>
                        )}
                      </button>
                    </form>
                  </div>
                </div>

                {/* Response Side */}
                <div className="xl:col-span-7">
                  <div className={`relative min-h-[600px] h-full rounded-[40px] border transition-all duration-500 ${
                    isDark 
                    ? 'bg-black/40 border-white/10 shadow-2xl' 
                    : 'bg-white border-gray-100 shadow-2xl shadow-gray-200'
                  }`}>
                    {!response && !loading && (
                      <div className="absolute inset-0 flex flex-col items-center justify-center p-12 text-center space-y-6">
                        <div className={`w-28 h-28 rounded-full flex items-center justify-center bg-olive-500/5 blur-2xl absolute`} />
                        <Bot className={`w-24 h-24 mb-4 animate-float opacity-20 text-olive-500`} />
                        <h4 className={`text-2xl font-display font-bold tracking-tight opacity-40 ${isDark ? 'text-white' : 'text-gray-900'}`}>Awaiting Input...</h4>
                        <p className="max-w-sm text-sm text-gray-500 leading-relaxed font-medium">Select a module and provide details on the left to generate advanced training intelligence.</p>
                      </div>
                    )}

                    {loading && (
                      <div className="absolute inset-0 flex flex-col items-center justify-center p-12 overflow-hidden pointer-events-none">
                        <div className="relative">
                          <div className={`w-32 h-32 rounded-full border-b-4 border-t-4 animate-spin border-olive-500`} />
                          <div className="absolute inset-0 flex items-center justify-center">
                            <Bot className={`w-12 h-12 animate-pulse text-olive-500`} />
                          </div>
                        </div>
                        <div className="mt-8 space-y-2 text-center">
                          <p className={`text-lg font-display font-bold tracking-widest uppercase animate-pulse text-olive-500`}>Analyzing Data</p>
                          <p className="text-xs text-gray-400 font-medium tracking-[0.2em]">Consulting the intelligence core...</p>
                        </div>
                      </div>
                    )}

                    {response && (
                      <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        className="h-full flex flex-col"
                      >
                        <div className="px-10 py-6 border-b border-white/10 flex items-center justify-between shrink-0">
                          <div className="flex items-center gap-6">
                            <div className="flex items-center gap-3">
                              <div className="w-3 h-3 rounded-full bg-green-500 ring-4 ring-green-500/20" />
                              <span className="text-[11px] font-bold uppercase tracking-[0.3em] opacity-40">Intelligence Ready</span>
                            </div>
                            
                            {activeModule === 'summarizer' && (
                              <div className="flex bg-black/5 dark:bg-white/5 p-1 rounded-xl shrink-0">
                                <button
                                  onClick={() => setSummaryTab('document')}
                                  className={`px-3 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-widest transition-all ${
                                    summaryTab === 'document' 
                                      ? 'bg-olive-500 text-white shadow-md' 
                                      : 'opacity-40 hover:opacity-100 text-[#1A1A1A] dark:text-gray-300'
                                  }`}
                                >
                                  Document
                                </button>
                                <button
                                  onClick={() => setSummaryTab('chat')}
                                  className={`px-3 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-widest transition-all flex items-center gap-1.5 ${
                                    summaryTab === 'chat' 
                                      ? 'bg-olive-500 text-white shadow-md' 
                                      : 'opacity-40 hover:opacity-100 text-[#1A1A1A] dark:text-gray-300'
                                  }`}
                                >
                                  <MessageSquare className="w-3 h-3" />
                                  Chatbot
                                </button>
                              </div>
                            )}
                          </div>
                          <div className="flex items-center gap-2">
                             <button
                              onClick={handleCopy}
                              className={`flex items-center gap-2 px-6 py-3 rounded-2xl transition-all font-bold text-xs ${
                                copied 
                                ? 'bg-green-500 text-white shadow-xl shadow-green-500/20' 
                                : `bg-white/5 hover:bg-white/10 border border-white/10 text-olive-500`
                              }`}
                            >
                              {copied ? <CheckCircle className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                              {copied ? 'Copied' : 'Copy Result'}
                            </button>
                            <button
                              onClick={() => setResponse(null)}
                              className="p-3 hover:bg-red-500/10 rounded-2xl transition-colors group"
                            >
                              <X className="w-4 h-4 text-gray-500 group-hover:text-red-500" />
                            </button>
                          </div>
                        </div>
                        <div className="flex-1 overflow-y-auto p-12 custom-scrollbar">
                          {activeModule === 'scrum' && quizData && (
                            <div className="mb-8 flex flex-wrap gap-3 items-center justify-end">
                              <button 
                                onClick={downloadCSV}
                                className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/5 border border-white/10 hover:bg-white/10 transition-all font-display font-bold text-[10px] uppercase tracking-widest text-olive-500`}
                              >
                                <Upload className="w-3 h-3 rotate-180" />
                                Download CSV
                              </button>

                              <button 
                                onClick={() => window.print()}
                                className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/5 border border-white/10 hover:bg-white/10 transition-all font-display font-bold text-[10px] uppercase tracking-widest text-olive-500`}
                              >
                                <FileText className="w-3 h-3" />
                                Save as PDF
                              </button>
                              
                              <div className="relative">
                                <button 
                                  onClick={createGoogleForm}
                                  disabled={isCreatingForm}
                                  className={`inline-flex items-center gap-2 px-6 py-2.5 rounded-xl font-display font-bold text-[10px] uppercase tracking-widest transition-all shadow-lg disabled:opacity-50 bg-olive-500 text-white shadow-olive-500/10`}
                                >
                                  {isCreatingForm ? <Loader2 className="w-3 h-3 animate-spin" /> : <Send className="w-3 h-3" />}
                                  {formUrl ? 'Form Ready!' : 'Export to Google Forms'}
                                </button>
                                {formUrl && (
                                  <motion.div initial={{ opacity: 0, y: 5 }} animate={{ opacity: 1, y: 0 }} className="absolute top-full right-0 mt-3 flex flex-col items-end gap-2">
                                    <a href={formUrl} target="_blank" rel="noopener noreferrer" className={`text-[10px] font-black uppercase tracking-tighter underline underline-offset-4 text-olive-500`}>
                                      Share Link (Trainees)
                                    </a>
                                    {editUrl && (
                                      <a href={editUrl} target="_blank" rel="noopener noreferrer" className="text-[10px] font-bold text-white/40 hover:text-white transition-colors flex items-center gap-1">
                                        <Layers className="w-2 h-2" />
                                        Manage / View Responses
                                      </a>
                                    )}
                                  </motion.div>
                                )}
                              </div>
                            </div>
                          )}

                          {activeModule === 'scrum' && quizData && !quizCompleted && currentQuizIndex >= 0 && (
                            <div className="mb-12 p-8 rounded-[32px] bg-white/5 border border-white/10 shadow-inner">
                              <div className="flex items-center justify-between mb-8">
                                <div className="space-y-1">
                                  <h3 className="text-sm font-black uppercase tracking-widest opacity-40">Interactive Quiz</h3>
                                  <p className="text-xs font-bold text-gray-500">Question {currentQuizIndex + 1} of {quizData.length}</p>
                                </div>
                                <div className={`px-4 py-1 rounded-full bg-olive-500/10 text-olive-500 text-[10px] font-black tracking-widest`}>
                                   SCORE: {quizScore}
                                 </div>
                              </div>
                              
                              <h4 className="text-xl font-display font-bold mb-8 leading-snug">{quizData[currentQuizIndex].question}</h4>
                              
                              <div className="grid grid-cols-1 gap-4">
                                {quizData[currentQuizIndex].options.map((option: string, idx: number) => (
                                  <button
                                    key={idx}
                                    onClick={() => {
                                      const isCorrect = idx === parseInt(quizData[currentQuizIndex].answer);
                                      const newResults = [...quizResults, { question: quizData[currentQuizIndex].question, selected: option, correct: isCorrect }];
                                      setQuizResults(newResults);
                                      if (isCorrect) setQuizScore(s => s + 1);
                                      
                                      if (currentQuizIndex < quizData.length - 1) {
                                        setCurrentQuizIndex(i => i + 1);
                                      } else {
                                        setQuizCompleted(true);
                                        saveScorecard(isCorrect ? quizScore + 1 : quizScore);
                                      }
                                    }}
                                    className="w-full p-6 text-left rounded-2xl bg-white/5 border border-white/10 hover:border-currentColor transition-all hover:bg-white/10 font-medium text-sm group flex items-center justify-between"
                                  >
                                    <span>{option}</span>
                                    <ChevronRight className="w-4 h-4 opacity-0 group-hover:opacity-100 transition-opacity" />
                                  </button>
                                ))}
                              </div>
                            </div>
                          )}
                          
                          {activeModule === 'scrum' && quizCompleted && (
                             <div className="mb-12 p-12 rounded-[40px] bg-white/5 border border-white/10 text-center space-y-8 relative overflow-hidden">
                               <div className={`absolute inset-0 bg-gradient-to-b from-olive-500/5 to-transparent pointer-events-none`} />
                               <Award className={`w-20 h-20 mx-auto text-olive-500 animate-bounce`} />
                               <div>
                                 <h3 className="text-3xl font-display font-bold mb-2">Quiz Completed!</h3>
                                 <p className="text-gray-400 font-medium">Your scorecard has been instantly generated.</p>
                               </div>
                               
                               <div className="flex justify-center gap-12">
                                 <div className="text-center">
                                   <p className="text-[10px] font-black uppercase tracking-widest opacity-40 mb-1">Final Score</p>
                                   <p className={`text-5xl font-display font-bold text-olive-500`}>{quizScore}/{quizData?.length}</p>
                                 </div>
                                 <div className="text-center">
                                   <p className="text-[10px] font-black uppercase tracking-widest opacity-40 mb-1">Accuracy</p>
                                   <p className={`text-5xl font-display font-bold text-olive-500`}>{Math.round((quizScore / (quizData?.length || 1)) * 100)}%</p>
                                 </div>
                               </div>

                               <div className="flex flex-col sm:flex-row justify-center gap-4">
                                <button 
                                  onClick={() => {
                                    setCurrentQuizIndex(0);
                                    setQuizScore(0);
                                    setQuizResults([]);
                                    setQuizCompleted(false);
                                  }}
                                  className="inline-flex items-center justify-center gap-3 px-8 py-4 rounded-2xl bg-white/10 hover:bg-white/20 font-bold text-sm transition-all shadow-xl"
                                >
                                  <RotateCcw className="w-4 h-4" />
                                  Retake Quiz
                                </button>

                                <div className="space-y-4">
                                   <button 
                                     onClick={createGoogleForm}
                                     disabled={isCreatingForm}
                                     className={`inline-flex items-center justify-center gap-3 px-8 py-4 rounded-2xl font-bold text-sm transition-all shadow-xl disabled:opacity-50 bg-olive-500 text-white shadow-olive-500/20`}
                                   >
                                     {isCreatingForm ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                                     {formUrl ? 'Form Created!' : 'Export to Google Forms'}
                                   </button>
 
                                   {formUrl && (
                                     <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
                                       <a 
                                         href={formUrl} 
                                         target="_blank" 
                                         rel="noopener noreferrer"
                                         className={`text-xs font-bold text-olive-500 underline underline-offset-4 decoration-2 hover:opacity-80 transition-opacity block`}
                                       >
                                         Click here to open Form
                                       </a>
                                    </motion.div>
                                  )}
                                </div>
                              </div>
                            </div>
                          )}

                           {activeModule === 'summarizer' && summaryTab === 'chat' ? (
                             <div className="flex flex-col h-[520px] bg-black/5 dark:bg-white/5 rounded-3xl overflow-hidden border border-black/10 dark:border-white/10">
                               {/* Messages list */}
                               <div className="flex-1 overflow-y-auto p-6 space-y-4 custom-scrollbar">
                                 {summaryChatHistory.length === 0 && (
                                   <div className="h-full flex flex-col items-center justify-center text-center p-8 space-y-4 opacity-50">
                                     <Bot className="w-12 h-12 text-olive-500 animate-pulse" />
                                     <p className="text-sm font-bold">Ask Botbro anything about this summary!</p>
                                     <p className="text-xs max-w-xs text-gray-400">Request code segments, translate sections, add sample exam questions, or clarify concepts.</p>
                                     
                                     {/* Action Chips */}
                                     <div className="flex flex-wrap gap-2 justify-center pt-4">
                                       <button 
                                         type="button"
                                         onClick={() => {
                                           setSummaryChatInput("Explain the core technical concepts mentioned here.");
                                         }}
                                         className="px-3 py-1.5 bg-black/10 dark:bg-white/10 hover:bg-black/20 hover:dark:bg-white/20 text-[10px] font-bold rounded-lg transition-colors cursor-pointer"
                                       >
                                         💡 Explain core tech
                                       </button>
                                       <button 
                                         type="button"
                                         onClick={() => {
                                           setSummaryChatInput("Create 3 practice quiz questions based on this summary with solutions.");
                                         }}
                                         className="px-3 py-1.5 bg-black/10 dark:bg-white/10 hover:bg-black/20 hover:dark:bg-white/20 text-[10px] font-bold rounded-lg transition-colors cursor-pointer"
                                       >
                                         🧩 Create practice quiz
                                       </button>
                                       <button 
                                         type="button"
                                         onClick={() => {
                                           setSummaryChatInput("Elaborate on the best learning resources given in the summary.");
                                         }}
                                         className="px-3 py-1.5 bg-black/10 dark:bg-white/10 hover:bg-black/20 hover:dark:bg-white/20 text-[10px] font-bold rounded-lg transition-colors cursor-pointer"
                                       >
                                         📚 Elaborate resources
                                       </button>
                                     </div>
                                   </div>
                                 )}
                                 
                                 {summaryChatHistory.map((chat, i) => (
                                   <div key={i} className={`flex ${chat.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                                     <div className={`max-w-[85%] p-5 rounded-3xl ${
                                       chat.role === 'user' 
                                         ? 'bg-olive-500 text-white rounded-br-none shadow-md' 
                                         : isDark 
                                           ? 'bg-white/5 border border-white/10 text-white rounded-bl-none' 
                                           : 'bg-white border border-gray-100 text-[#1A1A1A] rounded-bl-none shadow-sm'
                                     }`}>
                                       <div className="flex items-center gap-1.5 mb-1 opacity-60">
                                         <span className="text-[9px] font-black uppercase tracking-wider">{chat.role === 'user' ? 'You' : 'Botbro'}</span>
                                       </div>
                                       <div className={`prose text-xs max-w-none prose-headings:font-display prose-headings:font-bold prose-headings:text-sm prose-p:text-xs prose-a:text-olive-500 ${isDark && chat.role !== 'user' ? 'prose-invert font-sans' : 'font-sans'}`}>
                                         <ReactMarkdown>{chat.text}</ReactMarkdown>
                                       </div>
                                     </div>
                                   </div>
                                 ))}
                                 
                                 {isChatLoading && (
                                   <div className="flex justify-start">
                                     <div className={`p-4 rounded-3xl bg-white/5 border border-white/10 text-white rounded-bl-none flex items-center gap-2`}>
                                       <Loader2 className="w-4 h-4 animate-spin text-olive-500" />
                                       <span className="text-xs font-medium text-gray-400">Thinking...</span>
                                     </div>
                                   </div>
                                 )}
                               </div>
                               
                               {/* Message Input bar */}
                               <form onSubmit={handleSummaryChatSubmit} className="p-4 border-t border-black/10 dark:border-white/10 bg-black/10 dark:bg-black/20 flex gap-3 shrink-0">
                                 <input
                                   type="text"
                                   placeholder="Ask follow-up questions or refine output..."
                                   value={summaryChatInput}
                                   onChange={(e) => setSummaryChatInput(e.target.value)}
                                   disabled={isChatLoading}
                                   className={`flex-1 px-4 py-3 rounded-2xl border text-xs outline-none transition-all ${
                                     isDark 
                                       ? 'bg-white/5 border-white/10 text-white placeholder-gray-500 focus:border-olive-500' 
                                       : 'bg-white border-gray-200 text-[#1A1A1A] placeholder-gray-400 focus:border-olive-500'
                                   }`}
                                 />
                                 <button
                                   type="submit"
                                   disabled={isChatLoading || !summaryChatInput.trim()}
                                   className="p-3 bg-olive-500 hover:brightness-110 disabled:opacity-50 text-white rounded-2xl transition-all cursor-pointer shrink-0 animate-pulse"
                                 >
                                   <Send className="w-4 h-4" />
                                 </button>
                               </form>
                             </div>
                           ) : (
                             <div className={`prose max-w-none prose-headings:font-display prose-headings:font-bold prose-headings:tracking-tight prose-a:text-olive-500 ${
                               isDark ? 'prose-invert prose-slate' : 'prose-slate'
                             }`}>
                               <ReactMarkdown>{response}</ReactMarkdown>
                             </div>
                           )}
                        </div>
                      </motion.div>
                    )}
                  </div>
                </div>
              </motion.div>
            </AnimatePresence>
          </div>
        </div>
      </main>

      {/* Global CSS Overrides */}
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;900&family=Space+Grotesk:wght@500;700;800&family=JetBrains+Mono&family=Outfit:wght@300;400;600;800&family=Fraunces:opsz,wght@9..144,400;700&display=swap');
        
        :root {
          --font-sans: 'Inter', system-ui, sans-serif;
          --font-display: 'Space Grotesk', sans-serif;
          --font-mono: 'JetBrains Mono', monospace;
          --font-geometric: 'Outfit', sans-serif;
          --font-serif: 'Fraunces', serif;
        }

        .font-sans { font-family: var(--font-sans); }
        .font-display { font-family: var(--font-display); }
        .font-mono { font-family: var(--font-mono); font-size: 0.9em; }
        .font-geometric { font-family: var(--font-geometric); }
        .font-serif { font-family: var(--font-serif); }
        .font-nordic { font-family: var(--font-sans); }
        .font-glass { font-family: var(--font-geometric); }
        .font-swiss { font-family: var(--font-sans); font-weight: 800; text-transform: uppercase; letter-spacing: -0.05em; }

        .custom-scrollbar::-webkit-scrollbar { width: 6px; }
        .custom-scrollbar::-webkit-scrollbar-track { background: transparent; }
        .custom-scrollbar::-webkit-scrollbar-thumb { background: rgba(156, 163, 175, 0.2); border-radius: 10px; }
        .custom-scrollbar::-webkit-scrollbar-thumb:hover { background: rgba(156, 163, 175, 0.4); }

        .input-base {
          width: 100%;
          min-height: 80px;
          padding: 1.5rem;
          background: rgba(0, 0, 0, 0.02);
          border: 1px solid rgba(0, 0, 0, 0.05);
          border-radius: 24px;
          font-size: 0.875rem;
          line-height: 1.6;
          outline: none;
          transition: all 0.3s;
          color: inherit;
        }
        .input-base:focus {
          border-color: orange;
          background: white;
          box-shadow: 0 0 40px rgba(0,0,0,0.05);
        }

        .select-base {
          width: 100%;
          padding: 1.25rem 1.5rem;
          background: rgba(0, 0, 0, 0.02);
          border: 1px solid rgba(0, 0, 0, 0.05);
          border-radius: 24px;
          font-size: 0.875rem;
          outline: none;
          color: inherit;
          appearance: none;
          cursor: pointer;
        }

        @keyframes float {
          0%, 100% { transform: translateY(0); }
          50% { transform: translateY(-20px); }
        }
        .animate-float { animation: float 6s ease-in-out infinite; }

        .prose h1 { font-size: 3rem; margin-bottom: 2rem; }
        .prose h2 { font-size: 1.75rem; margin-top: 3rem; margin-bottom: 1.5rem; }
        .prose p { margin-bottom: 1.5rem; opacity: 0.8; font-size: 1.05rem; }
        .prose ul, .prose ol { margin-bottom: 2rem; padding-left: 1.5rem; }
        .prose li { margin-bottom: 0.75rem; opacity: 0.8; }
        .prose blockquote { border-left: 4px solid currentColor; padding: 1.5rem 2rem; background: rgba(255,255,255,0.03); border-radius: 0 24px 24px 0; font-style: italic; opacity: 0.7; }
        .prose code { background: rgba(0,0,0,0.05); padding: 0.2rem 0.5rem; border-radius: 0.5rem; font-size: 0.9em; }
        .prose pre { background: #0F172A; padding: 2rem; border-radius: 2rem; overflow-x: auto; margin: 2rem 0; box-shadow: 0 20px 50px rgba(0,0,0,0.2); }
      `}</style>
    </div>
  );
}

function FormField({ label, icon: Icon, children }: { label: string, icon: any, children: React.ReactNode }) {
  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2 px-2">
        <Icon className="w-4 h-4 opacity-30" />
        <label className="text-[10px] font-black uppercase tracking-[0.3em] opacity-40">{label}</label>
      </div>
      {children}
    </div>
  );
}

function FileDropSection({ onDrop, getInput, files, onRemove, isDragActive, isDark }: any) {
  return (
    <div 
      {...onDrop()} 
      className={`mt-4 p-8 border-2 border-dashed rounded-3xl transition-all text-center group cursor-pointer ${
        isDragActive ? 'border-olive-500 bg-olive-500/5 scale-[0.99]' : isDark ? 'border-white/10 bg-white/5 hover:border-white/20' : 'border-gray-200 bg-gray-50 hover:border-olive-500/50'
      }`}
    >
      <input {...getInput()} />
      <Upload className={`w-10 h-10 mx-auto mb-4 transition-all duration-500 ${isDragActive ? 'text-olive-500 scale-110' : 'opacity-20 group-hover:opacity-100'}`} />
      <p className="text-xs font-bold opacity-40 uppercase tracking-widest">
        {isDragActive ? 'Drop files here' : 'Drag & drop training material or click to browse'}
      </p>
      
      {files.length > 0 && (
        <div className="mt-6 flex flex-wrap gap-2 justify-center">
          {files.map((f: any, i: number) => (
            <div key={i} className={`flex items-center gap-2 px-4 py-2 rounded-xl text-[10px] font-bold border ${isDark ? 'bg-white/5 border-white/10' : 'bg-white border-gray-200 shadow-sm'}`}>
              <span className="truncate max-w-[100px]">{f.file.name}</span>
              <button 
                type="button"
                onClick={(e) => { e.stopPropagation(); onRemove(i); }}
                className="hover:text-red-500 transition-colors"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function FileIcon({ type }: { type: string }) {
  if (type.includes('python') || type.includes('code')) return <div className="w-2 h-2 rounded-full bg-blue-500" />;
  if (type.includes('pdf')) return <div className="w-2 h-2 rounded-full bg-red-500" />;
  if (type.includes('excel') || type.includes('sheet')) return <div className="w-2 h-2 rounded-full bg-green-500" />;
  return <div className="w-2 h-2 rounded-full bg-gray-500" />;
}
