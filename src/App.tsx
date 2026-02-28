import React, { useState, useRef, useEffect } from 'react';
import { GoogleGenAI, Modality } from "@google/genai";
import JSZip from 'jszip';
import { Upload, Scissors, FileText, Download, Play, Trash2, Loader2, Volume2, Home as HomeIcon, LayoutGrid, Info, Settings, Images, Maximize2, Lock, Users, LogOut, UserPlus, UserMinus, ShieldCheck } from 'lucide-react';

// Initialize Gemini API
const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

const VOICES = [
  { name: 'Laki-laki - Tegas', value: 'Kore' },
  { name: 'Laki-laki - Berwibawa', value: 'Orus' },
  { name: 'Laki-laki - Ceria', value: 'Puck' },
  { name: 'Perempuan - Tenang', value: 'Zephyr' },
  { name: 'Perempuan - Muda', value: 'Leda' },
  { name: 'Perempuan - Ramah', value: 'Achird' },
];

interface PanelData {
  id: number;
  startY: number;
  imageSrc: string;
  script: string;
  voice: string;
  audioUrl: string | null;
  isGeneratingScript: boolean;
  isGeneratingAudio: boolean;
  error: string | null;
}

export default function App() {
  const [activeTab, setActiveTab] = useState<'home' | 'manhwa-tool' | 'extend-image' | 'admin'>('home');
  
  // Auth States
  const [currentUser, setCurrentUser] = useState<{username: string, role: 'admin' | 'member' | 'premium'} | null>(() => {
    const saved = localStorage.getItem('studio_session');
    return saved ? JSON.parse(saved) : null;
  });
  const [members, setMembers] = useState<{username: string, pass: string, role: 'member' | 'premium'}[]>([]);
  const [loginForm, setLoginForm] = useState({ username: '', password: '' });
  const [loginError, setLoginError] = useState('');

  useEffect(() => {
    if (currentUser?.role === 'admin') {
      fetchMembers();
    }
  }, [currentUser]);

  const fetchMembers = async () => {
    try {
      const res = await fetch('/api/members');
      const data = await res.json();
      setMembers(data);
    } catch (err) {
      console.error('Error fetching members:', err);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError('');

    try {
      const res = await fetch('/api/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(loginForm)
      });

      if (res.ok) {
        const user = await res.json();
        setCurrentUser(user);
        localStorage.setItem('studio_session', JSON.stringify(user));
      } else {
        const data = await res.json();
        setLoginError(data.error || 'Login gagal');
      }
    } catch (err) {
      setLoginError('Terjadi kesalahan koneksi');
    }
  };

  const handleLogout = () => {
    setCurrentUser(null);
    localStorage.removeItem('studio_session');
    setActiveTab('home');
  };

  const addMember = async (username: string, pass: string, role: 'member' | 'premium') => {
    try {
      const res = await fetch('/api/members', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password: pass, role })
      });

      if (res.ok) {
        fetchMembers();
      } else {
        const data = await res.json();
        alert(data.error || 'Gagal menambah member');
      }
    } catch (err) {
      alert('Terjadi kesalahan koneksi');
    }
  };

  const removeMember = async (username: string) => {
    try {
      const res = await fetch(`/api/members/${username}`, {
        method: 'DELETE'
      });

      if (res.ok) {
        fetchMembers();
      }
    } catch (err) {
      alert('Terjadi kesalahan koneksi');
    }
  };

  const [originalImage, setOriginalImage] = useState<HTMLImageElement | null>(null);
  const [splitPoints, setSplitPoints] = useState<number[]>([0]);
  const [panels, setPanels] = useState<PanelData[]>([]);
  const [hiddenPanels, setHiddenPanels] = useState<number[]>([]);
  const [show169Guide, setShow169Guide] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const canvasWidth = 800;

  // Handle Image Upload
  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (event) => {
        const img = new Image();
        img.onload = () => {
          setOriginalImage(img);
          setSplitPoints([0]);
          setPanels([]);
        };
        img.src = event.target?.result as string;
      };
      reader.readAsDataURL(file);
    }
  };

  // Draw Canvas
  useEffect(() => {
    if (originalImage && canvasRef.current) {
      const canvas = canvasRef.current;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        const aspectRatio = originalImage.height / originalImage.width;
        canvas.width = Math.min(originalImage.width, canvasWidth);
        canvas.height = canvas.width * aspectRatio;

        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(originalImage, 0, 0, canvas.width, canvas.height);

        ctx.strokeStyle = 'rgba(255, 0, 0, 0.8)';
        ctx.lineWidth = 3;
        ctx.setLineDash([10, 5]);

        splitPoints.forEach(y => {
          if (y > 0) {
            ctx.beginPath();
            ctx.moveTo(0, y);
            ctx.lineTo(canvas.width, y);
            ctx.stroke();
          }
        });

        if (show169Guide) {
          ctx.strokeStyle = 'rgba(16, 185, 129, 0.5)'; // emerald-500
          ctx.setLineDash([5, 5]);
          ctx.lineWidth = 2;
          const guideHeight = canvas.width * (9 / 16);
          for (let y = 0; y < canvas.height; y += guideHeight) {
            ctx.beginPath();
            ctx.moveTo(0, y + guideHeight);
            ctx.lineTo(canvas.width, y + guideHeight);
            ctx.stroke();
          }
        }
      }
      updatePanels();
    }
  }, [originalImage, splitPoints, hiddenPanels]);

  const updatePanels = () => {
    if (!originalImage || !canvasRef.current) return;
    const canvas = canvasRef.current;
    const finalPoints = [...splitPoints, canvas.height].sort((a, b) => a - b);
    const newPanels: PanelData[] = [];

    let visibleCounter = 1;
    for (let i = 0; i < finalPoints.length - 1; i++) {
      const startY = finalPoints[i];
      const endY = finalPoints[i + 1];
      const height = endY - startY;

      if (height <= 5) continue;
      if (hiddenPanels.includes(startY)) continue;

      const tempCanvas = document.createElement('canvas');
      const tempCtx = tempCanvas.getContext('2d');
      if (tempCtx) {
        tempCanvas.width = canvas.width;
        tempCanvas.height = height;
        
        const scale = originalImage.width / canvas.width;
        tempCtx.drawImage(
          originalImage,
          0, startY * scale,
          originalImage.width, height * scale,
          0, 0,
          canvas.width, height
        );

        const panelImageSrc = tempCanvas.toDataURL();
        
        // Preserve existing script and voice if possible using startY as a stable key
        const existingPanel = panels.find(p => Math.abs(p.startY - startY) < 1);
        newPanels.push({
          id: visibleCounter++,
          startY: startY,
          imageSrc: panelImageSrc,
          script: existingPanel?.script || '',
          voice: existingPanel?.voice || VOICES[0].value,
          audioUrl: existingPanel?.audioUrl || null,
          isGeneratingScript: false,
          isGeneratingAudio: false,
          error: null
        });
      }
    }
    setPanels(newPanels);
  };

  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!canvasRef.current) return;
    const rect = canvasRef.current.getBoundingClientRect();
    const y = e.clientY - rect.top;

    if (!splitPoints.includes(y)) {
      setSplitPoints(prev => [...prev, y].sort((a, b) => a - b));
    }
  };

  const resetSplits = () => {
    setSplitPoints([0]);
    setPanels([]);
    setHiddenPanels([]);
  };

  const hidePanel = (startY: number) => {
    setHiddenPanels(prev => [...prev, startY]);
  };

  const generateScript = async (panelId: number) => {
    const panel = panels.find(p => p.id === panelId);
    if (!panel) return;

    setPanels(prev => prev.map(p => p.id === panelId ? { ...p, isGeneratingScript: true, error: null } : p));

    try {
      let previousContext = "";
      if (panelId > 1) {
        const prevPanel = panels.find(p => p.id === panelId - 1);
        if (prevPanel?.script) {
          previousContext = `Cerita sebelumnya: "${prevPanel.script}"`;
        }
      }

      const prompt = `Analisis gambar panel komik ini. ${previousContext} Lanjutkan cerita dengan mendeskripsikan adegan di gambar ini dalam 1-2 kalimat dengan gaya bahasa naratif yang dramatis dan puitis untuk alur cerita video. Fokus pada aksi, ekspresi, dan suasana.`;
      
      const response = await ai.models.generateContent({
        model: 'gemini-3-flash-preview',
        contents: [
          { parts: [{ text: prompt }, { inlineData: { mimeType: "image/png", data: panel.imageSrc.split(',')[1] } }] }
        ]
      });

      const generatedText = response.text;
      setPanels(prev => prev.map(p => p.id === panelId ? { ...p, script: generatedText || '', isGeneratingScript: false } : p));
    } catch (error: any) {
      console.error("Error generating script:", error);
      setPanels(prev => prev.map(p => p.id === panelId ? { ...p, error: error.message, isGeneratingScript: false } : p));
    }
  };

  const generateAudio = async (panelId: number) => {
    const panel = panels.find(p => p.id === panelId);
    if (!panel || !panel.script.trim()) return;

    setPanels(prev => prev.map(p => p.id === panelId ? { ...p, isGeneratingAudio: true, error: null } : p));

    try {
      const response = await ai.models.generateContent({
        model: "gemini-2.5-flash-preview-tts",
        contents: [{ parts: [{ text: `Ucapkan dengan intonasi yang sesuai: ${panel.script}` }] }],
        config: {
          responseModalities: [Modality.AUDIO],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: panel.voice },
            },
          },
        },
      });

      const part = response.candidates?.[0]?.content?.parts?.[0];
      const audioData = part?.inlineData?.data;
      const mimeType = part?.inlineData?.mimeType;

      if (!audioData || !mimeType?.startsWith("audio/")) throw new Error("Respon API audio tidak valid.");
      
      const sampleRateMatch = mimeType.match(/rate=(\d+)/);
      if (!sampleRateMatch) throw new Error("Sample rate tidak ditemukan di mimeType.");
      
      const sampleRate = parseInt(sampleRateMatch[1], 10);
      const pcmData = base64ToArrayBuffer(audioData);
      const pcm16 = new Int16Array(pcmData);
      const wavBlob = pcmToWav(pcm16, 1, sampleRate);
      
      const audioUrl = URL.createObjectURL(wavBlob);
      setPanels(prev => prev.map(p => p.id === panelId ? { ...p, audioUrl, isGeneratingAudio: false } : p));
    } catch (error: any) {
      console.error("Error generating audio:", error);
      setPanels(prev => prev.map(p => p.id === panelId ? { ...p, error: error.message, isGeneratingAudio: false } : p));
    }
  };

  const [isDownloadingAll, setIsDownloadingAll] = useState(false);

  const downloadAllImages = async () => {
    if (panels.length === 0) return;
    setIsDownloadingAll(true);
    try {
      const zip = new JSZip();
      panels.forEach((panel) => {
        // Extract base64 data from the data URL
        const base64Data = panel.imageSrc.split(',')[1];
        zip.file(`panel_${panel.id}.png`, base64Data, { base64: true });
      });

      const content = await zip.generateAsync({ type: 'blob' });
      const link = document.createElement('a');
      link.href = URL.createObjectURL(content);
      link.download = 'semua_panel_komik.zip';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(link.href);
    } catch (err) {
      console.error('Error generating zip:', err);
      alert('Gagal mengunduh gambar. Silakan coba lagi.');
    } finally {
      setIsDownloadingAll(false);
    }
  };

  const exportScript = () => {
    let fullScript = `ALUR CERITA KOMIK\n=====================\n\n`;
    panels.forEach((panel) => {
      fullScript += `PANEL #${panel.id}\n`;
      fullScript += `---------------------\n`;
      fullScript += `${panel.script || '(Tidak ada naskah)'}\n\n\n`;
    });
    const blob = new Blob([fullScript], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'naskah_alur_cerita.txt';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  // Utility Functions
  const base64ToArrayBuffer = (base64: string) => {
    const binaryString = window.atob(base64);
    const len = binaryString.length;
    const bytes = new Uint8Array(len);
    for (let i = 0; i < len; i++) {
      bytes[i] = binaryString.charCodeAt(i);
    }
    return bytes.buffer;
  };

  const pcmToWav = (pcmData: Int16Array, numChannels: number, sampleRate: number) => {
    const buffer = new ArrayBuffer(44 + pcmData.length * 2);
    const view = new DataView(buffer);
    const writeString = (v: DataView, o: number, s: string) => {
      for (let i = 0; i < s.length; i++) {
        v.setUint8(o + i, s.charCodeAt(i));
      }
    };
    writeString(view, 0, 'RIFF');
    view.setUint32(4, 36 + pcmData.length * 2, true);
    writeString(view, 8, 'WAVE');
    writeString(view, 12, 'fmt ');
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true); // PCM
    view.setUint16(22, numChannels, true);
    view.setUint32(24, sampleRate, true);
    view.setUint32(28, sampleRate * numChannels * 2, true);
    view.setUint16(32, numChannels * 2, true);
    view.setUint16(34, 16, true); // 16-bit
    writeString(view, 36, 'data');
    view.setUint32(40, pcmData.length * 2, true);
    for (let i = 0; i < pcmData.length; i++) {
      view.setInt16(44 + i * 2, pcmData[i], true);
    }
    return new Blob([view], { type: 'audio/wav' });
  };

  const [extendImage, setExtendImage] = useState<string | null>(null);
  const [extendedResult, setExtendedResult] = useState<string | null>(null);
  const [isExtending, setIsExtending] = useState(false);
  const [extendPrompt, setExtendPrompt] = useState('Extend this image into a cinematic 16:9 widescreen format. Use your AI imagination to expand the background and environment naturally while maintaining the exact same art style, lighting, and characters. The final result must be a high-quality 16:9 landscape image.');

  const handleExtendUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (event) => {
        setExtendImage(event.target?.result as string);
        setExtendedResult(null);
      };
      reader.readAsDataURL(file);
    }
  };

  const processExtend = async () => {
    if (!extendImage) return;
    setIsExtending(true);
    try {
      const base64Data = extendImage.split(',')[1];
      const response = await ai.models.generateContent({
        model: 'gemini-2.5-flash-image',
        contents: {
          parts: [
            { inlineData: { data: base64Data, mimeType: 'image/png' } },
            { text: extendPrompt }
          ]
        },
        config: {
          imageConfig: {
            aspectRatio: '16:9'
          }
        }
      });

      for (const part of response.candidates[0].content.parts) {
        if (part.inlineData) {
          setExtendedResult(`data:image/png;base64,${part.inlineData.data}`);
          break;
        }
      }
    } catch (err) {
      console.error('Error extending image:', err);
      alert('Gagal memproses gambar. Pastikan gambar tidak terlalu besar dan coba lagi.');
    } finally {
      setIsExtending(false);
    }
  };

  if (!currentUser) {
    return (
      <div className="min-h-screen bg-gray-900 flex items-center justify-center p-4 font-sans">
        <div className="max-w-md w-full bg-gray-800 rounded-3xl border border-gray-700 shadow-2xl overflow-hidden">
          <div className="p-8 text-center border-b border-gray-700 bg-gray-800/50">
            <div className="w-16 h-16 bg-blue-600 rounded-2xl flex items-center justify-center mx-auto mb-4 shadow-lg shadow-blue-600/20">
              <Lock className="w-8 h-8 text-white" />
            </div>
            <h1 className="text-3xl font-bold text-white">AI Story Studio</h1>
            <p className="text-blue-400 text-xs font-medium uppercase tracking-widest mt-1">By Arif Teguh Ritsyan</p>
            <p className="text-gray-400 mt-2">Silakan login untuk mengakses tools</p>
          </div>
          
          <form onSubmit={handleLogin} className="p-8 space-y-6">
            {loginError && (
              <div className="bg-red-500/10 border border-red-500/20 text-red-400 text-sm p-3 rounded-xl text-center">
                {loginError}
              </div>
            )}
            
            <div className="space-y-2">
              <label className="text-xs font-bold text-gray-400 uppercase tracking-widest ml-1">Username</label>
              <input 
                type="text" 
                required
                value={loginForm.username}
                onChange={(e) => setLoginForm(prev => ({ ...prev, username: e.target.value }))}
                className="w-full bg-gray-900 border border-gray-700 rounded-xl p-4 text-white focus:ring-2 focus:ring-blue-500 outline-none transition-all"
                placeholder="Masukkan username..."
              />
            </div>

            <div className="space-y-2">
              <label className="text-xs font-bold text-gray-400 uppercase tracking-widest ml-1">Password</label>
              <input 
                type="password" 
                required
                value={loginForm.password}
                onChange={(e) => setLoginForm(prev => ({ ...prev, password: e.target.value }))}
                className="w-full bg-gray-900 border border-gray-700 rounded-xl p-4 text-white focus:ring-2 focus:ring-blue-500 outline-none transition-all"
                placeholder="Masukkan password..."
              />
            </div>

            <button 
              type="submit"
              className="w-full py-4 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl transition-all active:scale-95 shadow-lg shadow-blue-600/20 flex items-center justify-center space-x-2"
            >
              <span>Masuk Sekarang</span>
              <Play className="w-4 h-4" />
            </button>
          </form>
          
          <div className="p-6 bg-gray-900/50 text-center border-t border-gray-700">
            <p className="text-xs text-gray-500 italic mb-2">
              Hubungi admin untuk mendapatkan akses member.
            </p>
            <a 
              href="https://wa.me/6281234567890" 
              target="_blank" 
              rel="noopener noreferrer"
              className="text-xs text-green-500 font-bold hover:underline"
            >
              WhatsApp Admin
            </a>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-900 text-gray-100 font-sans flex flex-col md:flex-row">
      {/* Sidebar for Desktop */}
      <aside className="hidden md:flex flex-col w-64 bg-gray-800 border-r border-gray-700 h-screen sticky top-0">
        <div className="p-6 flex items-center space-x-2 border-b border-gray-700">
          <div className="w-8 h-8 bg-blue-600 rounded-lg flex items-center justify-center">
            <LayoutGrid className="w-5 h-5 text-white" />
          </div>
          <div className="flex flex-col">
            <span className="text-xl font-bold text-white tracking-tight">AI Story Studio</span>
            <span className="text-[10px] text-blue-400 font-medium uppercase tracking-wider">By Arif Teguh Ritsyan</span>
          </div>
        </div>
        
        <div className="flex-grow p-4 space-y-2">
          <button
            onClick={() => setActiveTab('home')}
            className={`w-full px-4 py-3 rounded-xl text-sm font-medium transition-all flex items-center space-x-3 ${
              activeTab === 'home' ? 'bg-blue-600 text-white shadow-lg shadow-blue-600/20' : 'text-gray-400 hover:bg-gray-700 hover:text-white'
            }`}
          >
            <HomeIcon className="w-5 h-5" />
            <span>Beranda</span>
          </button>
          <button
            onClick={() => setActiveTab('manhwa-tool')}
            className={`w-full px-4 py-3 rounded-xl text-sm font-medium transition-all flex items-center space-x-3 ${
              activeTab === 'manhwa-tool' ? 'bg-blue-600 text-white shadow-lg shadow-blue-600/20' : 'text-gray-400 hover:bg-gray-700 hover:text-white'
            }`}
          >
            <Scissors className="w-5 h-5" />
            <span>Asisten Manhwa</span>
          </button>

          {(currentUser.role === 'admin' || currentUser.role === 'premium') && (
            <button
              onClick={() => setActiveTab('extend-image')}
              className={`w-full px-4 py-3 rounded-xl text-sm font-medium transition-all flex items-center space-x-3 ${
                activeTab === 'extend-image' ? 'bg-blue-600 text-white shadow-lg shadow-blue-600/20' : 'text-gray-400 hover:bg-gray-700 hover:text-white'
              }`}
            >
              <Maximize2 className="w-5 h-5" />
              <span>Extend Gambar</span>
            </button>
          )}

          {currentUser.role === 'admin' && (
            <button
              onClick={() => setActiveTab('admin')}
              className={`w-full px-4 py-3 rounded-xl text-sm font-medium transition-all flex items-center space-x-3 ${
                activeTab === 'admin' ? 'bg-blue-600 text-white shadow-lg shadow-blue-600/20' : 'text-gray-400 hover:bg-gray-700 hover:text-white'
              }`}
            >
              <Users className="w-5 h-5" />
              <span>Manajemen Member</span>
            </button>
          )}
        </div>

        <div className="p-4 border-t border-gray-700 space-y-2">
          <div className="px-4 py-2 bg-gray-900/50 rounded-xl border border-gray-700 mb-2">
            <p className="text-[10px] text-gray-500 uppercase font-bold tracking-widest">Logged in as</p>
            <p className="text-sm font-bold text-blue-400 truncate">{currentUser.username}</p>
          </div>
          <button className="w-full px-4 py-3 rounded-xl text-sm font-medium text-gray-400 hover:bg-gray-700 hover:text-white transition-all flex items-center space-x-3">
            <Settings className="w-5 h-5" />
            <span>Pengaturan</span>
          </button>
          <button 
            onClick={handleLogout}
            className="w-full px-4 py-3 rounded-xl text-sm font-medium text-red-400 hover:bg-red-500/10 transition-all flex items-center space-x-3"
          >
            <LogOut className="w-5 h-5" />
            <span>Keluar</span>
          </button>
        </div>
      </aside>

      {/* Mobile Header */}
      <div className="md:hidden bg-gray-800 border-b border-gray-700 p-4 flex items-center justify-between">
        <div className="flex items-center space-x-2">
          <div className="w-8 h-8 bg-blue-600 rounded-lg flex items-center justify-center">
            <LayoutGrid className="w-5 h-5 text-white" />
          </div>
          <div className="flex flex-col">
            <span className="text-lg font-bold text-white tracking-tight">AI Story Studio</span>
            <span className="text-[10px] text-blue-400 font-medium uppercase tracking-wider">By Arif Teguh Ritsyan</span>
          </div>
        </div>
        <button className="p-2 text-gray-400 hover:text-white transition-colors">
          <Settings className="w-5 h-5" />
        </button>
      </div>

      <div className="flex-grow flex flex-col overflow-y-auto">
        <div className="flex-grow p-4 md:p-8">
          <div className="max-w-6xl mx-auto">
            {activeTab === 'home' ? (
              <div className="space-y-12 py-8">
                <header className="text-center space-y-4">
                  <h1 className="text-5xl md:text-6xl font-extrabold text-white tracking-tight">
                    Selamat Datang di <span className="text-blue-500">AI Story Studio</span>
                  </h1>
                  <p className="text-blue-400 font-bold tracking-[0.2em] uppercase text-sm">By Arif Teguh Ritsyan</p>
                  <p className="text-xl text-gray-400 max-w-2xl mx-auto font-light">
                    Platform kreatif bertenaga AI untuk membantu kreator konten, penulis, dan penggemar komik mewujudkan imajinasi mereka.
                  </p>
                </header>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
                  <div 
                    onClick={() => setActiveTab('manhwa-tool')}
                    className="bg-gray-800 p-8 rounded-3xl border border-gray-700 hover:border-blue-500 transition-all cursor-pointer group shadow-xl"
                  >
                    <div className="w-14 h-14 bg-blue-500/10 rounded-2xl flex items-center justify-center mb-6 group-hover:scale-110 transition-transform">
                      <Scissors className="w-8 h-8 text-blue-500" />
                    </div>
                    <h3 className="text-2xl font-bold text-white mb-3">Asisten Alur Cerita Manhwa</h3>
                    <p className="text-gray-400 mb-6">
                      Potong panel komik secara otomatis, buat naskah narasi dramatis, dan hasilkan voiceover profesional dalam hitungan detik.
                    </p>
                    <div className="flex items-center text-blue-500 font-semibold">
                      <span>Mulai Sekarang</span>
                      <Play className="w-4 h-4 ml-2" />
                    </div>
                  </div>

                  {(currentUser.role === 'admin' || currentUser.role === 'premium') && (
                    <div 
                      onClick={() => setActiveTab('extend-image')}
                      className="bg-gray-800 p-8 rounded-3xl border border-gray-700 hover:border-blue-500 transition-all cursor-pointer group shadow-xl"
                    >
                      <div className="w-14 h-14 bg-emerald-500/10 rounded-2xl flex items-center justify-center mb-6 group-hover:scale-110 transition-transform">
                        <Maximize2 className="w-8 h-8 text-emerald-500" />
                      </div>
                      <h3 className="text-2xl font-bold text-white mb-3">Extend Gambar AI (16:9)</h3>
                      <p className="text-gray-400 mb-6">
                        Perluas area gambar Anda ke rasio 16:9 menggunakan AI untuk mendapatkan komposisi sinematik yang lebih luas.
                      </p>
                      <div className="flex items-center text-emerald-500 font-semibold">
                        <span>Coba Fitur</span>
                        <Play className="w-4 h-4 ml-2" />
                      </div>
                    </div>
                  )}

                  {currentUser.role === 'admin' && (
                    <div 
                      onClick={() => setActiveTab('admin')}
                      className="bg-gray-800 p-8 rounded-3xl border border-gray-700 hover:border-blue-500 transition-all cursor-pointer group shadow-xl"
                    >
                      <div className="w-14 h-14 bg-blue-600/10 rounded-2xl flex items-center justify-center mb-6 group-hover:scale-110 transition-transform">
                        <Users className="w-8 h-8 text-blue-500" />
                      </div>
                      <h3 className="text-2xl font-bold text-white mb-3">Manajemen Member</h3>
                      <p className="text-gray-400 mb-6">
                        Kelola akun pengguna, tambahkan member baru, dan atur hak akses (Role) mereka.
                      </p>
                      <div className="flex items-center text-blue-500 font-semibold">
                        <span>Kelola Sekarang</span>
                        <Play className="w-4 h-4 ml-2" />
                      </div>
                    </div>
                  )}

                  <div className="bg-gray-800 p-8 rounded-3xl border border-gray-700 opacity-50 relative overflow-hidden">
                    <div className="w-14 h-14 bg-violet-500/10 rounded-2xl flex items-center justify-center mb-6">
                      <FileText className="w-8 h-8 text-violet-500" />
                    </div>
                    <h3 className="text-2xl font-bold text-white mb-3">Generator Skrip Video (Segera)</h3>
                    <p className="text-gray-400 mb-6">
                      Fitur baru untuk membantu Anda membuat skrip video pendek (TikTok/Reels) dari ide cerita sederhana.
                    </p>
                    <div className="absolute top-4 right-4 bg-violet-600 text-white text-[10px] font-bold px-2 py-1 rounded-full uppercase tracking-widest">
                      Coming Soon
                    </div>
                  </div>
                </div>

                <section className="bg-blue-600/10 border border-blue-500/20 p-8 rounded-3xl">
                  <div className="flex items-start space-x-4">
                    <Info className="w-6 h-6 text-blue-500 mt-1" />
                    <div>
                      <h4 className="text-lg font-bold text-white mb-2">Tentang Platform</h4>
                      <p className="text-gray-400 text-sm leading-relaxed">
                        AI Story Studio dirancang untuk mempercepat workflow produksi konten berbasis cerita. Dengan integrasi Gemini AI terbaru, kami membantu Anda menghemat waktu berjam-jam dalam proses penulisan dan penyuntingan.
                      </p>
                    </div>
                  </div>
                </section>
              </div>
            ) : activeTab === 'manhwa-tool' ? (
              <>
                <header className="text-center mb-12">
                  <h1 className="text-4xl md:text-5xl font-bold text-white mb-4 tracking-tight">
                    Asisten Alur Cerita Manhwa & Manga
                  </h1>
                  <p className="text-xl text-gray-400 font-light">
                    Ubah gambar komik menjadi naskah narasi dan voiceover secara otomatis.
                  </p>
                </header>

                <main className="space-y-12">
                  {/* Step 1: Upload */}
                  <section className="bg-gray-800 p-8 rounded-2xl border border-gray-700 shadow-xl text-center">
                    <div className="flex flex-col items-center justify-center space-y-4">
                      <div className="p-4 bg-blue-500/10 rounded-full">
                        <Upload className="w-8 h-8 text-blue-500" />
                      </div>
                      <h2 className="text-2xl font-semibold text-white">Langkah 1: Unggah Gambar Komik</h2>
                      <p className="text-gray-400 max-w-md mx-auto">
                        Pilih satu halaman komik atau webtoon untuk mulai memproses panel.
                      </p>
                      <button 
                        onClick={() => fileInputRef.current?.click()}
                        className="mt-4 px-8 py-3 bg-blue-600 hover:bg-blue-700 text-white font-semibold rounded-xl transition-all active:scale-95 shadow-lg shadow-blue-600/20"
                      >
                        Pilih File Gambar
                      </button>
                      <input 
                        type="file" 
                        ref={fileInputRef}
                        onChange={handleImageUpload}
                        accept="image/*" 
                        className="hidden"
                      />
                    </div>
                  </section>

                  {/* Step 2: Splitter */}
                  {originalImage && (
                    <section className="bg-gray-800 p-8 rounded-2xl border border-gray-700 shadow-xl">
                      <div className="flex flex-col items-center space-y-6">
                        <div className="flex items-center space-x-3">
                          <Scissors className="w-6 h-6 text-blue-500" />
                          <h2 className="text-2xl font-semibold text-white">Langkah 2: Potong Panel</h2>
                        </div>
                        <p className="text-gray-400 text-center max-w-2xl">
                          Klik pada gambar di bawah untuk menandai batas antar panel. Garis merah putus-putus menunjukkan tempat gambar akan dipotong.
                        </p>
                        <div className="flex space-x-4">
                          <button 
                            onClick={resetSplits}
                            className="px-6 py-2 bg-gray-700 hover:bg-gray-600 text-white font-medium rounded-lg transition-colors"
                          >
                            Reset Potongan
                          </button>
                          <button 
                            onClick={() => setShow169Guide(!show169Guide)}
                            className={`px-6 py-2 rounded-lg font-medium transition-all flex items-center space-x-2 ${
                              show169Guide ? 'bg-emerald-600 text-white' : 'bg-gray-700 text-gray-300 hover:bg-gray-600'
                            }`}
                          >
                            <Maximize2 className="w-4 h-4" />
                            <span>Panduan 16:9 {show169Guide ? 'ON' : 'OFF'}</span>
                          </button>
                        </div>
                        <div className="relative group">
                          <canvas 
                            ref={canvasRef}
                            onClick={handleCanvasClick}
                            className="cursor-crosshair rounded-xl border-2 border-dashed border-gray-600 hover:border-blue-500 transition-colors shadow-2xl"
                          />
                          <div className="absolute top-4 right-4 bg-black/50 backdrop-blur-md px-3 py-1 rounded-full text-xs text-white opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none">
                            Klik untuk memotong
                          </div>
                        </div>
                      </div>
                    </section>
                  )}

                  {/* Step 3: Scripting */}
                  {panels.length > 0 && (
                    <section className="space-y-8">
                      <div className="flex items-center justify-center space-x-3">
                        <FileText className="w-6 h-6 text-blue-500" />
                        <h2 className="text-2xl font-semibold text-white">Langkah 3: Tulis Naskah & VO</h2>
                      </div>
                      
                      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
                        {panels.map((panel, index) => (
                          <div key={panel.id} className="bg-gray-800 rounded-2xl border border-gray-700 overflow-hidden flex flex-col hover:shadow-2xl hover:shadow-blue-500/10 transition-all group">
                            <div className="relative">
                              <img 
                                src={panel.imageSrc} 
                                alt={`Panel ${panel.id}`} 
                                className="w-full h-auto object-cover border-b border-gray-700"
                              />
                              <div className="absolute top-3 left-3 bg-blue-600 text-white text-xs font-bold px-3 py-1 rounded-full shadow-lg">
                                Panel #{panel.id}
                              </div>
                            </div>
                            
                            <div className="p-5 flex-grow flex flex-col space-y-4">
                              <div className="flex justify-between items-center">
                                <a 
                                  href={panel.imageSrc} 
                                  download={`panel_${panel.id}.png`}
                                  className="text-xs text-gray-400 hover:text-blue-400 flex items-center space-x-1"
                                >
                                  <Download className="w-3 h-3" />
                                  <span>Unduh Gambar</span>
                                </a>
                                <button 
                                  onClick={() => hidePanel(panel.startY)}
                                  className="text-xs text-red-400 hover:text-red-300 flex items-center space-x-1"
                                >
                                  <Trash2 className="w-3 h-3" />
                                  <span>Hapus Panel</span>
                                </button>
                              </div>

                              <textarea 
                                value={panel.script}
                                onChange={(e) => setPanels(prev => prev.map(p => p.id === panel.id ? { ...p, script: e.target.value } : p))}
                                placeholder="Tulis naskah atau klik tombol di bawah..."
                                className="w-full bg-gray-900 border border-gray-700 rounded-xl p-3 text-sm text-gray-200 focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none transition-all resize-none min-h-[120px]"
                              />

                              <button 
                                onClick={() => generateScript(panel.id)}
                                disabled={panel.isGeneratingScript}
                                className="w-full py-2.5 bg-violet-600 hover:bg-violet-700 disabled:bg-gray-700 text-white text-sm font-semibold rounded-xl transition-all flex items-center justify-center space-x-2"
                              >
                                {panel.isGeneratingScript ? (
                                  <Loader2 className="w-4 h-4 animate-spin" />
                                ) : (
                                  <Scissors className="w-4 h-4" />
                                )}
                                <span>{panel.isGeneratingScript ? 'Membuat...' : 'Buat Naskah Otomatis'}</span>
                              </button>

                              <div className="pt-4 border-t border-gray-700 flex flex-col space-y-3">
                                <div className="flex items-center space-x-2">
                                  <select 
                                    value={panel.voice}
                                    onChange={(e) => setPanels(prev => prev.map(p => p.id === panel.id ? { ...p, voice: e.target.value } : p))}
                                    className="flex-grow bg-gray-900 border border-gray-700 rounded-lg p-2 text-xs text-gray-300 outline-none focus:ring-1 focus:ring-blue-500"
                                  >
                                    {VOICES.map(v => (
                                      <option key={v.value} value={v.value}>{v.name}</option>
                                    ))}
                                  </select>
                                  <button 
                                    onClick={() => generateAudio(panel.id)}
                                    disabled={panel.isGeneratingAudio || !panel.script.trim()}
                                    className="p-2 bg-blue-600 hover:bg-blue-700 disabled:bg-gray-700 text-white rounded-lg transition-all"
                                  >
                                    {panel.isGeneratingAudio ? (
                                      <Loader2 className="w-4 h-4 animate-spin" />
                                    ) : (
                                      <Volume2 className="w-4 h-4" />
                                    )}
                                  </button>
                                </div>

                                {panel.audioUrl && (
                                  <audio controls src={panel.audioUrl} className="w-full h-8" />
                                )}

                                {panel.error && (
                                  <p className="text-red-400 text-[10px] text-center italic">
                                    {panel.error}
                                  </p>
                                )}
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    </section>
                  )}

                  {/* Step 4: Export */}
                  {panels.length > 0 && (
                    <section className="bg-gray-800 p-8 rounded-2xl border border-gray-700 shadow-xl text-center">
                      <h2 className="text-2xl font-semibold text-white mb-6">Langkah 4: Ekspor Hasil</h2>
                      <div className="flex flex-col md:flex-row items-center justify-center gap-4">
                        <button 
                          onClick={exportScript}
                          className="w-full md:w-auto px-8 py-4 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl transition-all active:scale-95 shadow-lg shadow-emerald-600/20 flex items-center justify-center space-x-3"
                        >
                          <Download className="w-6 h-6" />
                          <span>Unduh File Naskah (.txt)</span>
                        </button>
                        
                        <button 
                          onClick={downloadAllImages}
                          disabled={isDownloadingAll}
                          className="w-full md:w-auto px-8 py-4 bg-blue-600 hover:bg-blue-700 disabled:bg-gray-700 text-white font-bold rounded-xl transition-all active:scale-95 shadow-lg shadow-blue-600/20 flex items-center justify-center space-x-3"
                        >
                          {isDownloadingAll ? (
                            <Loader2 className="w-6 h-6 animate-spin" />
                          ) : (
                            <Images className="w-6 h-6" />
                          )}
                          <span>{isDownloadingAll ? 'Menyiapkan ZIP...' : 'Unduh Semua Gambar (ZIP)'}</span>
                        </button>
                      </div>
                    </section>
                  )}
                </main>
              </>
            ) : activeTab === 'extend-image' ? (
              <div className="space-y-12 py-8">
                <header className="text-center space-y-4">
                  <h1 className="text-4xl md:text-5xl font-bold text-white tracking-tight">
                    Extend Gambar AI <span className="text-emerald-500">(16:9)</span>
                  </h1>
                  <p className="text-xl text-gray-400 max-w-2xl mx-auto font-light">
                    Optimalkan gambar Anda untuk format sinematik 16:9.
                  </p>
                </header>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-12">
                  <section className="space-y-6">
                    <div className="bg-gray-800 p-8 rounded-3xl border border-gray-700 shadow-xl text-center">
                      <div className="flex flex-col items-center justify-center space-y-4">
                        <div className="p-4 bg-emerald-500/10 rounded-full">
                          <Maximize2 className="w-8 h-8 text-emerald-500" />
                        </div>
                        <h2 className="text-2xl font-semibold text-white">Unggah Gambar</h2>
                        <p className="text-gray-400 text-sm">
                          Unggah gambar yang ingin Anda perluas areanya.
                        </p>
                        <button 
                          onClick={() => document.getElementById('extend-upload')?.click()}
                          className="mt-4 px-8 py-3 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold rounded-xl transition-all active:scale-95 shadow-lg shadow-emerald-600/20"
                        >
                          Pilih Gambar
                        </button>
                        <input 
                          type="file" 
                          id="extend-upload"
                          onChange={handleExtendUpload}
                          accept="image/*" 
                          className="hidden"
                        />
                      </div>
                    </div>

                    {extendImage && (
                      <div className="bg-gray-800 p-6 rounded-3xl border border-gray-700 space-y-4">
                        <h3 className="text-lg font-semibold text-white">Instruksi Perluasan</h3>
                        <textarea 
                          value={extendPrompt}
                          onChange={(e) => setExtendPrompt(e.target.value)}
                          className="w-full bg-gray-900 border border-gray-700 rounded-xl p-4 text-sm text-gray-200 focus:ring-2 focus:ring-emerald-500 focus:border-transparent outline-none transition-all resize-none min-h-[100px]"
                          placeholder="Contoh: Perluas gambar ini ke kanan dengan pemandangan gunung yang sama..."
                        />
                        <button 
                          onClick={processExtend}
                          disabled={isExtending}
                          className="w-full py-4 bg-emerald-600 hover:bg-emerald-700 disabled:bg-gray-700 text-white font-bold rounded-xl transition-all flex items-center justify-center space-x-3"
                        >
                          {isExtending ? (
                            <Loader2 className="w-6 h-6 animate-spin" />
                          ) : (
                            <Maximize2 className="w-6 h-6" />
                          )}
                          <span>{isExtending ? 'Sedang Memproses...' : 'Proses Extend Gambar'}</span>
                        </button>
                      </div>
                    )}
                  </section>

                  <section className="space-y-6">
                    <div className="bg-gray-800 p-4 rounded-3xl border border-gray-700 min-h-[400px] flex flex-col items-center justify-center relative overflow-hidden">
                      <div className="absolute top-4 left-4 bg-emerald-500/20 text-emerald-500 text-[10px] font-bold px-2 py-1 rounded border border-emerald-500/30 z-10">
                        TARGET RATIO: 16:9
                      </div>
                      {!extendImage && !extendedResult && (
                        <div className="text-center text-gray-500">
                          <Images className="w-16 h-16 mx-auto mb-4 opacity-20" />
                          <p>Hasil akan muncul di sini</p>
                        </div>
                      )}
                      
                      {extendImage && !extendedResult && !isExtending && (
                        <div className="space-y-4 text-center">
                          <p className="text-xs text-gray-500 uppercase tracking-widest">Preview Input</p>
                          <img src={extendImage} alt="Input" className="max-w-full max-h-[500px] rounded-xl shadow-2xl" />
                        </div>
                      )}

                      {isExtending && (
                        <div className="text-center space-y-4">
                          <Loader2 className="w-12 h-12 text-emerald-500 animate-spin mx-auto" />
                          <p className="text-emerald-500 font-medium animate-pulse">AI sedang melukis area baru...</p>
                        </div>
                      )}

                      {extendedResult && (
                        <div className="space-y-4 text-center w-full">
                          <p className="text-xs text-emerald-500 font-bold uppercase tracking-widest">Hasil Perluasan AI</p>
                          <img src={extendedResult} alt="Result" className="max-w-full max-h-[500px] rounded-xl shadow-2xl mx-auto" />
                          <a 
                            href={extendedResult} 
                            download="extended_image.png"
                            className="inline-flex items-center space-x-2 px-6 py-2 bg-gray-700 hover:bg-gray-600 text-white rounded-lg transition-all text-sm"
                          >
                            <Download className="w-4 h-4" />
                            <span>Unduh Hasil</span>
                          </a>
                        </div>
                      )}
                    </div>
                  </section>
                </div>
              </div>
            ) : (
              <div className="space-y-12 py-8">
                <header className="text-center space-y-4">
                  <div className="w-20 h-20 bg-blue-600/10 rounded-3xl flex items-center justify-center mx-auto mb-6">
                    <ShieldCheck className="w-12 h-12 text-blue-500" />
                  </div>
                  <h1 className="text-4xl md:text-5xl font-bold text-white tracking-tight">
                    Manajemen Member
                  </h1>
                  <p className="text-xl text-gray-400 max-w-2xl mx-auto font-light">
                    Kelola akses pengguna yang diizinkan menggunakan platform.
                  </p>
                </header>

                <div className="max-w-4xl mx-auto grid grid-cols-1 md:grid-cols-3 gap-8">
                  <div className="md:col-span-1 bg-gray-800 p-8 rounded-3xl border border-gray-700 shadow-xl h-fit">
                    <h3 className="text-xl font-bold text-white mb-6 flex items-center space-x-2">
                      <UserPlus className="w-5 h-5 text-blue-500" />
                      <span>Tambah Member</span>
                    </h3>
                    <form 
                      onSubmit={(e) => {
                        e.preventDefault();
                        const form = e.target as HTMLFormElement;
                        const user = (form.elements.namedItem('username') as HTMLInputElement).value;
                        const pass = (form.elements.namedItem('password') as HTMLInputElement).value;
                        const role = (form.elements.namedItem('role') as HTMLSelectElement).value as 'member' | 'premium';
                        addMember(user, pass, role);
                        form.reset();
                      }}
                      className="space-y-4"
                    >
                      <div className="space-y-1">
                        <label className="text-[10px] font-bold text-gray-500 uppercase tracking-widest">Username</label>
                        <input name="username" required className="w-full bg-gray-900 border border-gray-700 rounded-xl p-3 text-sm text-white outline-none focus:ring-1 focus:ring-blue-500" placeholder="Username baru..." />
                      </div>
                      <div className="space-y-1">
                        <label className="text-[10px] font-bold text-gray-500 uppercase tracking-widest">Password</label>
                        <input name="password" type="password" required className="w-full bg-gray-900 border border-gray-700 rounded-xl p-3 text-sm text-white outline-none focus:ring-1 focus:ring-blue-500" placeholder="Password..." />
                      </div>
                      <div className="space-y-1">
                        <label className="text-[10px] font-bold text-gray-500 uppercase tracking-widest">Role / Akses</label>
                        <select name="role" className="w-full bg-gray-900 border border-gray-700 rounded-xl p-3 text-sm text-white outline-none focus:ring-1 focus:ring-blue-500">
                          <option value="member">Member (Manhwa Tool Saja)</option>
                          <option value="premium">Premium (Manhwa + Extend)</option>
                        </select>
                      </div>
                      <button type="submit" className="w-full py-3 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl transition-all">
                        Simpan Member
                      </button>
                    </form>
                  </div>

                  <div className="md:col-span-2 bg-gray-800 p-8 rounded-3xl border border-gray-700 shadow-xl">
                    <h3 className="text-xl font-bold text-white mb-6 flex items-center space-x-2">
                      <Users className="w-5 h-5 text-blue-500" />
                      <span>Daftar Member Aktif ({members.length})</span>
                    </h3>
                    
                    {members.length === 0 ? (
                      <div className="text-center py-12 border-2 border-dashed border-gray-700 rounded-2xl">
                        <p className="text-gray-500 italic">Belum ada member yang terdaftar.</p>
                      </div>
                    ) : (
                      <div className="space-y-3">
                        {members.map((m) => (
                          <div key={m.username} className="flex items-center justify-between p-4 bg-gray-900/50 rounded-2xl border border-gray-700 hover:border-gray-600 transition-all">
                            <div className="flex items-center space-x-4">
                              <div className="w-10 h-10 bg-gray-800 rounded-xl flex items-center justify-center">
                                <Users className="w-5 h-5 text-gray-400" />
                              </div>
                              <div>
                                <div className="flex items-center space-x-2">
                                  <p className="text-white font-bold">{m.username}</p>
                                  <span className={`text-[8px] px-1.5 py-0.5 rounded font-bold uppercase ${
                                    m.role === 'premium' ? 'bg-emerald-500/20 text-emerald-500 border border-emerald-500/30' : 'bg-blue-500/20 text-blue-500 border border-blue-500/30'
                                  }`}>
                                    {m.role}
                                  </span>
                                </div>
                                <p className="text-[10px] text-gray-500 font-mono">PASS: {m.pass.replace(/./g, '*')}</p>
                              </div>
                            </div>
                            <button 
                              onClick={() => removeMember(m.username)}
                              className="p-2 text-red-400 hover:bg-red-500/10 rounded-lg transition-all"
                            >
                              <UserMinus className="w-5 h-5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Mobile Navigation (Bottom) */}
        <div className="md:hidden bg-gray-800 border-t border-gray-700 flex justify-around p-2 sticky bottom-0 z-50">
          <button
            onClick={() => setActiveTab('home')}
            className={`flex flex-col items-center p-2 rounded-lg transition-colors ${
              activeTab === 'home' ? 'text-blue-500 bg-gray-900' : 'text-gray-400'
            }`}
          >
            <HomeIcon className="w-5 h-5" />
            <span className="text-[10px] mt-1">Beranda</span>
          </button>
          <button
            onClick={() => setActiveTab('manhwa-tool')}
            className={`flex flex-col items-center p-2 rounded-lg transition-colors ${
              activeTab === 'manhwa-tool' ? 'text-blue-500 bg-gray-900' : 'text-gray-400'
            }`}
          >
            <Scissors className="w-5 h-5" />
            <span className="text-[10px] mt-1">Manhwa</span>
          </button>
          {(currentUser.role === 'admin' || currentUser.role === 'premium') && (
            <button
              onClick={() => setActiveTab('extend-image')}
              className={`flex flex-col items-center p-2 rounded-lg transition-colors ${
                activeTab === 'extend-image' ? 'text-blue-500 bg-gray-900' : 'text-gray-400'
              }`}
            >
              <Maximize2 className="w-5 h-5" />
              <span className="text-[10px] mt-1">Extend</span>
            </button>
          )}
          {currentUser.role === 'admin' && (
            <button
              onClick={() => setActiveTab('admin')}
              className={`flex flex-col items-center p-2 rounded-lg transition-colors ${
                activeTab === 'admin' ? 'text-blue-500 bg-gray-900' : 'text-gray-400'
              }`}
            >
              <Users className="w-5 h-5" />
              <span className="text-[10px] mt-1">Admin</span>
            </button>
          )}
          <button
            onClick={handleLogout}
            className="flex flex-col items-center p-2 rounded-lg text-red-400"
          >
            <LogOut className="w-5 h-5" />
            <span className="text-[10px] mt-1">Keluar</span>
          </button>
        </div>

        <footer className="text-center text-gray-500 text-sm py-8 border-t border-gray-800 flex flex-col items-center space-y-4">
          <p>© 2026 AI Story Studio • Ditenagai oleh Gemini AI</p>
          <a 
            href="https://wa.me/6281234567890" 
            target="_blank" 
            rel="noopener noreferrer"
            className="flex items-center space-x-2 bg-green-600/10 text-green-500 px-4 py-2 rounded-full border border-green-600/20 hover:bg-green-600/20 transition-all"
          >
            <Volume2 className="w-4 h-4" />
            <span className="font-bold">Hubungi Admin (WhatsApp)</span>
          </a>
        </footer>
      </div>
    </div>
  );
}
