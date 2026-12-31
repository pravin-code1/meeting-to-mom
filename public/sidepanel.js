// Microsoft Teams In-Meeting Side Panel Client Logic
document.addEventListener('DOMContentLoaded', () => {
  // Initialize Teams JS SDK
  if (window.microsoftTeams) {
    microsoftTeams.app.initialize().then(() => {
      // Get context to match Teams theme
      microsoftTeams.app.getContext().then(context => {
        applyTeamsTheme(context.app.theme);
      });

      // Listen for theme changes in Teams
      microsoftTeams.app.registerOnThemeChangeHandler(theme => {
        applyTeamsTheme(theme);
      });
    }).catch(err => {
      console.log('Running outside Microsoft Teams container:', err.message);
    });
  }

  function applyTeamsTheme(theme) {
    document.body.classList.remove('theme-dark', 'theme-contrast');
    if (theme === 'dark') {
      document.body.classList.add('theme-dark');
    } else if (theme === 'contrast') {
      document.body.classList.add('theme-contrast');
    }
  }

  // Elements
  const ptabs = document.querySelectorAll('.ptab');
  const tabAudio = document.getElementById('tab-live-audio');
  const tabNotes = document.getElementById('tab-live-notes');

  const captureSection = document.getElementById('capture-section');
  const processingSection = document.getElementById('processing-section');
  const resultsSection = document.getElementById('results-section');
  const sidepanelError = document.getElementById('sidepanel-error');
  const sidepanelErrorText = document.getElementById('sidepanel-error-text');
  const sidepanelToast = document.getElementById('sidepanel-toast');

  // Mic elements
  const micRing = document.getElementById('mic-ring');
  const startRecordBtn = document.getElementById('start-record-btn');
  const recordStateText = document.getElementById('record-state-text');
  const recordStateDesc = document.getElementById('record-state-desc');
  const recordTimerBox = document.getElementById('record-timer-box');
  const recordTimer = document.getElementById('record-timer');
  const recordActionGroup = document.getElementById('record-action-group');
  const stopGenerateBtn = document.getElementById('stop-generate-btn');
  const cancelRecordBtn = document.getElementById('cancel-record-btn');
  const audioLevelContainer = document.getElementById('audio-level-container');
  const audioLevelBar = document.getElementById('audio-level-bar');
  const audioLevelStatus = document.getElementById('audio-level-status');

  // Notes elements
  const liveNotesArea = document.getElementById('live-notes-area');
  const generateFromNotesBtn = document.getElementById('generate-from-notes-btn');

  // Results elements
  const momTitle = document.getElementById('mom-title');
  const momTimestamp = document.getElementById('mom-timestamp');
  const momOverview = document.getElementById('mom-overview');
  const momDecisions = document.getElementById('mom-decisions');
  const actionItemsContainer = document.getElementById('action-items-container');
  const momTranscript = document.getElementById('mom-transcript');
  const addDecisionBtn = document.getElementById('add-decision-btn');
  const addActionBtn = document.getElementById('add-action-btn');
  const postChatBtn = document.getElementById('post-chat-btn');
  const downloadMomBtn = document.getElementById('download-mom-btn');
  const restartBtn = document.getElementById('restart-btn');

  let mediaRecorder = null;
  let audioChunks = [];
  let recordSeconds = 0;
  let timerInterval = null;
  let audioCtx = null;
  let analyserNode = null;
  let animFrameId = null;
  let silentStreak = 0;

  // Tab switching
  ptabs.forEach(tab => {
    tab.addEventListener('click', () => {
      ptabs.forEach(t => t.classList.remove('active'));
      tab.classList.add('active');
      const target = tab.getAttribute('data-tab');
      if (target === 'live-audio') {
        tabAudio.classList.remove('hidden');
        tabNotes.classList.add('hidden');
      } else {
        tabNotes.classList.remove('hidden');
        tabAudio.classList.add('hidden');
      }
      hideError();
    });
  });

  // Audio Recording
  startRecordBtn.addEventListener('click', startMeetingRecording);

  async function startMeetingRecording() {
    hideError();
    try {
      // Prompt for audio stream (captures meeting sound / mic)
      let stream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      } catch (err) {
        showError('Could not access microphone. Please grant mic permissions in Teams/browser.');
        return;
      }

      audioChunks = [];
      recordSeconds = 0;
      updateTimer();

      mediaRecorder = new MediaRecorder(stream);
      mediaRecorder.ondataavailable = (e) => {
        if (e.data.size > 0) audioChunks.push(e.data);
      };

      mediaRecorder.onstop = () => {
        stream.getTracks().forEach(t => t.stop());
      };

      mediaRecorder.start(1000);

      // Start Audio Level Analyser
      try {
        const AudioContextClass = window.AudioContext || window.webkitAudioContext;
        if (AudioContextClass) {
          audioCtx = new AudioContextClass();
          const source = audioCtx.createMediaStreamSource(stream);
          analyserNode = audioCtx.createAnalyser();
          analyserNode.fftSize = 128;
          analyserNode.smoothingTimeConstant = 0.4;
          source.connect(analyserNode);

          const dataArray = new Uint8Array(analyserNode.frequencyBinCount);
          audioLevelContainer.classList.remove('hidden');
          audioLevelStatus.textContent = 'Listening to voice...';
          audioLevelStatus.classList.remove('silent');
          silentStreak = 0;

          function updateAudioMeter() {
            if (!analyserNode) return;
            analyserNode.getByteFrequencyData(dataArray);
            let sum = 0;
            for (let i = 0; i < dataArray.length; i++) {
              sum += dataArray[i];
            }
            const avg = sum / dataArray.length;
            const pct = Math.min(100, Math.round((avg / 60) * 100));

            if (audioLevelBar) {
              audioLevelBar.style.width = `${Math.max(4, pct)}%`;
            }

            if (recordSeconds >= 3) {
              if (avg < 2) {
                silentStreak++;
                if (silentStreak > 30) {
                  audioLevelStatus.textContent = '⚠️ Mic is silent (check input)';
                  audioLevelStatus.classList.add('silent');
                  if (audioLevelBar) audioLevelBar.classList.add('warn');
                }
              } else {
                silentStreak = 0;
                audioLevelStatus.textContent = '🟢 Audio detected';
                audioLevelStatus.classList.remove('silent');
                if (audioLevelBar) audioLevelBar.classList.remove('warn');
              }
            }

            animFrameId = requestAnimationFrame(updateAudioMeter);
          }
          updateAudioMeter();
        }
      } catch (analyserErr) {
        console.warn('VU meter not supported:', analyserErr);
      }

      micRing.classList.add('recording');
      recordStateText.textContent = 'Recording Meeting...';
      recordStateDesc.textContent = 'Listening to speech in Tamil, Tanglish, or English.';
      recordTimerBox.classList.remove('hidden');
      recordActionGroup.classList.remove('hidden');

      timerInterval = setInterval(() => {
        recordSeconds++;
        updateTimer();
      }, 1000);

    } catch (err) {
      showError(err.message || 'Failed to start audio recording.');
    }
  }

  function updateTimer() {
    const mins = String(Math.floor(recordSeconds / 60)).padStart(2, '0');
    const secs = String(recordSeconds % 60).padStart(2, '0');
    recordTimer.textContent = `${mins}:${secs}`;
  }

  function resetRecordUI() {
    if (timerInterval) clearInterval(timerInterval);
    if (animFrameId) cancelAnimationFrame(animFrameId);
    if (audioCtx && audioCtx.state !== 'closed') {
      audioCtx.close().catch(() => {});
    }
    audioCtx = null;
    analyserNode = null;

    if (mediaRecorder && mediaRecorder.state === 'recording') {
      mediaRecorder.stop();
    }
    micRing.classList.remove('recording');
    recordStateText.textContent = 'Start Meeting Recording';
    recordStateDesc.textContent = 'Captures live conversation in Tamil, Tanglish, or English.';
    recordTimerBox.classList.add('hidden');
    recordActionGroup.classList.add('hidden');
    if (audioLevelContainer) audioLevelContainer.classList.add('hidden');
    if (audioLevelBar) {
      audioLevelBar.style.width = '0%';
      audioLevelBar.classList.remove('warn');
    }
    recordSeconds = 0;
    audioChunks = [];
  }

  cancelRecordBtn.addEventListener('click', resetRecordUI);

  stopGenerateBtn.addEventListener('click', async () => {
    if (timerInterval) clearInterval(timerInterval);
    if (mediaRecorder && mediaRecorder.state === 'recording') {
      mediaRecorder.stop();
    }
    micRing.classList.remove('recording');

    if (audioChunks.length === 0) {
      showError('No audio captured.');
      resetRecordUI();
      return;
    }

    const audioBlob = new Blob(audioChunks, { type: 'audio/webm' });
    const audioFile = new File([audioBlob], `teams_meeting_${Date.now()}.webm`, { type: 'audio/webm' });
    resetRecordUI();

    processAudio(audioFile);
  });

  async function processAudio(file) {
    showProcessing('Transcribing meeting audio with Whisper v3...');
    const formData = new FormData();
    formData.append('audio', file);

    try {
      const resp = await fetch('/api/process-audio', {
        method: 'POST',
        body: formData
      });
      const result = await resp.json();
      if (!resp.ok || !result.success) {
        throw new Error(result.error || 'Failed to generate MOM with Groq AI');
      }
      renderSidepanelMOM(result.data);
    } catch (err) {
      showError(err.message);
      showCaptureSection();
    }
  }

  // Generate from Notes
  generateFromNotesBtn.addEventListener('click', async () => {
    const text = liveNotesArea.value.trim();
    if (!text) {
      showError('Please enter some meeting notes or live captions.');
      return;
    }
    showProcessing('Analyzing meeting notes & structuring MOM...');
    try {
      const resp = await fetch('/api/process-text', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text })
      });
      const result = await resp.json();
      if (!resp.ok || !result.success) {
        throw new Error(result.error || 'Failed to process notes');
      }
      renderSidepanelMOM(result.data);
    } catch (err) {
      showError(err.message);
      showCaptureSection();
    }
  });

  // Render MOM
  function renderSidepanelMOM(data) {
    momTitle.textContent = data.title || 'Minutes of Meeting';
    const now = new Date();
    momTimestamp.textContent = `📅 ${now.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })} at ${now.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })}`;

    momOverview.textContent = data.overview || '';

    // Decisions
    momDecisions.innerHTML = '';
    const decisions = data.decisions && data.decisions.length > 0 ? data.decisions : ['Decision approved during call'];
    decisions.forEach(d => addDecision(d));

    // Action Items
    actionItemsContainer.innerHTML = '';
    const items = data.action_items && data.action_items.length > 0 ? data.action_items : [{ task: 'Follow up on deliverables', owner: 'Team', deadline: 'Next week', priority: 'Medium' }];
    items.forEach(item => addActionCard(item));

    // Transcript
    momTranscript.textContent = data.transcript || '';

    processingSection.classList.add('hidden');
    resultsSection.classList.remove('hidden');
  }

  function addDecision(text = 'New agreed decision') {
    const li = document.createElement('li');
    li.style.position = 'relative';
    li.innerHTML = `
      <span class="editable-field" contenteditable="true">${escapeHtml(text)}</span>
      <button type="button" class="action-del-btn" style="margin-left: 4px;" title="Delete">✕</button>
    `;
    li.querySelector('.action-del-btn').addEventListener('click', () => li.remove());
    momDecisions.appendChild(li);
  }

  function addActionCard(item = { task: 'New task', owner: 'Unassigned', deadline: 'TBD', priority: 'Medium' }) {
    const card = document.createElement('div');
    card.className = 'action-card';
    const initial = (item.owner || 'U').charAt(0).toUpperCase();

    card.innerHTML = `
      <div class="action-task-row">
        <span class="action-task-text editable-field" contenteditable="true" title="Task">${escapeHtml(item.task)}</span>
        <button type="button" class="action-del-btn" title="Remove">🗑️</button>
      </div>
      <div class="action-meta-row">
        <div class="action-owner">
          <span class="owner-dot">${escapeHtml(initial)}</span>
          <span class="editable-field" contenteditable="true" title="Owner">${escapeHtml(item.owner || 'Unassigned')}</span>
        </div>
        <span class="editable-field" contenteditable="true" title="Deadline">${escapeHtml(item.deadline || 'TBD')}</span>
      </div>
    `;
    card.querySelector('.action-del-btn').addEventListener('click', () => card.remove());
    actionItemsContainer.appendChild(card);
  }

  addDecisionBtn.addEventListener('click', () => addDecision('New agreed decision'));
  addActionBtn.addEventListener('click', () => addActionCard());

  // Extract Live Edited MOM for Chat & Download
  function extractSidepanelMOM() {
    const title = momTitle.innerText.trim();
    const overview = momOverview.innerText.trim();

    const decisions = [];
    momDecisions.querySelectorAll('li span.editable-field').forEach(s => {
      const t = s.innerText.trim();
      if (t) decisions.push(t);
    });

    const actionItems = [];
    actionItemsContainer.querySelectorAll('.action-card').forEach(card => {
      const task = card.querySelector('.action-task-text')?.innerText.trim() || '';
      const owner = card.querySelector('.action-owner span.editable-field')?.innerText.trim() || 'Unassigned';
      const deadline = card.querySelector('.action-meta-row > span.editable-field')?.innerText.trim() || 'TBD';
      if (task) actionItems.push({ task, owner, deadline });
    });

    return { title, overview, decisions, actionItems };
  }

  function buildTeamsChatMarkdown() {
    const mom = extractSidepanelMOM();
    let md = `### 📋 Minutes of Meeting: ${mom.title}\n\n`;
    md += `**📌 Executive Summary:**\n${mom.overview}\n\n`;

    if (mom.decisions.length > 0) {
      md += `**🎯 Key Decisions Made:**\n`;
      mom.decisions.forEach((d, i) => {
        md += `${i + 1}. ${d}\n`;
      });
      md += `\n`;
    }

    if (mom.actionItems.length > 0) {
      md += `**✅ Action Items & Deliverables:**\n`;
      mom.actionItems.forEach(item => {
        md += `• **${item.task}** — Assigned to: *${item.owner}* (Due: ${item.deadline})\n`;
      });
      md += `\n`;
    }

    md += `*Generated via Meeting MOM Teams App*`;
    return md;
  }

  // Copy for Chat
  postChatBtn.addEventListener('click', async () => {
    const text = buildTeamsChatMarkdown();
    try {
      await navigator.clipboard.writeText(text);
      showToast('📋 Copied MOM! Paste directly into Teams Meeting Chat.');
    } catch (err) {
      console.error(err);
      showToast('Failed to copy to clipboard');
    }
  });

  // Download .md
  downloadMomBtn.addEventListener('click', () => {
    const text = buildTeamsChatMarkdown();
    const blob = new Blob([text], { type: 'text/markdown;charset=utf-8;' });
    const filename = `${(momTitle.innerText.trim() || 'Meeting_MOM').replace(/[^a-zA-Z0-9_-]/g, '_')}.md`;
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast(`💾 Downloaded ${filename}`);
  });

  restartBtn.addEventListener('click', showCaptureSection);

  function showProcessing(subtext) {
    hideError();
    document.getElementById('sidepanel-processing-subtext').textContent = subtext;
    captureSection.classList.add('hidden');
    resultsSection.classList.add('hidden');
    processingSection.classList.remove('hidden');
  }

  function showCaptureSection() {
    processingSection.classList.add('hidden');
    resultsSection.classList.add('hidden');
    captureSection.classList.remove('hidden');
  }

  function showError(msg) {
    sidepanelErrorText.textContent = msg;
    sidepanelError.classList.remove('hidden');
  }

  function hideError() {
    sidepanelError.classList.add('hidden');
  }

  function showToast(msg) {
    sidepanelToast.textContent = msg;
    sidepanelToast.classList.remove('hidden');
    setTimeout(() => {
      sidepanelToast.classList.add('hidden');
    }, 3500);
  }

  function escapeHtml(string) {
    const div = document.createElement('div');
    div.innerText = string;
    return div.innerHTML;
  }
});
