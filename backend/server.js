const express = require("express");
const cors = require("cors");
const { PrismaClient } = require("@prisma/client");
const { createServer } = require("http");
const { Server } = require("socket.io");
const axios = require("axios"); // New
const FormData = require("form-data"); // New
const fs = require("fs"); // New
require("dotenv").config();

const app = express();
const httpServer = createServer(app);
const io = new Server(httpServer, {
  cors: { origin: "http://localhost:3000", methods: ["GET", "POST"] },
});

const prisma = new PrismaClient();
const PORT = process.env.PORT || 5000;

app.use(cors());
app.use(express.json());

// --- WEBSOCKET LOGIC ---
io.on("connection", (socket) => {
  console.log("User connected:", socket.id);
  let audioBuffer = [];

  // 1. Receive Audio Chunks
  socket.on("audio_stream", (data) => {
    audioBuffer.push(data);
  });

  // 2. Process Audio when user clicks "Finish Answer"
  // 2. Process Audio when user clicks "Stop Answer"
  socket.on("audio_end", async () => {
    console.log("Processing audio...");

    if (audioBuffer.length === 0) {
      console.log("Buffer empty, ignoring.");
      return;
    }

    const audioBlob = Buffer.concat(audioBuffer);
    audioBuffer = []; // Clear buffer immediately

    // --- FIX: Use a Timestamp to make the filename unique every time ---
    const timestamp = Date.now();
    const filePath = `./temp_${socket.id}_${timestamp}.webm`;

    // Write file safely
    try {
      fs.writeFileSync(filePath, audioBlob);
    } catch (err) {
      console.error("Error writing temp file:", err);
      return;
    }

    try {
      // A. Send to Python AI
      const formData = new FormData();
      formData.append("file", fs.createReadStream(filePath));

      const response = await axios.post(
        "http://localhost:8000/process-audio",
        formData,
        { headers: formData.getHeaders() }
      );

      const { message, transcription } = response.data;
      console.log("User said:", transcription);
      console.log("AI said:", message);

      // B. Save to Database
      if (transcription && message) {
        await prisma.message.create({
          data: { role: "user", content: transcription },
        });

        await prisma.message.create({
          data: { role: "ai", content: message },
        });
      }

      // C. Send back to Frontend
      socket.emit("transcription", { text: transcription });
      socket.emit("ai_response", { message: message });
    } catch (error) {
      console.error("Error connecting to Python AI:", error.message);
      socket.emit("error", { message: "AI processing failed." });
    } finally {
      // Cleanup: Delete the file
      if (fs.existsSync(filePath)) {
        try {
          fs.unlinkSync(filePath);
        } catch (e) {
          console.log(
            "Could not delete temp file (locked by Windows), will delete later."
          );
        }
      }
    }
  });

  socket.on("disconnect", () => {
    console.log("User disconnected");
  });
});
// ... existing code ...

// --- NEW: Code Execution Route ---
// --- NEW: Code Execution Route ---
app.post("/api/run", async (req, res) => {
  const { code, language } = req.body;

  try {
    // CORRECT URL: Use the external Piston API, NOT localhost
    const response = await axios.post(
      "https://emkc.org/api/v2/piston/execute",
      {
        language: language || "python",
        version: "3.10.0",
        files: [{ content: code }],
      }
    );

    // Send the output back to Frontend
    res.json(response.data.run);
  } catch (error) {
    console.error("Execution Error:", error.message);
    res.status(500).json({ output: "Error executing code." });
  }
});

// ... httpServer.listen(...)
httpServer.listen(PORT, () => {
  console.log(`Socket Server running on http://localhost:${PORT}`);
});
