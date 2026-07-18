import * as pdfjsLib from 'pdfjs-dist';

// Configure Web Worker for PDF parsing using Vite asset resolution
pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
  'pdfjs-dist/build/pdf.worker.min.mjs',
  import.meta.url
).toString();

(function () {
  'use strict';

  // Constants
  const API_URL = 'https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent';

  // Application State
  const state = {
    name: '',
    company: '',
    role: '',
    skills: '',
    jd: '',
    resumeFileName: '',
    resumeText: '',
    generatedLetter: '',
    isGenerating: false
  };

  // DOM Elements
  const elAnnouncer = document.getElementById('a11y-announcer');
  const elStatusBadge = document.getElementById('api-status-badge');
  const elForm = document.getElementById('generator-form');
  const elInputName = document.getElementById('input-name');
  const elInputCompany = document.getElementById('input-company');
  const elInputRole = document.getElementById('input-role');
  const elInputSkills = document.getElementById('input-skills');
  const elInputJd = document.getElementById('input-jd');
  const elInputResume = document.getElementById('input-resume');
  const elDropzone = document.getElementById('resume-dropzone');
  const elDropzonePrompt = document.getElementById('dropzone-text-prompt');
  const elUploadStatus = document.getElementById('upload-status');
  const elBtnRemoveResume = document.getElementById('btn-remove-resume');
  const elBtnSubmit = document.getElementById('btn-submit');
  const elBtnCopy = document.getElementById('btn-copy');
  const elBtnCopyText = document.getElementById('btn-copy-text');
  const elBtnDownload = document.getElementById('btn-download');
  const elBtnClear = document.getElementById('btn-clear');
  const elOutputViewport = document.querySelector('.cover-letter-output');
  const elOutputEmpty = document.getElementById('output-empty-state');
  const elOutputLoader = document.getElementById('output-loader-state');
  const elLetterContentArea = document.getElementById('letter-content-area');

  // Check API status key configuration in local environment
  const geminiApiKey = import.meta.env.VITE_GEMINI_API_KEY || '';

  // Initialization
  function init() {
    setupEventHandlers();
    updateApiStatusBadge();
  }

  // Event Listeners Configuration
  function setupEventHandlers() {
    // Form Inputs validation onChange
    [elInputName, elInputCompany, elInputRole, elInputSkills, elInputJd].forEach(input => {
      input.addEventListener('input', () => validateField(input));
    });

    // Form submission
    elForm.addEventListener('submit', handleFormSubmit);

    // Dropzone events for drag-and-drop file upload
    elDropzone.addEventListener('click', () => elInputResume.click());
    elDropzone.addEventListener('keydown', handleDropzoneKeydown);
    elDropzone.addEventListener('dragover', handleDragOver);
    elDropzone.addEventListener('dragleave', handleDragLeave);
    elDropzone.addEventListener('drop', handleFileDrop);

    // File input changes
    elInputResume.addEventListener('change', handleFileChange);

    // Remove resume attachment
    elBtnRemoveResume.addEventListener('click', removeUploadedResume);

    // Actions panel event handlers
    elBtnCopy.addEventListener('click', handleCopyToClipboard);
    elBtnDownload.addEventListener('click', handleDownloadFile);
    elBtnClear.addEventListener('click', handleClearWorkspace);
  }

  // Update Status Badge for Visual transparency
  function updateApiStatusBadge() {
    if (geminiApiKey && geminiApiKey.trim() !== '') {
      elStatusBadge.className = 'badge live-badge';
      elStatusBadge.textContent = 'LIVE MODE (GEMINI)';
    } else {
      elStatusBadge.className = 'badge simulation-badge';
      elStatusBadge.textContent = 'SIMULATION MODE';
    }
  }

  // Telemetry simulation logger
  function logTelemetry(actionDescription) {
    const sanitizedAction = sanitize(actionDescription);
    console.log(`[Analytics] User interacted with AI Cover Letter Generator: ${sanitizedAction}`);
  }

  // Screen Reader Announcer
  function announceToA11y(message) {
    elAnnouncer.textContent = message;
  }

  // Text Sanitizer (prevents XSS Injection in outputs/payloads)
  function sanitize(text) {
    if (typeof text !== 'string') return '';
    return text
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  // Validate Field state visual cues
  function validateField(input) {
    const errorTextEl = document.getElementById(`${input.name}-error`);
    if (!input.value.trim()) {
      input.classList.add('is-invalid');
      input.parentElement.classList.add('has-error');
      if (errorTextEl) {
        errorTextEl.textContent = `Please provide a valid ${input.name}.`;
      }
      return false;
    } else {
      input.classList.remove('is-invalid');
      input.parentElement.classList.remove('has-error');
      if (errorTextEl) {
        errorTextEl.textContent = '';
      }
      return true;
    }
  }

  // Full form validations
  function validateForm() {
    const isNameVal = validateField(elInputName);
    const isCompanyVal = validateField(elInputCompany);
    const isRoleVal = validateField(elInputRole);
    const isSkillsVal = validateField(elInputSkills);
    const isJdVal = validateField(elInputJd);

    return isNameVal && isCompanyVal && isRoleVal && isSkillsVal && isJdVal;
  }

  // Dropzone drag-and-drop operations
  function handleDragOver(e) {
    e.preventDefault();
    elDropzone.classList.add('dragging');
  }

  function handleDragLeave() {
    elDropzone.classList.remove('dragging');
  }

  function handleFileDrop(e) {
    e.preventDefault();
    elDropzone.classList.remove('dragging');
    const file = e.dataTransfer.files[0];
    processPdfFile(file);
  }

  function handleFileChange(e) {
    const file = e.target.files[0];
    processPdfFile(file);
  }

  function handleDropzoneKeydown(e) {
    if (e.key === ' ' || e.key === 'Enter') {
      e.preventDefault();
      elInputResume.click();
    }
  }

  // Process and Extract Text strings from uploaded PDF Resume
  async function processPdfFile(file) {
    if (!file) return;

    if (file.type !== 'application/pdf') {
      elUploadStatus.className = 'status-msg error';
      elUploadStatus.textContent = 'Invalid file type. Please upload a PDF resume.';
      announceToA11y('Error: Invalid file format uploaded. PDF only.');
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      elUploadStatus.className = 'status-msg error';
      elUploadStatus.textContent = 'File size exceeds 5MB limit.';
      announceToA11y('Error: File size exceeds 5 megabytes.');
      return;
    }

    elUploadStatus.className = 'status-msg';
    elUploadStatus.textContent = 'Parsing PDF resume content...';
    announceToA11y('Analyzing PDF file. Please wait.');
    elDropzone.classList.add('dragging');

    try {
      const arrayBuffer = await file.arrayBuffer();
      const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
      let fullText = '';

      for (let i = 1; i <= pdf.numPages; i++) {
        const page = await pdf.getPage(i);
        const textContent = await page.getTextContent();
        const pageText = textContent.items.map(item => item.str).join(' ');
        fullText += pageText + '\n';
      }

      state.resumeFileName = file.name;
      state.resumeText = fullText;

      elUploadStatus.className = 'status-msg success';
      elUploadStatus.textContent = `Attached: ${file.name} (${fullText.length} characters parsed)`;
      elDropzonePrompt.innerHTML = `Attached <span class="highlight">${sanitize(file.name)}</span>`;
      elBtnRemoveResume.classList.remove('hidden');
      announceToA11y(`Success: Extracted resume text content successfully.`);
      logTelemetry(`Uploaded resume PDF: "${file.name}"`);

    } catch (err) {
      console.error('[PDF Extraction Error] Details: ', err);
      elUploadStatus.className = 'status-msg error';
      elUploadStatus.textContent = 'Failed to parse resume text. Please check PDF file.';
      announceToA11y('Error: PDF resume parsing failure.');
    } finally {
      elDropzone.classList.remove('dragging');
    }
  }

  function removeUploadedResume() {
    state.resumeFileName = '';
    state.resumeText = '';
    elInputResume.value = '';
    elUploadStatus.className = 'status-msg';
    elUploadStatus.textContent = 'No resume uploaded.';
    elDropzonePrompt.innerHTML = 'Drag & drop your PDF resume here, or <span class="highlight">browse</span>';
    elBtnRemoveResume.classList.add('hidden');
    announceToA11y('Uploaded resume deleted.');
    logTelemetry('Removed uploaded resume context');
  }

  // Handle Form Submit and cover letter compiling trigger
  async function handleFormSubmit(event) {
    event.preventDefault();

    if (!validateForm()) {
      announceToA11y('Form validation failed. Please check candidate parameters fields.');
      logTelemetry('Validation failed on Cover Letter parameters');
      return;
    }

    // Lock UI during compile operations
    state.name = elInputName.value.trim();
    state.company = elInputCompany.value.trim();
    state.role = elInputRole.value.trim();
    state.skills = elInputSkills.value.trim();
    state.jd = elInputJd.value.trim();

    state.isGenerating = true;
    elBtnSubmit.disabled = true;
    elBtnSubmit.textContent = 'COMPILING CONTENTS...';
    
    elOutputEmpty.classList.add('hidden');
    elLetterContentArea.classList.add('hidden');
    elOutputLoader.classList.remove('hidden');
    
    elBtnCopy.disabled = true;
    elBtnDownload.disabled = true;
    
    announceToA11y('Initiating cover letter compilation. Please wait.');

    try {
      if (geminiApiKey && geminiApiKey.trim() !== '') {
        await generateWithLiveLLM();
      } else {
        await generateWithSimulationFallback();
      }
    } catch (err) {
      console.error('[Generation Error] details: ', err);
      renderErrorMessage(err.message);
    } finally {
      state.isGenerating = false;
      elBtnSubmit.disabled = false;
      elBtnSubmit.textContent = 'GENERATE COVER LETTER';
      elOutputLoader.classList.add('hidden');
    }
  }

  // Generation Mode 1: Live LLM Google Gemini Integration
  async function generateWithLiveLLM() {
    logTelemetry('Requested live Gemini API generation');

    // Build Programmatic Prompt Engineering Payload
    let promptText = `
You are an expert career consultant and professional copywriter. Write a highly tailored, compelling, and professional cover letter based on the following candidate profile details:

Candidate Name: ${state.name}
Target Job Role: ${state.role}
Target Company: ${state.company}
Candidate Core Skills: ${state.skills}

Target Job Requirements Details:
${state.jd}
`;

    if (state.resumeText && state.resumeText.trim() !== '') {
      promptText += `
Candidate Resume Context (use this to extract relevant experiences and customize the context of the letter):
${state.resumeText}
`;
    }

    promptText += `
Format requirements:
- Create a clean, elegant, multi-paragraph structure.
- Professional salutations, body, and closing.
- Do NOT include markdown styling header elements like "# Cover Letter" or placeholders like "[Insert Date]". Just output the actual clean body paragraphs of the cover letter.
- Tailor the candidate's core skills directly to meet the specific requirements outlined in the target job description.
- Ensure formatting is separated by clean paragraphs.
`;

    const requestBody = {
      contents: [{
        parts: [{
          text: promptText
        }]
      }]
    };

    const response = await fetch(`${API_URL}?key=${geminiApiKey}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(requestBody)
    });

    if (!response.ok) {
      throw new Error(`Gemini LLM engine responded with status code ${response.status}. Please check API configurations.`);
    }

    const result = await response.json();
    
    // Parse response
    const candidates = result.candidates;
    if (!candidates || candidates.length === 0 || !candidates[0].content || !candidates[0].content.parts || candidates[0].content.parts.length === 0) {
      throw new Error('Gemini API returned an empty output stream. Please retry compile.');
    }

    const generatedText = candidates[0].content.parts[0].text;
    state.generatedLetter = generatedText;

    renderLetterOutput(generatedText);
    announceToA11y('AI Cover letter generated successfully.');
    logTelemetry('Completed live Gemini API generation successfully');
  }

  // Generation Mode 2: Local Hardcoded Template Simulation Fallback (P0 requirement)
  async function generateWithSimulationFallback() {
    logTelemetry('Requested local simulation generation fallback');

    // Simulate 1200ms latency to display visual shimmer loaders beautifully
    await new Promise(resolve => setTimeout(resolve, 1200));

    const date = new Date().toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' });
    
    let resumeClause = '';
    if (state.resumeText && state.resumeText.trim() !== '') {
      resumeClause = `Drawing from my documented professional experiences in my attached resume (including my key focus on ${state.skills.split(',')[0] || 'engineering'}), I have a proven track record of solving technical problems under pressure.`;
    } else {
      resumeClause = `Priding myself on clean code principles, security best practices, and systematic execution patterns, I am highly adaptive to challenging agile environments.`;
    }

    const letterTemplate = `
${state.name}
Professional Candidate

${date}

Hiring Manager Team
${state.company}

Dear Hiring Manager,

I am writing to express my eager interest in the ${state.role} vacancy currently available at ${state.company}. Having analyzed your target job specifications, I am confident that my core engineering strengths and expertise in ${state.skills} make me an ideal fit for your development pipeline.

Your requirements highlight a strong need for professionals capable of tackling complex requirements such as:

${state.jd}

In my previous roles, I have dedicated myself to resolving similar challenges. ${resumeClause} My core skillset directly addresses the high operational standards of ${state.company}, and I am excited to apply my practical knowledge of ${state.skills} to help drive your engineering objectives forward.

Thank you for your valuable time and consideration. I would welcome the opportunity to discuss my qualifications in a formal interview soon.

Sincerely,

${state.name}
`;

    state.generatedLetter = letterTemplate.trim();
    renderLetterOutput(state.generatedLetter);
    announceToA11y('Simulated cover letter compiled successfully.');
    logTelemetry('Completed simulation template generation successfully');
  }

  // Markdown compiler to HTML paragraphs (splits blocks safely and sanitizes against XSS)
  function renderLetterOutput(rawText) {
    const paragraphs = rawText.split('\n\n').filter(p => p.trim());
    
    // Construct clean paragraph HTML safely
    const cleanHtml = paragraphs
      .map(p => `<p>${sanitize(p.trim()).replace(/\n/g, '<br>')}</p>`)
      .join('');

    elLetterContentArea.innerHTML = cleanHtml;
    
    elOutputEmpty.classList.add('hidden');
    elOutputLoader.classList.add('hidden');
    elLetterContentArea.classList.remove('hidden');

    elBtnCopy.disabled = false;
    elBtnDownload.disabled = false;
  }

  // Display error messages inside viewport
  function renderErrorMessage(msg) {
    const safeMsg = sanitize(msg || 'An unknown error occurred during AI generation.');
    elLetterContentArea.innerHTML = `
      <div class="error-content" style="color: var(--color-error); text-align: center; padding: 24px;">
        <span style="font-size: 24px; display: block; margin-bottom: 8px;">⚠</span>
        <strong>Generation Failure</strong>
        <p style="font-size: 12px; margin-top: 8px; color: var(--text-secondary);">${safeMsg}</p>
      </div>
    `;
    elOutputEmpty.classList.add('hidden');
    elOutputLoader.classList.add('hidden');
    elLetterContentArea.classList.remove('hidden');
  }

  // Copy to Clipboard feature
  async function handleCopyToClipboard() {
    if (!state.generatedLetter) return;

    try {
      await navigator.clipboard.writeText(state.generatedLetter);
      logTelemetry('Copied cover letter to clipboard');
      
      // Visual Success feedbacks
      elBtnCopyText.textContent = 'COPIED!';
      elOutputViewport.classList.add('flash-success');
      announceToA11y('Cover letter copied successfully to clipboard.');

      setTimeout(() => {
        elBtnCopyText.textContent = 'COPY';
        elOutputViewport.classList.remove('flash-success');
      }, 1500);

    } catch (err) {
      console.error('[Clipboard Error] Details: ', err);
      announceToA11y('Clipboard access blocked. Please select and copy text manually.');
    }
  }

  // Download Letter as Text File
  function handleDownloadFile() {
    if (!state.generatedLetter) return;

    try {
      const sanitizedCompany = state.company.replace(/[^a-z0-9]/gi, '_').toLowerCase();
      const fileName = `Cover_Letter_${sanitizedCompany}.txt`;
      
      const blob = new Blob([state.generatedLetter], { type: 'text/plain;charset=utf-8' });
      const link = document.createElement('a');
      link.href = URL.createObjectURL(blob);
      link.download = fileName;
      
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);

      announceToA11y(`Download initiated: ${fileName}`);
      logTelemetry(`Downloaded cover letter text file: "${fileName}"`);

    } catch (err) {
      console.error('[Download Failure] details: ', err);
      announceToA11y('Download failed. Please copy text manually.');
    }
  }

  // Clear workspace
  function handleClearWorkspace() {
    state.generatedLetter = '';
    elLetterContentArea.innerHTML = '';
    elLetterContentArea.classList.add('hidden');
    elOutputEmpty.classList.remove('hidden');
    elBtnCopy.disabled = true;
    elBtnDownload.disabled = true;

    announceToA11y('Workspace content cleared.');
    logTelemetry('Cleared output workspace letter');
  }

  document.addEventListener('DOMContentLoaded', init);

})();
