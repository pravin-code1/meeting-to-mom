# 🎙️ Meeting Audio-to-MOM Extractor (Teams-Ready Prototype)

A fast, lightweight web application that converts recorded meeting audio (spoken in corporate English, Tamil, or Tanglish / Tamil-English mix) into structured, professional **Minutes of Meeting (MOM)** in 100% fluent business English.

Powered by **Groq's ultra-fast free tier models**:
- 🎧 **Speech-to-Text**: `whisper-large-v3`
- 🧠 **Structuring & Translation**: `llama-3.3-70b-versatile`

---

## 🌟 Key Features

1. **Bilingual & Tanglish Transcription**:
   - Accurately captures technical corporate conversations with code-switching (e.g. *"Innaiku deploy pannalam, client kitta status update pannu"*).
   - Generates 100% polished, executive-level business English notes.
2. **Comprehensive MOM Output**:
   - 📌 **Executive Summary**: 2–3 high-level overview sentences.
   - 💡 **Key Discussion Highlights**: Core topics covered.
   - 🎯 **Decisions Made**: Clear list of agreed-upon decisions.
   - ✅ **Action Items Table**: Specific tasks with assigned owners, deadlines, and priority badges.
   - 📝 **Full Transcript**: Expandable accordion with one-click transcript copy.
3. **Microsoft Teams Integration**:
   - Fluent UI styling matching Microsoft Teams design (`#5B5FC7`).
   - One-click **"Copy MOM for Teams/Email"** formatted in markdown with tables and emoji bullets ready to paste directly into Teams channels or Outlook.
   - Ready-to-sideload Teams App Manifest in `teams/manifest.json`.
4. **Built-in Audio Optimization**:
   - Supports MP3, WAV, M4A, WEBM, and OGG.
   - Automatic background compression with FFmpeg if files exceed Groq's 25MB limit.

---

## 🚀 Quick Start Guide

### 1. Install Dependencies
```bash
npm install
```

### 2. Configure Your Groq API Key
Ensure `.env` contains your Groq API Key:
```env
GROQ_API_KEY=gsk_your_key_here
PORT=3000
```

### 3. Start the Application
```bash
npm start
```
Open your browser and navigate to:
👉 **`http://localhost:3000`**

---

## 🏢 Sideloading into Microsoft Teams as a Tab

1. Start your local server (`npm start`).
2. If exposing to Teams cloud, use an HTTPS tunnel like ngrok:
   ```bash
   npx ngrok http 3000
   ```
3. Update `teams/manifest.json` with your ngrok URL.
4. Zip `manifest.json`, `color.png`, and `outline.png` into `teams-app.zip`.
5. In Microsoft Teams, go to **Apps** ➔ **Manage your apps** ➔ **Upload a custom app** and select the zip file!
