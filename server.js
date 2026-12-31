const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const { spawn } = require('child_process');
const { Groq } = require('groq-sdk');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 3000;
const GROQ_API_KEY = process.env.GROQ_API_KEY;

if (!GROQ_API_KEY) {
  console.warn('⚠️ WARNING: GROQ_API_KEY is not defined in .env file!');
}

const groq = new Groq({ apiKey: GROQ_API_KEY });

// Ensure uploads folder exists
const uploadDir = path.join(__dirname, 'uploads');
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

// Multer setup for temporary audio uploads
const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, uploadDir),
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1e9);
    cb(null, uniqueSuffix + path.extname(file.originalname));
  }
});

const upload = multer({
  storage,
  limits: { fileSize: 150 * 1024 * 1024 } // Allow up to 150MB upload
});

app.use(express.json());

// Teams iframe embedding headers
app.use((req, res, next) => {
  res.setHeader(
    'Content-Security-Policy',
    "frame-ancestors 'self' https://teams.microsoft.com https://*.teams.microsoft.com https://*.skype.com https://*.sharepoint.com https://*.office.com https://*.office365.com;"
  );
  res.setHeader('Permissions-Policy', 'microphone=*');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  next();
});

app.use(express.static(path.join(__dirname, 'public')));

// Helper: Compress audio to lightweight MP3 if > 24MB or needed
function compressAudioWithFFmpeg(inputPath) {
  return new Promise((resolve) => {
    try {
      const stats = fs.statSync(inputPath);
      const ext = path.extname(inputPath).toLowerCase();
      
      // If it's already a clean MP3, WAV, or M4A under 24MB, use as-is.
      // WebM and OGG recorded from browsers MUST always be converted to MP3 to fix container headers for Groq Whisper.
      const alwaysConvertExts = ['.webm', '.ogg', '.webm;codecs=opus'];
      if (!alwaysConvertExts.includes(ext) && stats.size < 24 * 1024 * 1024 && ['.mp3', '.wav', '.m4a'].includes(ext)) {
        return resolve({ path: inputPath, compressed: false });
      }

      const outputPath = inputPath.replace(path.extname(inputPath), '-compressed.mp3');
      console.log(`Compressing ${inputPath} (${(stats.size / 1024 / 1024).toFixed(2)} MB) to mono MP3...`);

      const ffmpeg = spawn('ffmpeg', [
        '-y',
        '-i', inputPath,
        '-vn',
        '-ar', '16000',
        '-ac', '1',
        '-b:a', '32k',
        outputPath
      ]);

      ffmpeg.on('close', (code) => {
        if (code === 0 && fs.existsSync(outputPath)) {
          const compStats = fs.statSync(outputPath);
          console.log(`Compression done: ${(compStats.size / 1024 / 1024).toFixed(2)} MB`);
          resolve({ path: outputPath, compressed: true });
        } else {
          console.warn('FFmpeg compression finished with error, using original file');
          resolve({ path: inputPath, compressed: false });
        }
      });

      ffmpeg.on('error', (err) => {
        console.warn('FFmpeg spawn error:', err.message);
        resolve({ path: inputPath, compressed: false });
      });
    } catch (err) {
      console.warn('Compression check error:', err.message);
      resolve({ path: inputPath, compressed: false });
    }
  });
}

// Fallback LLM runner to ensure reliability across Groq accounts & model updates
async function generateMOMWithFallback(messages) {
  const models = [
    process.env.GROQ_LLM_MODEL,
    'openai/gpt-oss-120b',
    'qwen/qwen3.8-27b',
    'qwen/qwen3.6-27b',
    'openai/gpt-oss-20b',
    'groq/compound'
  ].filter(Boolean);

  let lastError = null;
  for (const model of models) {
    try {
      console.log(`Requesting MOM generation from model: ${model}...`);
      const completion = await groq.chat.completions.create({
        model,
        messages,
        response_format: { type: 'json_object' },
        temperature: 0.2
      });
      console.log(`✅ MOM successfully generated using model: ${model}`);
      return { completion, modelUsed: model };
    } catch (err) {
      console.warn(`Model ${model} failed (${err.message}). Trying fallback...`);
      lastError = err;
    }
  }
  throw lastError;
}

// Health Check API
app.get('/api/health', async (req, res) => {
  try {
    const hasKey = Boolean(process.env.GROQ_API_KEY && process.env.GROQ_API_KEY.startsWith('gsk_'));
    res.json({
      status: 'ok',
      hasKey,
      timestamp: new Date().toISOString()
    });
  } catch (err) {
    res.status(500).json({ status: 'error', message: err.message });
  }
});

// Text/Notes Processing API (Generate MOM directly without audio file)
app.post('/api/process-text', async (req, res) => {
  const { text, title } = req.body;
  if (!text || text.trim().length === 0) {
    return res.status(400).json({ error: 'Please provide text, notes, or a transcript to generate MOM.' });
  }

  try {
    console.log(`Generating MOM directly from text/notes (${text.length} characters)...`);
    const messages = [
      {
        role: 'system',
        content: `You are an expert executive meeting secretary and business analyst fluent in Tamil (தமிழ்), Tanglish (Tamil-English conversational mix), and professional business English.
Your task is to analyze meeting notes, rough bullet points, or transcripts and synthesize a 100% professional, fluent business English Minutes of Meeting (MOM).

CRITICAL RULES:
1. Accurately translate any Tamil (தமிழ்) and Tanglish context into natural, executive corporate business English.
2. Fix any phonetic misspellings, grammar issues, or typos (e.g., 'webchait' -> 'website', 'bigma' -> 'Figma', 'கணிமுழி/கனி முழி' -> 'Kanimozhi', 'இணையதல' -> 'website', 'QE' -> 'QA', 'TeeM' -> 'Teams').
3. Strictly return a valid JSON object matching this schema:
{
  "title": "Clear concise meeting title or main theme in English",
  "overview": "2 to 3 sentences high-level executive summary of what was discussed, purpose, and key outcome in fluent business English.",
  "key_points": [
    "Discussion highlight 1 in English",
    "Discussion highlight 2 in English"
  ],
  "decisions": [
    "Clear decision made 1 with context in English",
    "Clear decision made 2 in English"
  ],
  "action_items": [
    {
      "task": "Clear action description in English",
      "owner": "Person or team responsible (or 'Unassigned')",
      "deadline": "Target date or timeframe (or 'TBD')",
      "priority": "High | Medium | Low"
    }
  ]
}
4. If no decisions or action items were explicitly discussed, provide reasonable inferences or leave the list empty ([]) rather than fabricating false commitments.`
      },
      {
        role: 'user',
        content: `Here are the meeting notes/transcript:\n\n"""\n${text}\n"""\n\nPlease generate the comprehensive Minutes of Meeting (MOM) in valid JSON.`
      }
    ];

    const { completion, modelUsed } = await generateMOMWithFallback(messages);
    const momContent = completion.choices[0]?.message?.content;
    let momData = {};
    try {
      momData = JSON.parse(momContent);
    } catch (parseErr) {
      console.error('Failed to parse JSON output:', momContent);
      momData = {
        title: title || 'Meeting Notes',
        overview: momContent,
        key_points: [],
        decisions: [],
        action_items: []
      };
    }

    res.json({
      success: true,
      data: {
        ...momData,
        model_used: modelUsed,
        transcript: text,
        audio_info: {
          original_name: 'Pasted Notes / Live Text',
          size_mb: 'N/A',
          duration: null
        }
      }
    });
  } catch (err) {
    console.error('Error processing text for MOM:', err);
    res.status(500).json({
      error: err.message || 'An error occurred while generating MOM from text.'
    });
  }
});

// Audio Processing API (Whisper + Fallback-resilient LLM)
app.post('/api/process-audio', upload.single('audio'), async (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: 'No audio file uploaded.' });
  }

  if (req.file.size < 2500) {
    return res.status(400).json({
      error: 'The recording was too short (under 2 seconds). Please record for at least a few seconds while speaking.'
    });
  }

  const originalFilePath = req.file.path;
  let compressedFilePath = null;

  try {
    console.log(`[1/3] Received file: ${req.file.originalname} (${(req.file.size / 1024 / 1024).toFixed(2)} MB)`);

    // Step 1: Check size & compress if needed for Groq 25MB limit
    const compResult = await compressAudioWithFFmpeg(originalFilePath);
    const audioFilePath = compResult.path;
    if (compResult.compressed) {
      compressedFilePath = compResult.path;
    }

    // Step 2: Transcribe with Groq Whisper Large v3
    // whisper-large-v3 preserves native Tamil phonetics and Tanglish code-switching accurately
    console.log('[2/3] Transcribing audio with Groq whisper-large-v3...');
    const audioStream = fs.createReadStream(audioFilePath);

    let rawTranscript = '';
    let duration = null;

    try {
      const transcription = await groq.audio.transcriptions.create({
        file: audioStream,
        model: 'whisper-large-v3',
        temperature: 0.0
        // NOTE: Prompt is omitted so Whisper does NOT hallucinate when audio has pauses or low volume
      });
      rawTranscript = transcription.text || '';
      console.log(`Transcription completed. Length: ${rawTranscript.length} characters.`);
    } catch (transErr) {
      console.error('Whisper transcription error:', transErr.message);
      throw transErr;
    }

    // Filter out silence, ambient static, or single punctuation
    const cleanChars = rawTranscript.trim().replace(/[.,/#!$%^&*;:{}=\-_`~()]/g, '');
    if (!cleanChars || cleanChars.length < 2) {
      return res.status(422).json({
        error: 'No discernible speech was detected in the audio. If other attendees were speaking, please ensure your microphone can hear them or paste notes/captions directly into the "Notes / Captions" tab.'
      });
    }

    // Step 3: Generate structured Minutes of Meeting with 120B/Qwen LLM
    console.log('[3/3] Generating Minutes of Meeting with Groq AI...');
    const messages = [
      {
        role: 'system',
        content: `You are an expert executive meeting secretary and business analyst fluent in Tamil (தமிழ்), Tanglish (Tamil-English conversational mix), and professional business English.
Your task is to analyze meeting audio transcripts (which may be in English, Tamil, Tanglish, or a blend) and synthesize a 100% professional, fluent business English Minutes of Meeting (MOM).

CRITICAL RULES:
1. Accurately translate any Tamil (தமிழ்) and Tanglish speech into natural, executive corporate business English.
2. Intelligently correct any Automatic Speech Recognition (ASR) phonetic slips, homophones, or mishearings (e.g. 'webchait' -> 'website', 'bigma' -> 'Figma', 'கணிமுழி/கனி முழி' -> 'Kanimozhi', 'இணையதல' -> 'website', 'QE/கியுயை' -> 'QA', 'TeeM' -> 'Teams', 'redesigning' -> 'redesign').
3. Accurately identify participants, tasks, decisions, and deadlines.
4. Strictly return a valid JSON object matching this schema:
{
  "title": "Clear concise meeting title or main theme in English",
  "overview": "2 to 3 sentences high-level executive summary of what was discussed, purpose, and key outcome in fluent business English.",
  "key_points": [
    "Discussion highlight 1 in English",
    "Discussion highlight 2 in English"
  ],
  "decisions": [
    "Clear decision made 1 with context in English",
    "Clear decision made 2 in English"
  ],
  "action_items": [
    {
      "task": "Clear action description in English",
      "owner": "Person or team responsible (or 'Unassigned')",
      "deadline": "Target date or timeframe (or 'TBD')",
      "priority": "High | Medium | Low"
    }
  ]
}
5. If no decisions or action items were explicitly discussed, provide reasonable inferences or leave the list empty ([]) rather than fabricating false commitments.`
      },
      {
        role: 'user',
        content: `Here is the meeting audio transcript:\n\n"""\n${rawTranscript}\n"""\n\nPlease translate and generate the comprehensive Minutes of Meeting (MOM) in valid JSON.`
      }
    ];

    const { completion, modelUsed } = await generateMOMWithFallback(messages);

    const momContent = completion.choices[0]?.message?.content;
    let momData = {};
    try {
      momData = JSON.parse(momContent);
    } catch (parseErr) {
      console.error('Failed to parse JSON output:', momContent);
      momData = {
        title: 'Meeting Notes',
        overview: momContent,
        key_points: [],
        decisions: [],
        action_items: []
      };
    }

    // Send complete response
    res.json({
      success: true,
      data: {
        ...momData,
        model_used: modelUsed,
        transcript: rawTranscript,
        audio_info: {
          original_name: req.file.originalname,
          size_mb: (req.file.size / 1024 / 1024).toFixed(2),
          duration: null
        }
      }
    });

  } catch (err) {
    console.error('Error processing meeting audio:', err);
    res.status(500).json({
      error: err.message || 'An error occurred while processing the meeting audio with Groq AI.'
    });
  } finally {
    // Cleanup temporary files
    try {
      if (fs.existsSync(originalFilePath)) {
        fs.unlinkSync(originalFilePath);
      }
      if (compressedFilePath && fs.existsSync(compressedFilePath)) {
        fs.unlinkSync(compressedFilePath);
      }
    } catch (cleanupErr) {
      console.warn('Error cleaning up temp files:', cleanupErr.message);
    }
  }
});

app.listen(PORT, () => {
  console.log(`🚀 Meeting to MOM server running at http://localhost:${PORT}`);
});
