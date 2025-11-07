import React, { useState, useEffect, useCallback } from "react";
import { initializeApp } from "firebase/app";
import { getAuth, signInAnonymously, onAuthStateChanged } from "firebase/auth";
import { getFirestore, doc, setDoc, onSnapshot, serverTimestamp } from "firebase/firestore";

// ----------------- Firebase Config -----------------
const firebaseConfig = {
  apiKey: "AIzaSyDHjPmJPljtMfoBmHIrw4p6tZQZ_h-P0Ts",
  authDomain: "ai-study-planner-572c9.firebaseapp.com",
  projectId: "ai-study-planner-572c9",
  storageBucket: "ai-study-planner-572c9.appspot.com",
  messagingSenderId: "54786971525",
  appId: "1:54786971525:web:60ef673345449aaa97d6ec",
};

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);
const auth = getAuth(app);
const appId = "study-planner-app";

// ----------------- Gemini Config -----------------
const GEMINI_API_KEY = "AIzaSyCQGXHS3ZnC_u7qAQL8YmpRpaDQt4lCSwY"; // <-- Your API Key
const GEMINI_MODEL = "gemini-2.5-flash-preview-09-2025";
const API_URL = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${GEMINI_API_KEY}`;

// ----------------- JSON Schema -----------------
const SCHEDULE_RESPONSE_SCHEMA = {
  type: "ARRAY",
  items: {
    type: "OBJECT",
    properties: {
      date: { type: "STRING" },
      tasks: {
        type: "ARRAY",
        items: {
          type: "OBJECT",
          properties: {
            timeSlot: { type: "STRING" },
            topic: { type: "STRING" },
            durationMinutes: { type: "NUMBER" },
          },
          required: ["timeSlot", "topic", "durationMinutes"],
        },
      },
    },
    required: ["date", "tasks"],
  },
};

// ----------------- Icons -----------------
const BookOpen = (props) => (
  <svg {...props} xmlns="http://www.w3.org/2000/svg" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M2 13h6" /><path d="M2 9h6" /><path d="M2 5h6" />
    <path d="M21 12c-1.66 0-3-1.34-3-3V6c0-1.66 1.34-3 3-3" />
    <path d="M21 12c-1.66 0-3 1.34-3 3v3c0 1.66 1.34 3 3 3" />
    <path d="M8 5v14c0 1.66-1.34 3-3 3H3c-1.66 0-3-1.34-3-3V5c0-1.66 1.34-3 3-3h2c1.66 0 3 1.34 3 3z" />
  </svg>
);

const Zap = (props) => (
  <svg {...props} xmlns="http://www.w3.org/2000/svg" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" />
  </svg>
);

const Clock = (props) => (
  <svg {...props} xmlns="http://www.w3.org/2000/svg" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="12" cy="12" r="10" />
    <polyline points="12 6 12 12 16 14" />
  </svg>
);

const Calendar = (props) => (
  <svg {...props} xmlns="http://www.w3.org/2000/svg" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M8 2v4"/><path d="M16 2v4"/><rect width="18" height="18" x="3" y="4" rx="2"/><path d="M3 10h18"/>
  </svg>
);

// ----------------- Schedule Display -----------------
const ScheduleDisplay = ({ schedule }) => {
  if (!schedule || schedule.length === 0)
    return <p className="text-center text-gray-500 py-8">Your intelligent schedule will appear here once generated.</p>;

  return (
    <div className="space-y-6">
      <h2 className="text-2xl font-bold text-gray-800 flex items-center">
        <Calendar className="w-5 h-5 mr-2 text-indigo-500" />
        Generated Study Plan
      </h2>
      <div className="divide-y divide-indigo-100 rounded-xl bg-white shadow-lg border border-indigo-100">
        {schedule.map((dayPlan) => (
          <div key={dayPlan.date} className="p-4 sm:p-6">
            <h3 className="text-lg font-semibold text-indigo-700 mb-3 border-b border-indigo-100 pb-2">
              {new Date(dayPlan.date).toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric" })}
            </h3>
            <ul className="space-y-3">
              {dayPlan.tasks.map((task, index) => (
                <li key={index} className="flex justify-between items-center p-3 bg-indigo-50 rounded-lg transition duration-200 hover:bg-indigo-100">
                  <div className="flex flex-col">
                    <p className="font-medium text-gray-800">{task.topic}</p>
                    <p className="text-sm text-indigo-600 flex items-center">
                      <Clock className="w-3 h-3 mr-1" />
                      {task.timeSlot}
                    </p>
                  </div>
                  <span className="text-sm font-semibold text-indigo-800 bg-indigo-200 px-3 py-1 rounded-full">
                    {task.durationMinutes} min
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </div>
  );
};

// ----------------- Main App -----------------
const App = () => {
  const [userId, setUserId] = useState(null);
  const [isAuthReady, setIsAuthReady] = useState(false);
  const [goal, setGoal] = useState("Biology Midterm Exam");
  const [deadline, setDeadline] = useState(new Date().toISOString().substring(0, 10));
  const [availabilityText, setAvailabilityText] = useState("Mon-Fri: 9-12, 6-8 PM. Weekends: 10-4.");
  const [syllabusText, setSyllabusText] = useState("Cell Structure (High), Genetics (Medium), Evolution (Low).");
  const [schedule, setSchedule] = useState(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState(null);

  // ----------------- Firebase Auth -----------------
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      if (user) setUserId(user.uid);
      setIsAuthReady(true);
    });
    signInAnonymously(auth);
    return () => unsubscribe();
  }, []);

  // ----------------- Firestore Listener -----------------
  useEffect(() => {
    if (!userId) return;
    const docRef = doc(db, `artifacts/${appId}/users/${userId}/schedules/latest`);
    const unsubscribe = onSnapshot(docRef, (docSnap) => {
      if (docSnap.exists()) setSchedule(docSnap.data().plan);
    });
    return () => unsubscribe();
  }, [userId]);

  // ----------------- Generate Schedule -----------------
  const generateSchedule = useCallback(async () => {
    setIsLoading(true);
    setError(null);

    const systemPrompt = "You are a world-class study planner AI. Generate a JSON schedule strictly following the schema.";
    const userQuery = `Goal: ${goal}\nDeadline: ${deadline}\nAvailability: ${availabilityText}\nSyllabus: ${syllabusText}`;

    const payload = {
      contents: [{ parts: [{ text: userQuery }] }],
      systemInstruction: { parts: [{ text: systemPrompt }] },
      generationConfig: { responseMimeType: "application/json", responseSchema: SCHEDULE_RESPONSE_SCHEMA },
    };

    try {
      let generatedPlan;

      if (GEMINI_API_KEY) {
        const res = await fetch(API_URL, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        const jsonText = data?.candidates?.[0]?.content?.parts?.[0]?.text;
        generatedPlan = JSON.parse(jsonText);
      } else {
        // fallback mock schedule
        generatedPlan = [
          {
            date: new Date().toISOString(),
            tasks: [
              { timeSlot: "9:00 AM - 10:00 AM", topic: "Cell Structure", durationMinutes: 60 },
              { timeSlot: "10:15 AM - 11:15 AM", topic: "Genetics", durationMinutes: 60 },
            ],
          },
        ];
      }

      // Update state and Firestore
      setSchedule(generatedPlan);
      if (userId) {
        const docRef = doc(db, `artifacts/${appId}/users/${userId}/schedules/latest`);
        await setDoc(docRef, {
          plan: generatedPlan,
          goal,
          deadline,
          syllabus: syllabusText,
          timestamp: serverTimestamp(),
        });
      }
    } catch (err) {
      console.error(err);
      setError("Failed to generate schedule. Using mock schedule.");
    }

    setIsLoading(false);
  }, [goal, deadline, availabilityText, syllabusText, userId]);

  return (
    <div className="min-h-screen bg-gray-50 font-sans p-4 sm:p-8">
      <div className="max-w-7xl mx-auto">
        <header className="py-6 mb-8 border-b border-indigo-200">
          <h1 className="text-4xl font-extrabold text-indigo-800 flex items-center">
            <Zap className="w-8 h-8 mr-3 text-indigo-500 fill-indigo-500" />
            GenStudy AI Planner
          </h1>
          <p className="text-gray-600 mt-1">Personalized, adaptive learning paths powered by Gemini.</p>
        </header>

        {error && (
          <div className="bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded-xl mb-6 shadow-md" role="alert">
            <strong>Error:</strong> {error}
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          <div className="lg:col-span-1 space-y-6">
            <div className="bg-white p-6 rounded-xl shadow-lg border border-gray-100">
              <h2 className="text-xl font-bold text-gray-800 mb-4 flex items-center">
                <BookOpen className="w-5 h-5 mr-2 text-indigo-500" />
                1. Define Your Goal
              </h2>
              <input type="text" value={goal} onChange={(e) => setGoal(e.target.value)} placeholder="Goal" className="w-full mb-3 rounded-lg border-gray-300 shadow-sm p-2" />
              <input type="date" value={deadline} onChange={(e) => setDeadline(e.target.value)} className="w-full mb-3 rounded-lg border-gray-300 shadow-sm p-2" />
              <textarea value={availabilityText} onChange={(e) => setAvailabilityText(e.target.value)} rows="3" placeholder="Availability" className="w-full mb-3 rounded-lg border-gray-300 shadow-sm p-2" />
            </div>

            <div className="bg-white p-6 rounded-xl shadow-lg border border-gray-100">
              <h2 className="text-xl font-bold text-gray-800 mb-4 flex items-center">
                <BookOpen className="w-5 h-5 mr-2 text-indigo-500" />
                2. Syllabus Content
              </h2>
              <textarea value={syllabusText} onChange={(e) => setSyllabusText(e.target.value)} rows="6" placeholder="Syllabus" className="w-full rounded-lg border-gray-300 shadow-sm p-2" />
              <button onClick={generateSchedule} disabled={isLoading} className={`w-full mt-4 py-3 rounded-xl text-white font-semibold ${isLoading ? "bg-indigo-400" : "bg-indigo-600 hover:bg-indigo-700"}`}>
                {isLoading ? "Generating..." : "Generate AI Study Plan"}
              </button>
            </div>
          </div>

          <div className="lg:col-span-2">
            <ScheduleDisplay schedule={schedule} />
          </div>
        </div>
      </div>
    </div>
  );
};

export default App;

