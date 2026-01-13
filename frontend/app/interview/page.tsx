"use client";

import { useEffect, useRef, useState } from "react";
import Editor from "@monaco-editor/react";
import { Mic, Square, Play, MessageSquare } from "lucide-react"; // Added MessageSquare icon
import { io } from "socket.io-client";

const socket = io("http://localhost:5000");

type Message = {
  role: "user" | "ai";
  text: string;
};

export default function InterviewPage() {
  // --- STATE ---
  const [isVideoOn, setIsVideoOn] = useState(true);
  const [isMicOn, setIsMicOn] = useState(false);

  // NEW: Store the full chat history
  const [messages, setMessages] = useState<Message[]>([
    { role: "ai", text: "Hello! I am your AI Interviewer. Ready to begin?" },
  ]);

  const [code, setCode] = useState(
    "# Write your python code here\nprint('Hello AI')"
  );
  const [output, setOutput] = useState("Output will appear here...");
  const [isRunning, setIsRunning] = useState(false);

  const videoRef = useRef<HTMLVideoElement>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chatEndRef = useRef<HTMLDivElement>(null); // To auto-scroll

  // 1. SETUP
  useEffect(() => {
    navigator.mediaDevices
      .getUserMedia({ video: true, audio: true })
      .then((stream) => {
        if (videoRef.current) videoRef.current.srcObject = stream;
        const mediaRecorder = new MediaRecorder(stream);
        mediaRecorderRef.current = mediaRecorder;

        mediaRecorder.ondataavailable = (event) => {
          if (event.data.size > 0 && socket.connected) {
            socket.emit("audio_stream", event.data);
          }
        };
      })
      .catch((err) => console.error("Error accessing media:", err));

    // Listen for AI replies
    socket.on("ai_response", (data) => {
      // Add AI response to chat
      setMessages((prev) => [...prev, { role: "ai", text: data.message }]);
    });

    return () => {
      socket.disconnect();
    };
  }, []);

  // Auto-scroll to bottom of chat
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  // 2. TOGGLE MIC
  const toggleRecording = () => {
    if (!isMicOn) {
      mediaRecorderRef.current?.start(1000);
      setIsMicOn(true);
    } else {
      mediaRecorderRef.current?.stop();
      setIsMicOn(false);
      socket.emit("audio_end");
      // We don't add user text here immediately because we wait for transcription
      // But we can add a placeholder if we want.
    }
  };

  // We need to capture the transcription from the backend to show what USER said
  // (We'll update the backend to send this back in a moment)
  useEffect(() => {
    socket.on("transcription", (data) => {
      setMessages((prev) => [...prev, { role: "user", text: data.text }]);
    });
  }, []);

  // 3. RUN CODE
  const runCode = async () => {
    setIsRunning(true);
    setOutput("Running...");
    try {
      const res = await fetch("http://localhost:5000/api/run", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code, language: "python" }),
      });
      const data = await res.json();
      setOutput(data.output || data.stdout || data.stderr || "No output");
    } catch (err) {
      setOutput("Failed to run code ❌");
    } finally {
      setIsRunning(false);
    }
  };

  return (
    <div className="flex h-screen bg-gray-950 text-white overflow-hidden">
      {/* --- LEFT PANEL: VIDEO & CHAT --- */}
      <div className="w-1/3 flex flex-col border-r border-gray-800">
        {/* Webcam Area */}
        <div className="h-64 bg-gray-900 relative border-b border-gray-700">
          <video
            ref={videoRef}
            autoPlay
            muted
            playsInline
            className="w-full h-full object-cover transform scale-x-[-1]"
          />
          <div className="absolute bottom-4 left-0 right-0 flex justify-center">
            <button
              onClick={toggleRecording}
              className={`px-6 py-2 rounded-full font-bold flex items-center gap-2 transition-all shadow-lg ${
                isMicOn
                  ? "bg-red-600 hover:bg-red-700 animate-pulse"
                  : "bg-blue-600 hover:bg-blue-700"
              }`}
            >
              {isMicOn ? (
                <>
                  <Square size={18} /> Stop Answer
                </>
              ) : (
                <>
                  <Mic size={18} /> Start Answer
                </>
              )}
            </button>
          </div>
        </div>

        {/* Chat History Area (NEW!) */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4 bg-gray-900">
          {messages.map((msg, idx) => (
            <div
              key={idx}
              className={`flex ${
                msg.role === "user" ? "justify-end" : "justify-start"
              }`}
            >
              <div
                className={`max-w-[85%] p-3 rounded-lg text-sm ${
                  msg.role === "user"
                    ? "bg-blue-600 text-white rounded-br-none"
                    : "bg-gray-800 text-gray-200 rounded-bl-none"
                }`}
              >
                <div className="flex items-center gap-2 mb-1 opacity-50 text-xs uppercase font-bold">
                  {msg.role === "user" ? "You" : "AI Interviewer"}
                </div>
                {msg.text}
              </div>
            </div>
          ))}
          <div ref={chatEndRef} />
        </div>
      </div>

      {/* --- RIGHT PANEL: CODE EDITOR --- */}
      <div className="w-2/3 flex flex-col bg-[#1e1e1e]">
        {/* Toolbar */}
        <div className="h-14 bg-gray-900 border-b border-gray-800 flex items-center justify-between px-6">
          <span className="font-mono text-sm text-gray-300">main.py</span>
          <button
            onClick={runCode}
            disabled={isRunning}
            className={`flex items-center gap-2 px-4 py-1.5 rounded text-sm font-medium ${
              isRunning ? "bg-gray-600" : "bg-green-600 hover:bg-green-700"
            }`}
          >
            <Play size={16} /> {isRunning ? "Running..." : "Run Code"}
          </button>
        </div>

        {/* Editor */}
        <div className="flex-1 relative">
          <Editor
            height="100%"
            defaultLanguage="python"
            theme="vs-dark"
            value={code}
            onChange={(value) => setCode(value || "")}
            options={{ minimap: { enabled: false }, fontSize: 14 }}
          />
        </div>

        {/* Output */}
        <div className="h-48 bg-black border-t border-gray-800 p-4 font-mono text-sm overflow-auto">
          <div className="text-gray-500 mb-2 uppercase text-xs tracking-wider">
            Terminal Output
          </div>
          <pre className="text-green-400 whitespace-pre-wrap">{output}</pre>
        </div>
      </div>
    </div>
  );
}
