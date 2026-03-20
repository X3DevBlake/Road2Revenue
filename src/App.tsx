import React, { useState, useEffect, useRef, useCallback } from 'react';
import { 
  signInWithPopup,
  GoogleAuthProvider,
  onAuthStateChanged 
} from 'firebase/auth';
import { 
  collection, 
  doc, 
  setDoc, 
  deleteDoc, 
  onSnapshot,
  getDocFromServer
} from 'firebase/firestore';
import { auth, db } from './firebase';
import { motion, AnimatePresence } from 'motion/react';
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, BarChart, Bar, Legend } from 'recharts';

// Operation types for error handling
enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId: string | undefined;
    email: string | null | undefined;
    emailVerified: boolean | undefined;
    isAnonymous: boolean | undefined;
    tenantId: string | null | undefined;
    providerInfo: {
      providerId: string;
      displayName: string | null;
      email: string | null;
      photoUrl: string | null;
    }[];
  }
}

function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null) {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo: auth.currentUser?.providerData.map(provider => ({
        providerId: provider.providerId,
        displayName: provider.displayName,
        email: provider.email,
        photoUrl: provider.photoURL
      })) || []
    },
    operationType,
    path
  }
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  
  // User-friendly error messages
  let userMessage = "An unexpected error occurred. Please try again.";
  if (errInfo.error.includes("permission-denied")) {
    userMessage = "You don't have permission to perform this action.";
  } else if (errInfo.error.includes("unavailable")) {
    userMessage = "The service is temporarily unavailable. Retrying...";
  } else if (errInfo.error.includes("not-found")) {
    userMessage = "The requested resource was not found.";
  }

  // Dispatch a custom event for the UI to show a toast
  window.dispatchEvent(new CustomEvent('app-error', { detail: userMessage }));
  
  throw new Error(JSON.stringify(errInfo));
}

const Toast = () => {
  const [message, setMessage] = useState<string | null>(null);
  const [type, setType] = useState<'error' | 'success'>('success');

  useEffect(() => {
    const handleError = (e: any) => {
      setMessage(e.detail);
      setType('error');
      setTimeout(() => setMessage(null), 5000);
    };
    const handleSuccess = (e: any) => {
      setMessage(e.detail);
      setType('success');
      setTimeout(() => setMessage(null), 3000);
    };

    window.addEventListener('app-error', handleError);
    window.addEventListener('app-success', handleSuccess);
    return () => {
      window.removeEventListener('app-error', handleError);
      window.removeEventListener('app-success', handleSuccess);
    };
  }, []);

  if (!message) return null;

  return (
    <motion.div 
      initial={{ opacity: 0, y: 50, scale: 0.9 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: 20, scale: 0.9 }}
      className={`fixed bottom-8 left-1/2 -translate-x-1/2 z-[100] px-6 py-3 rounded-xl border backdrop-blur-xl shadow-2xl flex items-center gap-3 ${
        type === 'error' 
          ? 'bg-rose-500/20 border-rose-500/50 text-rose-200 shadow-rose-500/20' 
          : 'bg-emerald-500/20 border-emerald-500/50 text-emerald-200 shadow-emerald-500/20'
      }`}
    >
      <div className={`p-1 rounded-full ${type === 'error' ? 'bg-rose-500/20' : 'bg-emerald-500/20'}`}>
        {type === 'error' ? <FourDIcon type="timer" className="w-4 h-4" /> : <FourDIcon type="timer" className="w-4 h-4 rotate-180" />}
      </div>
      <span className="font-bold tracking-wide">{message}</span>
    </motion.div>
  );
};

// Parsed Data from Registry
const registryData = [
  { id: 1, dog: "Coco", parent: "Kim Howard", email: "kimcosta895@yahoo.com", phone: "8505103105", status: "Passed and Not Enrolled" },
  { id: 2, dog: "Lando", parent: "Ryan Flannery", email: "ryanflannery13@gmail.com", phone: "N/A", status: "Passed and Not Enrolled" },
  { id: 3, dog: "Kash", parent: "Teresa Bullock", email: "teresamariebullock@gmail.com", phone: "N/A", status: "Passed and Not Enrolled" },
  { id: 4, dog: "Lizzie", parent: "Amy Kirsch", email: "amylkirsch@gmail.com", phone: "N/A", status: "Passed and Not Enrolled" },
  { id: 5, dog: "Charlie", parent: "Amy Kirsch", email: "wendy@galelectronics.com", phone: "4045671715", status: "Passed and Not Enrolled" },
  { id: 6, dog: "Wrangler", parent: "Ashley Vanburen", email: "ashleyvbgrant@gmail.com", phone: "6786443354", status: "Passed and Not Enrolled" },
  { id: 7, dog: "Kosmo", parent: "Mark Kinzie", email: "markkinzie@gmail.com", phone: "4706041484", status: "Passed and Not Enrolled" },
  { id: 8, dog: "Duke Knight", parent: "Adrienne Knight", email: "knight_adrienne64@yahoo.com", phone: "N/A", status: "Passed and Not Enrolled" },
  { id: 9, dog: "Tofu", parent: "Xiao Jie", email: "jiexiao@gmail.com", phone: "N/A", status: "Passed and Not Enrolled" },
  { id: 10, dog: "Trinity", parent: "Avery Foster", email: "agfoster9@hotmail.com", phone: "+1(678) 708-9414", status: "Passed and Not Enrolled" },
  { id: 11, dog: "Nala", parent: "Nina Hickland", email: "hickland@gmail.com", phone: "7082612650", status: "Passed and Not Enrolled" },
  { id: 12, dog: "Anni", parent: "Kelly Mccaig", email: "kellycampamella@gmail.com", phone: "N/A", status: "Passed and Not Enrolled" },
  { id: 13, dog: "Hank", parent: "Ashley Vanburen", email: "ashleyvbgrant@gmail.com", phone: "6786443354", status: "Passed and Not Enrolled" },
  { id: 14, dog: "Bear", parent: "Ashley Vanburen", email: "ashleyvbgrant@gmail.com", phone: "6786443354", status: "Passed and Not Enrolled" },
  { id: 15, dog: "Moo", parent: "Didi Bibi", email: "didibibin@gmail.com", phone: "N/A", status: "Passed and Not Enrolled" },
  { id: 16, dog: "Ruby", parent: "Mark King", email: "bethpfohl@gmail.com", phone: "7705920021", status: "Passed and Not Enrolled" },
  { id: 17, dog: "Rosie", parent: "Brooke Fleming", email: "brookfleming@gmail.com", phone: "4043107635", status: "Passed and Not Enrolled" },
  { id: 18, dog: "Milo", parent: "Bob Clark", email: "laurenrosnow@yahoo.com", phone: "6787079740", status: "Passed and Not Enrolled" },
  { id: 19, dog: "Pote", parent: "Symone Hamilton", email: "symone.hamilton24@gmail.com", phone: "6145637127", status: "Passed and Not Enrolled" },
  { id: 20, dog: "Rosie 2", parent: "Yordanos Haile", email: "brookfleming@gmail.com", phone: "4043107635", status: "Passed and Not Enrolled" },
  { id: 21, dog: "Rocky", parent: "Lovely Houser", email: "arpage01@gmail.com", phone: "7576194239", status: "Passed and Not Enrolled" },
  { id: 22, dog: "Willow", parent: "Joey Capelouto", email: "jcapelouto@gmail.com", phone: "4043078323", status: "Passed and Not Enrolled" },
  { id: 23, dog: "Kyle", parent: "Jonava Johnson", email: "jjohnson0813@comcast.net", phone: "N/A", status: "Passed and Not Enrolled" },
  { id: 24, dog: "Halo", parent: "Ashaunti Gordon", email: "ashauntigordon@gmail.com", phone: "N/A", status: "Need a Follow Up" },
  { id: 25, dog: "Rocco", parent: "Nicole Ferguson", email: "N/A", phone: "N/A", status: "Unknown" },
  { id: 26, dog: "Sophie", parent: "Sara Phillips", email: "N/A", phone: "N/A", status: "Unknown" },
  { id: 27, dog: "Capri", parent: "Aniyah Okafor", email: "N/A", phone: "N/A", status: "Unknown" },
  { id: 28, dog: "Toby", parent: "Tanya bhimani", email: "cebranch@gmail.com", phone: "4046977644", status: "Unknown" },
  { id: 29, dog: "Lucy", parent: "Alyson Haugland", email: "laura@hackemeyer.com", phone: "4049326199", status: "Need a Follow Up" },
  { id: 30, dog: "Blaze", parent: "Audria Walters", email: "N/A", phone: "N/A", status: "Unknown" },
  { id: 31, dog: "Cassius", parent: "Casey Whitehead", email: "david@littlesfamily.org", phone: "+19173244282", status: "Unknown" },
  
  // NEW CSV DATA INJECTED BELOW:
  { id: 32, dog: "Austin Riley", parent: "Erin Elliott", email: "N/A", phone: "N/A", status: "Passed and Not Enrolled" },
  { id: 33, dog: "Pancake", parent: "Houston Shrader", email: "N/A", phone: "N/A", status: "Passed and Not Enrolled" },
  { id: 34, dog: "Nyx", parent: "Michael Williams", email: "mikewillance01@gmail.com", phone: "(325) 227-0009", status: "Passed and Not Enrolled" },
  { id: 35, dog: "Grace", parent: "LaQuay Jones", email: "N/A", phone: "N/A", status: "Passed and Not Enrolled" },
  { id: 36, dog: "Milo (Lapsed)", parent: "Marsha Edwards", email: "marshaedwards379@gmail.com", phone: "3052058318", status: "Passed and Not Enrolled" },
  { id: 37, dog: "Rien and Ryleigh", parent: "Nia Solomon", email: "N/A", phone: "N/A", status: "Unknown" },
  { id: 38, dog: "Honey", parent: "Sam Bryant", email: "N/A", phone: "N/A", status: "Unknown" },
  { id: 39, dog: "Winnie", parent: "Samantha Naik", email: "N/A", phone: "N/A", status: "Unknown" },
  
  // FAILED MEET & GREETS (MOCK DATA FOR SECTION)
  { id: 40, dog: "Buster", parent: "John Doe", email: "johndoe@email.com", phone: "5551234567", status: "Failed Meet & Greet" },
  { id: 41, dog: "Zeus", parent: "David Clark", email: "davidc@email.com", phone: "N/A", status: "Failed Meet & Greet" },
  { id: 42, dog: "Bella", parent: "Maria Garcia", email: "mgarcia@email.com", phone: "4049876543", status: "Failed Meet & Greet" },
  { id: 43, dog: "Max", parent: "Sarah Johnson", email: "sjohnson@yahoo.com", phone: "N/A", status: "Failed Meet & Greet" },
  { id: 44, dog: "Luna", parent: "Robert Smith", email: "rsmith88@gmail.com", phone: "6785550192", status: "Failed Meet & Greet" }
];

// -------------------------------------------------------------
// Modal Notes Component
// -------------------------------------------------------------
const ModalNotes = ({ initialNotes, onSave }: { initialNotes: string, onSave: (notes: string) => void }) => {
  const [notes, setNotes] = useState(initialNotes);
  
  useEffect(() => {
    setNotes(initialNotes);
  }, [initialNotes]);

  return (
    <textarea
      value={notes}
      onChange={(e) => setNotes(e.target.value)}
      onBlur={() => onSave(notes)}
      placeholder="Add context or details..."
      className="w-full flex-1 min-h-[120px] bg-black/40 border border-white/10 rounded-xl p-4 text-sm text-gray-200 placeholder:text-gray-600 focus:outline-none focus:border-cyan-500/50 transition-all resize-none"
    />
  );
};

// -------------------------------------------------------------
// Confirm Modal Component
// -------------------------------------------------------------
const ConfirmModal = ({ isOpen, title, message, onConfirm, onCancel }: { isOpen: boolean, title: string, message: string, onConfirm: () => void, onCancel: () => void }) => {
  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 bg-black/80 backdrop-blur-sm"
            onClick={onCancel}
          />
          <motion.div
            initial={{ opacity: 0, y: 20, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.95 }}
            className="w-full max-w-sm bg-slate-900/90 border border-rose-500/30 rounded-3xl p-6 shadow-[0_0_50px_rgba(244,63,94,0.15)] relative z-10"
          >
            <h3 className="text-xl font-black text-rose-400 mb-2">{title}</h3>
            <p className="text-gray-300 mb-6 text-sm">{message}</p>
            <div className="flex justify-end gap-3">
              <button onClick={onCancel} className="px-4 py-2 rounded-full bg-slate-800 text-gray-300 hover:bg-slate-700 hover:text-white transition-colors text-sm font-bold">Cancel</button>
              <button onClick={onConfirm} className="px-4 py-2 rounded-full bg-rose-600 text-white hover:bg-rose-500 transition-colors text-sm font-bold shadow-[0_0_15px_rgba(244,63,94,0.4)]">Confirm</button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};

// -------------------------------------------------------------
// 3D/4D Animated Background Component
// -------------------------------------------------------------
const AnimatedBackground = () => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    let animationFrameId: number;
    let stars: { x: number; y: number; z: number; radius: number; color: string }[] = [];
    
    const starColors = ['#ffffff', '#e0f2fe', '#00f0ff', '#fda4af'];

    const init = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
      stars = [];
      const numStars = window.innerWidth < 768 ? 300 : 700;
      
      for (let i = 0; i < numStars; i++) {
        stars.push({
          x: (Math.random() - 0.5) * 3000,
          y: (Math.random() - 0.5) * 3000,
          z: Math.random() * 2000,
          radius: Math.random() * 1.5 + 0.5,
          color: starColors[Math.floor(Math.random() * starColors.length)],
        });
      }
    };

    let time = 0;
    const render = () => {
      time += 0.0008; 
      
      ctx.fillStyle = 'rgba(2, 2, 7, 0.4)'; 
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      
      const cx = canvas.width / 2;
      const cy = canvas.height / 2;
      const fov = 400;

      stars.forEach((star) => {
        star.z -= 4;
        
        if (star.z <= 0) {
          star.z = 2000;
          star.x = (Math.random() - 0.5) * 3000;
          star.y = (Math.random() - 0.5) * 3000;
        }

        const rx = star.x * Math.cos(time) - star.y * Math.sin(time);
        const ry = star.y * Math.cos(time) + star.x * Math.sin(time);

        const scale = fov / star.z;
        const x2d = rx * scale + cx;
        const y2d = ry * scale + cy;
        const size = star.radius * scale;

        ctx.beginPath();
        ctx.arc(x2d, y2d, Math.max(0.1, size), 0, Math.PI * 2);
        ctx.fillStyle = star.color;
        if (star.z < 1000) {
          ctx.shadowBlur = size * 3;
          ctx.shadowColor = star.color;
        } else {
          ctx.shadowBlur = 0;
        }
        ctx.fill();
        ctx.shadowBlur = 0; 
      });

      animationFrameId = requestAnimationFrame(render);
    };

    init();
    render();

    const handleResize = () => init();
    window.addEventListener('resize', handleResize);

    return () => {
      cancelAnimationFrame(animationFrameId);
      window.removeEventListener('resize', handleResize);
    };
  }, []);

  return (
    <canvas 
      ref={canvasRef} 
      className="fixed top-0 left-0 w-full h-full z-0 pointer-events-none"
    />
  );
};

// -------------------------------------------------------------
// Reusable Nova Logo Component
// -------------------------------------------------------------
const NovaLogo = ({ isActive = true, status = '', className = "w-10 h-10", spinSpeed = isActive ? '8s' : '20s', glowOpacity = isActive ? 0.6 : 0.3 }) => {
  const isFailed = !isActive && status === 'Failed Meet & Greet';
  const isUnknown = !isActive && status === 'Unknown';
  
  // Custom colors based on Status Engine
  const color1 = isActive ? '#00f0ff' : (isFailed ? '#ef4444' : (isUnknown ? '#ffffff' : '#f43f5e'));
  const color2 = isActive ? '#3b82f6' : (isFailed ? '#991b1b' : (isUnknown ? '#94a3b8' : '#9ca3af'));
  const glowColor = isActive ? `rgba(0,240,255,${glowOpacity})` : (isFailed ? `rgba(239,68,68,${glowOpacity})` : (isUnknown ? `rgba(255,255,255,${glowOpacity + 0.2})` : `rgba(244,63,94,${glowOpacity})`));

  return (
    <div className={className}>
      <div className="nova-container" style={{
        '--spin-speed': spinSpeed,
        '--ring-color-1': color1,
        '--ring-color-2': color2,
        '--glow-color': glowColor,
        '--center-color': isActive ? '#fff' : (isUnknown ? '#f8fafc' : '#e5e7eb')
      } as React.CSSProperties}>
        <div className="nova-core w-full h-full">
          <div className="nova-ring ring-1"></div>
          <div className="nova-ring ring-2"></div>
          <div className="nova-ring ring-3"></div>
          <div className="nova-center"></div>
        </div>
      </div>
    </div>
  );
};

// -------------------------------------------------------------
// 4D Visualization Component
// -------------------------------------------------------------
const FourDIcon = ({ type = 'default', className = "w-4 h-4" }: { type?: string, className?: string }) => {
  let innerElements = null;
  
  if (type === 'call') {
    innerElements = (
      <>
        <div className="absolute inset-0 border-2 border-current rounded-full opacity-80" style={{ transform: 'rotateX(60deg) rotateY(20deg)' }}></div>
        <div className="absolute inset-0 border-2 border-current rounded-full opacity-80" style={{ transform: 'rotateX(-60deg) rotateY(-20deg)' }}></div>
        <div className="absolute top-1/2 left-1/2 w-3/4 h-1 bg-current rounded-full opacity-90" style={{ transform: 'translate(-50%, -50%) rotateZ(45deg)' }}></div>
      </>
    );
  } else if (type === 'email') {
    innerElements = (
      <>
        <div className="absolute inset-0 border-2 border-current opacity-80 rounded-sm" style={{ transform: 'translateZ(2px)' }}></div>
        <div className="absolute inset-0 border-2 border-current opacity-80 rounded-sm" style={{ transform: 'translateZ(-2px)' }}></div>
        <div className="absolute top-0 left-0 w-full h-full border-t-2 border-current opacity-90 origin-top" style={{ transform: 'rotateX(-60deg)' }}></div>
      </>
    );
  } else if (type === 'text') {
    innerElements = (
      <>
        <div className="absolute inset-0 border-2 border-current rounded-xl opacity-80" style={{ transform: 'translateZ(2px)' }}></div>
        <div className="absolute inset-0 border-2 border-current rounded-xl opacity-80" style={{ transform: 'translateZ(-2px)' }}></div>
        <div className="absolute bottom-0 left-1/4 w-2 h-2 border-b-2 border-l-2 border-current opacity-90 origin-bottom-left" style={{ transform: 'rotateZ(-45deg) translateY(2px)' }}></div>
      </>
    );
  } else if (type === 'timer') {
    innerElements = (
      <>
        <div className="absolute inset-0 border border-current rounded-full opacity-70"></div>
        <div className="absolute top-1/2 left-1/2 w-0.5 h-2 bg-current origin-top opacity-90" style={{ transform: 'translate(-50%, 0) rotateZ(0deg)' }}></div>
        <div className="absolute top-1/2 left-1/2 w-0.5 h-1.5 bg-current origin-top opacity-70" style={{ transform: 'translate(-50%, 0) rotateZ(90deg)' }}></div>
      </>
    );
  } else if (type === 'avatar') {
    innerElements = (
      <>
        <div className="absolute inset-0 border border-current rounded-[40%] opacity-70" style={{ transform: 'rotateX(45deg) rotateY(45deg)' }}></div>
        <div className="absolute inset-0 border border-current rounded-[40%] opacity-70" style={{ transform: 'rotateX(-45deg) rotateY(-45deg)' }}></div>
        <div className="absolute inset-2 border border-current rounded-full opacity-90" style={{ transform: 'rotateX(90deg)' }}></div>
      </>
    );
  } else if (type === 'check') {
    innerElements = (
      <>
        <div className="absolute inset-0 border border-current rounded-full opacity-20"></div>
        <div className="absolute top-1/2 left-1/2 w-2 h-0.5 bg-current rounded-full origin-left" style={{ transform: 'translate(-20%, 20%) rotateZ(-45deg)' }}></div>
        <div className="absolute top-1/2 left-1/2 w-1 h-0.5 bg-current rounded-full origin-right" style={{ transform: 'translate(-100%, 20%) rotateZ(45deg)' }}></div>
      </>
    );
  } else if (type === 'close') {
    innerElements = (
      <>
        <div className="absolute top-1/2 left-0 right-0 h-0.5 bg-current opacity-90" style={{ transform: 'rotateZ(45deg) rotateX(45deg)' }}></div>
        <div className="absolute top-1/2 left-0 right-0 h-0.5 bg-current opacity-90" style={{ transform: 'rotateZ(-45deg) rotateY(45deg)' }}></div>
        <div className="absolute top-0 bottom-0 left-1/2 w-0.5 bg-current opacity-50" style={{ transform: 'rotateX(90deg)' }}></div>
      </>
    );
  } else {
    innerElements = (
      <>
        <div className="absolute inset-0 border border-current opacity-70" style={{ transform: 'rotateX(45deg) rotateY(45deg)' }}></div>
        <div className="absolute inset-0 border border-current opacity-70" style={{ transform: 'rotateX(-45deg) rotateY(-45deg)' }}></div>
        <div className="absolute inset-0 border border-current opacity-70" style={{ transform: 'rotateX(90deg) rotateZ(45deg)' }}></div>
      </>
    );
  }

  return (
    <div className={`relative ${className}`} style={{ perspective: '500px' }}>
      <div className="absolute inset-0" style={{ transformStyle: 'preserve-3d', animation: 'spin4D 6s linear infinite' }}>
        {innerElements}
      </div>
    </div>
  );
};

// -------------------------------------------------------------
// Follow-up Timer Component
// -------------------------------------------------------------
const FollowUpTimer = ({ reminderTime, isRecurring }: { reminderTime: number | null, isRecurring?: boolean }) => {
  const [timeLeft, setTimeLeft] = useState<string | null>(null);
  const [targetTime, setTargetTime] = useState<string | null>(null);

  useEffect(() => {
    if (!reminderTime) {
      setTimeLeft(null);
      setTargetTime(null);
      return;
    }

    const date = new Date(reminderTime);
    setTargetTime(date.toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }));

    const calculateTimeLeft = () => {
      const now = Date.now();
      const diff = reminderTime - now;

      if (diff <= 0) {
        setTimeLeft('DUE');
        return;
      }

      const hours = Math.floor(diff / (1000 * 60 * 60));
      const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
      const seconds = Math.floor((diff % (1000 * 60)) / 1000);

      let timeStr = '';
      if (hours > 0) timeStr += `${hours}h `;
      if (minutes > 0 || hours > 0) timeStr += `${minutes}m `;
      timeStr += `${seconds}s`;

      setTimeLeft(timeStr);
    };

    calculateTimeLeft();
    const interval = setInterval(calculateTimeLeft, 1000);

    return () => clearInterval(interval);
  }, [reminderTime]);

  if (!timeLeft) return null;

  return (
    <div className={`flex flex-col items-end gap-0.5 px-4 py-2 rounded-xl text-[10px] font-black tracking-widest border-2 transition-all duration-500 group-hover:scale-105 ${
      timeLeft === 'DUE' 
        ? 'bg-rose-500/30 text-rose-200 border-rose-400/60 shadow-[0_0_20px_rgba(244,63,94,0.5)] animate-pulse' 
        : 'bg-cyan-500/20 text-cyan-200 border-cyan-400/50 shadow-[0_0_15px_rgba(0,240,255,0.3)]'
    }`}>
      <div className="flex items-center gap-2">
        <div className="relative">
          <FourDIcon type="timer" className={`w-4 h-4 ${timeLeft === 'DUE' ? 'text-rose-400' : 'text-cyan-400'}`} />
          {timeLeft === 'DUE' && <div className="absolute inset-0 bg-rose-400 blur-sm rounded-full opacity-50 animate-ping" />}
        </div>
        <span className="text-sm font-black drop-shadow-[0_0_5px_rgba(255,255,255,0.5)]">{timeLeft}</span>
      </div>
      <div className="flex items-center gap-1 opacity-70 text-[9px] font-bold">
        <span className="uppercase tracking-tighter">Remind{isRecurring ? ' (Daily)' : ''}:</span>
        <span>{targetTime}</span>
      </div>
    </div>
  );
};

type FollowUpStatus = 'pending' | 'completed';
type FollowUpData = { status: FollowUpStatus; timestamp: number };
type FollowUpValue = FollowUpStatus | FollowUpData | null | undefined;

const getStatusFromValue = (value: FollowUpValue): FollowUpStatus | null | undefined => {
  if (typeof value === 'object' && value !== null) {
    return value.status;
  }
  return value as FollowUpStatus | null | undefined;
};

const getTimestampFromValue = (value: FollowUpValue): number | null => {
  if (typeof value === 'object' && value !== null) {
    return value.timestamp;
  }
  return null;
};

const getFollowUpStyle = (value: FollowUpValue, type: 'call' | 'email' | 'text') => {
  const status = getStatusFromValue(value);
  if (status === 'pending') {
    return 'bg-amber-500/20 text-amber-400 border border-amber-400/40 shadow-[0_0_15px_rgba(245,158,11,0.3)]';
  }
  if (status === 'completed' || status === true as any) {
    if (type === 'call') return 'bg-emerald-500/20 text-emerald-400 border border-emerald-400/40 shadow-[0_0_15px_rgba(16,185,129,0.3)]';
    if (type === 'email') return 'bg-blue-500/20 text-blue-400 border border-blue-400/40 shadow-[0_0_15px_rgba(59,130,246,0.3)]';
    if (type === 'text') return 'bg-purple-500/20 text-purple-400 border border-purple-400/40 shadow-[0_0_15px_rgba(168,85,247,0.3)]';
  }
  return 'bg-white/5 text-gray-400 border border-white/10 hover:bg-white/10 hover:text-gray-200';
};

const getFollowUpLabel = (type: string, value: FollowUpValue) => {
  const status = getStatusFromValue(value);
  const baseName = type.charAt(0).toUpperCase() + type.slice(1);
  if (status === 'pending') return `${baseName} (Pending)`;
  if (status === 'completed' || status === true as any) return `${baseName} (Done)`;
  return baseName;
};

const getStatusColor = (active: boolean, status: string) => {
  if (active) return 'text-cyan-300 border-cyan-500/40';
  if (status === 'Failed Meet & Greet') return 'text-red-400 border-red-500/40';
  if (status === 'Unknown') return 'text-slate-200 border-slate-400/50';
  return 'text-rose-300 border-rose-500/40';
};

const getGlowColor = (active: boolean, status: string) => {
  if (active) return 'rgba(0, 240, 255, 0.45)';
  if (status === 'Failed Meet & Greet') return 'rgba(239, 68, 68, 0.45)';
  if (status === 'Unknown') return 'rgba(255, 255, 255, 0.35)';
  return 'rgba(244, 63, 94, 0.35)';
};

const getCardBg = (active: boolean, status: string) => {
  if (active) return 'bg-cyan-950/40';
  if (status === 'Failed Meet & Greet') return 'bg-red-950/40';
  if (status === 'Unknown') return 'bg-slate-900/60';
  return 'bg-zinc-900/60';
};

const getIconColor = (active: boolean, status: string) => {
  if (active) return 'text-cyan-400';
  if (status === 'Failed Meet & Greet') return 'text-red-400';
  if (status === 'Unknown') return 'text-slate-300';
  return 'text-rose-400';
};

const getIconBg = (active: boolean, status: string) => {
  if (active) return 'bg-cyan-500/10 border-cyan-400/40 group-hover/item:bg-cyan-500/30 group-hover/item:border-cyan-400';
  if (status === 'Failed Meet & Greet') return 'bg-red-500/10 border-red-400/30 group-hover/item:bg-red-500/30 group-hover/item:border-red-400';
  if (status === 'Unknown') return 'bg-slate-500/10 border-slate-400/30 group-hover/item:bg-slate-500/30 group-hover/item:border-slate-400';
  return 'bg-rose-500/10 border-rose-400/30 group-hover/item:bg-rose-500/30 group-hover/item:border-rose-400';
};

const getStatusTagStyle = (status: string) => {
  switch (status) {
    case 'Completed':
      return 'bg-emerald-500/20 text-emerald-400 border-emerald-500/40 shadow-[0_0_15px_rgba(16,185,129,0.3)]';
    case 'Not Completed':
      return 'bg-rose-500/20 text-rose-400 border-rose-500/40 shadow-[0_0_15px_rgba(244,63,94,0.3)]';
    case 'Passed and Not Enrolled':
      return 'bg-amber-500/20 text-amber-400 border-amber-500/40 shadow-[0_0_15px_rgba(245,158,11,0.3)]';
    case 'Failed Meet & Greet':
      return 'bg-red-500/20 text-red-400 border-red-500/40 shadow-[0_0_15px_rgba(239,68,68,0.3)]';
    case 'Need a Follow Up':
      return 'bg-blue-500/20 text-blue-400 border-blue-500/40 shadow-[0_0_15px_rgba(59,130,246,0.3)]';
    case 'Unknown':
    default:
      return 'bg-slate-500/20 text-slate-300 border-slate-500/40 shadow-[0_0_15px_rgba(148,163,184,0.3)]';
  }
};

const getStatusIcon = (status: string) => {
  switch (status) {
    case 'Completed': return 'check';
    case 'Not Completed': return 'close';
    case 'Passed and Not Enrolled': return 'timer';
    case 'Failed Meet & Greet': return 'close';
    case 'Need a Follow Up': return 'call';
    case 'Unknown':
    default: return 'default';
  }
};

// -------------------------------------------------------------
// Dashboard Section Component
// -------------------------------------------------------------
const DashboardSection = ({ petsData }: { petsData: Record<number, any> }) => {
  const [chartData, setChartData] = useState<any[]>([]);

  useEffect(() => {
    const countsByDate: Record<string, { call: number, email: number, text: number }> = {};
    
    // Process all follow-ups
    Object.values(petsData).forEach(pet => {
      if (pet.followUps) {
        Object.entries(pet.followUps).forEach(([type, data]: [string, any]) => {
          if (data && typeof data === 'object' && data.timestamp) {
            const dateStr = new Date(data.timestamp).toLocaleDateString();
            if (!countsByDate[dateStr]) {
              countsByDate[dateStr] = { call: 0, email: 0, text: 0 };
            }
            if (type === 'call' || type === 'email' || type === 'text') {
              countsByDate[dateStr][type]++;
            }
          }
        });
      }
    });

    // Convert to array and sort by date
    const sortedData = Object.entries(countsByDate)
      .map(([date, counts]) => ({ date, ...counts }))
      .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
    
    // If no data, provide some empty structure or placeholder
    if (sortedData.length === 0) {
      const today = new Date().toLocaleDateString();
      setChartData([{ date: today, call: 0, email: 0, text: 0 }]);
    } else {
      setChartData(sortedData);
    }
  }, [petsData]);

  return (
    <div className="w-full bg-slate-900/40 backdrop-blur-xl border border-white/10 rounded-3xl p-6 mb-8 shadow-[0_10px_40px_-10px_rgba(0,0,0,0.5)]">
      <h3 className="text-cyan-400 uppercase tracking-widest text-xs font-black mb-6">Follow-up Trends</h3>
      <div className="h-64 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={chartData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#334155" vertical={false} />
            <XAxis dataKey="date" stroke="#94a3b8" fontSize={10} tickMargin={10} />
            <YAxis stroke="#94a3b8" fontSize={10} allowDecimals={false} />
            <Tooltip 
              contentStyle={{ backgroundColor: 'rgba(15, 23, 42, 0.9)', borderColor: 'rgba(255,255,255,0.1)', borderRadius: '12px', fontSize: '12px' }}
              itemStyle={{ color: '#e2e8f0' }}
            />
            <Legend wrapperStyle={{ fontSize: '10px', paddingTop: '10px' }} />
            <Bar dataKey="call" name="Calls" stackId="a" fill="#10b981" radius={[0, 0, 4, 4]} />
            <Bar dataKey="email" name="Emails" stackId="a" fill="#3b82f6" />
            <Bar dataKey="text" name="Texts" stackId="a" fill="#a855f7" radius={[4, 4, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
};

// -------------------------------------------------------------
// Interactive 3D Card Component
// -------------------------------------------------------------
const PetCard = ({ 
  pet, 
  isActive, 
  onClick, 
  notes, 
  onNotesChange,
  followUps,
  onFollowUpChange,
  reminderTime,
  isRecurringReminder,
  onReminderChange,
  onActionClick
}: { 
  pet: any; 
  isActive: boolean; 
  onClick: () => void; 
  notes?: string; 
  onNotesChange: (notes: string) => void; 
  followUps?: { call?: 'pending' | 'completed', email?: 'pending' | 'completed', text?: 'pending' | 'completed' };
  onFollowUpChange: (type: 'call' | 'email' | 'text', value: 'pending' | 'completed' | null) => void;
  reminderTime?: number | null;
  isRecurringReminder?: boolean;
  onReminderChange: (time: number | null, isRecurring: boolean) => void;
  onActionClick: (action: 'email' | 'call') => void;
  key?: any 
}) => {
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [localNotes, setLocalNotes] = useState(notes || '');
  const [isEditingNotes, setIsEditingNotes] = useState(false);

  useEffect(() => {
    setLocalNotes(notes || '');
  }, [notes]);

  const handleCopy = (e: React.MouseEvent, text: string, field: string) => {
    e.stopPropagation(); 
    if (!text || text === 'N/A') return;

    navigator.clipboard.writeText(text).then(() => {
      setCopiedField(field);
      window.dispatchEvent(new CustomEvent('app-success', { detail: `${field.charAt(0).toUpperCase() + field.slice(1)} copied to clipboard!` }));
      setTimeout(() => setCopiedField(null), 2000);
    }).catch(err => {
      console.error('Failed to copy', err);
      window.dispatchEvent(new CustomEvent('app-error', { detail: `Failed to copy ${field}` }));
    });
  };

  const handleNotesBlur = () => {
    setIsEditingNotes(false);
    if (localNotes !== notes) {
      onNotesChange(localNotes);
    }
  };

  const handleFollowUpClick = (e: React.MouseEvent, type: 'call' | 'email' | 'text') => {
    e.stopPropagation();
    const currentStatus = getStatusFromValue(followUps?.[type]);
    const isCompleted = currentStatus === 'completed' || followUps?.[type] === true as any;
    const next = currentStatus === 'pending' ? 'completed' : isCompleted ? null : 'pending';
    onFollowUpChange(type, next);
  };

  return (
    <motion.div
      layout
      whileHover={{ scale: 1.02 }}
      className={`relative flex flex-col p-6 rounded-3xl backdrop-blur-3xl border transition-all duration-300 cursor-pointer group overflow-hidden ${getCardBg(isActive, pet.status)} ${getStatusColor(isActive, pet.status)}`}
      onClick={onClick}
    >
      {/* Animated Glowing Border Overlay */}
      <motion.div 
        className="absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity duration-500 pointer-events-none"
        style={{
          boxShadow: `inset 0 0 60px ${getGlowColor(isActive, pet.status).replace('0.45', '0.3').replace('0.35', '0.2')}, inset 0 0 20px ${getGlowColor(isActive, pet.status).replace('0.45', '0.4').replace('0.35', '0.3')}, 0 0 40px ${getGlowColor(isActive, pet.status).replace('0.45', '0.2').replace('0.35', '0.1')}`
        }}
      />

      {/* Animated Border Gradient */}
      <div className={`absolute inset-0 opacity-20 group-hover:opacity-40 transition-opacity duration-500 pointer-events-none ${isActive ? 'bg-gradient-to-br from-cyan-500/20 via-transparent to-blue-500/20' : (pet.status === 'Failed Meet & Greet' ? 'bg-gradient-to-br from-red-500/20 via-transparent to-orange-500/20' : (pet.status === 'Unknown' ? 'bg-gradient-to-br from-slate-500/20 via-transparent to-gray-500/20' : 'bg-gradient-to-br from-rose-500/20 via-transparent to-orange-500/20'))}`}></div>

      {/* Noise Background */}
      <div className="absolute inset-0 opacity-10 mix-blend-overlay pointer-events-none noise-bg"></div>

      <div className="flex justify-between items-start mb-4 relative z-10">
        <div>
          <div className="flex items-center gap-3 mb-1">
            <h2 className={`text-3xl font-black tracking-wider drop-shadow-[0_0_10px_rgba(255,255,255,0.3)] ${isActive ? 'text-cyan-100' : 'text-rose-100'}`}>{pet.dog}</h2>
            <FollowUpTimer reminderTime={reminderTime} isRecurring={isRecurringReminder} />
          </div>
          <p className="text-sm font-bold text-gray-400 uppercase tracking-[0.2em]">{pet.parent}</p>
        </div>
        
        <div className="transition-all duration-500 group-hover:rotate-12 group-hover:scale-125 drop-shadow-[0_0_15px_rgba(0,240,255,0.5)]">
          <NovaLogo isActive={isActive} />
        </div>
      </div>

      <div className="space-y-4 mt-4 relative z-10">
        {/* Contact Info */}
        <div className="space-y-2.5">
          <div 
            className="flex items-center space-x-3 text-gray-300 hover:text-white cursor-pointer transition-colors group/item"
            onClick={(e) => handleCopy(e, pet.email, 'email')}
          >
            <div className={`p-2 rounded-xl border transition-all duration-300 group-hover/item:scale-110 group-hover/item:rotate-12 ${getIconBg(isActive, pet.status)}`}>
              <FourDIcon type="email" className={`w-4 h-4 ${getIconColor(isActive, pet.status)}`} />
            </div>
            <div className="flex flex-col flex-1">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold tracking-wide truncate max-w-[180px]">
                  {pet.email || 'N/A'}
                </span>
                <div className="flex items-center gap-2">
                  <button 
                    onClick={(e) => { e.stopPropagation(); onActionClick('email'); }}
                    className="opacity-0 group-hover/item:opacity-100 transition-opacity px-2 py-1 bg-cyan-500/20 hover:bg-cyan-500/40 rounded text-[9px] font-bold text-cyan-200 uppercase tracking-wider"
                  >
                    Send Email
                  </button>
                  <div className="opacity-0 group-hover/item:opacity-100 transition-opacity">
                    <FourDIcon type="check" className="w-3 h-3 text-emerald-400" />
                  </div>
                </div>
              </div>
              <AnimatePresence>
                {copiedField === 'email' && (
                  <motion.div 
                    initial={{ opacity: 0, y: -5 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 5 }}
                    className="flex items-center gap-1 mt-0.5"
                  >
                    <span className="text-[9px] text-emerald-400 font-black tracking-widest uppercase">
                      Copied to clipboard
                    </span>
                    <motion.div 
                      initial={{ scale: 0 }}
                      animate={{ scale: 1 }}
                      className="w-2 h-2 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.8)]"
                    />
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>

          <div 
            className="flex items-center space-x-3 text-gray-300 hover:text-white cursor-pointer transition-colors group/item"
            onClick={(e) => handleCopy(e, pet.phone, 'phone')}
          >
            <div className={`p-2 rounded-xl border transition-all duration-300 group-hover/item:scale-110 group-hover/item:-rotate-12 ${getIconBg(isActive, pet.status)}`}>
              <FourDIcon type="call" className={`w-4 h-4 ${getIconColor(isActive, pet.status)}`} />
            </div>
            <div className="flex flex-col flex-1">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold tracking-wide">
                  {pet.phone || 'N/A'}
                </span>
                <div className="flex items-center gap-2">
                  <button 
                    onClick={(e) => { e.stopPropagation(); onActionClick('call'); }}
                    className="opacity-0 group-hover/item:opacity-100 transition-opacity px-2 py-1 bg-emerald-500/20 hover:bg-emerald-500/40 rounded text-[9px] font-bold text-emerald-200 uppercase tracking-wider"
                  >
                    Log Call
                  </button>
                  <div className="opacity-0 group-hover/item:opacity-100 transition-opacity">
                    <FourDIcon type="check" className="w-3 h-3 text-emerald-400" />
                  </div>
                </div>
              </div>
              <AnimatePresence>
                {copiedField === 'phone' && (
                  <motion.div 
                    initial={{ opacity: 0, y: -5 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 5 }}
                    className="flex items-center gap-1 mt-0.5"
                  >
                    <span className="text-[9px] text-emerald-400 font-black tracking-widest uppercase">
                      Copied to clipboard
                    </span>
                    <motion.div 
                      initial={{ scale: 0 }}
                      animate={{ scale: 1 }}
                      className="w-2 h-2 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.8)]"
                    />
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        </div>
        
        {/* Follow Up Stages */}
        <div className="pt-4 border-t border-white/10" onClick={(e) => e.stopPropagation()}>
          <label className="text-[10px] font-black uppercase tracking-[0.2em] text-gray-500 mb-3 block">Follow Up Stages</label>
          <div className="flex gap-2">
            {(['call', 'email', 'text'] as const).map((type) => {
              const status = getStatusFromValue(followUps?.[type]);
              const isCompleted = status === 'completed' || followUps?.[type] === true as any;
              return (
                <motion.button 
                  key={type}
                  onClick={(e) => handleFollowUpClick(e, type)}
                  className={`relative overflow-hidden flex-1 py-3 rounded-2xl text-[10px] font-black tracking-widest flex flex-col items-center justify-center gap-1.5 transition-all active:scale-95 border-2 group/btn ${getFollowUpStyle(followUps?.[type], type)}`}
                  animate={isCompleted ? { scale: [1, 1.05, 1], transition: { duration: 0.3 } } : {}}
                >
                  {isCompleted && (
                    <motion.div 
                      className="absolute inset-0 bg-white/20"
                      initial={{ scale: 0, opacity: 0.5 }}
                      animate={{ scale: 2, opacity: 0 }}
                      transition={{ duration: 0.5 }}
                    />
                  )}
                  <div className="flex items-center gap-1.5 transition-transform duration-300 group-hover/btn:scale-110 group-hover/btn:rotate-6 relative z-10">
                    <FourDIcon type={type} className="w-4 h-4" />
                    {status === 'pending' && <span className="w-2 h-2 rounded-full bg-amber-400 animate-pulse shadow-[0_0_10px_rgba(245,158,11,0.8)]" />}
                    {isCompleted && <span className="w-2 h-2 rounded-full bg-emerald-400 shadow-[0_0_10px_rgba(16,185,129,0.8)]" />}
                  </div>
                  <span className="uppercase relative z-10">{getFollowUpLabel(type, followUps?.[type])}</span>
                </motion.button>
              );
            })}
          </div>
          
          <div className="mt-4 flex flex-col gap-2 bg-black/40 p-3 rounded-2xl border border-white/5 shadow-[inset_0_2px_10px_rgba(0,0,0,0.3)] group/reminder hover:border-cyan-500/30 hover:bg-black/60 transition-all">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="p-1.5 rounded-lg bg-cyan-500/10 border border-cyan-500/20 group-hover/reminder:bg-cyan-500/20 transition-colors">
                  <FourDIcon type="timer" className="w-3 h-3 text-cyan-400" />
                </div>
                <label className="text-[9px] font-black uppercase tracking-widest text-gray-400 group-hover/reminder:text-cyan-200 transition-colors">Follow-up Reminder</label>
              </div>
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input 
                  type="checkbox" 
                  checked={!!isRecurringReminder}
                  onChange={(e) => onReminderChange(reminderTime, e.target.checked)}
                  className="w-3 h-3 rounded bg-black/50 border-white/20 text-cyan-500 focus:ring-cyan-500/30 focus:ring-offset-0"
                />
                <span className="text-[9px] font-bold uppercase tracking-widest text-gray-400">Everyday</span>
              </label>
            </div>
            <input 
              type="datetime-local" 
              value={reminderTime ? new Date(reminderTime - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16) : ''}
              onChange={(e) => onReminderChange(e.target.value ? new Date(e.target.value).getTime() : null, !!isRecurringReminder)}
              className="w-full bg-zinc-900/80 border border-white/10 rounded-xl px-3 py-2 text-xs font-bold text-cyan-100 focus:outline-none focus:border-cyan-400/50 focus:ring-1 focus:ring-cyan-400/30 transition-all hover:bg-zinc-800 cursor-pointer"
            />
          </div>
        </div>

        {/* Notes */}
        <div className="pt-4 border-t border-white/10" onClick={(e) => e.stopPropagation()}>
          <label className="text-[10px] font-black uppercase tracking-[0.2em] text-gray-500 mb-2 block">Notes</label>
          <textarea
            value={localNotes}
            onChange={(e) => setLocalNotes(e.target.value)}
            onFocus={() => setIsEditingNotes(true)}
            onBlur={handleNotesBlur}
            placeholder="Add context or details..."
            className={`w-full bg-black/50 border border-white/10 rounded-2xl p-4 text-xs font-medium text-gray-200 placeholder:text-gray-700 focus:outline-none focus:border-cyan-400/50 transition-all resize-none h-28 ${isEditingNotes ? 'shadow-[0_0_25px_rgba(0,240,255,0.15)] ring-1 ring-cyan-400/30' : ''}`}
          />
        </div>

        {/* View Full Details Button */}
        <div className="pt-4 border-t border-white/10">
          <button 
            onClick={(e) => { e.stopPropagation(); onClick(); }}
            className="w-full py-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-[10px] font-black tracking-[0.2em] text-gray-300 hover:text-white transition-all flex items-center justify-center gap-2 group/details"
          >
            <span>VIEW FULL DETAILS</span>
            <FourDIcon type="default" className="w-3 h-3 group-hover/details:rotate-90 transition-transform duration-300" />
          </button>
        </div>

        {/* Status Footer */}
        <div className="pt-4 border-t border-white/10 flex items-center justify-between">
          <div className={`flex items-center gap-2 px-3 py-1.5 rounded-lg border ${getStatusTagStyle(pet.status)}`}>
            <FourDIcon type={getStatusIcon(pet.status) as any} className="w-3 h-3" />
            <span className="font-black uppercase text-[9px] tracking-[0.2em]">{pet.status}</span>
          </div>
          <motion.div 
            layout
            className={`text-[10px] font-black tracking-[0.2em] px-6 py-3 rounded-full shadow-2xl transition-all duration-500 border-2 ${
              isActive 
                ? 'bg-gradient-to-br from-cyan-500 to-blue-700 text-white shadow-[0_0_30px_rgba(0,240,255,0.7)] border-cyan-300/60' 
                : (pet.status === 'Failed Meet & Greet' ? 'bg-zinc-800/90 text-red-400 border-red-500/40 shadow-[0_0_20px_rgba(239,68,68,0.4)]' : (pet.status === 'Unknown' ? 'bg-slate-700/80 text-white border-white/40 shadow-[0_0_15px_rgba(255,255,255,0.3)]' : 'bg-zinc-800/90 text-rose-400 border-rose-500/40 shadow-[0_0_20px_rgba(244,63,94,0.4)]'))
            }`}
            whileHover={{ scale: 1.05, boxShadow: isActive ? '0 0 40px rgba(0,240,255,0.8)' : (pet.status === 'Failed Meet & Greet' ? '0 0 30px rgba(239,68,68,0.6)' : (pet.status === 'Unknown' ? '0 0 25px rgba(255,255,255,0.5)' : '0 0 30px rgba(244,63,94,0.6)')) }}
            whileTap={{ scale: 0.95 }}
          >
            {isActive ? 'COMPLETED' : 'NOT COMPLETED'}
          </motion.div>
        </div>
      </div>
    </motion.div>
  );
};

// -------------------------------------------------------------
// Error Boundary Component
// -------------------------------------------------------------
class ErrorBoundary extends (React.Component as any) {
  constructor(props: any) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: any) {
    return { hasError: true, error };
  }

  render() {
    if (this.state.hasError) {
      let message = "Something went wrong.";
      try {
        const errInfo = JSON.parse(this.state.error.message);
        message = `Firestore Error: ${errInfo.error} during ${errInfo.operationType} on ${errInfo.path}`;
      } catch (e) {
        message = this.state.error.message || message;
      }
      return (
        <div className="min-h-screen flex items-center justify-center bg-black p-6 text-center">
          <div className="max-w-md p-8 rounded-3xl bg-rose-900/20 border border-rose-500/30 backdrop-blur-xl">
            <h2 className="text-2xl font-black text-rose-400 mb-4">System Error</h2>
            <p className="text-gray-300 mb-6">{message}</p>
            <button 
              onClick={() => window.location.reload()}
              className="px-6 py-2 rounded-full bg-rose-600 text-white font-bold"
            >
              Restart System
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

// -------------------------------------------------------------
// Add Pet Modal Component
// -------------------------------------------------------------
const AddPetModal = ({ onClose, onSave }: { onClose: () => void, onSave: (pet: any) => void }) => {
  const [formData, setFormData] = useState({
    dog: '',
    parent: '',
    email: '',
    phone: '',
    status: 'Passed and Not Enrolled'
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave(formData);
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
      <motion.div 
        initial={{ opacity: 0, scale: 0.95, y: 20 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 20 }}
        className="relative w-full max-w-md bg-[#0a0a0f] border border-white/10 rounded-3xl shadow-2xl overflow-hidden"
      >
        <div className="absolute inset-0 bg-gradient-to-br from-emerald-500/10 via-transparent to-teal-500/10 pointer-events-none"></div>
        
        <div className="relative p-6 border-b border-white/10 flex justify-between items-center bg-black/40">
          <h3 className="text-xl font-black tracking-widest uppercase text-emerald-400 drop-shadow-[0_0_10px_rgba(16,185,129,0.5)]">Add New Pet</h3>
          <button onClick={onClose} className="p-2 rounded-full hover:bg-white/10 transition-colors">
            <FourDIcon type="close" className="w-4 h-4 text-gray-400" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="relative p-6 space-y-4">
          <div>
            <label className="block text-[10px] font-black uppercase tracking-widest text-gray-500 mb-1.5">Dog Name</label>
            <input 
              required
              type="text" 
              value={formData.dog}
              onChange={e => setFormData({...formData, dog: e.target.value})}
              className="w-full bg-black/50 border border-white/10 rounded-xl px-4 py-3 text-sm font-bold text-white focus:outline-none focus:border-emerald-500/50 focus:ring-1 focus:ring-emerald-500/30 transition-all"
              placeholder="e.g. Max"
            />
          </div>
          <div>
            <label className="block text-[10px] font-black uppercase tracking-widest text-gray-500 mb-1.5">Parent Name</label>
            <input 
              required
              type="text" 
              value={formData.parent}
              onChange={e => setFormData({...formData, parent: e.target.value})}
              className="w-full bg-black/50 border border-white/10 rounded-xl px-4 py-3 text-sm font-bold text-white focus:outline-none focus:border-emerald-500/50 focus:ring-1 focus:ring-emerald-500/30 transition-all"
              placeholder="e.g. John Doe"
            />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-[10px] font-black uppercase tracking-widest text-gray-500 mb-1.5">Email</label>
              <input 
                type="email" 
                value={formData.email}
                onChange={e => setFormData({...formData, email: e.target.value})}
                className="w-full bg-black/50 border border-white/10 rounded-xl px-4 py-3 text-sm font-bold text-white focus:outline-none focus:border-emerald-500/50 focus:ring-1 focus:ring-emerald-500/30 transition-all"
                placeholder="Optional"
              />
            </div>
            <div>
              <label className="block text-[10px] font-black uppercase tracking-widest text-gray-500 mb-1.5">Phone</label>
              <input 
                type="tel" 
                value={formData.phone}
                onChange={e => setFormData({...formData, phone: e.target.value})}
                className="w-full bg-black/50 border border-white/10 rounded-xl px-4 py-3 text-sm font-bold text-white focus:outline-none focus:border-emerald-500/50 focus:ring-1 focus:ring-emerald-500/30 transition-all"
                placeholder="Optional"
              />
            </div>
          </div>
          <div>
            <label className="block text-[10px] font-black uppercase tracking-widest text-gray-500 mb-1.5">Status</label>
            <select 
              value={formData.status}
              onChange={e => setFormData({...formData, status: e.target.value})}
              className="w-full bg-black/50 border border-white/10 rounded-xl px-4 py-3 text-sm font-bold text-white focus:outline-none focus:border-emerald-500/50 focus:ring-1 focus:ring-emerald-500/30 transition-all appearance-none"
            >
              <option value="Passed and Not Enrolled">Passed and Not Enrolled</option>
              <option value="Failed Meet & Greet">Failed Meet & Greet</option>
              <option value="Need a Follow Up">Need a Follow Up</option>
              <option value="Unknown">Unknown</option>
            </select>
          </div>

          <div className="pt-4 mt-6 border-t border-white/10 flex justify-end gap-3">
            <button 
              type="button"
              onClick={onClose}
              className="px-6 py-2.5 rounded-xl border border-white/10 text-xs font-black tracking-widest uppercase text-gray-400 hover:text-white hover:bg-white/5 transition-all"
            >
              Cancel
            </button>
            <button 
              type="submit"
              className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-white text-xs font-black tracking-widest uppercase shadow-[0_0_20px_rgba(16,185,129,0.4)] hover:shadow-[0_0_30px_rgba(16,185,129,0.6)] transition-all"
            >
              Save Pet
            </button>
          </div>
        </form>
      </motion.div>
    </div>
  );
};

const EmailModal = ({ pet, onClose, onSend }: { pet: any, onClose: () => void, onSend: (subject: string, body: string) => void }) => {
  const templates = [
    {
      id: 'general',
      name: 'General Follow Up',
      subject: `Following up regarding ${pet.dog}`,
      body: `Hi ${pet.parent},\n\nI'm reaching out from Dogtopia of Decatur regarding ${pet.dog}. We'd love to follow up with you and get ${pet.dog} enrolled!\n\nPlease let us know if you have any questions.\n\nBest regards,\nDogtopia of Decatur`
    },
    {
      id: 'passed',
      name: 'Passed & Not Enrolled',
      subject: `${pet.dog} passed the Meet & Greet!`,
      body: `Hi ${pet.parent},\n\nGreat news! ${pet.dog} passed their Meet & Greet at Dogtopia of Decatur. We'd love to get them enrolled and scheduled for their first day of daycare.\n\nPlease let us know when you'd like to bring ${pet.dog} in!\n\nBest regards,\nDogtopia of Decatur`
    },
    {
      id: 'failed',
      name: 'Failed Meet & Greet',
      subject: `Update regarding ${pet.dog}'s Meet & Greet`,
      body: `Hi ${pet.parent},\n\nThank you for bringing ${pet.dog} in for a Meet & Greet at Dogtopia of Decatur. Unfortunately, our open-play environment wasn't the best fit for ${pet.dog} at this time.\n\nWe appreciate you giving us the opportunity to meet ${pet.dog}.\n\nBest regards,\nDogtopia of Decatur`
    },
    {
      id: 'status',
      name: 'Status Check',
      subject: `Checking in on ${pet.dog}`,
      body: `Hi ${pet.parent},\n\nI'm checking in from Dogtopia of Decatur. We're currently updating our records and noticed ${pet.dog}'s status is "${pet.status}".\n\nCould you please let us know if you're still interested in daycare?\n\nBest regards,\nDogtopia of Decatur`
    }
  ];

  const [selectedTemplate, setSelectedTemplate] = useState(templates[0].id);
  const [subject, setSubject] = useState(templates[0].subject);
  const [body, setBody] = useState(templates[0].body);

  const handleTemplateChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const templateId = e.target.value;
    setSelectedTemplate(templateId);
    const template = templates.find(t => t.id === templateId);
    if (template) {
      setSubject(template.subject);
      setBody(template.body);
    }
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
      <div className="bg-slate-900 border border-white/10 rounded-2xl p-6 w-full max-w-lg shadow-2xl relative">
        <button onClick={onClose} className="absolute top-4 right-4 text-gray-400 hover:text-white">
          <FourDIcon type="default" className="w-4 h-4" />
        </button>
        <h3 className="text-xl font-black text-cyan-400 mb-4 uppercase tracking-wider">Send Email to {pet.parent}</h3>
        <div className="space-y-4">
          <div>
            <label className="text-xs font-bold text-gray-400 uppercase tracking-widest mb-1 block">Template</label>
            <select
              value={selectedTemplate}
              onChange={handleTemplateChange}
              className="w-full bg-black/50 border border-white/10 rounded-xl px-4 py-2 text-sm text-white focus:border-cyan-500 focus:outline-none appearance-none"
            >
              {templates.map(t => (
                <option key={t.id} value={t.id}>{t.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="text-xs font-bold text-gray-400 uppercase tracking-widest mb-1 block">Subject</label>
            <input 
              type="text" 
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              className="w-full bg-black/50 border border-white/10 rounded-xl px-4 py-2 text-sm text-white focus:border-cyan-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="text-xs font-bold text-gray-400 uppercase tracking-widest mb-1 block">Message</label>
            <textarea 
              value={body}
              onChange={(e) => setBody(e.target.value)}
              rows={6}
              className="w-full bg-black/50 border border-white/10 rounded-xl px-4 py-2 text-sm text-white focus:border-cyan-500 focus:outline-none resize-none"
            />
          </div>
          <div className="flex justify-end gap-3 mt-6">
            <button onClick={onClose} className="px-4 py-2 rounded-full text-sm font-bold text-gray-400 hover:text-white transition-colors">Cancel</button>
            <button 
              onClick={() => onSend(subject, body)}
              className="px-6 py-2 rounded-full bg-cyan-500 hover:bg-cyan-400 text-black font-black uppercase tracking-widest text-sm transition-colors shadow-[0_0_15px_rgba(0,240,255,0.4)]"
            >
              Open Email Client
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

const CallLogModal = ({ pet, onClose, onSave }: { pet: any, onClose: () => void, onSave: (duration: number, notes: string) => void }) => {
  const [duration, setDuration] = useState(5);
  const [notes, setNotes] = useState('');

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
      <div className="bg-slate-900 border border-white/10 rounded-2xl p-6 w-full max-w-md shadow-2xl relative">
        <button onClick={onClose} className="absolute top-4 right-4 text-gray-400 hover:text-white">
          <FourDIcon type="default" className="w-4 h-4" />
        </button>
        <h3 className="text-xl font-black text-emerald-400 mb-4 uppercase tracking-wider">Log Call with {pet.parent}</h3>
        <div className="space-y-4">
          <div>
            <label className="text-xs font-bold text-gray-400 uppercase tracking-widest mb-1 block">Duration (minutes)</label>
            <input 
              type="number" 
              min="1"
              value={duration}
              onChange={(e) => setDuration(Number(e.target.value))}
              className="w-full bg-black/50 border border-white/10 rounded-xl px-4 py-2 text-sm text-white focus:border-emerald-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="text-xs font-bold text-gray-400 uppercase tracking-widest mb-1 block">Call Notes</label>
            <textarea 
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={4}
              placeholder="What was discussed?"
              className="w-full bg-black/50 border border-white/10 rounded-xl px-4 py-2 text-sm text-white focus:border-emerald-500 focus:outline-none resize-none"
            />
          </div>
          <div className="flex justify-end gap-3 mt-6">
            <button onClick={onClose} className="px-4 py-2 rounded-full text-sm font-bold text-gray-400 hover:text-white transition-colors">Cancel</button>
            <button 
              onClick={() => onSave(duration, notes)}
              className="px-6 py-2 rounded-full bg-emerald-500 hover:bg-emerald-400 text-black font-black uppercase tracking-widest text-sm transition-colors shadow-[0_0_15px_rgba(16,185,129,0.4)]"
            >
              Save Log
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

// -------------------------------------------------------------
// Main Application
// -------------------------------------------------------------
function Dashboard() {
  const [user, setUser] = useState<any>(null);
  const [isAuthReady, setIsAuthReady] = useState(false);
  const [petsList, setPetsList] = useState(registryData);
  const [showAddPetModal, setShowAddPetModal] = useState(false);
  const [appState, setAppState] = useState('landing'); // 'landing', 'onboarding', 'dashboard'

  const [activeCards, setActiveCards] = useState(new Set());
  const [petsData, setPetsData] = useState<Record<number, any>>({});
  const [filter, setFilter] = useState('All');
  const [isConnected, setIsConnected] = useState(false);

  // Profile State
  const [profileLoaded, setProfileLoaded] = useState(false);
  const [showProfile, setShowProfile] = useState(false);
  const [profileData, setProfileData] = useState({ displayName: '', bio: '', avatarUrl: '', bannerUrl: '', hasSeenOnboarding: false });
  const [editProfile, setEditProfile] = useState({ displayName: '', bio: '', avatarUrl: '', bannerUrl: '' });

  const [selectedPet, setSelectedPet] = useState<any>(null);
  const [petToConfirm, setPetToConfirm] = useState<number | null>(null);
  const [emailModalPet, setEmailModalPet] = useState<any>(null);
  const [callModalPet, setCallModalPet] = useState<any>(null);

  // Handle Local Image Uploads
  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>, field: string) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        let width = img.width;
        let height = img.height;
        const maxSize = field === 'bannerUrl' ? 1024 : 256;

        if (width > height) {
          if (width > maxSize) {
            height *= maxSize / width;
            width = maxSize;
          }
        } else {
          if (height > maxSize) {
            width *= maxSize / height;
            height = maxSize;
          }
        }
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0, width, height);
          const dataUrl = canvas.toDataURL('image/jpeg', 0.8);
          setEditProfile(prev => ({ ...prev, [field]: dataUrl }));
        }
      };
      img.src = event.target?.result as string;
    };
    reader.readAsDataURL(file);
  };

  // 1. Firebase Auth Initialization
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setIsAuthReady(true);
      if (!currentUser) {
        setProfileLoaded(false);
        setAppState('landing');
      }
    });
    return () => unsubscribe();
  }, []);

  const handleSignIn = async () => {
    try {
      const provider = new GoogleAuthProvider();
      await signInWithPopup(auth, provider);
    } catch (error) {
      console.error('Firebase Auth Error:', error);
    }
  };

  // 2. Real-time Data Sync
  useEffect(() => {
    if (!user) return;
    
    const profilePath = `users/${user.uid}/settings/profile`;
    const profileRef = doc(db, profilePath);
    const unsubProfile = onSnapshot(profileRef, (docSnap) => {
      if (docSnap.exists()) {
        const data = docSnap.data() as any;
        setProfileData(data);
        setEditProfile(data);
      }
      setProfileLoaded(true);
    }, (error) => {
      setProfileLoaded(true);
      try { handleFirestoreError(error, OperationType.GET, profilePath); } catch (e) {}
    });

    const registryPath = 'registry';
    const regRef = collection(db, registryPath);
    const unsubReg = onSnapshot(regRef, (snapshot) => {
      const data = snapshot.docs.map(doc => ({ id: Number(doc.id), ...doc.data() } as any));
      const dynamicIds = new Set(data.map(d => d.id));
      const combined = [...registryData.filter(d => !dynamicIds.has(d.id)), ...data];
      setPetsList(combined);
    }, (error) => {
      try { handleFirestoreError(error, OperationType.GET, registryPath); } catch (e) {}
    });

    const petsPath = 'completed_pets';
    const colRef = collection(db, petsPath);
    const unsubscribe = onSnapshot(colRef, (snapshot) => {
      const completedIds = new Set();
      const data: Record<number, any> = {};
      snapshot.docs.forEach(doc => {
        const id = Number(doc.id);
        const docData = doc.data();
        if (docData.completed) {
          completedIds.add(id);
        }
        data[id] = docData;
      });
      setActiveCards(completedIds);
      setPetsData(data);
      setIsConnected(true);
    }, (error) => {
      setIsConnected(false);
      try { handleFirestoreError(error, OperationType.GET, petsPath); } catch (e) {}
    });

    return () => {
      unsubscribe();
      unsubProfile();
      unsubReg();
    };
  }, [user]);

  // Request Notification Permission
  useEffect(() => {
    if (user && 'Notification' in window && Notification.permission === 'default') {
      Notification.requestPermission();
    }
  }, [user]);

  // Reminder Notification Logic
  useEffect(() => {
    if (!user || !isConnected) return;

    const checkReminders = () => {
      const now = Date.now();
      Object.entries(petsData).forEach(([idStr, data]: [string, any]) => {
        const id = Number(idStr);
        if (data.reminderTime && !data.reminderNotified && now >= data.reminderTime) {
          // Trigger notification
          const pet = petsList.find(p => p.id === id);
          if (pet) {
            // We'll update the document to mark it as notified
            const path = `completed_pets/${id}`;
            const docRef = doc(db, path);
            setDoc(docRef, { reminderNotified: true }, { merge: true }).catch(err => {
              console.error("Failed to update reminder status:", err);
            });
            
            if ('Notification' in window && Notification.permission === 'granted') {
              new Notification('Follow-up Reminder', {
                body: `Time to follow up with ${pet.dog} (${pet.parent})!`,
              });
            } else {
              // Fallback to alert if notifications aren't granted
              alert(`Reminder: Follow up with ${pet.dog} (${pet.parent})!`);
            }
          }
        }
      });
    };

    // Check immediately and then every minute
    checkReminders();
    const interval = setInterval(checkReminders, 60000);

    return () => clearInterval(interval);
  }, [user, isConnected, petsData]);

  // Validate Connection
  useEffect(() => {
    const testConnection = async () => {
      try {
        await getDocFromServer(doc(db, 'test', 'connection'));
      } catch (error) {
        if(error instanceof Error && error.message.includes('the client is offline')) {
          console.error("Please check your Firebase configuration.");
        }
      }
    };
    testConnection();
  }, []);

  // App State Navigation
  const handleEnterSystem = () => {
    if (profileData.hasSeenOnboarding) {
      setAppState('dashboard');
    } else {
      setAppState('onboarding');
    }
  };

  // Automatically enter system if signed in and profile is loaded
  useEffect(() => {
    if (user && profileLoaded && appState === 'landing') {
      handleEnterSystem();
    }
  }, [user, profileLoaded, appState, profileData.hasSeenOnboarding]);

  const handleCompleteOnboarding = async () => {
    if (user) {
      const path = `users/${user.uid}/settings/profile`;
      const profileRef = doc(db, path);
      try {
        await setDoc(profileRef, { hasSeenOnboarding: true }, { merge: true });
        setProfileData(prev => ({...prev, hasSeenOnboarding: true}));
      } catch (err) {
        try { handleFirestoreError(err, OperationType.WRITE, path); } catch (e) {}
      }
    }
    setAppState('dashboard');
  };

  const saveProfile = async () => {
    if (!user) return;
    const path = `users/${user.uid}/settings/profile`;
    const profileRef = doc(db, path);
    try {
      await setDoc(profileRef, editProfile, { merge: true });
      setShowProfile(false);
    } catch (error) {
      try { handleFirestoreError(error, OperationType.WRITE, path); } catch (e) {}
    }
  };

  const toggleCard = async (id: number, skipConfirm = false) => {
    if (!user) return; 
    
    const isCurrentlyActive = activeCards.has(id);
    
    if (isCurrentlyActive && !skipConfirm) {
      setPetToConfirm(id);
      return;
    }

    const currentNotes = petsData[id]?.notes || '';
    const currentFollowUps = petsData[id]?.followUps;
    const hasFollowUps = currentFollowUps && (currentFollowUps.call || currentFollowUps.email || currentFollowUps.text);
    const currentReminder = petsData[id]?.reminderTime;

    const path = `completed_pets/${id}`;
    const docRef = doc(db, path);
    try {
      if (isCurrentlyActive) {
        if (currentNotes || hasFollowUps || currentReminder) {
          await setDoc(docRef, { completed: false }, { merge: true });
        } else {
          await deleteDoc(docRef);
        }
      } else {
        await setDoc(docRef, { completed: true, updatedBy: user.uid, timestamp: Date.now() }, { merge: true });
      }
    } catch (error) {
      try { handleFirestoreError(error, OperationType.WRITE, path); } catch (e) {}
    }
    setPetToConfirm(null);
  };

  const updateNotes = async (id: number, notes: string) => {
    if (!user) return;
    const path = `completed_pets/${id}`;
    const docRef = doc(db, path);
    
    const isCompleted = activeCards.has(id);
    const currentFollowUps = petsData[id]?.followUps;
    const hasFollowUps = currentFollowUps && (currentFollowUps.call || currentFollowUps.email || currentFollowUps.text);
    const currentReminder = petsData[id]?.reminderTime;
    
    try {
      if (!isCompleted && !notes && !hasFollowUps && !currentReminder) {
        await deleteDoc(docRef);
      } else {
        await setDoc(docRef, { 
          notes, 
          updatedBy: user.uid, 
          timestamp: Date.now(),
          completed: isCompleted 
        }, { merge: true });
      }
    } catch (error) {
      try { handleFirestoreError(error, OperationType.WRITE, path); } catch (e) {}
    }
  };

  const updateFollowUp = async (id: number, type: 'call' | 'email' | 'text', value: 'pending' | 'completed' | null) => {
    if (!user) return;
    const path = `completed_pets/${id}`;
    const docRef = doc(db, path);
    
    const isCompleted = activeCards.has(id);
    const currentNotes = petsData[id]?.notes || '';
    const currentFollowUps = { ...(petsData[id]?.followUps || {}) };
    let currentReminder = petsData[id]?.reminderTime;
    let currentReminderNotified = petsData[id]?.reminderNotified;
    const isRecurringReminder = petsData[id]?.isRecurringReminder;
    
    if (value === null) {
      delete currentFollowUps[type];
    } else {
      currentFollowUps[type] = {
        status: value,
        timestamp: Date.now()
      };
    }

    if (value === 'completed' && isRecurringReminder && currentReminder) {
      currentReminder = currentReminder + 24 * 60 * 60 * 1000;
      currentReminderNotified = false;
    }
    
    const hasFollowUps = Object.keys(currentFollowUps).length > 0;
    
    try {
      if (!isCompleted && !currentNotes && !hasFollowUps && !currentReminder) {
        await deleteDoc(docRef);
      } else {
        await setDoc(docRef, { 
          followUps: currentFollowUps,
          reminderTime: currentReminder,
          reminderNotified: currentReminderNotified,
          updatedBy: user.uid, 
          timestamp: Date.now(),
          completed: isCompleted
        }, { merge: true });
      }
    } catch (error) {
      try { handleFirestoreError(error, OperationType.WRITE, path); } catch (e) {}
    }
  };

  const updateReminder = async (id: number, time: number | null, isRecurring: boolean = false) => {
    if (!user) return;
    const path = `completed_pets/${id}`;
    const docRef = doc(db, path);
    
    const isCompleted = activeCards.has(id);
    const currentNotes = petsData[id]?.notes || '';
    const currentFollowUps = petsData[id]?.followUps || {};
    const hasFollowUps = Object.keys(currentFollowUps).length > 0;
    
    try {
      if (!isCompleted && !currentNotes && !hasFollowUps && !time) {
        await deleteDoc(docRef);
      } else {
        await setDoc(docRef, { 
          reminderTime: time,
          isRecurringReminder: isRecurring,
          reminderNotified: false,
          updatedBy: user.uid, 
          timestamp: Date.now(),
          completed: isCompleted
        }, { merge: true });
      }
    } catch (error) {
      try { handleFirestoreError(error, OperationType.WRITE, path); } catch (e) {}
    }
  };

  const handleAddPet = async (newPet: any) => {
    if (!user) return;
    const newId = Math.max(...petsList.map(p => p.id), 0) + 1;
    const petData = { ...newPet, id: newId };
    const path = `registry/${newId}`;
    try {
      await setDoc(doc(db, path), petData);
      setShowAddPetModal(false);
      window.dispatchEvent(new CustomEvent('app-success', { detail: 'New pet added to registry!' }));
    } catch (error) {
      try { handleFirestoreError(error, OperationType.WRITE, path); } catch (e) {}
    }
  };

  const addCallLog = async (id: number, duration: number, notes: string) => {
    if (!user) return;
    const path = `completed_pets/${id}`;
    const docRef = doc(db, path);
    
    const isCompleted = activeCards.has(id);
    const currentLogs = petsData[id]?.callLogs || [];
    const newLogs = [...currentLogs, { duration, notes, timestamp: Date.now() }];
    
    try {
      await setDoc(docRef, { 
        callLogs: newLogs,
        updatedBy: user.uid, 
        timestamp: Date.now(),
        completed: isCompleted 
      }, { merge: true });
      setCallModalPet(null);
      window.dispatchEvent(new CustomEvent('app-success', { detail: 'Call log saved!' }));
    } catch (error) {
      try { handleFirestoreError(error, OperationType.WRITE, path); } catch (e) {}
    }
  };

  const handleSendEmail = (subject: string, body: string) => {
    if (!emailModalPet) return;
    const email = emailModalPet.email;
    if (!email || email === 'N/A') {
      window.dispatchEvent(new CustomEvent('app-error', { detail: 'No email address available' }));
      return;
    }
    const encodedSubject = encodeURIComponent(subject);
    const encodedBody = encodeURIComponent(body);
    window.location.href = `mailto:${email}?subject=${encodedSubject}&body=${encodedBody}`;
    setEmailModalPet(null);
  };

  const handleActionClick = (pet: any, action: 'email' | 'call') => {
    if (action === 'email') {
      setEmailModalPet(pet);
    } else {
      setCallModalPet(pet);
    }
  };

  const handleExportCSV = () => {
    const headers = ['ID', 'Dog Name', 'Parent Name', 'Email', 'Phone', 'Status', 'Completed', 'Notes', 'Follow Ups', 'Call Logs'];
    const rows = petsList.map(pet => {
      const data = petsData[pet.id] || {};
      const isCompleted = activeCards.has(pet.id);
      const followUps = data.followUps ? Object.entries(data.followUps).map(([k,v]: [string, any]) => {
        if (typeof v === 'object' && v !== null) {
          return `${k}:${v.status} (${new Date(v.timestamp).toLocaleString()})`;
        }
        return `${k}:${v}`;
      }).join('; ') : '';
      const callLogs = data.callLogs ? data.callLogs.map((log: any) => `${new Date(log.timestamp).toLocaleDateString()} (${log.duration}m): ${log.notes}`).join(' | ') : '';
      
      return [
        pet.id,
        `"${pet.dog}"`,
        `"${pet.parent}"`,
        `"${pet.email || ''}"`,
        `"${pet.phone || ''}"`,
        `"${pet.status}"`,
        isCompleted ? 'Yes' : 'No',
        `"${(data.notes || '').replace(/"/g, '""')}"`,
        `"${followUps}"`,
        `"${callLogs.replace(/"/g, '""')}"`
      ].join(',');
    });
    const csvContent = "data:text/csv;charset=utf-8," + [headers.join(','), ...rows].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", "pet_registry.csv");
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const stats = {
    total: petsList.length,
    enabled: activeCards.size,
    disabled: petsList.length - activeCards.size
  };

  const filteredData = petsList.filter(pet => {
    if (filter === 'All') return true;
    if (filter === 'Completed') return activeCards.has(pet.id);
    if (filter === 'Not Completed') return !activeCards.has(pet.id);
    return pet.status === filter;
  });

  return (
    <div className="min-h-screen text-white font-sans overflow-x-hidden selection:bg-cyan-500/30 bg-[#020205]">
      <Toast />
      <AnimatedBackground />

      {/* Global CSS for 3D Elements */}
      <style dangerouslySetInnerHTML={{__html: `
        .noise-bg {
          background-image: url("data:image/svg+xml,%3Csvg viewBox='0 0 200 200' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='noiseFilter'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.75' numOctaves='3' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23noiseFilter)'/%3E%3C/svg%3E");
        }
        .perspective-1000 { perspective: 1000px; }
        .transform-z-20 { transform: translateZ(20px); }
        .transform-z-30 { transform: translateZ(40px); }
        
        /* Refined Nova Core Logo Styles */
        .nova-container {
          width: 100%;
          height: 100%;
          perspective: 1000px;
        }
        .nova-core {
          position: relative;
          width: 100%;
          height: 100%;
          transform-style: preserve-3d;
          animation: spinNova var(--spin-speed, 12s) infinite cubic-bezier(0.4, 0, 0.6, 1);
        }
        .nova-ring {
          position: absolute;
          inset: 0;
          border-radius: 50%;
          border: 2px solid transparent;
          border-top: 3px solid var(--ring-color-1, #00f0ff);
          border-bottom: 3px solid var(--ring-color-2, #3b82f6);
          box-shadow: 0 0 10px var(--glow-color) inset, 0 0 10px var(--glow-color);
          opacity: 0.8;
        }
        .nova-ring:nth-child(1) { transform: rotateX(70deg) rotateY(0deg); }
        .nova-ring:nth-child(2) { transform: rotateX(70deg) rotateY(60deg); }
        .nova-ring:nth-child(3) { transform: rotateX(70deg) rotateY(120deg); }
        .nova-center {
          position: absolute;
          top: 35%;
          left: 35%;
          right: 35%;
          bottom: 35%;
          background: var(--center-color, #fff);
          border-radius: 50%;
          box-shadow: 0 0 10px var(--center-color, #fff), 0 0 20px var(--glow-color);
          animation: pulseNova 2s infinite alternate ease-in-out;
        }

        @keyframes spinNova {
          0% { transform: rotateX(0deg) rotateY(0deg) rotateZ(0deg); }
          50% { transform: rotateX(180deg) rotateY(360deg) rotateZ(180deg); }
          100% { transform: rotateX(360deg) rotateY(720deg) rotateZ(360deg); }
        }
        
        @keyframes spin4D {
          0% { transform: rotateX(0deg) rotateY(0deg) rotateZ(0deg); }
          100% { transform: rotateX(360deg) rotateY(720deg) rotateZ(360deg); }
        }
        
        @keyframes pulseNova {
          0% { transform: scale(0.85); opacity: 0.8; }
          100% { transform: scale(1.15); opacity: 1; }
        }
        
        @keyframes fadeInUp {
          from { opacity: 0; transform: translateY(40px) scale(0.95); }
          to { opacity: 1; transform: translateY(0) scale(1); }
        }
        
        .animate-fade-in-up {
          animation: fadeInUp 1.2s cubic-bezier(0.2, 0.8, 0.2, 1) forwards;
        }

        .hide-scroll::-webkit-scrollbar { display: none; }
        .hide-scroll { -ms-overflow-style: none; scrollbar-width: none; }

        ::-webkit-scrollbar { width: 8px; }
        ::-webkit-scrollbar-track { background: rgba(0,0,0,0.5); }
        ::-webkit-scrollbar-thumb { background: rgba(255,255,255,0.2); border-radius: 10px; }
        ::-webkit-scrollbar-thumb:hover { background: rgba(255,255,255,0.4); }
      `}} />

      {/* ------------------------------------------------------------------ */}
      {/* 1. LANDING PAGE VIEW */}
      {/* ------------------------------------------------------------------ */}
      {appState === 'landing' && (
        <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-transparent p-6 overflow-hidden">
          <div className="absolute inset-0 noise-bg opacity-20 mix-blend-overlay pointer-events-none"></div>
          
          <div className="relative z-10 flex flex-col items-center max-w-4xl mx-auto text-center animate-fade-in-up">
            <div className="mb-10 transform hover:scale-105 transition-transform duration-700">
              <NovaLogo isActive={true} className="w-40 h-40 md:w-56 md:h-56" spinSpeed="24s" glowOpacity={0.8} />
            </div>
            
            <h1 className="text-5xl md:text-8xl font-black tracking-tighter mb-4 bg-clip-text text-transparent bg-gradient-to-r from-cyan-400 via-blue-500 to-rose-500 drop-shadow-[0_0_20px_rgba(0,240,255,0.5)]">
              Road 2 Revenue
            </h1>
            <p className="text-sm md:text-lg text-blue-200/80 uppercase tracking-[0.4em] font-bold mb-16 drop-shadow-md">
              Status Engine
            </p>
            
            <button 
              onClick={user ? handleEnterSystem : handleSignIn}
              className={`group relative px-12 py-5 rounded-full bg-black/50 border border-cyan-500/50 hover:border-cyan-400 transition-all duration-500 overflow-hidden shadow-[0_0_20px_rgba(0,0,0,0.8)] cursor-pointer`}
            >
              <div className="absolute inset-0 w-full h-full bg-gradient-to-r from-cyan-500/20 to-rose-500/20 opacity-0 group-hover:opacity-100 transition-opacity duration-500"></div>
              <span className="relative z-10 text-xl font-bold uppercase tracking-[0.2em] text-cyan-300 group-hover:text-white transition-colors drop-shadow-[0_0_10px_rgba(0,240,255,0.8)]">
                {user ? 'Enter System' : 'Sign In with Google'}
              </span>
            </button>
          </div>
        </div>
      )}

      {/* ------------------------------------------------------------------ */}
      {/* 2. ONBOARDING OVERLAY VIEW */}
      {/* ------------------------------------------------------------------ */}
      {appState === 'onboarding' && (
        <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#020205]/60 backdrop-blur-sm p-6 overflow-hidden">
          <div className="absolute inset-0 noise-bg opacity-30 mix-blend-overlay pointer-events-none"></div>
          
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[60vw] h-[60vw] max-w-[800px] max-h-[800px] bg-cyan-600/10 rounded-full blur-[120px] pointer-events-none"></div>
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[40vw] h-[40vw] max-w-[500px] max-h-[500px] bg-rose-600/5 rounded-full blur-[100px] pointer-events-none"></div>

          <div className="relative z-10 flex flex-col items-center max-w-4xl mx-auto text-center animate-fade-in-up">
            <div className="mb-12 transform hover:scale-105 transition-transform duration-700">
              <NovaLogo isActive={true} className="w-32 h-32 md:w-48 md:h-48" spinSpeed="16s" glowOpacity={0.3} />
            </div>
            
            <h1 className="text-5xl md:text-7xl font-black tracking-tighter mb-6 bg-clip-text text-transparent bg-gradient-to-r from-cyan-300 via-blue-400 to-rose-400 drop-shadow-[0_0_20px_rgba(0,240,255,0.2)] uppercase">
              Project Nova
            </h1>
            
            <div className="w-24 h-1 bg-gradient-to-r from-cyan-500 to-rose-500 mx-auto mb-10 rounded-full shadow-[0_0_10px_rgba(244,63,94,0.3)]"></div>
            
            <p className="text-lg md:text-2xl text-cyan-50/90 font-light leading-relaxed mb-16 max-w-3xl drop-shadow-md">
              A comprehensive list of who <span className="font-bold text-cyan-300">Dogtopia of Decatur</span> needs to follow up with to get back into the facility and get enrolled.
              <br/><br/>
              <span className="block mt-4 text-xl md:text-2xl font-bold uppercase tracking-widest text-cyan-300">
                This list being
              </span>
              <span className="block mt-2 text-3xl md:text-4xl font-black uppercase tracking-widest text-transparent bg-clip-text bg-gradient-to-r from-rose-400 to-orange-400">
                A Road 2 Revenue.
              </span>
            </p>
            
            <button 
              onClick={handleCompleteOnboarding}
              className="group relative px-10 py-5 rounded-full bg-black/40 border border-cyan-500/50 hover:border-cyan-400 transition-all duration-500 overflow-hidden shadow-[0_0_15px_rgba(0,0,0,0.5)]"
            >
              <div className="absolute inset-0 w-full h-full bg-gradient-to-r from-cyan-500/20 to-rose-500/20 opacity-0 group-hover:opacity-100 transition-opacity duration-500"></div>
              <span className="relative z-10 text-xl font-bold uppercase tracking-[0.2em] text-cyan-300 group-hover:text-white transition-colors drop-shadow-[0_0_10px_rgba(0,240,255,0.6)]">
                Initialize System
              </span>
            </button>
          </div>
        </div>
      )}

      {/* ------------------------------------------------------------------ */}
      {/* 3. MAIN DASHBOARD VIEW */}
      {/* ------------------------------------------------------------------ */}
      {appState === 'dashboard' && (
        <div className="animate-fade-in-up">
          <header className="relative z-20 p-6 md:p-8 border-b border-white/10 bg-black/40 backdrop-blur-xl">
            <div className="max-w-7xl mx-auto flex flex-col xl:flex-row justify-between items-center gap-8">
              <div className="flex items-center space-x-6 w-full xl:w-auto justify-center xl:justify-start">
                <div className="flex items-center justify-center transform hover:scale-110 transition-transform duration-500">
                  <NovaLogo isActive={true} className="w-16 h-16" spinSpeed="24s" />
                </div>
                <div className="text-center xl:text-left">
                  <div className="flex flex-col md:flex-row items-center justify-center xl:justify-start gap-2 md:gap-4 mb-1">
                    <h1 className="text-3xl md:text-4xl font-black tracking-tight bg-clip-text text-transparent bg-gradient-to-r from-cyan-400 via-blue-500 to-rose-500 drop-shadow-[0_0_15px_rgba(0,240,255,0.4)]">
                      Road 2 Revenue (R2R)
                    </h1>
                  </div>
                  <p className="text-xs md:text-sm text-blue-200/80 uppercase tracking-[0.2em] font-semibold">Status Engine</p>
                </div>
              </div>

              <div className="flex flex-col md:flex-row items-center gap-6 w-full xl:w-auto overflow-hidden">
                <div className="flex items-center gap-3">
                  <button 
                    onClick={handleExportCSV}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-slate-800 hover:bg-slate-700 text-gray-300 hover:text-white font-bold tracking-wider text-[10px] uppercase border border-white/10 transition-all"
                  >
                    <FourDIcon type="default" className="w-3 h-3" />
                    <span>Export CSV</span>
                  </button>

                  <button 
                    onClick={() => setShowAddPetModal(true)}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-black tracking-widest text-[10px] uppercase shadow-[0_0_10px_rgba(16,185,129,0.3)] hover:shadow-[0_0_15px_rgba(16,185,129,0.5)] border border-emerald-400/30 transition-all transform hover:-translate-y-0.5"
                  >
                    <div className="bg-white/20 p-0.5 rounded-full">
                      <FourDIcon type="default" className="w-2.5 h-2.5 text-white" />
                    </div>
                    <span>Add Pet</span>
                  </button>

                  <button 
                    onClick={() => setShowProfile(true)}
                    className="flex items-center gap-3 px-4 py-2 rounded-full bg-slate-900/50 border border-white/10 hover:border-cyan-500/50 hover:bg-slate-800 transition-all shadow-lg group"
                  >
                    <div className="w-8 h-8 rounded-full bg-slate-800 border-2 border-slate-700 overflow-hidden group-hover:border-cyan-400 transition-colors flex items-center justify-center">
                      {profileData.avatarUrl ? (
                        <img src={profileData.avatarUrl} alt="Avatar" className="w-full h-full object-cover" />
                      ) : (
                        <FourDIcon type="avatar" className="w-5 h-5 text-cyan-400" />
                      )}
                    </div>
                    <span className="text-sm font-bold text-gray-300 group-hover:text-white transition-colors">
                      {profileData.displayName || 'Operator Profile'}
                    </span>
                  </button>
                </div>

                <nav className="flex gap-2 p-1.5 bg-black/50 rounded-full backdrop-blur-2xl border border-white/10 shadow-[0_8px_32px_rgba(0,0,0,0.6)] overflow-x-auto max-w-full hide-scroll">
                  {['All', 'Completed', 'Not Completed', 'Passed and Not Enrolled', 'Failed Meet & Greet', 'Need a Follow Up', 'Unknown'].map((f) => (
                    <button
                      key={f}
                      onClick={() => setFilter(f)}
                      className={`whitespace-nowrap px-5 py-2.5 rounded-full text-xs md:text-sm font-bold tracking-wide transition-all duration-500 ease-out ${
                        filter === f 
                          ? 'bg-gradient-to-r from-cyan-500 to-rose-500 text-white shadow-[0_0_20px_rgba(244,63,94,0.4)] transform scale-105 border border-white/20' 
                          : 'text-gray-400 hover:text-white hover:bg-white/10 hover:scale-105'
                      }`}
                    >
                      {f}
                    </button>
                  ))}
                </nav>
              </div>
            </div>
          </header>

          <main className="relative z-10 max-w-7xl mx-auto p-8">
            <DashboardSection petsData={petsData} />
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-12 relative z-10">
              <div className="relative overflow-hidden bg-slate-900/30 backdrop-blur-2xl border border-blue-500/20 p-6 rounded-3xl shadow-[0_10px_40px_-10px_rgba(0,240,255,0.1)]">
                <div className="absolute inset-0 noise-bg opacity-20 mix-blend-overlay pointer-events-none"></div>
                <h3 className="text-blue-400 uppercase tracking-widest text-xs font-black mb-2 relative z-10">Total Nodes</h3>
                <p className="text-5xl font-black text-transparent bg-clip-text bg-gradient-to-br from-blue-200 to-blue-500 relative z-10">{stats.total}</p>
              </div>
              <div className="relative overflow-hidden bg-gradient-to-br from-cyan-900/20 to-blue-900/10 backdrop-blur-2xl border border-cyan-500/40 p-6 rounded-3xl shadow-[0_10px_40px_-10px_rgba(0,240,255,0.3)]">
                <div className="absolute inset-0 noise-bg opacity-20 mix-blend-overlay pointer-events-none"></div>
                <h3 className="text-cyan-400 uppercase tracking-widest text-xs font-black mb-2 relative z-10">Completed</h3>
                <p className="text-5xl font-black text-transparent bg-clip-text bg-gradient-to-br from-cyan-300 to-blue-500 relative z-10">{stats.enabled}</p>
              </div>
              <div className="relative overflow-hidden bg-gradient-to-br from-rose-900/20 to-pink-900/10 backdrop-blur-2xl border border-rose-500/40 p-6 rounded-3xl shadow-[0_10px_40px_-10px_rgba(244,63,94,0.3)]">
                <div className="absolute inset-0 noise-bg opacity-20 mix-blend-overlay pointer-events-none"></div>
                <h3 className="text-rose-400 uppercase tracking-widest text-xs font-black mb-2 relative z-10">Not Completed</h3>
                <p className="text-5xl font-black text-transparent bg-clip-text bg-gradient-to-br from-rose-300 to-red-500 relative z-10">{stats.disabled}</p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-8">
              {filteredData.map(pet => (
                <motion.div layoutId={`pet-card-container-${pet.id}`} key={pet.id} className="w-full h-full">
                  <PetCard 
                    pet={pet} 
                    isActive={activeCards.has(pet.id)} 
                    notes={petsData[pet.id]?.notes}
                    onNotesChange={(notes) => updateNotes(pet.id, notes)}
                    followUps={petsData[pet.id]?.followUps}
                    onFollowUpChange={(type, value) => updateFollowUp(pet.id, type, value)}
                    reminderTime={petsData[pet.id]?.reminderTime}
                    isRecurringReminder={petsData[pet.id]?.isRecurringReminder}
                    onReminderChange={(time, isRecurring) => updateReminder(pet.id, time, isRecurring)}
                    onActionClick={(action) => handleActionClick(pet, action)}
                    onClick={() => setSelectedPet(pet)} 
                  />
                </motion.div>
              ))}
            </div>
            
            {filteredData.length === 0 && (
              <div className="w-full text-center py-20 text-gray-400">
                <p className="text-xl">No entities match the current dimensional filter.</p>
              </div>
            )}
          </main>

          <AnimatePresence>
            {selectedPet && (
              <div className="fixed inset-0 z-[70] flex items-center justify-center p-0 sm:p-4 pointer-events-none">
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="absolute inset-0 bg-black/80 backdrop-blur-xl pointer-events-auto"
                  onClick={() => setSelectedPet(null)}
                />
                <motion.div
                  layoutId={`pet-card-container-${selectedPet.id}`}
                  className={`relative z-10 w-full h-full sm:h-auto sm:max-h-[90vh] sm:max-w-4xl sm:rounded-[2rem] overflow-hidden shadow-[0_0_80px_rgba(0,240,255,0.25)] pointer-events-auto flex flex-col ${getCardBg(activeCards.has(selectedPet.id), selectedPet.status)} ${getStatusColor(activeCards.has(selectedPet.id), selectedPet.status)}`}
                >
                  {/* Animated Background for Modal */}
                  <div className={`absolute inset-0 opacity-10 pointer-events-none ${activeCards.has(selectedPet.id) ? 'bg-gradient-to-br from-cyan-500 to-blue-600' : (selectedPet.status === 'Failed Meet & Greet' ? 'bg-gradient-to-br from-red-500 to-orange-600' : (selectedPet.status === 'Unknown' ? 'bg-gradient-to-br from-slate-500 to-gray-600' : 'bg-gradient-to-br from-rose-500 to-orange-600'))}`}></div>
                  <div className="absolute inset-0 noise-bg opacity-20 mix-blend-overlay pointer-events-none"></div>

                  <div className="p-6 sm:p-10 relative z-10 flex flex-col h-full overflow-y-auto custom-scrollbar">
                    <div className="flex justify-between items-start mb-8 shrink-0">
                      <div className="flex-1">
                        <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4 mb-2">
                          <h2 className={`text-4xl sm:text-5xl font-black tracking-wider drop-shadow-[0_0_15px_rgba(255,255,255,0.4)] ${activeCards.has(selectedPet.id) ? 'text-cyan-100' : (selectedPet.status === 'Failed Meet & Greet' ? 'text-red-100' : (selectedPet.status === 'Unknown' ? 'text-white' : 'text-rose-100'))}`}>{selectedPet.dog}</h2>
                          <FollowUpTimer reminderTime={petsData[selectedPet.id]?.reminderTime} isRecurring={petsData[selectedPet.id]?.isRecurringReminder} />
                        </div>
                        <p className="text-lg sm:text-xl font-bold text-gray-400 uppercase tracking-[0.3em]">{selectedPet.parent}</p>
                      </div>
                      <button 
                        onClick={() => setSelectedPet(null)} 
                        className="p-3 rounded-2xl bg-white/5 border border-white/10 hover:bg-white/10 hover:border-white/20 transition-all flex items-center justify-center group shrink-0 ml-4"
                      >
                        <FourDIcon type="close" className="w-6 h-6 text-gray-400 group-hover:text-white transition-colors" />
                      </button>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-8 sm:gap-10 mb-10 flex-1">
                      <div className="space-y-6">
                        <div className="group/info">
                          <label className={`text-[10px] font-black uppercase tracking-[0.3em] text-gray-500 block mb-2 transition-colors ${activeCards.has(selectedPet.id) ? 'group-hover/info:text-cyan-400' : (selectedPet.status === 'Failed Meet & Greet' ? 'group-hover/info:text-red-400' : (selectedPet.status === 'Unknown' ? 'group-hover/info:text-slate-300' : 'group-hover/info:text-rose-400'))}`}>Email Protocol</label>
                          <div className={`flex items-center gap-3 p-4 rounded-2xl bg-black/40 border border-white/5 transition-all ${activeCards.has(selectedPet.id) ? 'hover:border-cyan-500/30' : (selectedPet.status === 'Failed Meet & Greet' ? 'hover:border-red-500/30' : (selectedPet.status === 'Unknown' ? 'hover:border-slate-400/30' : 'hover:border-rose-500/30'))}`}>
                            <FourDIcon type="email" className={`w-5 h-5 shrink-0 ${getIconColor(activeCards.has(selectedPet.id), selectedPet.status)}`} />
                            <p className="text-gray-200 font-bold tracking-wide break-all">{selectedPet.email}</p>
                          </div>
                        </div>
                        <div className="group/info">
                          <label className={`text-[10px] font-black uppercase tracking-[0.3em] text-gray-500 block mb-2 transition-colors ${activeCards.has(selectedPet.id) ? 'group-hover/info:text-cyan-400' : (selectedPet.status === 'Failed Meet & Greet' ? 'group-hover/info:text-red-400' : (selectedPet.status === 'Unknown' ? 'group-hover/info:text-slate-300' : 'group-hover/info:text-rose-400'))}`}>Voice Channel</label>
                          <div className={`flex items-center gap-3 p-4 rounded-2xl bg-black/40 border border-white/5 transition-all ${activeCards.has(selectedPet.id) ? 'hover:border-cyan-500/30' : (selectedPet.status === 'Failed Meet & Greet' ? 'hover:border-red-500/30' : (selectedPet.status === 'Unknown' ? 'hover:border-slate-400/30' : 'hover:border-rose-500/30'))}`}>
                            <FourDIcon type="call" className={`w-5 h-5 shrink-0 ${getIconColor(activeCards.has(selectedPet.id), selectedPet.status)}`} />
                            <p className="text-gray-200 font-bold tracking-wide">{selectedPet.phone}</p>
                          </div>
                        </div>
                        <div>
                          <label className="text-[10px] font-black uppercase tracking-[0.3em] text-gray-500 block mb-3">Follow Up Matrix</label>
                          <div className="flex gap-3">
                            {(['call', 'email', 'text'] as const).map((type) => {
                              const currentStatus = getStatusFromValue(petsData[selectedPet.id]?.followUps?.[type]);
                              const isCompleted = currentStatus === 'completed' || petsData[selectedPet.id]?.followUps?.[type] === true as any;
                              return (
                                <motion.button 
                                  key={type}
                                  onClick={() => {
                                    const next = currentStatus === 'pending' ? 'completed' : isCompleted ? null : 'pending';
                                    updateFollowUp(selectedPet.id, type, next as any);
                                  }}
                                  className={`relative overflow-hidden flex-1 py-4 rounded-2xl text-[10px] font-black tracking-widest flex flex-col items-center justify-center gap-2 transition-all active:scale-95 border-2 ${getFollowUpStyle(petsData[selectedPet.id]?.followUps?.[type], type)}`}
                                  animate={isCompleted ? { scale: [1, 1.05, 1], transition: { duration: 0.3 } } : {}}
                                >
                                  {isCompleted && (
                                    <motion.div 
                                      className="absolute inset-0 bg-white/20"
                                      initial={{ scale: 0, opacity: 0.5 }}
                                      animate={{ scale: 2, opacity: 0 }}
                                      transition={{ duration: 0.5 }}
                                    />
                                  )}
                                  <div className="flex items-center gap-2 relative z-10">
                                    <FourDIcon type={type} className="w-5 h-5" />
                                    {currentStatus === 'pending' && <span className="w-2 h-2 rounded-full bg-amber-400 animate-pulse shadow-[0_0_10px_rgba(245,158,11,0.8)]" />}
                                    {isCompleted && <span className="w-2 h-2 rounded-full bg-emerald-400 shadow-[0_0_10px_rgba(16,185,129,0.8)]" />}
                                  </div>
                                  <span className="uppercase relative z-10">{type}</span>
                                </motion.button>
                              );
                            })}
                          </div>
                        </div>
                      </div>
                      
                      <div className="flex flex-col h-full min-h-[300px]">
                        <label className="text-[10px] font-black uppercase tracking-[0.3em] text-gray-500 block mb-3">Mission Notes</label>
                        <div className="flex-1 flex flex-col">
                          <ModalNotes 
                            initialNotes={petsData[selectedPet.id]?.notes || ''} 
                            onSave={(notes) => updateNotes(selectedPet.id, notes)} 
                          />
                        </div>
                      </div>
                    </div>

                    {petsData[selectedPet.id]?.callLogs && petsData[selectedPet.id].callLogs.length > 0 && (
                      <div className="mb-10 shrink-0">
                        <label className="text-[10px] font-black uppercase tracking-[0.3em] text-gray-500 block mb-3">Call History</label>
                        <div className="space-y-3 max-h-40 overflow-y-auto pr-2 custom-scrollbar">
                          {petsData[selectedPet.id].callLogs.sort((a: any, b: any) => b.timestamp - a.timestamp).map((log: any, index: number) => (
                            <div key={index} className="bg-black/40 border border-white/5 rounded-xl p-4 flex flex-col gap-2">
                              <div className="flex justify-between items-center text-xs text-gray-400">
                                <span>{new Date(log.timestamp).toLocaleString()}</span>
                                <span className="font-mono bg-white/5 px-2 py-1 rounded-md">{log.duration} mins</span>
                              </div>
                              {log.notes && <p className="text-sm text-gray-300">{log.notes}</p>}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    <div className="pt-8 mt-auto border-t border-white/10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6 shrink-0">
                      <div className="flex flex-col items-start">
                        <span className="text-[10px] font-black uppercase tracking-[0.3em] text-gray-500 mb-2">Current Status</span>
                        <div className={`flex items-center gap-3 px-4 py-2.5 rounded-xl border ${getStatusTagStyle(selectedPet.status)}`}>
                          <FourDIcon type={getStatusIcon(selectedPet.status) as any} className="w-4 h-4" />
                          <span className="font-black uppercase text-sm tracking-[0.2em]">{selectedPet.status}</span>
                        </div>
                      </div>
                      <button 
                        onClick={() => {
                          setPetToConfirm(selectedPet.id);
                        }}
                        className={`w-full sm:w-auto px-10 py-4 rounded-full font-black uppercase tracking-[0.2em] text-xs transition-all duration-500 border-2 ${
                          activeCards.has(selectedPet.id)
                            ? 'bg-rose-600/20 text-rose-400 border-rose-500/40 hover:bg-rose-600 hover:text-white shadow-[0_0_20px_rgba(244,63,94,0.3)]'
                            : 'bg-gradient-to-br from-cyan-500 to-blue-700 text-white border-cyan-300/50 shadow-[0_0_30px_rgba(0,240,255,0.6)] hover:shadow-[0_0_40px_rgba(0,240,255,0.8)] hover:scale-105'
                        }`}
                      >
                        {activeCards.has(selectedPet.id) ? 'Deactivate Protocol' : 'Initialize Completion'}
                      </button>
                    </div>
                  </div>
                </motion.div>
              </div>
            )}
          </AnimatePresence>

          <ConfirmModal 
            isOpen={petToConfirm !== null}
            title={petToConfirm !== null && activeCards.has(petToConfirm) ? "Remove Completion Status?" : "Mark as Completed?"}
            message={petToConfirm !== null && activeCards.has(petToConfirm) 
              ? "Are you sure you want to mark this pet as not completed? This action will remove its completed status."
              : "Are you sure you want to mark this pet as completed? This will update its status in the registry."}
            onConfirm={() => {
              if (petToConfirm !== null) {
                toggleCard(petToConfirm, true);
                setPetToConfirm(null);
              }
            }}
            onCancel={() => setPetToConfirm(null)}
          />

        </div>
      )}

      {/* ------------------------------------------------------------------ */}
      {/* ADD PET MODAL */}
      {/* ------------------------------------------------------------------ */}
      {showAddPetModal && (
        <AddPetModal 
          onClose={() => setShowAddPetModal(false)} 
          onSave={handleAddPet} 
        />
      )}

      {emailModalPet && (
        <EmailModal 
          pet={emailModalPet}
          onClose={() => setEmailModalPet(null)}
          onSend={handleSendEmail}
        />
      )}

      {callModalPet && (
        <CallLogModal 
          pet={callModalPet}
          onClose={() => setCallModalPet(null)}
          onSave={(duration, notes) => addCallLog(callModalPet.id, duration, notes)}
        />
      )}

      {/* ------------------------------------------------------------------ */}
      {/* PROFILE MODAL */}
      {/* ------------------------------------------------------------------ */}
      {showProfile && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 animate-fade-in-up">
          <div className="w-full max-w-md bg-slate-900/90 border border-cyan-500/30 rounded-3xl overflow-hidden shadow-[0_0_50px_rgba(0,240,255,0.15)] relative">
            <div className="absolute inset-0 noise-bg opacity-20 mix-blend-overlay pointer-events-none"></div>
            
            <div 
              className="h-32 w-full bg-cover bg-center border-b border-white/10 relative group cursor-pointer"
              style={{ backgroundImage: editProfile.bannerUrl ? `url(${editProfile.bannerUrl})` : 'linear-gradient(to right, #083344, #881337)' }}
              onClick={() => document.getElementById('banner-upload')?.click()}
            >
              <div className="absolute inset-0 bg-black/50 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity duration-300">
                <span className="text-white font-bold tracking-widest uppercase text-xs flex items-center gap-2">
                  <FourDIcon type="default" className="w-4 h-4" />
                  Update Banner
                </span>
              </div>
              <input type="file" id="banner-upload" className="hidden" accept="image/*" onChange={(e) => handleImageUpload(e, 'bannerUrl')} />
            </div>
            
            <div className="px-8 pb-8 relative z-10">
              <div 
                className="w-24 h-24 rounded-full border-4 border-slate-900 bg-slate-800 mx-auto -mt-12 overflow-hidden shadow-[0_0_20px_rgba(0,240,255,0.4)] mb-4 flex items-center justify-center relative group cursor-pointer"
                onClick={() => document.getElementById('avatar-upload')?.click()}
              >
                {editProfile.avatarUrl ? (
                  <img src={editProfile.avatarUrl} alt="Avatar" className="w-full h-full object-cover" />
                ) : (
                  <FourDIcon type="avatar" className="w-10 h-10 text-cyan-400" />
                )}
                <div className="absolute inset-0 bg-black/60 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity duration-300">
                  <FourDIcon type="default" className="w-6 h-6 text-white" />
                </div>
                <input type="file" id="avatar-upload" className="hidden" accept="image/*" onChange={(e) => handleImageUpload(e, 'avatarUrl')} />
              </div>
              
              <h2 className="text-2xl font-black text-center text-white mb-6 drop-shadow-md tracking-wide">Operator Profile</h2>
              
              <div className="space-y-5">
                <div>
                  <label className="block text-[10px] font-black text-cyan-400 uppercase tracking-widest mb-1.5 ml-1">Display Name</label>
                  <input 
                    type="text" 
                    value={editProfile.displayName || ''} 
                    onChange={(e) => setEditProfile({...editProfile, displayName: e.target.value})}
                    className="w-full bg-black/50 border border-white/10 rounded-xl px-4 py-3 text-sm text-white focus:outline-none focus:border-cyan-500/60 focus:bg-white/5 transition-all shadow-inner"
                    placeholder="Enter operator designation..."
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-black text-cyan-400 uppercase tracking-widest mb-1.5 ml-1">Operator Bio</label>
                  <textarea 
                    value={editProfile.bio || ''} 
                    onChange={(e) => setEditProfile({...editProfile, bio: e.target.value})}
                    rows={3}
                    className="w-full bg-black/50 border border-white/10 rounded-xl px-4 py-3 text-sm text-white focus:outline-none focus:border-cyan-500/60 focus:bg-white/5 transition-all shadow-inner resize-none"
                    placeholder="Tell us your mission..."
                  />
                </div>
              </div>
              
              <div className="mt-8 flex gap-4">
                <button 
                  onClick={() => setShowProfile(false)}
                  className="flex-1 py-3 rounded-xl bg-white/5 hover:bg-white/10 text-white font-bold transition-colors border border-white/10 text-sm tracking-wide"
                >
                  Cancel
                </button>
                <button 
                  onClick={saveProfile}
                  className="flex-1 py-3 rounded-xl bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 text-white font-bold shadow-[0_0_20px_rgba(0,240,255,0.4)] transition-all text-sm tracking-wide"
                >
                  Save Protocol
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <Dashboard />
    </ErrorBoundary>
  );
}
