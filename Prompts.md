# AI Cover Letter Generator - Developer Prompts & Workflows

This document chronicles the system prompts, design instructions, and engineering decisions implemented during the development of Sprint 4.

## System Prompts & Core Logic

### 1. Programmatic Prompt Engineering (Google Gemini Payload)
To tailer the cover letter contextually, the application constructs the following system instruction to send to the Gemini REST API:

```markdown
You are an expert career consultant and professional copywriter. Write a highly tailored, compelling, and professional cover letter based on the following candidate profile details:

Candidate Name: [Candidate Name]
Target Job Role: [Target Job Role]
Target Company: [Target Company]
Candidate Core Skills: [Candidate Core Skills]

Target Job Requirements Details:
[Job Description]

[Optional Context: Candidate Resume parsed PDF text strings]

Format requirements:
- Create a clean, elegant, multi-paragraph structure.
- Professional salutations, body, and closing.
- Do NOT include markdown styling header elements like "# Cover Letter" or placeholders like "[Insert Date]". Just output the actual clean body paragraphs of the cover letter.
- Tailor the candidate's core skills directly to meet the specific requirements outlined in the target job description.
- Ensure formatting is separated by clean paragraphs.
```

### 2. local Data-Simulation Fallback Template
When the Google Gemini API key is missing or calls fail, the following local template interpolator executes:

```javascript
`
${name}
Professional Candidate

${date}

Hiring Manager Team
${company}

Dear Hiring Manager,

I am writing to express my eager interest in the ${role} vacancy currently available at ${company}. Having analyzed your target job specifications, I am confident that my core engineering strengths and expertise in ${skills} make me an ideal fit for your development pipeline.

Your requirements highlight a strong need for professionals capable of tackling complex requirements such as:

${jd}

In my previous roles, I have dedicated myself to resolving similar challenges. ${resumeClause} My core skillset directly addresses the high operational standards of ${company}, and I am excited to apply my practical knowledge of ${skills} to help drive your engineering objectives forward.

Sincerely,

${name}
`
```

---

## Technical Implementations

### PDF Parsing & Web Workers
The frontend utilizes `pdfjs-dist` to process local files. To achieve responsive performance, Vite resolves the web worker asynchronously:

```javascript
import * as pdfjsLib from 'pdfjs-dist';
pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
  'pdfjs-dist/build/pdf.worker.min.mjs',
  import.meta.url
).toString();
```

### XSS Sanitization & Security
All inputs are sanitized before rendering or prompt injection:

```javascript
function sanitize(text) {
  if (typeof text !== 'string') return '';
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}
```
