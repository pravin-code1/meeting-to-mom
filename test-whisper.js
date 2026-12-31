const { Groq } = require('groq-sdk');
const fs = require('fs');
require('dotenv').config();

const groq = new Groq({ apiKey: process.env.GROQ_API_KEY });

async function testWhisper() {
  console.log('Testing Whisper Large v3 on sample_meeting.wav...');
  try {
    const resp = await groq.audio.transcriptions.create({
      file: fs.createReadStream('sample_meeting.wav'),
      model: 'whisper-large-v3',
      response_format: 'verbose_json'
    });
    console.log('✅ Whisper success!');
    console.log('Transcript:', resp.text);
    return resp.text;
  } catch (err) {
    console.log('❌ Whisper failed:', err.message);
  }
}

testWhisper();
