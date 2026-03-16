import React, { useState, useEffect, useMemo, useRef } from 'react';
import { BookOpen, Video, PenTool, Trophy, LogOut, ShieldAlert, Sparkles, Loader2, Smile, Star, GraduationCap, Trash2, Upload, FileText, Folder, CheckCircle, XCircle, Edit2, Eye } from 'lucide-react';
import { GoogleGenAI } from '@google/genai';
import Markdown from 'react-markdown';
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip as RechartsTooltip, Legend } from 'recharts';

// Initialize Gemini API
const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

type ViewState = 'entry' | 'student' | 'admin';

interface StudentLog {
  id: string;
  name: string;
  className: string;
  activity: string;
  time: string;
  timestamp: number;
}

interface ContentItem {
  id: string;
  title: string;
  subject: string;
  className: string;
  chapter: string;
  type: 'pdf' | 'image' | 'video' | 'latihan' | 'kuiz';
  url: string;
  textContent?: string;
  size?: string;
}

interface StudentProgress {
  notesRead: string[];
  quizScores: { title: string; score: number; total: number }[];
  exerciseScores: { title: string; score: number; total: number }[];
  mistakes: { topic: string; question: string; wrongAnswer: string; correctAnswer: string }[];
}

const SUBJECTS = [
  "Ibadah",
  "Tilawah Quran",
  "Lughatul Quran",
  "Jawi",
  "Aqidah",
  "Akhlak",
  "Sirah"
];

const CLASSES = [
  "3 Ibnu Sina",
  "3 Ibnu Khaldun",
  "4 Ibnu Abbas",
  "4 Ibnu Khaldun",
  "5 Ibnu Abbas",
  "5 Ibnu Khaldun"
];

const UPLOAD_CLASSES = [
  "Tahun 3",
  "Tahun 4",
  "Tahun 5",
  "Semua Kelas"
];

const COLORS = ['#0ea5e9', '#f59e0b', '#10b981', '#8b5cf6', '#f43f5e'];

export default function App() {
  const [currentView, setCurrentView] = useState<ViewState>('entry');
  const [studentName, setStudentName] = useState('');
  const [studentClass, setStudentClass] = useState('');
  
  // Student Navigation State
  const [studentTab, setStudentTab] = useState<'home' | 'subjects' | 'chapters' | 'contentList' | 'viewContent'>('home');
  const [activeCategory, setActiveCategory] = useState<'nota' | 'video' | 'latihan' | 'kuiz' | null>(null);
  const [activeSubject, setActiveSubject] = useState<string>('');
  const [activeChapter, setActiveChapter] = useState<string>('');
  const [activeContent, setActiveContent] = useState<ContentItem | null>(null);
  const [isUpkkMode, setIsUpkkMode] = useState(false);
  
  // Student Quiz/Exercise State
  const [studentAnswer, setStudentAnswer] = useState('');
  const [isGrading, setIsGrading] = useState(false);
  const [gradingResult, setGradingResult] = useState<{ score: number; total: number; feedback: string } | null>(null);

  const [logs, setLogs] = useState<StudentLog[]>([]);
  const [activityStatus, setActivityStatus] = useState('');
  const [studentProgress, setStudentProgress] = useState<StudentProgress>({
    notesRead: [],
    quizScores: [],
    exerciseScores: [],
    mistakes: []
  });
  
  // AI State
  const [aiPrompt, setAiPrompt] = useState('');
  const [aiOutput, setAiOutput] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);
  const [appLogo, setAppLogo] = useState<string | null>('https://i.postimg.cc/hPw7ym9H/Gemini-Generated-Image-or3xu5or3xu5or3x.png');
  const [aiMode, setAiMode] = useState<'quiz' | 'exercise'>('quiz');
  const [selectedSubject, setSelectedSubject] = useState('');
  const [selectedTopic, setSelectedTopic] = useState('');
  const [selectedFormat, setSelectedFormat] = useState('');

  // Admin State
  const [showAdminModal, setShowAdminModal] = useState(false);
  const [adminId, setAdminId] = useState('');
  const [adminPassword, setAdminPassword] = useState('');
  const [adminTab, setAdminTab] = useState<'logs' | 'content' | 'ai'>('logs');
  const [logFilterClass, setLogFilterClass] = useState('Semua Kelas');
  const [contents, setContents] = useState<ContentItem[]>([]);
  
  // Upload State
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploadType, setUploadType] = useState<'pdf' | 'image' | 'video'>('pdf');
  const [uploadSubject, setUploadSubject] = useState(SUBJECTS[0]);
  const [uploadClass, setUploadClass] = useState(UPLOAD_CLASSES[0]);
  const [uploadTitle, setUploadTitle] = useState('');
  const [uploadChapter, setUploadChapter] = useState('');

  const [modalState, setModalState] = useState<{
    isOpen: boolean;
    type: 'alert' | 'confirm' | 'prompt';
    title: string;
    message: string;
    inputValue?: string;
    onConfirm?: (value?: string) => void;
    onCancel?: () => void;
  }>({
    isOpen: false,
    type: 'alert',
    title: '',
    message: ''
  });

  const showAlert = (title: string, message: string) => {
    setModalState({ isOpen: true, type: 'alert', title, message });
  };

  const showConfirm = (title: string, message: string, onConfirm: () => void) => {
    setModalState({ isOpen: true, type: 'confirm', title, message, onConfirm, onCancel: () => setModalState(prev => ({ ...prev, isOpen: false })) });
  };

  const showPrompt = (title: string, message: string, initialValue: string, onConfirm: (value: string) => void) => {
    setModalState({ isOpen: true, type: 'prompt', title, message, inputValue: initialValue, onConfirm, onCancel: () => setModalState(prev => ({ ...prev, isOpen: false })) });
  };

  useEffect(() => {
    const savedLogs = localStorage.getItem('jomStudyLogs');
    if (savedLogs) {
      setLogs(JSON.parse(savedLogs));
    }
    
    const savedContents = localStorage.getItem('jomStudyContents');
    if (savedContents) {
      setContents(JSON.parse(savedContents));
    }
    
    const savedStudent = sessionStorage.getItem('currentStudent');
    const savedClass = sessionStorage.getItem('currentClass');
    if (savedStudent && savedClass) {
      setStudentName(savedStudent);
      setStudentClass(savedClass);
      setCurrentView('student');
      loadStudentProgress(savedStudent);
    }
  }, []);

  const loadStudentProgress = (name: string) => {
    const savedProgress = localStorage.getItem(`progress_${name}`);
    if (savedProgress) {
      setStudentProgress(JSON.parse(savedProgress));
    }
  };

  const saveStudentProgress = (progress: StudentProgress) => {
    setStudentProgress(progress);
    if (studentName) {
      localStorage.setItem(`progress_${studentName}`, JSON.stringify(progress));
    }
  };

  const saveActivity = (name: string, className: string, activity: string) => {
    const time = new Date().toLocaleTimeString('ms-MY');
    const newLog: StudentLog = { 
      id: Date.now().toString(),
      name, 
      className, 
      activity, 
      time,
      timestamp: Date.now()
    };
    
    setLogs(prevLogs => {
      const updatedLogs = [newLog, ...prevLogs];
      localStorage.setItem('jomStudyLogs', JSON.stringify(updatedLogs));
      return updatedLogs;
    });
  };

  const deleteLog = (id: string) => {
    setLogs(prevLogs => {
      const updatedLogs = prevLogs.filter(log => log.id !== id);
      localStorage.setItem('jomStudyLogs', JSON.stringify(updatedLogs));
      return updatedLogs;
    });
  };

  const clearAllLogs = () => {
    showConfirm('Pengesahan', 'Adakah anda pasti mahu memadam semua log aktiviti?', () => {
      setLogs([]);
      localStorage.removeItem('jomStudyLogs');
      setModalState(prev => ({ ...prev, isOpen: false }));
    });
  };

  const handleStudentLogin = () => {
    if (!studentName || !studentClass) {
      showAlert('Perhatian', "Sila masukkan nama dan kelas anda ya! 🌟");
      return;
    }
    sessionStorage.setItem('currentStudent', studentName);
    sessionStorage.setItem('currentClass', studentClass);
    saveActivity(studentName, studentClass, "Log Masuk ke Sistem");
    loadStudentProgress(studentName);
    setCurrentView('student');
  };

  const submitAdminLogin = () => {
    if (adminId === "Syahmi22" && adminPassword === "Huda@2908") {
      setCurrentView('admin');
      setShowAdminModal(false);
      setAdminId('');
      setAdminPassword('');
    } else {
      showAlert('Ralat', "ID atau Kata laluan salah! ❌");
    }
  };

  const handleLogout = () => {
    if (studentName === 'Admin (Pratonton)') {
      setStudentName('');
      setStudentClass('');
      setCurrentView('admin');
      setStudentTab('home');
      return;
    }
    sessionStorage.removeItem('currentStudent');
    sessionStorage.removeItem('currentClass');
    setStudentName('');
    setStudentClass('');
    setCurrentView('entry');
    setStudentTab('home');
  };

  const trackActivity = (activityName: string) => {
    saveActivity(studentName, studentClass, activityName);
    setActivityStatus(`Hebat! Anda sedang: ${activityName} 🚀`);
    
    // Simulate reading a note
    if (activityName === 'Membaca Nota') {
      const newProgress = { ...studentProgress };
      if (!newProgress.notesRead.includes('Nota Terkini')) {
        newProgress.notesRead.push('Nota Terkini');
        saveStudentProgress(newProgress);
      }
    }

    setTimeout(() => {
      setActivityStatus('');
    }, 3000);
  };

  const getFilteredContents = (level: 'subject' | 'chapter' | 'content') => {
    let filtered = contents;
    
    if (isUpkkMode) {
      filtered = filtered.filter(c => c.className.includes('3') || c.className.includes('4') || c.className === 'Semua Kelas');
    } else {
      const studentTahun = studentClass.includes('3') ? 'Tahun 3' : studentClass.includes('4') ? 'Tahun 4' : studentClass.includes('5') ? 'Tahun 5' : studentClass;
      filtered = filtered.filter(c => 
        c.className === studentClass || 
        c.className === studentTahun || 
        c.className === 'Semua Kelas'
      );
    }

    if (activeCategory === 'nota') {
      filtered = filtered.filter(c => c.type === 'pdf' || c.type === 'image');
    } else if (activeCategory === 'video') {
      filtered = filtered.filter(c => c.type === 'video');
    } else if (activeCategory === 'latihan') {
      filtered = filtered.filter(c => c.type === 'latihan');
    } else if (activeCategory === 'kuiz') {
      filtered = filtered.filter(c => c.type === 'kuiz');
    }

    if (level === 'subject') return filtered;

    if (activeSubject) {
      filtered = filtered.filter(c => c.subject === activeSubject);
    }

    if (level === 'chapter') return filtered;

    if (activeChapter) {
      filtered = filtered.filter(c => c.chapter === activeChapter);
    }

    return filtered;
  };

  const availableSubjects = Array.from(new Set(getFilteredContents('subject').map(c => c.subject)));
  const availableChapters = Array.from(new Set(getFilteredContents('chapter').map(c => c.chapter)));
  const availableContents = getFilteredContents('content');

  const handleActivityClick = (category: 'nota' | 'video' | 'latihan' | 'kuiz', activityName: string) => {
    trackActivity(activityName);
    setActiveCategory(category);
    setIsUpkkMode(false);
    setActiveSubject('');
    setActiveChapter('');
    setStudentTab('subjects');
  };

  const submitStudentAnswer = async () => {
    if (!studentAnswer.trim() || !activeContent) {
      showAlert('Perhatian', 'Sila masukkan jawapan anda sebelum menghantar.');
      return;
    }

    setIsGrading(true);
    setGradingResult(null);

    try {
      const prompt = `Anda adalah seorang guru yang menyemak jawapan pelajar.
Berikut adalah soalan/latihan yang diberikan kepada pelajar:
"${activeContent.textContent}"

Berikut adalah jawapan pelajar:
"${studentAnswer}"

Sila semak jawapan pelajar ini. Berikan markah dalam bentuk JSON dengan format berikut:
{
  "score": <markah_diperoleh>,
  "total": <jumlah_markah_penuh>,
  "feedback": "<maklum_balas_ringkas_dan_membina>",
  "mistakes": [
    {
      "question": "<soalan_yang_salah>",
      "wrongAnswer": "<jawapan_pelajar_yang_salah>",
      "correctAnswer": "<jawapan_yang_sepatutnya>"
    }
  ]
}
Pastikan output HANYA dalam format JSON yang sah tanpa sebarang teks tambahan atau markdown code blocks.`;

      const response = await ai.models.generateContent({
        model: "gemini-3-flash-preview",
        contents: prompt,
        config: {
          responseMimeType: "application/json",
        }
      });

      const resultText = response.text || "{}";
      const resultData = JSON.parse(resultText);

      setGradingResult({
        score: resultData.score || 0,
        total: resultData.total || 10,
        feedback: resultData.feedback || 'Terima kasih kerana mencuba!'
      });

      // Update student progress
      if (studentName) {
        setStudentProgress(prev => {
          const newProgress = { ...prev };
          const scoreEntry = { title: activeContent.title, score: resultData.score || 0, total: resultData.total || 10 };
          
          if (activeContent.type === 'kuiz') {
            newProgress.quizScores = [...newProgress.quizScores, scoreEntry];
          } else {
            newProgress.exerciseScores = [...newProgress.exerciseScores, scoreEntry];
          }

          if (resultData.mistakes && Array.isArray(resultData.mistakes)) {
            const newMistakes = resultData.mistakes.map((m: any) => ({
              topic: activeContent.title,
              question: m.question,
              wrongAnswer: m.wrongAnswer,
              correctAnswer: m.correctAnswer
            }));
            newProgress.mistakes = [...newProgress.mistakes, ...newMistakes];
          }

          // Save to localStorage directly inside the updater to ensure we have the latest state
          localStorage.setItem(`progress_${studentName}`, JSON.stringify(newProgress));
          return newProgress;
        });
        trackActivity(`Menjawab ${activeContent.type === 'kuiz' ? 'Kuiz' : 'Latihan'}: ${activeContent.title} (Markah: ${resultData.score || 0}/${resultData.total || 10})`);
      }

    } catch (error) {
      console.error("Error grading answer:", error);
      showAlert('Ralat', 'Gagal menyemak jawapan. Sila cuba lagi.');
    } finally {
      setIsGrading(false);
    }
  };

  const generateAIContent = async () => {
    if (!selectedSubject || !selectedTopic || !selectedFormat) {
      showAlert('Perhatian', "Sila pilih subjek, tajuk dan format terlebih dahulu.");
      return;
    }

    setIsGenerating(true);
    setAiOutput('');

    try {
      let prompt = '';
      if (aiMode === 'quiz') {
        prompt = `Bertindak sebagai guru cemerlang. Bina soalan kuiz mengikut format PAK21 untuk subjek ${selectedSubject}, tajuk/bab: ${selectedTopic}. Format permainan/kuiz: ${selectedFormat}. 
        Sila rujuk nota sedia ada (andaikan nota telah dibaca). 
        Sediakan soalan yang interaktif, mencabar minda (KBAT), dan sesuai untuk murid sekolah. 
        Sertakan jawapan yang betul di bahagian akhir. Arahan tambahan dari guru: ${aiPrompt}`;
      } else {
        prompt = `Bertindak sebagai guru cemerlang. Bina latihan pengukuhan untuk subjek ${selectedSubject}, tajuk/bab: ${selectedTopic}. Bentuk latihan: ${selectedFormat}.
        Latihan mesti berhubung kait dengan nota pelajaran.
        Sediakan soalan yang menguji kefahaman murid.
        Sertakan skema jawapan di bahagian akhir. Arahan tambahan dari guru: ${aiPrompt}`;
      }

      const response = await ai.models.generateContent({
        model: "gemini-3-flash-preview",
        contents: prompt,
      });
      
      setAiOutput(response.text || "Tiada respons dari AI.");

      // Record sample score for current student if logged in
      if (studentName) {
        const newProgress = { 
          ...studentProgress,
          quizScores: [...studentProgress.quizScores],
          exerciseScores: [...studentProgress.exerciseScores]
        };
        const dummyScore = Math.floor(Math.random() * 3) + 8; // 8, 9, or 10
        const title = `${aiMode === 'quiz' ? 'Kuiz' : 'Latihan'} AI: ${selectedTopic || 'Topik Umum'}`;
        
        if (aiMode === 'quiz') {
          newProgress.quizScores.push({ title, score: dummyScore, total: 10 });
        } else {
          newProgress.exerciseScores.push({ title, score: dummyScore, total: 10 });
        }
        saveStudentProgress(newProgress);
      }
    } catch (error) {
      console.error("Error generating content:", error);
      setAiOutput("Ralat berlaku semasa menjana kandungan. Sila cuba lagi.");
    } finally {
      setIsGenerating(false);
    }
  };

  const pieChartData = useMemo(() => {
    const classCounts: Record<string, number> = {};
    logs.forEach(log => {
      if (CLASSES.includes(log.className)) {
        classCounts[log.className] = (classCounts[log.className] || 0) + 1;
      }
    });
    return Object.entries(classCounts).map(([name, value]) => ({ name, value }));
  }, [logs]);

  const filteredLogs = logs.filter(log => logFilterClass === 'Semua Kelas' || log.className === logFilterClass);

  const triggerFileUpload = (type: 'pdf' | 'image' | 'video') => {
    setUploadType(type);
    setTimeout(() => {
      fileInputRef.current?.click();
    }, 0);
  };

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    if (uploadType === 'video' && file.size > 1024 * 1024 * 1024) {
      showAlert('Ralat', "Saiz video melebihi 1GB!");
      return;
    }

    const fileUrl = URL.createObjectURL(file);
    const fileSize = (file.size / (1024 * 1024)).toFixed(2) + ' MB';

    const newContent: ContentItem = {
      id: Date.now().toString(),
      title: uploadTitle.trim() !== '' ? uploadTitle.trim() : file.name,
      subject: uploadSubject,
      className: uploadClass,
      chapter: uploadChapter.trim() !== '' ? uploadChapter.trim() : 'Umum',
      type: uploadType,
      url: fileUrl,
      size: fileSize
    };
    
    setContents(prev => {
      const updated = [...prev, newContent];
      localStorage.setItem('jomStudyContents', JSON.stringify(updated));
      return updated;
    });
    
    showAlert('Berjaya', `${newContent.title} berjaya dimuat naik!`);
    setUploadTitle(''); // Reset title after upload
    setUploadChapter(''); // Reset chapter after upload
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const renameContent = (id: string, currentTitle: string) => {
    showPrompt('Tukar Nama', 'Masukkan nama baharu untuk kandungan ini:', currentTitle, (newTitle) => {
      if (newTitle && newTitle.trim() !== '') {
        setContents(prev => {
          const updated = prev.map(item => 
            String(item.id) === String(id) ? { ...item, title: newTitle.trim() } : item
          );
          localStorage.setItem('jomStudyContents', JSON.stringify(updated));
          return updated;
        });
      }
      setModalState(prev => ({ ...prev, isOpen: false }));
    });
  };

  const deleteContent = (id: string) => {
    showConfirm('Pengesahan', 'Adakah anda pasti mahu memadam kandungan ini?', () => {
      setContents(prev => {
        const updated = prev.filter(item => String(item.id) !== String(id));
        localStorage.setItem('jomStudyContents', JSON.stringify(updated));
        return updated;
      });
      setModalState(prev => ({ ...prev, isOpen: false }));
    });
  };

  return (
    <div className="min-h-screen bg-[#f0f9ff] flex items-center justify-center p-4 sm:p-8 font-sans text-slate-800 bg-[url('https://www.transparenttextures.com/patterns/cubes.png')]">
      <div className="w-full max-w-4xl bg-white rounded-[2rem] shadow-[0_20px_50px_rgba(8,_112,_184,_0.1)] overflow-hidden border-4 border-white">
        
        {/* ENTRY VIEW */}
        {currentView === 'entry' && (
          <div className="animate-in zoom-in-95 duration-500">
            <header className="bg-gradient-to-br from-sky-400 to-blue-600 text-white p-10 text-center relative rounded-t-[1.75rem]">
              <div className="flex justify-center mb-4">
                {appLogo ? (
                  <img src={appLogo} alt="Jom Study Logo" className="w-32 h-32 rounded-3xl shadow-xl border-4 border-white/50" referrerPolicy="no-referrer" />
                ) : (
                  <div className="bg-white/20 p-4 rounded-full backdrop-blur-sm animate-pulse w-24 h-24 flex items-center justify-center">
                    <GraduationCap size={48} className="text-white drop-shadow-md" />
                  </div>
                )}
              </div>
              <h2 className="text-4xl sm:text-5xl font-black mb-3 drop-shadow-lg tracking-tight">Jom Study!</h2>
              <p className="text-sky-100 text-lg font-semibold">Platform Pembelajaran Pintar & Seronok</p>
              <button 
                onClick={() => setShowAdminModal(true)}
                className="absolute top-4 right-4 bg-white/20 hover:bg-white/30 transition-colors px-4 py-2 rounded-full text-sm flex items-center gap-2 cursor-pointer font-bold backdrop-blur-sm border border-white/30"
              >
                <ShieldAlert size={16} /> Admin
              </button>
            </header>
            
            <div className="p-8 sm:p-12 bg-white">
              <div className="flex items-center justify-center gap-2 mb-8">
                <Smile className="text-amber-500" size={32} />
                <h3 className="text-2xl font-extrabold text-slate-700 text-center">Selamat Datang Kawan-kawan!</h3>
              </div>
              
              <div className="space-y-6 max-w-md mx-auto">
                <div>
                  <label htmlFor="studentName" className="block text-base font-bold text-slate-600 mb-2 ml-2">Nama Penuh Anda:</label>
                  <input 
                    type="text" 
                    id="studentName" 
                    value={studentName}
                    onChange={(e) => setStudentName(e.target.value)}
                    placeholder="Contoh: Ahmad bin Ali"
                    className="w-full p-4 text-lg bg-slate-50 border-2 border-slate-200 rounded-2xl focus:ring-4 focus:ring-sky-100 focus:border-sky-400 outline-none transition-all font-semibold text-slate-700 placeholder:text-slate-400"
                  />
                </div>
                
                <div>
                  <label htmlFor="studentClass" className="block text-base font-bold text-slate-600 mb-2 ml-2">Kelas Anda:</label>
                  <select 
                    id="studentClass" 
                    value={studentClass}
                    onChange={(e) => setStudentClass(e.target.value)}
                    className="w-full p-4 text-lg bg-slate-50 border-2 border-slate-200 rounded-2xl focus:ring-4 focus:ring-sky-100 focus:border-sky-400 outline-none transition-all font-semibold text-slate-700 appearance-none"
                  >
                    <option value="">Pilih Kelas</option>
                    {CLASSES.map(c => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>
                
                <button 
                  onClick={handleStudentLogin}
                  className="w-full bg-gradient-to-b from-amber-400 to-amber-500 hover:from-amber-300 hover:to-amber-400 text-amber-950 font-black text-xl py-4 px-6 rounded-2xl transition-all mt-6 cursor-pointer border-b-4 border-amber-600 active:border-b-0 active:translate-y-1 shadow-lg flex items-center justify-center gap-2"
                >
                  <Star size={24} className="fill-amber-950" />
                  Jom Mula Belajar!
                </button>
              </div>
            </div>
          </div>
        )}

        {/* STUDENT DASHBOARD */}
        {currentView === 'student' && (
          <div className="animate-in fade-in duration-500 bg-slate-50 min-h-[600px] rounded-[1.75rem]">
            <header className="bg-gradient-to-r from-sky-500 to-blue-600 text-white p-6 sm:p-8 flex flex-col sm:flex-row justify-between items-center gap-4 rounded-t-[1.75rem] shadow-md relative z-10">
              <div className="flex items-center gap-4">
                {appLogo ? (
                  <img src={appLogo} alt="Jom Study Logo" className="w-16 h-16 rounded-2xl shadow-md border-2 border-white/50" referrerPolicy="no-referrer" />
                ) : (
                  <div className="bg-white/20 p-3 rounded-2xl backdrop-blur-sm">
                    <Smile size={32} className="text-white" />
                  </div>
                )}
                <div>
                  <h2 className="text-2xl sm:text-3xl font-black tracking-tight drop-shadow-sm">Hai, {studentName}! 👋</h2>
                  <p className="text-sky-100 font-semibold mt-1">Kelas: {studentClass} • Jom Study by Ustaz Syahmi</p>
                </div>
              </div>
              <button 
                onClick={handleLogout}
                className="bg-white/20 hover:bg-white/30 transition-colors px-5 py-2.5 rounded-full flex items-center gap-2 text-sm font-bold cursor-pointer border border-white/30 backdrop-blur-sm"
              >
                <LogOut size={18} /> {studentName === 'Admin (Pratonton)' ? 'Kembali ke Admin' : 'Keluar'}
              </button>
            </header>
            
            <div className="p-6 sm:p-10">
              {studentTab === 'home' && (
                <div className="animate-in fade-in">
                  <h3 className="text-2xl font-extrabold mb-8 text-center text-slate-700">Pilih Aktiviti Hari Ini 🎯</h3>
                  
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 max-w-4xl mx-auto">
                    {/* Nota Card */}
                    <button 
                      onClick={() => handleActivityClick('nota', 'Membaca Nota')}
                      className="bg-amber-100 border-2 border-amber-300 hover:bg-amber-200 p-8 rounded-3xl cursor-pointer transition-all text-center group border-b-8 active:border-b-2 active:translate-y-2 flex flex-col items-center gap-4"
                    >
                      <div className="bg-amber-300 text-amber-800 w-20 h-20 rounded-2xl flex items-center justify-center group-hover:scale-110 transition-transform shadow-sm rotate-3 group-hover:rotate-6">
                        <BookOpen size={40} />
                      </div>
                      <div>
                        <h4 className="font-black text-2xl text-amber-900 mb-1">Nota Ringkas</h4>
                        <p className="text-amber-700 font-semibold">Baca nota kelas terkini</p>
                      </div>
                    </button>
                    
                    {/* Video Card */}
                    <button 
                      onClick={() => handleActivityClick('video', 'Menonton Video')}
                      className="bg-rose-100 border-2 border-rose-300 hover:bg-rose-200 p-8 rounded-3xl cursor-pointer transition-all text-center group border-b-8 active:border-b-2 active:translate-y-2 flex flex-col items-center gap-4"
                    >
                      <div className="bg-rose-300 text-rose-800 w-20 h-20 rounded-2xl flex items-center justify-center group-hover:scale-110 transition-transform shadow-sm -rotate-3 group-hover:-rotate-6">
                        <Video size={40} />
                      </div>
                      <div>
                        <h4 className="font-black text-2xl text-rose-900 mb-1">Video PdPc</h4>
                        <p className="text-rose-700 font-semibold">Tonton rakaman penerangan</p>
                      </div>
                    </button>
                    
                    {/* Latihan Card */}
                    <button 
                      onClick={() => handleActivityClick('latihan', 'Menjawab Latihan')}
                      className="bg-emerald-100 border-2 border-emerald-300 hover:bg-emerald-200 p-8 rounded-3xl cursor-pointer transition-all text-center group border-b-8 active:border-b-2 active:translate-y-2 flex flex-col items-center gap-4"
                    >
                      <div className="bg-emerald-300 text-emerald-800 w-20 h-20 rounded-2xl flex items-center justify-center group-hover:scale-110 transition-transform shadow-sm rotate-3 group-hover:rotate-6">
                        <PenTool size={40} />
                      </div>
                      <div>
                        <h4 className="font-black text-2xl text-emerald-900 mb-1">Latihan</h4>
                        <p className="text-emerald-700 font-semibold">Uji kefahaman anda</p>
                      </div>
                    </button>
                    
                    {/* Kuiz Card */}
                    <button 
                      onClick={() => handleActivityClick('kuiz', 'Menjawab Kuiz')}
                      className="bg-violet-100 border-2 border-violet-300 hover:bg-violet-200 p-8 rounded-3xl cursor-pointer transition-all text-center group border-b-8 active:border-b-2 active:translate-y-2 flex flex-col items-center gap-4"
                    >
                      <div className="bg-violet-300 text-violet-800 w-20 h-20 rounded-2xl flex items-center justify-center group-hover:scale-110 transition-transform shadow-sm -rotate-3 group-hover:-rotate-6">
                        <Trophy size={40} />
                      </div>
                      <div>
                        <h4 className="font-black text-2xl text-violet-900 mb-1">Kuiz Pintar</h4>
                        <p className="text-violet-700 font-semibold">Kumpul markah tertinggi!</p>
                      </div>
                    </button>
                  </div>
                  
                  {activityStatus && (
                    <div className="mt-10 p-5 bg-emerald-100 border-2 border-emerald-300 text-emerald-800 rounded-2xl text-center font-black text-xl animate-in slide-in-from-bottom-4 shadow-sm flex items-center justify-center gap-3">
                      <Star className="fill-emerald-500 text-emerald-500 animate-pulse" />
                      {activityStatus}
                      <Star className="fill-emerald-500 text-emerald-500 animate-pulse" />
                    </div>
                  )}

              {/* Student Progress Folder */}
              <div className="mt-12 bg-white rounded-3xl p-8 shadow-sm border-2 border-slate-200">
                <div className="flex items-center gap-3 mb-6">
                  <Folder className="text-sky-500" size={32} />
                  <h3 className="text-2xl font-extrabold text-slate-800">Folder Rekod Pelajar</h3>
                </div>
                
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="bg-slate-50 p-6 rounded-2xl border border-slate-200">
                    <h4 className="font-bold text-slate-700 mb-4 flex items-center gap-2">
                      <BookOpen size={20} className="text-amber-500" /> Nota Dibaca
                    </h4>
                    {studentProgress.notesRead.length > 0 ? (
                      <ul className="space-y-2">
                        {studentProgress.notesRead.map((note, i) => (
                          <li key={i} className="flex items-center gap-2 text-slate-600">
                            <CheckCircle size={16} className="text-emerald-500" /> {note}
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="text-slate-400 text-sm italic">Belum ada nota dibaca.</p>
                    )}
                  </div>

                  <div className="bg-slate-50 p-6 rounded-2xl border border-slate-200">
                    <h4 className="font-bold text-slate-700 mb-4 flex items-center gap-2">
                      <Trophy size={20} className="text-violet-500" /> Markah Penilaian
                    </h4>
                    <div className="space-y-4">
                      <div>
                        <p className="text-sm font-semibold text-slate-500 mb-2">Kuiz</p>
                        {studentProgress.quizScores.length > 0 ? (
                          studentProgress.quizScores.map((q, i) => (
                            <div key={i} className="flex justify-between text-sm text-slate-700 bg-white p-2 rounded-lg border border-slate-100 mb-1">
                              <span>{q.title}</span>
                              <span className="font-bold">{q.score}/{q.total}</span>
                            </div>
                          ))
                        ) : (
                          <p className="text-slate-400 text-xs italic">Belum ada rekod kuiz.</p>
                        )}
                      </div>
                      <div>
                        <p className="text-sm font-semibold text-slate-500 mb-2">Latihan</p>
                        {studentProgress.exerciseScores.length > 0 ? (
                          studentProgress.exerciseScores.map((e, i) => (
                            <div key={i} className="flex justify-between text-sm text-slate-700 bg-white p-2 rounded-lg border border-slate-100 mb-1">
                              <span>{e.title}</span>
                              <span className="font-bold">{e.score}/{e.total}</span>
                            </div>
                          ))
                        ) : (
                          <p className="text-slate-400 text-xs italic">Belum ada rekod latihan.</p>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="md:col-span-2 bg-rose-50 p-6 rounded-2xl border border-rose-100">
                    <h4 className="font-bold text-rose-800 mb-4 flex items-center gap-2">
                      <XCircle size={20} className="text-rose-500" /> Rekod Kesilapan (Untuk Ulangkaji)
                    </h4>
                    {studentProgress.mistakes.length > 0 ? (
                      <div className="space-y-3">
                        {studentProgress.mistakes.map((m, i) => (
                          <div key={i} className="bg-white p-4 rounded-xl border border-rose-100 text-sm">
                            <p className="font-bold text-slate-700 mb-1">Topik: {m.topic}</p>
                            <p className="text-slate-600 mb-2">S: {m.question}</p>
                            <div className="flex flex-col sm:flex-row gap-4">
                              <p className="text-rose-600"><span className="font-semibold">Jawapan Anda:</span> {m.wrongAnswer}</p>
                              <p className="text-emerald-600"><span className="font-semibold">Jawapan Sebenar:</span> {m.correctAnswer}</p>
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-rose-400 text-sm italic">Syabas! Tiada rekod kesilapan setakat ini.</p>
                    )}
                  </div>
                </div>
              </div>
              </div>
              )}

              {studentTab === 'subjects' && (
                <div className="animate-in fade-in">
                  <div className="flex items-center justify-between mb-8">
                    <h3 className="text-2xl font-extrabold text-slate-700">
                      Pilih Subjek: {isUpkkMode ? 'Modul UPKK (Tahun 3 & 4)' : activeCategory === 'nota' ? 'Nota Ringkas' : activeCategory === 'video' ? 'Video PdPc' : activeCategory === 'latihan' ? 'Latihan' : 'Kuiz Pintar'}
                    </h3>
                    <button onClick={() => {
                      if (isUpkkMode) {
                        setIsUpkkMode(false);
                      } else {
                        setStudentTab('home');
                      }
                    }} className="px-4 py-2 bg-slate-200 hover:bg-slate-300 rounded-xl font-bold text-slate-700 transition-colors cursor-pointer">
                      Kembali
                    </button>
                  </div>

                  {activeCategory === 'nota' && studentClass.includes('5') && !isUpkkMode && (
                    <div className="mb-8">
                      <button 
                        onClick={() => setIsUpkkMode(true)}
                        className="w-full bg-gradient-to-r from-purple-500 to-indigo-600 hover:from-purple-400 hover:to-indigo-500 text-white font-black text-xl py-6 px-6 rounded-3xl transition-all cursor-pointer shadow-lg flex items-center justify-center gap-3 border-b-4 border-indigo-800 active:border-b-0 active:translate-y-1"
                      >
                        <Sparkles size={28} className="text-yellow-300" />
                        Modul UPKK (Tahun 3 & 4)
                      </button>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
                    {availableSubjects.length > 0 ? (
                      availableSubjects.map(subject => (
                        <button
                          key={subject}
                          onClick={() => {
                            setActiveSubject(subject);
                            if (activeCategory === 'kuiz') {
                              setActiveChapter('');
                              setStudentTab('contentList');
                            } else {
                              setStudentTab('chapters');
                            }
                          }}
                          className="bg-white border-2 border-sky-200 hover:border-sky-400 p-6 rounded-2xl cursor-pointer transition-all text-center group shadow-sm hover:shadow-md flex flex-col items-center gap-3"
                        >
                          <div className="bg-sky-100 text-sky-600 w-16 h-16 rounded-full flex items-center justify-center group-hover:scale-110 transition-transform">
                            <BookOpen size={32} />
                          </div>
                          <h4 className="font-bold text-xl text-slate-800">{subject}</h4>
                        </button>
                      ))
                    ) : (
                      <div className="col-span-full text-center py-12 bg-white rounded-3xl border-2 border-dashed border-slate-300">
                        <p className="text-slate-500 font-medium text-lg">Tiada subjek tersedia untuk kategori ini.</p>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {studentTab === 'chapters' && (
                <div className="animate-in fade-in">
                  <div className="flex items-center justify-between mb-8">
                    <h3 className="text-2xl font-extrabold text-slate-700">
                      Pilih Bab: {activeSubject}
                    </h3>
                    <button onClick={() => setStudentTab('subjects')} className="px-4 py-2 bg-slate-200 hover:bg-slate-300 rounded-xl font-bold text-slate-700 transition-colors cursor-pointer">
                      Kembali
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {availableChapters.length > 0 ? (
                      availableChapters.map(chapter => (
                        <button
                          key={chapter}
                          onClick={() => {
                            setActiveChapter(chapter);
                            setStudentTab('contentList');
                          }}
                          className="bg-white border-2 border-emerald-200 hover:border-emerald-400 p-6 rounded-2xl cursor-pointer transition-all text-left group shadow-sm hover:shadow-md flex items-center gap-4"
                        >
                          <div className="bg-emerald-100 text-emerald-600 w-12 h-12 rounded-full flex items-center justify-center flex-shrink-0 group-hover:scale-110 transition-transform">
                            <Folder size={24} />
                          </div>
                          <h4 className="font-bold text-lg text-slate-800">{chapter}</h4>
                        </button>
                      ))
                    ) : (
                      <div className="col-span-full text-center py-12 bg-white rounded-3xl border-2 border-dashed border-slate-300">
                        <p className="text-slate-500 font-medium text-lg">Tiada bab tersedia untuk subjek ini.</p>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {studentTab === 'contentList' && (
                <div className="animate-in fade-in">
                  <div className="flex items-center justify-between mb-8">
                    <h3 className="text-2xl font-extrabold text-slate-700">
                      {activeCategory === 'kuiz' ? `Senarai Kuiz: ${activeSubject}` : `Senarai Kandungan: ${activeChapter}`}
                    </h3>
                    <button onClick={() => {
                      if (activeCategory === 'kuiz') {
                        setStudentTab('subjects');
                      } else {
                        setStudentTab('chapters');
                      }
                    }} className="px-4 py-2 bg-slate-200 hover:bg-slate-300 rounded-xl font-bold text-slate-700 transition-colors cursor-pointer">
                      Kembali
                    </button>
                  </div>

                  <div className="grid grid-cols-1 gap-4">
                    {availableContents.length > 0 ? (
                      availableContents.map(content => (
                        <button
                          key={content.id}
                          onClick={() => {
                            setActiveContent(content);
                            setStudentTab('viewContent');
                            trackActivity(`Membuka ${content.title}`);
                            if (content.type === 'pdf' || content.type === 'image') {
                              const newProgress = { ...studentProgress };
                              if (!newProgress.notesRead.includes(content.title)) {
                                newProgress.notesRead.push(content.title);
                                saveStudentProgress(newProgress);
                              }
                            }
                          }}
                          className="bg-white border-2 border-amber-200 hover:border-amber-400 p-5 rounded-2xl cursor-pointer transition-all text-left group shadow-sm hover:shadow-md flex items-center gap-4"
                        >
                          <div className="bg-amber-100 text-amber-600 w-12 h-12 rounded-full flex items-center justify-center flex-shrink-0 group-hover:scale-110 transition-transform">
                            {content.type === 'video' ? <Video size={24} /> : content.type === 'pdf' || content.type === 'image' ? <FileText size={24} /> : <PenTool size={24} />}
                          </div>
                          <div>
                            <h4 className="font-bold text-lg text-slate-800">{content.title}</h4>
                            <p className="text-sm text-slate-500">{content.type.toUpperCase()}</p>
                          </div>
                        </button>
                      ))
                    ) : (
                      <div className="col-span-full text-center py-12 bg-white rounded-3xl border-2 border-dashed border-slate-300">
                        <p className="text-slate-500 font-medium text-lg">Tiada kandungan tersedia.</p>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {studentTab === 'viewContent' && activeContent && (
                <div className="animate-in fade-in">
                  <div className="flex items-center justify-between mb-6">
                    <h3 className="text-2xl font-extrabold text-slate-700">
                      {activeContent.title}
                    </h3>
                    <button onClick={() => setStudentTab('contentList')} className="px-4 py-2 bg-slate-200 hover:bg-slate-300 rounded-xl font-bold text-slate-700 transition-colors cursor-pointer">
                      Kembali
                    </button>
                  </div>

                  <div className="bg-white rounded-3xl p-6 shadow-sm border-2 border-slate-200">
                    {activeContent.type === 'pdf' && (
                      <div className="aspect-[3/4] sm:aspect-video w-full">
                        <iframe src={activeContent.url} className="w-full h-full rounded-xl border border-slate-200" title={activeContent.title} />
                      </div>
                    )}
                    {activeContent.type === 'image' && (
                      <img src={activeContent.url} alt={activeContent.title} className="w-full h-auto rounded-xl border border-slate-200" referrerPolicy="no-referrer" />
                    )}
                    {activeContent.type === 'video' && (
                      <div className="aspect-video w-full">
                        <iframe 
                          src={activeContent.url.replace('watch?v=', 'embed/')} 
                          className="w-full h-full rounded-xl border border-slate-200" 
                          title={activeContent.title}
                          allowFullScreen
                        />
                      </div>
                    )}
                    {(activeContent.type === 'latihan' || activeContent.type === 'kuiz') && (
                      <div className="space-y-6">
                        <div className="prose prose-slate max-w-none prose-headings:text-slate-800 prose-a:text-sky-600 prose-strong:text-slate-800 bg-slate-50 p-6 sm:p-8 rounded-2xl border border-slate-200 overflow-x-auto">
                          <Markdown>{activeContent.textContent || ''}</Markdown>
                        </div>
                        
                        {!gradingResult ? (
                          <div className="bg-white p-6 rounded-2xl border-2 border-slate-200 shadow-sm">
                            <h4 className="font-bold text-slate-700 mb-4 flex items-center gap-2">
                              <PenTool size={20} className="text-indigo-500" />
                              Ruangan Jawapan
                            </h4>
                            <textarea
                              value={studentAnswer}
                              onChange={(e) => setStudentAnswer(e.target.value)}
                              placeholder="Taip jawapan anda di sini..."
                              className="w-full h-40 p-4 border-2 border-slate-200 rounded-xl focus:ring-4 focus:ring-indigo-100 focus:border-indigo-400 outline-none resize-none mb-4 font-medium text-slate-700"
                            />
                            <button
                              onClick={submitStudentAnswer}
                              disabled={isGrading || !studentAnswer.trim()}
                              className="w-full bg-indigo-500 hover:bg-indigo-600 disabled:bg-slate-300 disabled:cursor-not-allowed text-white font-bold py-4 px-6 rounded-xl transition-all shadow-md flex items-center justify-center gap-2"
                            >
                              {isGrading ? (
                                <>
                                  <Loader2 size={20} className="animate-spin" />
                                  Sedang Menyemak...
                                </>
                              ) : (
                                <>
                                  <CheckCircle size={20} />
                                  Hantar Jawapan
                                </>
                              )}
                            </button>
                          </div>
                        ) : (
                          <div className="bg-gradient-to-br from-emerald-50 to-teal-50 p-6 rounded-2xl border-2 border-emerald-200 shadow-sm animate-in fade-in slide-in-from-bottom-4">
                            <div className="flex items-center gap-4 mb-6">
                              <div className="bg-emerald-100 p-4 rounded-full text-emerald-600">
                                <Trophy size={32} />
                              </div>
                              <div>
                                <h4 className="font-black text-2xl text-slate-800">Keputusan Anda</h4>
                                <p className="text-emerald-700 font-bold text-lg">Markah: {gradingResult.score} / {gradingResult.total}</p>
                              </div>
                            </div>
                            <div className="bg-white/60 p-4 rounded-xl mb-4">
                              <p className="text-slate-700 font-medium italic">"{gradingResult.feedback}"</p>
                            </div>
                            <button
                              onClick={() => {
                                setStudentAnswer('');
                                setGradingResult(null);
                                setStudentTab('contentList');
                              }}
                              className="w-full bg-emerald-500 hover:bg-emerald-600 text-white font-bold py-3 px-4 rounded-xl transition-colors shadow-sm"
                            >
                              Selesai
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* ADMIN DASHBOARD */}
        {currentView === 'admin' && (
          <div className="animate-in fade-in duration-300">
            <header className="bg-slate-800 text-white p-6 sm:p-8 flex flex-col sm:flex-row justify-between items-center gap-4 rounded-t-[1.75rem]">
              <div className="flex items-center gap-3">
                <ShieldAlert size={28} className="text-sky-400" />
                <h2 className="text-2xl font-black tracking-tight">Panel Admin: Ustaz Syahmi</h2>
              </div>
              <div className="flex items-center gap-3">
                <button 
                  onClick={() => {
                    setStudentName('Admin (Pratonton)');
                    setStudentClass('4 Ibnu Abbas');
                    loadStudentProgress('Admin (Pratonton)');
                    setCurrentView('student');
                  }}
                  className="bg-sky-500 hover:bg-sky-600 transition-colors px-5 py-2.5 rounded-full flex items-center gap-2 text-sm font-bold text-white cursor-pointer shadow-md"
                >
                  <Eye size={18} /> Pratonton Pelajar
                </button>
                <button 
                  onClick={() => setCurrentView('entry')}
                  className="bg-slate-700 hover:bg-slate-600 transition-colors px-5 py-2.5 rounded-full flex items-center gap-2 text-sm font-bold cursor-pointer border border-slate-600"
                >
                  <LogOut size={18} /> Log Keluar
                </button>
              </div>
            </header>
            
            <div className="p-6 sm:p-10 bg-slate-50">
              {/* Admin Navigation */}
              <div className="flex flex-wrap gap-2 mb-8 bg-white p-2 rounded-2xl shadow-sm border border-slate-200">
                <button 
                  onClick={() => setAdminTab('logs')}
                  className={`px-6 py-3 rounded-xl font-bold transition-all flex-1 sm:flex-none ${adminTab === 'logs' ? 'bg-sky-100 text-sky-700' : 'text-slate-500 hover:bg-slate-50'}`}
                >
                  Log Aktiviti
                </button>
                <button 
                  onClick={() => setAdminTab('content')}
                  className={`px-6 py-3 rounded-xl font-bold transition-all flex-1 sm:flex-none ${adminTab === 'content' ? 'bg-sky-100 text-sky-700' : 'text-slate-500 hover:bg-slate-50'}`}
                >
                  Pengurusan Kandungan
                </button>
                <button 
                  onClick={() => setAdminTab('ai')}
                  className={`px-6 py-3 rounded-xl font-bold transition-all flex-1 sm:flex-none ${adminTab === 'ai' ? 'bg-sky-100 text-sky-700' : 'text-slate-500 hover:bg-slate-50'}`}
                >
                  Pembantu AI
                </button>
              </div>

              {/* TAB: LOGS */}
              {adminTab === 'logs' && (
                <div className="animate-in fade-in">
                  <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-6">
                    <h3 className="text-xl font-extrabold text-slate-800 flex items-center gap-2">
                      <BookOpen className="text-sky-500" /> Log Aktiviti Pelajar
                    </h3>
                    <div className="flex gap-2 w-full sm:w-auto">
                      <select 
                        value={logFilterClass}
                        onChange={(e) => setLogFilterClass(e.target.value)}
                        className="bg-white border-2 border-slate-200 rounded-xl px-4 py-2 font-semibold text-slate-700 outline-none focus:border-sky-400 flex-1 sm:flex-none"
                      >
                        <option value="Semua Kelas">Semua Kelas</option>
                        {CLASSES.map(c => <option key={c} value={c}>{c}</option>)}
                      </select>
                      <button 
                        onClick={clearAllLogs}
                        className="bg-rose-100 hover:bg-rose-200 text-rose-700 px-4 py-2 rounded-xl font-bold transition-colors flex items-center gap-2"
                      >
                        <Trash2 size={18} /> Padam Semua
                      </button>
                    </div>
                  </div>
                  
                  {/* Pie Chart */}
                  {pieChartData.length > 0 && (
                    <div className="bg-white p-6 rounded-2xl shadow-sm border-2 border-slate-200 mb-8 h-80">
                      <h4 className="text-center font-bold text-slate-600 mb-4">Taburan Aktiviti Mengikut Kelas</h4>
                      <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                          <Pie
                            data={pieChartData}
                            cx="50%"
                            cy="50%"
                            labelLine={false}
                            outerRadius={80}
                            fill="#8884d8"
                            dataKey="value"
                            label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}
                          >
                            {pieChartData.map((entry, index) => (
                              <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                            ))}
                          </Pie>
                          <RechartsTooltip />
                          <Legend />
                        </PieChart>
                      </ResponsiveContainer>
                    </div>
                  )}

                  <div className="overflow-x-auto bg-white border-2 border-slate-200 rounded-2xl mb-10 shadow-sm">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="bg-slate-100 border-b-2 border-slate-200">
                          <th className="p-4 font-bold text-slate-700">Nama</th>
                          <th className="p-4 font-bold text-slate-700">Kelas</th>
                          <th className="p-4 font-bold text-slate-700">Aktiviti Terakhir</th>
                          <th className="p-4 font-bold text-slate-700">Masa</th>
                          <th className="p-4 font-bold text-slate-700 text-center">Tindakan</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredLogs.length === 0 ? (
                          <tr>
                            <td colSpan={5} className="p-8 text-center text-slate-500 font-medium">Tiada data aktiviti pelajar buat masa ini.</td>
                          </tr>
                        ) : (
                          filteredLogs.map((log) => (
                            <tr key={log.id} className="border-b border-slate-100 hover:bg-sky-50 transition-colors">
                              <td className="p-4 font-semibold text-slate-700">{log.name}</td>
                              <td className="p-4 font-medium text-slate-600">
                                <span className="bg-slate-100 px-3 py-1 rounded-lg text-sm">{log.className}</span>
                              </td>
                              <td className="p-4">
                                <span className="inline-block px-3 py-1.5 bg-sky-100 text-sky-700 text-sm font-bold rounded-xl border border-sky-200">
                                  {log.activity}
                                </span>
                              </td>
                              <td className="p-4 text-sm font-medium text-slate-500">{log.time}</td>
                              <td className="p-4 text-center">
                                <button 
                                  onClick={() => deleteLog(log.id)}
                                  className="text-rose-400 hover:text-rose-600 p-2 rounded-lg hover:bg-rose-50 transition-colors"
                                  title="Padam Log"
                                >
                                  <Trash2 size={18} />
                                </button>
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* TAB: CONTENT */}
              {adminTab === 'content' && (
                <div className="animate-in fade-in">
                  <h3 className="text-xl font-extrabold mb-6 text-slate-800 flex items-center gap-2">
                    <Video className="text-rose-500" /> Pengurusan Kandungan
                  </h3>
                  
                  <input 
                    type="file" 
                    ref={fileInputRef} 
                    className="hidden" 
                    accept={uploadType === 'pdf' ? '.pdf' : uploadType === 'image' ? 'image/*' : 'video/*'}
                    onChange={handleFileChange}
                  />

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-10">
                    <div className="bg-white p-6 rounded-2xl border-2 border-slate-200 shadow-sm">
                      <h4 className="font-bold text-slate-700 mb-4">Tetapan Kandungan</h4>
                      <div className="space-y-4 text-sm">
                        <div>
                          <label className="block font-semibold text-slate-600 mb-1">Nama Nota (Pilihan):</label>
                          <input 
                            type="text" 
                            value={uploadTitle}
                            onChange={(e) => setUploadTitle(e.target.value)}
                            placeholder="Cth: Nota Bab 1 (Kosongkan untuk guna nama fail)"
                            className="w-full p-2 border border-slate-200 rounded-lg outline-none focus:border-sky-400"
                          />
                        </div>
                        <div>
                          <label className="block font-semibold text-slate-600 mb-1">Mata Pelajaran:</label>
                          <select 
                            value={uploadSubject}
                            onChange={(e) => setUploadSubject(e.target.value)}
                            className="w-full p-2 border border-slate-200 rounded-lg outline-none focus:border-sky-400"
                          >
                            {SUBJECTS.map(s => <option key={s} value={s}>{s}</option>)}
                          </select>
                        </div>
                        <div>
                          <label className="block font-semibold text-slate-600 mb-1">Bab / Topik:</label>
                          <input 
                            type="text" 
                            value={uploadChapter}
                            onChange={(e) => setUploadChapter(e.target.value)}
                            placeholder="Cth: Bab 1 (Kosongkan untuk 'Umum')"
                            className="w-full p-2 border border-slate-200 rounded-lg outline-none focus:border-sky-400"
                          />
                        </div>
                        <div>
                          <label className="block font-semibold text-slate-600 mb-1">Kelas:</label>
                          <select 
                            value={uploadClass}
                            onChange={(e) => setUploadClass(e.target.value)}
                            className="w-full p-2 border border-slate-200 rounded-lg outline-none focus:border-sky-400"
                          >
                            {UPLOAD_CLASSES.map(c => <option key={c} value={c}>{c}</option>)}
                          </select>
                        </div>
                      </div>
                    </div>

                    <div className="bg-white p-6 rounded-2xl border-2 border-slate-200 shadow-sm">
                      <h4 className="font-bold text-slate-700 mb-4 flex items-center gap-2"><FileText size={18} className="text-sky-500"/> Muat Naik Dokumen</h4>
                      <button onClick={() => triggerFileUpload('pdf')} className="w-full bg-sky-50 hover:bg-sky-100 text-sky-700 font-bold py-3 px-4 rounded-xl transition-all border border-sky-200 flex items-center justify-center gap-2 mb-3">
                        <Upload size={18} /> Pilih Fail PDF
                      </button>
                      <button onClick={() => triggerFileUpload('image')} className="w-full bg-emerald-50 hover:bg-emerald-100 text-emerald-700 font-bold py-3 px-4 rounded-xl transition-all border border-emerald-200 flex items-center justify-center gap-2">
                        <Upload size={18} /> Pilih Gambar
                      </button>
                    </div>
                    
                    <div className="bg-white p-6 rounded-2xl border-2 border-slate-200 shadow-sm">
                      <h4 className="font-bold text-slate-700 mb-4 flex items-center gap-2"><Video size={18} className="text-rose-500"/> Muat Naik Video</h4>
                      <p className="text-xs text-slate-500 mb-4">Saiz maksimum: 1GB setiap video.</p>
                      <button onClick={() => triggerFileUpload('video')} className="w-full bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold py-3 px-4 rounded-xl transition-all border border-rose-200 flex items-center justify-center gap-2">
                        <Upload size={18} /> Pilih Video
                      </button>
                    </div>
                  </div>

                  {/* Content List Placeholder */}
                  <div className="bg-white border-2 border-slate-200 rounded-2xl p-6 shadow-sm">
                    <h4 className="font-bold text-slate-700 mb-4">Senarai Kandungan Dimuat Naik</h4>
                    {contents.length > 0 ? (
                       <ul className="space-y-3">
                         {contents.map(item => (
                           <li key={item.id} className="flex items-center justify-between p-3 bg-slate-50 rounded-xl border border-slate-100 hover:border-sky-200 transition-colors">
                             <div className="flex items-center gap-3 overflow-hidden">
                               <div className="shrink-0">
                                 {item.type === 'video' ? <Video size={20} className="text-rose-500"/> : item.type === 'pdf' ? <FileText size={20} className="text-sky-500"/> : <FileText size={20} className="text-emerald-500"/>}
                               </div>
                               <div className="min-w-0">
                                 <a href={item.url} target="_blank" rel="noopener noreferrer" className="font-semibold text-slate-700 text-sm hover:text-sky-600 truncate block">
                                   {item.title}
                                 </a>
                                 <p className="text-xs text-slate-500 truncate">{item.subject} • {item.className} {item.size && `• ${item.size}`}</p>
                               </div>
                             </div>
                             <div className="flex items-center gap-1 shrink-0">
                               <button 
                                 onClick={() => renameContent(item.id, item.title)}
                                 className="text-amber-500 hover:text-amber-600 p-2 rounded-lg hover:bg-amber-50 transition-colors"
                                 title="Tukar Nama (Rename)"
                               >
                                 <Edit2 size={18}/>
                               </button>
                               <button 
                                 onClick={() => deleteContent(item.id)}
                                 className="text-rose-400 hover:text-rose-600 p-2 rounded-lg hover:bg-rose-50 transition-colors"
                                 title="Padam Kandungan"
                               >
                                 <Trash2 size={18}/>
                               </button>
                             </div>
                           </li>
                         ))}
                       </ul>
                    ) : (
                      <p className="text-slate-500 text-sm italic text-center py-4">Belum ada kandungan dimuat naik.</p>
                    )}
                  </div>
                </div>
              )}

              {/* TAB: AI */}
              {adminTab === 'ai' && (
                <div className="animate-in fade-in">
                  <div className="bg-gradient-to-br from-indigo-50 to-purple-50 border-2 border-indigo-100 p-6 sm:p-8 rounded-3xl shadow-sm relative overflow-hidden">
                    <div className="absolute top-0 right-0 p-6 opacity-10 pointer-events-none">
                      <Sparkles size={120} />
                    </div>
                    
                    <div className="flex items-center gap-3 mb-3 relative z-10">
                      <div className="bg-indigo-100 p-2 rounded-xl text-indigo-600">
                        <Sparkles size={24} />
                      </div>
                      <h3 className="text-2xl font-black text-indigo-900">Pembantu AI Guru</h3>
                    </div>
                    <p className="text-indigo-700 mb-8 font-medium relative z-10">Jana kuiz interaktif (PAK21) atau latihan pengukuhan berdasarkan nota sedia ada.</p>
                    
                    <div className="relative z-10 space-y-6">
                      {/* AI Mode Selector */}
                      <div className="flex gap-2 bg-white/50 p-1 rounded-xl w-fit border border-indigo-200">
                        <button 
                          onClick={() => setAiMode('quiz')}
                          className={`px-6 py-2 rounded-lg font-bold text-sm transition-all ${aiMode === 'quiz' ? 'bg-indigo-500 text-white shadow-md' : 'text-indigo-700 hover:bg-indigo-100'}`}
                        >
                          Jana Kuiz (PAK21)
                        </button>
                        <button 
                          onClick={() => setAiMode('exercise')}
                          className={`px-6 py-2 rounded-lg font-bold text-sm transition-all ${aiMode === 'exercise' ? 'bg-purple-500 text-white shadow-md' : 'text-purple-700 hover:bg-purple-100'}`}
                        >
                          Jana Latihan
                        </button>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                        <div>
                          <label className="block text-sm font-bold text-indigo-900 mb-2">Subjek</label>
                          <select 
                            value={selectedSubject}
                            onChange={(e) => setSelectedSubject(e.target.value)}
                            className="w-full p-3 bg-white border border-indigo-200 rounded-xl outline-none focus:ring-2 focus:ring-indigo-400 text-slate-700"
                          >
                            <option value="">Pilih Subjek</option>
                            {SUBJECTS.map(s => <option key={s} value={s}>{s}</option>)}
                          </select>
                        </div>
                        <div>
                          <label className="block text-sm font-bold text-indigo-900 mb-2">Tajuk / Bab</label>
                          <input 
                            type="text"
                            value={selectedTopic}
                            onChange={(e) => setSelectedTopic(e.target.value)}
                            placeholder="Cth: Rukun Iman"
                            className="w-full p-3 bg-white border border-indigo-200 rounded-xl outline-none focus:ring-2 focus:ring-indigo-400 text-slate-700"
                          />
                        </div>
                        <div>
                          <label className="block text-sm font-bold text-indigo-900 mb-2">
                            {aiMode === 'quiz' ? 'Jenis Game/Kuiz' : 'Bentuk Latihan'}
                          </label>
                          <select 
                            value={selectedFormat}
                            onChange={(e) => setSelectedFormat(e.target.value)}
                            className="w-full p-3 bg-white border border-indigo-200 rounded-xl outline-none focus:ring-2 focus:ring-indigo-400 text-slate-700"
                          >
                            <option value="">Pilih Format</option>
                            {aiMode === 'quiz' ? (
                              <>
                                <option value="Flash Card (Betul/Salah)">Flash Card (Betul/Salah)</option>
                                <option value="Kuiz Objektif (Kahoot style)">Kuiz Objektif (Kahoot style)</option>
                                <option value="Teka Silang Kata">Teka Silang Kata</option>
                              </>
                            ) : (
                              <>
                                <option value="Suaikan">Suaikan</option>
                                <option value="Betul / Salah">Betul / Salah</option>
                                <option value="Isi Tempat Kosong">Isi Tempat Kosong</option>
                                <option value="Struktur Pendek">Struktur Pendek</option>
                              </>
                            )}
                          </select>
                        </div>
                      </div>

                      <div>
                        <label className="block text-sm font-bold text-indigo-900 mb-2">Arahan Tambahan (Pilihan)</label>
                        <textarea 
                          value={aiPrompt}
                          onChange={(e) => setAiPrompt(e.target.value)}
                          rows={3} 
                          placeholder="Cth: Fokus pada bahagian malaikat Munkar dan Nakir. Gunakan bahasa yang santai."
                          className="w-full p-4 text-base border border-indigo-200 rounded-xl focus:ring-2 focus:ring-indigo-400 outline-none transition-all resize-none font-medium text-slate-700 bg-white"
                        ></textarea>
                      </div>
                      
                      <div className="flex items-center gap-4 bg-indigo-100/50 p-4 rounded-xl border border-indigo-200">
                        <BookOpen className="text-indigo-500 shrink-0" />
                        <p className="text-sm text-indigo-800 font-medium">AI akan merujuk secara automatik kepada nota {selectedSubject || '[Subjek]'} - {selectedTopic || '[Tajuk]'} yang telah dimuat naik dalam sistem.</p>
                      </div>

                      <button 
                        onClick={generateAIContent}
                        disabled={isGenerating}
                        className="bg-gradient-to-r from-indigo-500 to-purple-600 hover:from-indigo-600 hover:to-purple-700 disabled:from-indigo-300 disabled:to-purple-400 text-white font-black text-lg py-4 px-8 rounded-2xl transition-all flex items-center justify-center gap-3 cursor-pointer shadow-md border-b-4 border-indigo-800 active:border-b-0 active:translate-y-1 w-full sm:w-auto"
                      >
                        {isGenerating ? (
                          <>
                            <Loader2 className="animate-spin" size={24} /> AI Sedang Menjana...
                          </>
                        ) : (
                          <>
                            <Sparkles size={24} /> Jana {aiMode === 'quiz' ? 'Kuiz' : 'Latihan'}
                          </>
                        )}
                      </button>
                    </div>
                    
                    {aiOutput && (
                      <div className="mt-8 p-6 sm:p-8 bg-white border-2 border-indigo-100 rounded-3xl shadow-sm relative z-10 animate-in slide-in-from-bottom-4">
                        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-6">
                          <h4 className="font-black text-xl text-indigo-900 flex items-center gap-2">
                            <Star className="text-amber-400 fill-amber-400" /> Hasil Penjanaan AI:
                          </h4>
                          <button
                            onClick={() => {
                              const newContent: ContentItem = {
                                id: Date.now().toString(),
                                title: `${aiMode === 'quiz' ? 'Kuiz' : 'Latihan'}: ${selectedTopic}`,
                                subject: selectedSubject,
                                className: 'Semua Kelas', // Default to all or let them edit later
                                chapter: selectedTopic,
                                type: aiMode === 'quiz' ? 'kuiz' : 'latihan',
                                url: '',
                                textContent: aiOutput,
                                size: 'AI Generated'
                              };
                              setContents(prev => {
                                const updated = [...prev, newContent];
                                localStorage.setItem('jomStudyContents', JSON.stringify(updated));
                                return updated;
                              });
                              showAlert('Berjaya', 'Kandungan AI berjaya disimpan!');
                            }}
                            className="bg-indigo-100 hover:bg-indigo-200 text-indigo-700 font-bold py-2 px-4 rounded-xl transition-colors flex items-center gap-2"
                          >
                            <Folder size={18} /> Simpan ke Kandungan
                          </button>
                        </div>
                        <div className="prose prose-indigo prose-lg max-w-none text-slate-700 font-medium">
                          <Markdown>{aiOutput}</Markdown>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* ADMIN LOGIN MODAL */}
      {showAdminModal && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-3xl p-8 w-full max-w-md shadow-2xl animate-in zoom-in-95 duration-300">
            <div className="flex justify-between items-center mb-6">
              <h3 className="text-2xl font-black text-slate-800 flex items-center gap-2">
                <ShieldAlert className="text-sky-500" /> Log Masuk Admin
              </h3>
              <button 
                onClick={() => setShowAdminModal(false)} 
                className="text-slate-400 hover:text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-full w-8 h-8 flex items-center justify-center transition-colors cursor-pointer font-bold"
              >
                ✕
              </button>
            </div>
            <div className="space-y-5">
              <div>
                <label className="block text-sm font-bold text-slate-600 mb-2 ml-1">ID Admin:</label>
                <input 
                  type="text" 
                  value={adminId}
                  onChange={(e) => setAdminId(e.target.value)}
                  placeholder="Masukkan ID"
                  className="w-full p-4 bg-slate-50 border-2 border-slate-200 rounded-2xl focus:ring-4 focus:ring-sky-100 focus:border-sky-400 outline-none transition-all font-semibold text-slate-700"
                />
              </div>
              <div>
                <label className="block text-sm font-bold text-slate-600 mb-2 ml-1">Kata Laluan:</label>
                <input 
                  type="password" 
                  value={adminPassword}
                  onChange={(e) => setAdminPassword(e.target.value)}
                  placeholder="Masukkan Kata Laluan"
                  className="w-full p-4 bg-slate-50 border-2 border-slate-200 rounded-2xl focus:ring-4 focus:ring-sky-100 focus:border-sky-400 outline-none transition-all font-semibold text-slate-700"
                />
              </div>
              <button 
                onClick={submitAdminLogin}
                className="w-full bg-slate-800 hover:bg-slate-900 text-white font-bold py-4 px-4 rounded-2xl transition-all mt-6 cursor-pointer shadow-lg border-b-4 border-slate-950 active:border-b-0 active:translate-y-1"
              >
                Log Masuk
              </button>
            </div>
          </div>
        </div>
      )}

      {/* CUSTOM MODAL FOR ALERTS, CONFIRMS, AND PROMPTS */}
      {modalState.isOpen && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center z-[100] p-4">
          <div className="bg-white rounded-3xl p-8 w-full max-w-sm shadow-2xl animate-in zoom-in-95 duration-200">
            <h3 className="text-xl font-black text-slate-800 mb-3">{modalState.title}</h3>
            <p className="text-slate-600 font-medium mb-6">{modalState.message}</p>
            
            {modalState.type === 'prompt' && (
              <input 
                type="text" 
                value={modalState.inputValue || ''}
                onChange={(e) => setModalState(prev => ({ ...prev, inputValue: e.target.value }))}
                className="w-full p-4 mb-6 bg-slate-50 border-2 border-slate-200 rounded-2xl focus:ring-4 focus:ring-sky-100 focus:border-sky-400 outline-none transition-all font-semibold text-slate-700"
                autoFocus
              />
            )}

            <div className="flex justify-end gap-3">
              {(modalState.type === 'confirm' || modalState.type === 'prompt') && (
                <button 
                  onClick={modalState.onCancel}
                  className="px-5 py-3 rounded-xl font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 transition-colors"
                >
                  Batal
                </button>
              )}
              <button 
                onClick={() => {
                  if (modalState.type === 'alert') {
                    setModalState(prev => ({ ...prev, isOpen: false }));
                  } else if (modalState.type === 'confirm' && modalState.onConfirm) {
                    modalState.onConfirm();
                  } else if (modalState.type === 'prompt' && modalState.onConfirm) {
                    modalState.onConfirm(modalState.inputValue);
                  }
                }}
                className="px-5 py-3 rounded-xl font-bold text-white bg-sky-500 hover:bg-sky-600 transition-colors shadow-md border-b-4 border-sky-700 active:border-b-0 active:translate-y-1"
              >
                {modalState.type === 'alert' ? 'OK' : 'Sahkan'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

