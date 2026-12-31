// Meeting MOM App Client Logic with Live Mic & Inline Editing
document.addEventListener('DOMContentLoaded', () => {
  // Elements - Mode Tabs
  const modeTabs = document.querySelectorAll('.mode-tab');
  const tabPanes = {
    upload: document.getElementById('tab-upload'),
    record: document.getElementById('tab-record'),
    notes: document.getElementById('tab-notes')
  };

  // Elements - File Upload
  const dropZone = document.getElementById('drop-zone');
  const audioInput = document.getElementById('audio-input');
  const browseBtn = document.getElementById('browse-btn');
  const selectedFileBanner = document.getElementById('selected-file-banner');
  const fileNameDisplay = document.getElementById('file-name');
  const fileSizeDisplay = document.getElementById('file-size');
  const cancelFileBtn = document.getElementById('cancel-file-btn');
  const processBtn = document.getElementById('process-btn');

  // Elements - Live Mic Recording
  const micRecordBtn = document.getElementById('mic-record-btn');
  const micStatusRing = document.getElementById('mic-status-ring');
  const micTitle = document.getElementById('mic-title');
  const micSubtitle = document.getElementById('mic-subtitle');
  const recordTimer = document.getElementById('record-timer');
  const recordControls = document.getElementById('record-controls');
  const stopRecordBtn = document.getElementById('stop-record-btn');
  const discardRecordBtn = document.getElementById('discard-record-btn');

  // Elements - Paste Notes Mode
  const notesTextarea = document.getElementById('notes-textarea');
  const notesCharCount = document.getElementById('notes-char-count');
  const processNotesBtn = document.getElementById('process-notes-btn');

  // Elements - Sections & Stepper
  const uploadSection = document.getElementById('upload-section');
  const processingSection = document.getElementById('processing-section');
  const processingSubtext = document.getElementById('processing-subtext');
  const resultsSection = document.getElementById('results-section');

  // Elements - Error Banner
  const errorBanner = document.getElementById('error-banner');
  const errorMessage = document.getElementById('error-message');
  const closeErrorBtn = document.getElementById('close-error');

  // Elements - Results Dashboard
  const momTitle = document.getElementById('mom-title');
  const momDate = document.getElementById('mom-date');
  const momAudioName = document.getElementById('mom-audio-name');
  const meetingMetaPill = document.getElementById('meeting-meta-pill');
  const momOverview = document.getElementById('mom-overview');
  const blockKeyPoints = document.getElementById('block-key-points');
  const momKeyPoints = document.getElementById('mom-key-points');
  const blockDecisions = document.getElementById('block-decisions');
  const momDecisions = document.getElementById('mom-decisions');
  const actionItemsTbody = document.getElementById('action-items-tbody');
  const momTranscript = document.getElementById('mom-transcript');

  // Elements - Dynamic Add Buttons
  const addPointBtn = document.getElementById('add-point-btn');
  const addDecisionBtn = document.getElementById('add-decision-btn');
  const addActionItemBtn = document.getElementById('add-action-item-btn');

  // Elements - Actions
  const copyMomBtn = document.getElementById('copy-mom-btn');
  const downloadMdBtn = document.getElementById('download-md-btn');
  const copyTranscriptBtn = document.getElementById('copy-transcript-btn');
  const newMeetingBtn = document.getElementById('new-meeting-btn');
  const toast = document.getElementById('toast');

  let selectedFile = null;
  let mediaRecorder = null;
  let recordedChunks = [];
  let recordInterval = null;
  let recordSeconds = 0;

  // ----------------------------------------------------
  // Mode Tab Switcher
  // ----------------------------------------------------
  modeTabs.forEach(tab => {
    tab.addEventListener('click', () => {
      const targetMode = tab.getAttribute('data-tab');
      modeTabs.forEach(t => t.classList.remove('active'));
      tab.classList.add('active');

      Object.keys(tabPanes).forEach(mode => {
        if (mode === targetMode) {
          tabPanes[mode].classList.remove('hidden');
          tabPanes[mode].classList.add('active');
        } else {
          tabPanes[mode].classList.add('hidden');
          tabPanes[mode].classList.remove('active');
        }
      });
      hideError();
    });
  });

  // ----------------------------------------------------
  // Tab 1: File Upload Logic
  // ----------------------------------------------------
  browseBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    audioInput.click();
  });

  dropZone.addEventListener('click', () => {
    audioInput.click();
  });

  audioInput.addEventListener('change', (e) => {
    if (e.target.files && e.target.files[0]) {
      handleFileSelected(e.target.files[0]);
    }
  });

  ['dragenter', 'dragover'].forEach(eventName => {
    dropZone.addEventListener(eventName, (e) => {
      e.preventDefault();
      e.stopPropagation();
      dropZone.classList.add('dragover');
    });
  });

  ['dragleave', 'drop'].forEach(eventName => {
    dropZone.addEventListener(eventName, (e) => {
      e.preventDefault();
      e.stopPropagation();
      dropZone.classList.remove('dragover');
    });
  });

  dropZone.addEventListener('drop', (e) => {
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleFileSelected(e.dataTransfer.files[0]);
    }
  });

  function handleFileSelected(file) {
    hideError();
    selectedFile = file;
    fileNameDisplay.textContent = file.name;
    fileSizeDisplay.textContent = formatBytes(file.size);
    selectedFileBanner.classList.remove('hidden');
  }

  cancelFileBtn.addEventListener('click', () => {
    resetFileInput();
  });

  function resetFileInput() {
    selectedFile = null;
    audioInput.value = '';
    selectedFileBanner.classList.add('hidden');
  }

  // ----------------------------------------------------
  // Tab 2: Live Mic Recording Logic
  // ----------------------------------------------------
  micRecordBtn.addEventListener('click', async () => {
    if (mediaRecorder && mediaRecorder.state === 'recording') {
      stopRecording();
      return;
    }
    startRecording();
  });

  async function startRecording() {
    hideError();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      recordedChunks = [];
      recordSeconds = 0;
      updateTimerDisplay();

      mediaRecorder = new MediaRecorder(stream);
      mediaRecorder.ondataavailable = (e) => {
        if (e.data.size > 0) recordedChunks.push(e.data);
      };

      mediaRecorder.onstop = () => {
        stream.getTracks().forEach(track => track.stop());
      };

      mediaRecorder.start(1000);

      micStatusRing.classList.add('recording');
      micTitle.textContent = 'Meeting Recording in Progress...';
      micSubtitle.textContent = 'Speak naturally. When your meeting is done, click Stop.';
      recordTimer.classList.remove('hidden');
      recordControls.classList.remove('hidden');

      recordInterval = setInterval(() => {
        recordSeconds++;
        updateTimerDisplay();
      }, 1000);

    } catch (err) {
      console.error('Microphone access denied or error:', err);
      showError('Microphone permission was denied or not available. Please allow mic access in your browser.');
    }
  }

  function updateTimerDisplay() {
    const mins = String(Math.floor(recordSeconds / 60)).padStart(2, '0');
    const secs = String(recordSeconds % 60).padStart(2, '0');
    recordTimer.textContent = `${mins}:${secs}`;
  }

  function stopRecording() {
    if (recordInterval) clearInterval(recordInterval);
    if (mediaRecorder && mediaRecorder.state === 'recording') {
      mediaRecorder.stop();
    }
    micStatusRing.classList.remove('recording');
  }

  discardRecordBtn.addEventListener('click', () => {
    stopRecording();
    resetMicUI();
  });

  function resetMicUI() {
    recordSeconds = 0;
    recordedChunks = [];
    recordTimer.classList.add('hidden');
    recordControls.classList.add('hidden');
    micTitle.textContent = 'Click Microphone to Start Recording';
    micSubtitle.textContent = 'Record your live meeting or discussion directly in the browser — no audio files needed.';
    micStatusRing.classList.remove('recording');
  }

  stopRecordBtn.addEventListener('click', async () => {
    stopRecording();
    if (recordedChunks.length === 0) {
      showError('No audio was recorded.');
      resetMicUI();
      return;
    }

    const audioBlob = new Blob(recordedChunks, { type: 'audio/webm' });
    const audioFile = new File([audioBlob], `live_meeting_${Date.now()}.webm`, { type: 'audio/webm' });
    resetMicUI();

    // Process recorded audio
    processAudioFile(audioFile);
  });

  // ----------------------------------------------------
  // Tab 3: Paste Notes / Live Captions Mode
  // ----------------------------------------------------
  notesTextarea.addEventListener('input', () => {
    notesCharCount.textContent = `${notesTextarea.value.length} characters`;
  });

  processNotesBtn.addEventListener('click', async () => {
    const text = notesTextarea.value.trim();
    if (!text) {
      showError('Please paste or type meeting notes or transcript first.');
      return;
    }

    hideError();
    uploadSection.classList.add('hidden');
    resultsSection.classList.add('hidden');
    processingSection.classList.remove('hidden');

    setStep(1, 'Reading meeting notes & transcript...');

    setTimeout(() => {
      setStep(3, 'Synthesizing professional MOM and action items with Groq AI...');
    }, 800);

    try {
      const response = await fetch('/api/process-text', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text })
      });

      const result = await response.json();
      if (!response.ok || !result.success) {
        throw new Error(result.error || 'Failed to generate MOM from notes.');
      }

      setStep(4, 'MOM Ready!');
      setTimeout(() => {
        renderMOM(result.data);
        processingSection.classList.add('hidden');
        resultsSection.classList.remove('hidden');
      }, 500);

    } catch (err) {
      console.error(err);
      processingSection.classList.add('hidden');
      uploadSection.classList.remove('hidden');
      showError(err.message || 'An error occurred while generating MOM from notes.');
    }
  });

  // ----------------------------------------------------
  // Audio File Processing (Upload or Mic)
  // ----------------------------------------------------
  processBtn.addEventListener('click', () => {
    if (selectedFile) processAudioFile(selectedFile);
  });

  async function processAudioFile(file) {
    hideError();
    uploadSection.classList.add('hidden');
    resultsSection.classList.add('hidden');
    processingSection.classList.remove('hidden');

    setStep(1, 'Uploading audio file to server...');

    const formData = new FormData();
    formData.append('audio', file);

    const timer1 = setTimeout(() => {
      setStep(2, 'Transcribing with Groq Whisper Large v3 (Tamil / Tanglish / English)...');
    }, 1200);

    const timer2 = setTimeout(() => {
      setStep(3, 'Generating executive MOM & action items with Groq AI...');
    }, 6000);

    try {
      const response = await fetch('/api/process-audio', {
        method: 'POST',
        body: formData
      });

      clearTimeout(timer1);
      clearTimeout(timer2);

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.error || 'Failed to process audio with Groq AI');
      }

      setStep(4, 'Complete!');

      setTimeout(() => {
        renderMOM(result.data);
        processingSection.classList.add('hidden');
        resultsSection.classList.remove('hidden');
      }, 600);

    } catch (err) {
      clearTimeout(timer1);
      clearTimeout(timer2);
      console.error(err);
      processingSection.classList.add('hidden');
      uploadSection.classList.remove('hidden');
      showError(err.message || 'An error occurred during audio transcription. Please check your Groq API key.');
    }
  }

  // Stepper helper
  function setStep(stepNum, subtext) {
    if (subtext) processingSubtext.textContent = subtext;
    for (let i = 1; i <= 4; i++) {
      const stepElem = document.getElementById(`step-${i}`);
      stepElem.classList.remove('active', 'completed');
      if (i < stepNum) {
        stepElem.classList.add('completed');
      } else if (i === stepNum) {
        stepElem.classList.add('active');
      }
    }
  }

  // ----------------------------------------------------
  // Render Editable MOM
  // ----------------------------------------------------
  function renderMOM(data) {
    momTitle.textContent = data.title || 'Minutes of Meeting';
    const now = new Date();
    momDate.textContent = `📅 ${now.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })} at ${now.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })}`;
    momAudioName.textContent = `🎵 ${data.audio_info?.original_name || 'Meeting Recording'}`;
    meetingMetaPill.textContent = 'Interactive Edit Mode';

    // Overview
    momOverview.textContent = data.overview || 'Click here to write or edit the executive summary.';

    // Key Discussion Points (Editable)
    momKeyPoints.innerHTML = '';
    const points = (data.key_points && data.key_points.length > 0) ? data.key_points : ['First discussion point'];
    points.forEach(point => addKeyPointItem(point));

    // Decisions Made (Editable)
    momDecisions.innerHTML = '';
    const decisions = (data.decisions && data.decisions.length > 0) ? data.decisions : ['First decision agreed upon'];
    decisions.forEach(decision => addDecisionItem(decision));

    // Action Items Table (Editable)
    actionItemsTbody.innerHTML = '';
    if (data.action_items && data.action_items.length > 0) {
      data.action_items.forEach(item => addActionItemRow(item));
    } else {
      addActionItemRow({ task: 'Follow up on project action items', owner: 'Team', deadline: 'Next Week', priority: 'Medium' });
    }

    // Transcript (Editable)
    momTranscript.textContent = data.transcript || '';
  }

  // Dynamic Add / Remove helpers
  function addKeyPointItem(text = 'New discussion point') {
    const li = document.createElement('li');
    li.className = 'editable-list-item';
    li.innerHTML = `
      <span class="editable-list-text" contenteditable="true" title="Click to edit">${escapeHtml(text)}</span>
      <button type="button" class="btn-remove-item" title="Delete point">✕</button>
    `;
    li.querySelector('.btn-remove-item').addEventListener('click', () => li.remove());
    momKeyPoints.appendChild(li);
  }

  function addDecisionItem(text = 'New decision agreed upon') {
    const li = document.createElement('li');
    li.className = 'editable-list-item';
    li.innerHTML = `
      <span class="editable-list-text" contenteditable="true" title="Click to edit">${escapeHtml(text)}</span>
      <button type="button" class="btn-remove-item" title="Delete decision">✕</button>
    `;
    li.querySelector('.btn-remove-item').addEventListener('click', () => li.remove());
    momDecisions.appendChild(li);
  }

  function addActionItemRow(item = { task: 'New task', owner: 'Unassigned', deadline: 'TBD', priority: 'Medium' }) {
    const tr = document.createElement('tr');
    
    const priority = (item.priority || 'Medium').toLowerCase();
    const isHigh = priority.includes('high');
    const isLow = priority.includes('low');
    const isMed = !isHigh && !isLow;

    tr.innerHTML = `
      <td class="editable-td" contenteditable="true" title="Click to edit task">${escapeHtml(item.task || '')}</td>
      <td class="editable-td" contenteditable="true" title="Click to edit owner">${escapeHtml(item.owner || 'Unassigned')}</td>
      <td class="editable-td" contenteditable="true" title="Click to edit deadline">${escapeHtml(item.deadline || 'TBD')}</td>
      <td>
        <select class="priority-select">
          <option value="High" ${isHigh ? 'selected' : ''}>High</option>
          <option value="Medium" ${isMed ? 'selected' : ''}>Medium</option>
          <option value="Low" ${isLow ? 'selected' : ''}>Low</option>
        </select>
      </td>
      <td style="text-align: center;">
        <button type="button" class="btn-delete-row" title="Delete row">🗑️</button>
      </td>
    `;
    tr.querySelector('.btn-delete-row').addEventListener('click', () => tr.remove());
    actionItemsTbody.appendChild(tr);
  }

  // Bind inline Add buttons
  addPointBtn.addEventListener('click', () => addKeyPointItem('New discussion point'));
  addDecisionBtn.addEventListener('click', () => addDecisionItem('New decision agreed upon'));
  addActionItemBtn.addEventListener('click', () => addActionItemRow());

  // ----------------------------------------------------
  // Extract LIVE EDITED values for Copy & Download
  // (Ensures all spelling corrections are preserved!)
  // ----------------------------------------------------
  function extractCurrentEditedMOM() {
    const title = momTitle.innerText.trim() || 'Meeting Summary';
    const overview = momOverview.innerText.trim();

    const points = [];
    momKeyPoints.querySelectorAll('.editable-list-text').forEach(el => {
      const text = el.innerText.trim();
      if (text) points.push(text);
    });

    const decisions = [];
    momDecisions.querySelectorAll('.editable-list-text').forEach(el => {
      const text = el.innerText.trim();
      if (text) decisions.push(text);
    });

    const actionItems = [];
    actionItemsTbody.querySelectorAll('tr').forEach(tr => {
      const tds = tr.querySelectorAll('td');
      if (tds.length >= 4) {
        const task = tds[0].innerText.trim();
        const owner = tds[1].innerText.trim();
        const deadline = tds[2].innerText.trim();
        const priority = tr.querySelector('.priority-select')?.value || 'Medium';
        if (task) {
          actionItems.push({ task, owner, deadline, priority });
        }
      }
    });

    const transcript = momTranscript.innerText.trim();

    return { title, overview, points, decisions, actionItems, transcript };
  }

  function buildTeamsMarkdown() {
    const mom = extractCurrentEditedMOM();
    let md = `## 📋 Minutes of Meeting (MOM): ${mom.title}\n\n`;
    md += `**Date:** ${new Date().toLocaleDateString()} | **Generated via:** Meeting MOM Extractor\n\n`;
    
    md += `### 📌 Executive Summary\n${mom.overview}\n\n`;

    if (mom.decisions.length > 0) {
      md += `### 🎯 Key Decisions Made\n`;
      mom.decisions.forEach((d, i) => {
        md += `${i + 1}. ${d}\n`;
      });
      md += `\n`;
    }

    if (mom.actionItems.length > 0) {
      md += `### ✅ Action Items & Owners\n`;
      md += `| Action Item | Assigned Owner | Deadline | Priority |\n`;
      md += `| :--- | :--- | :--- | :--- |\n`;
      mom.actionItems.forEach(item => {
        md += `| ${item.task} | **${item.owner}** | ${item.deadline} | ${item.priority} |\n`;
      });
      md += `\n`;
    }

    if (mom.points.length > 0) {
      md += `### 💡 Discussion Highlights\n`;
      mom.points.forEach(p => {
        md += `- ${p}\n`;
      });
      md += `\n`;
    }

    md += `---\n*Generated & reviewed with Meeting MOM Extractor*`;
    return md;
  }

  // Copy MOM to Clipboard (With all user edits!)
  copyMomBtn.addEventListener('click', async () => {
    const textToCopy = buildTeamsMarkdown();
    try {
      await navigator.clipboard.writeText(textToCopy);
      showToast('📋 Copied edited MOM to clipboard! Ready to paste into Teams or email.');
    } catch (err) {
      console.error('Clipboard copy failed:', err);
      showToast('Failed to copy to clipboard.');
    }
  });

  // Copy Raw Transcript
  copyTranscriptBtn.addEventListener('click', async () => {
    const text = momTranscript.innerText.trim();
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      showToast('📝 Transcript copied to clipboard!');
    } catch (err) {
      console.error('Clipboard copy failed:', err);
    }
  });

  // Download Markdown file (With all user edits!)
  downloadMdBtn.addEventListener('click', () => {
    const mom = extractCurrentEditedMOM();
    const text = buildTeamsMarkdown();
    const blob = new Blob([text], { type: 'text/markdown;charset=utf-8;' });
    const filename = `${mom.title.replace(/[^a-zA-Z0-9_-]/g, '_')}.md`;
    
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast(`💾 Downloaded ${filename}`);
  });

  // Start New Input
  newMeetingBtn.addEventListener('click', () => {
    resetFileInput();
    resetMicUI();
    notesTextarea.value = '';
    notesCharCount.textContent = '0 characters';
    resultsSection.classList.add('hidden');
    uploadSection.classList.remove('hidden');
  });

  // Error Banner helpers
  closeErrorBtn.addEventListener('click', hideError);
  function showError(msg) {
    errorMessage.textContent = msg;
    errorBanner.classList.remove('hidden');
  }
  function hideError() {
    errorBanner.classList.add('hidden');
  }

  // Toast Helper
  function showToast(msg) {
    toast.textContent = msg;
    toast.classList.remove('hidden');
    setTimeout(() => {
      toast.classList.add('hidden');
    }, 3000);
  }

  // Utilities
  function formatBytes(bytes, decimals = 1) {
    if (!+bytes) return '0 Bytes';
    const k = 1024;
    const dm = decimals < 0 ? 0 : decimals;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return `${parseFloat((bytes / Math.pow(k, i)).toFixed(dm))} ${sizes[i]}`;
  }

  function escapeHtml(string) {
    const div = document.createElement('div');
    div.innerText = string;
    return div.innerHTML;
  }
});
