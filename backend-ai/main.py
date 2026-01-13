import os
import uuid  # <--- NEW: For unique filenames
from fastapi import FastAPI, UploadFile, File
from openai import OpenAI
from dotenv import load_dotenv
import uvicorn
import shutil
from pathlib import Path

# 1. Load Environment Variables
env_path = Path('.') / '.env'
load_dotenv(dotenv_path=env_path)

# 2. Setup Groq Client
client = OpenAI(
    api_key=os.getenv("GROQ_API_KEY"), 
    base_url="https://api.groq.com/openai/v1"
)

app = FastAPI()

# Store conversation history
conversation_history = [
    {"role": "system", "content": "You are a professional technical interviewer. Keep your answers concise and helpful."}
]

@app.get("/")
def health_check():
    return {"status": "AI Brain is active (Powered by Groq) 🧠"}

@app.post("/process-audio")
async def process_audio(file: UploadFile = File(...)):
    # --- FIX: Generate a unique name for every new recording ---
    unique_id = uuid.uuid4().hex
    temp_filename = f"temp_{unique_id}.webm"
    audio_file = None

    try:
        # A. Save the uploaded audio file
        with open(temp_filename, "wb") as buffer:
            shutil.copyfileobj(file.file, buffer)

        # B. Transcribe Audio (Groq Whisper)
        audio_file = open(temp_filename, "rb")
        transcript = client.audio.transcriptions.create(
            model="whisper-large-v3", 
            file=audio_file,
            response_format="text"
        )
        
        # Handle response format safely
        user_text = transcript if isinstance(transcript, str) else transcript.text
        
        # Guard clause: If user said nothing (silent audio), stop here.
        if not user_text or len(user_text.strip()) == 0:
            return {"message": "I didn't hear anything. Could you speak closer to the mic?", "transcription": "(No speech detected)"}

        print(f"Candidate said: {user_text}")

        # C. Generate AI Response
        conversation_history.append({"role": "user", "content": user_text})
        
        gpt_response = client.chat.completions.create(
            model="llama-3.3-70b-versatile", 
            messages=conversation_history
        )
        
        ai_text = gpt_response.choices[0].message.content
        conversation_history.append({"role": "assistant", "content": ai_text})
        
        return {"message": ai_text, "transcription": user_text}

    except Exception as e:
        print(f"CRITICAL ERROR: {str(e)}") # This will print the exact reason in your terminal
        return {"message": "Error processing audio", "error": str(e)}

    finally:
        # Cleanup: Close and Delete
        if audio_file:
            audio_file.close()
        
        # Try to delete, but don't crash if Windows holds onto it
        if os.path.exists(temp_filename):
            try:
                os.remove(temp_filename)
            except:
                print(f"Warning: Could not delete temp file {temp_filename} (Windows locked it)")
                pass

if __name__ == "__main__":
    uvicorn.run(app, host="0.0.0.0", port=8000)