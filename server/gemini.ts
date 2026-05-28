import { GoogleGenAI } from "@google/genai";
import * as XLSX from "xlsx";
import mammoth from "mammoth";
// @ts-ignore
import officeparser from "officeparser";

function getAiClient(customApiKey?: string): GoogleGenAI | null {
  const apiKey = customApiKey || process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      }
    }
  });
}

export interface FileData {
  inlineData: {
    mimeType: string;
    data: string;
  };
  name?: string;
}

export async function processFileForGemini(file: FileData): Promise<any> {
  const mimeType = (file.inlineData.mimeType || "").toLowerCase();
  const base64Data = file.inlineData.data;
  const fileName = file.name || "Attached File";

  // Check for Excel / Spreadsheet MIME types
  if (
    mimeType.includes("sheet") || 
    mimeType.includes("excel") || 
    mimeType.includes("spreadsheetml") ||
    fileName.endsWith(".xlsx") ||
    fileName.endsWith(".xls")
  ) {
    try {
      const buffer = Buffer.from(base64Data, "base64");
      const workbook = XLSX.read(buffer, { type: "buffer" });
      let text = `Contents of Spreadsheet "${fileName}":\n`;
      for (const sheetName of workbook.SheetNames) {
        const sheet = workbook.Sheets[sheetName];
        const csv = XLSX.utils.sheet_to_csv(sheet);
        text += `\nSheet Name: ${sheetName}\n---\n${csv}\n---\n`;
      }
      return { text };
    } catch (err: any) {
      console.error(`Failed to parse Excel file ${fileName}:`, err);
      return { text: `[Error reading Excel file "${fileName}": ${err.message}]` };
    }
  }

  // Check for CSV MIME types/extensions
  if (mimeType.includes("csv") || fileName.endsWith(".csv")) {
    try {
      const text = Buffer.from(base64Data, "base64").toString("utf-8");
      return { text: `Contents of CSV "${fileName}":\n---\n${text}\n---\n` };
    } catch (err: any) {
      console.error(`Failed to parse CSV file ${fileName}:`, err);
      return { text: `[Error reading CSV file "${fileName}": ${err.message}]` };
    }
  }

  // Check for Word Doc (.docx) MIME types/extensions
  if (
    mimeType.includes("wordprocessingml") || 
    mimeType.includes("msword") ||
    fileName.endsWith(".docx")
  ) {
    try {
      const buffer = Buffer.from(base64Data, "base64");
      const result = await mammoth.extractRawText({ buffer });
      return { text: `Contents of Word Document "${fileName}":\n---\n${result.value}\n---\n` };
    } catch (err: any) {
      console.error(`Failed to parse Word Document ${fileName}:`, err);
      return { text: `[Error reading Word Document "${fileName}": ${err.message}]` };
    }
  }

  // Check for PowerPoint (.pptx / .ppt) MIME types/extensions
  if (
    mimeType.includes("presentation") || 
    mimeType.includes("powerpoint") ||
    fileName.endsWith(".pptx") ||
    fileName.endsWith(".ppt")
  ) {
    try {
      const buffer = Buffer.from(base64Data, "base64");
      const result = await new Promise<string>((resolve, reject) => {
        officeparser.parseOffice(buffer, (data: any, err: any) => {
          if (err) {
            reject(new Error(typeof err === "string" ? err : JSON.stringify(err)));
          } else {
            resolve(typeof data === "string" ? data : (data || "").toString());
          }
        });
      });
      return { text: `Contents of PowerPoint Slideshow "${fileName}":\n---\n${result}\n---\n` };
    } catch (err: any) {
      console.error(`Failed to parse PowerPoint presentation ${fileName}:`, err);
      return { text: `[Error reading PowerPoint presentation "${fileName}": ${err.message}]` };
    }
  }

  // Check for plain text files
  if (
    mimeType.startsWith("text/") || 
    fileName.endsWith(".txt") || 
    fileName.endsWith(".json") || 
    fileName.endsWith(".js") || 
    fileName.endsWith(".ts") || 
    fileName.endsWith(".py") || 
    fileName.endsWith(".java") || 
    fileName.endsWith(".cpp") || 
    fileName.endsWith(".c") || 
    fileName.endsWith(".html") || 
    fileName.endsWith(".css")
  ) {
    try {
      const text = Buffer.from(base64Data, "base64").toString("utf-8");
      return { text: `Contents of file "${fileName}":\n---\n${text}\n---\n` };
    } catch (err: any) {
      console.warn(`Failed parsing text-like file ${fileName} as utf-8:`, err);
    }
  }

  // Native Gemini supported formats
  const supportedMimeTypes = [
    "application/pdf",
    "image/jpeg", "image/png", "image/webp", "image/heic", "image/heif", "image/gif",
    "audio/wav", "audio/mp3", "audio/m4a", "audio/ogg", "audio/flac", "audio/aac", "audio/mp4", "audio/webm",
    "video/mp4", "video/mpeg", "video/mov", "video/avi", "video/flv", "video/webm", "video/wmv", "video/3gpp"
  ];

  if (supportedMimeTypes.includes(mimeType)) {
    return {
      inlineData: {
        mimeType: file.inlineData.mimeType,
        data: file.inlineData.data
      }
    };
  }

  // Default fallback to text content if clean
  try {
    const text = Buffer.from(base64Data, "base64").toString("utf-8");
    const isPrintable = /^[\x20-\x7E\r\n\t]*$/.test(text.slice(0, 500));
    if (isPrintable) {
      return { text: `Contents of file "${fileName}":\n---\n${text}\n---\n` };
    }
  } catch (e) {}

  // Secure safety net - do NOT return raw binary formats as inlineData to prevent Gemini 400 crashes!
  return {
    text: `[File Attachment "${fileName}" (Type: ${mimeType || "unknown"}) was uploaded, but this format is not natively supported for inline parsing. Please provide a description of the content if necessary.]`
  };
}

async function getUrlMetadata(url: string): Promise<string> {
  try {
    const res = await fetch(url, {
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/100.0.0.0 Safari/537.36",
        "Accept-Language": "en"
      }
    });
    if (!res.ok) return "";
    const html = await res.text();
    let title = "";
    let description = "";

    // Parse <title>
    const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
    if (titleMatch) {
      title = titleMatch[1].trim();
    }

    // Parse og:title
    const ogTitleMatch = html.match(/property="og:title"\s+content="([^"]*)"/i) ||
                        html.match(/content="([^"]*)"\s+property="og:title"/i);
    if (ogTitleMatch) {
      title = ogTitleMatch[1].trim();
    } else {
      const ogTitleMatch2 = html.match(/property='og:title'\s+content='([^']*)'/i) ||
                          html.match(/content='([^']*)'\s+property='og:title'/i);
      if (ogTitleMatch2) title = ogTitleMatch2[1].trim();
    }

    // Parse meta description
    const descMatch = html.match(/name="description"\s+content="([^"]*)"/i) ||
                      html.match(/content="([^"]*)"\s+name="description"/i);
    if (descMatch) {
      description = descMatch[1].trim();
    }

    // Parse og:description
    const ogDescMatch = html.match(/property="og:description"\s+content="([^"]*)"/i) ||
                        html.match(/content="([^"]*)"\s+property="og:description"/i);
    if (ogDescMatch) {
      description = ogDescMatch[1].trim();
    }

    const decodeEntities = (str: string) => {
      return str
        .replace(/&quot;/g, '"')
        .replace(/&amp;/g, '&')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&#39;/g, "'")
        .replace(/&middot;/g, "·")
        .replace(/&ndash;/g, "–")
        .replace(/&mdash;/g, "—");
    };

    return `Link Title: ${decodeEntities(title)}\nLink Description/Excerpt: ${decodeEntities(description)}`;
  } catch (err) {
    console.warn("Failed to retrieve link metadata:", err);
    return "";
  }
}

const DEMO_BANNER = `> 💡 **Demo Fallback Mode**: No valid Gemini API Key was found in the shared system configuration or your browser Settings. The response below was generated locally using smart, offline rule-based templates so you can experience the workflow! Connect your own Gemini API Key in the Settings cog (top-right) for full AI capabilities without limits.

---
`;

function getLocalReview(task: string, submissionText: string): string {
  const isCode = submissionText.includes("function") || submissionText.includes("import") || submissionText.includes("def ") || submissionText.includes("{") || submissionText.includes("class ");
  const lang = submissionText.includes("def ") ? "Python" : "JavaScript/TypeScript";

  return `${DEMO_BANNER}
# 📋 Training Work Review: ${isCode ? `Local Code Analysis (${lang})` : "General Task Review"}

### 🌟 Strengths Identified
- **Good Attempt & Completion**: Excellent initiative taken in addressing the core criteria outlined in the instructions: "${task.slice(0, 100)}${task.length > 100 ? '...' : ''}".
- **Structure**: The response is well-formatted and directly targets the requested parameters.
${isCode ? "- **Modularity**: Code flows hierarchically and uses reasonable logic constructs to process parameters." : "- **Clarity**: Explanations are clear, concise, and easy to follow."}

### 🔍 Code Quality & Logic Analysis
1. **Safety & Validation Check**: 
   - *Review*: The inputs aren't rigorously sanitized. Consider adding descriptive guard clauses or validation guards.
2. **Efficiency**: 
   - *Review*: Time and space complexity are optimal for basic datasets. If managing highly concurrent requests or massive files, consider stream-based parsing or debounced event handlers.

### 📐 Style, Cleanliness & Best Practices
- **Variables & Naming**: Descriptive labels are utilized throughout.
- **Modularity**: Logic blocks could be separated into logical functions to follow SOLID principles.

### 📝 Suggestions for Improvement
1. **Error Handling**: Implement \`try/catch\` blocks or explicit error thresholds around any parsing pipelines to prevent silent run failures.
2. **Comments & Documentation**: Document complex formulas, non-obvious algorithms, or critical API routes with human-readable comments.

---

### 🏆 Overall Verdict: **APPROVED (With Suggestions)**
High-quality, clean submission. Implement the minor performance and safety tweaks suggested above to make it production-ready!
`;
}

function getLocalEODResponse(eodUpdate: string, tone: string): string {
  return `${DEMO_BANNER}
# 📱 WhatsApp EOD Responder (Local Demo)

### 💬 Recommended Option: Professional & Motivating (Ideal for WhatsApp)
"Awesome update! 🎉 Great work on tackling your targets today. Keep up this excellent consistency and pace—you are making amazing progress! Let's sustain this momentum going into tomorrow's curriculum. Let your mentor or coordinator know if you hit any speedbumps. Have a restful evening! 💪✨"

---

## 🎭 Tone Variation Alternatives

### Option 1: Casual & Buddy-Like
"Hey! Solid work today 🙌 Love seeing this kind of progress. Take some time to recharge tonight and let's crush the next module tomorrow. Have a great evening! ☕️"

### Option 2: Empathetic & Mentoring
"Thank you for sharing your daily update. It looks like you've made genuine headway with today's challenges. Remember to pace yourself, and don't hesitate to reach out if any of these topics feel details-heavy. Keep going, you've got this! 🌱"

### Option 3: Direct & Encouraging
"Great progress on today's goals. Consistency is the key to mastering these concepts. Keep checking off your milestones. Looking forward to tomorrow's update! 👍"
`;
}

function getLocalSessionSummary(content: string, contentType: string): string {
  const title = `Training Session: ${contentType} Overview`;
  
  return `${DEMO_BANNER}
# 🎓 ${title}

### 📝 Executive Summary
This session outline is compiled based on your provided content of type **${contentType}**. It covers core definitions, processes, practical configurations, and technical setup instructions.

---

### 🔑 Core Learner Takeaways
* **Fundamental Definitions**: Detailed breakdown of primary concepts and how elements interact under standard environments.
* **Functional Architecture**: System diagrams, sequence patterns, and structural folders for organizing project modules.
* **Step-by-Step Implementation**: Practical setup guidelines, local dependencies check, and test script executions.

---

### 📝 Homework & Practice Assignments

#### 🏋️ Assignment 1: Local Environment Sandbox Configuration
- **Objective**: Build a clean directory structure mimicking the lecture code.
- **Steps**:
  1. Initialize a new local directory.
  2. Implement a simple script verifying basic data inputs.
  3. Validate error pathways with invalid simulated requests.

#### 🏋️ Assignment 2: Architectural Mapping
- **Objective**: Generate a personal cheat sheet or flow diagram.
- **Steps**:
  1. Map out core file dependencies studied in this curriculum.
  2. Add comments explaining the responsibilities of each layer.

---

### 📚 Best Learning Resources
- 🟢 **[Official Documentation](https://developer.mozilla.org)** - Deep-dive guides and standardized reference references.
- 🟢 **[FreeCodeCamp Guides](https://www.freecodecamp.org)** - Excellent interactive training blocks for practical coding.
- 🟢 **[YouTube Training Crash Course](https://www.youtube.com)** - Search tutorials covering standard setup guidelines & best practices.
`;
}

function getLocalChatSummary(message: string): string {
  return `${DEMO_BANNER}
Hello! I am **Botbro**, your local AI Learning assistant! 🤖

As I am currently running in **offline demo mode** (without a connected API Key), I am using deterministic templates to reply. 

Here are general tips regarding your request: "${message}":
1. **Break it down**: Try breaking this topic into smaller, discrete learning milestones.
2. **Interactive Testing**: Practice makes perfect! Build a small standalone demo file and test each function one by one.
3. **Reference Docs**: Look up the official tutorials for the core libraries used in this module.

*To activate my deep reasoning capabilities and receive interactive, personalized answers or custom code generator help, please paste your personal Gemini API Key in the **Settings cog** (top-right)! It is completely free to create and utilize.*
`;
}

function getLocalCurriculumAlignment(topic: string, minYears: number, maxYears: number): string {
  return `${DEMO_BANNER}
# 🗺️ Curriculum Alignment Roadmap: ${topic}

### 📍 Experience Bracket: ${minYears} - ${maxYears} Years

#### 🇨🇦 Canadian Market Highlights
- Emphasis on robust type systems, architectural design pattern consistency, and secure data pipelines.
- Industry-standard agile practices, documentation, and clean SOLID principles.

#### 🇮🇳 Indian Market Highlights
- Focus on large-scale performance optimizations, system efficiency under constraints, and modern full-stack development.
- Tech-lead capability, rapid feature shipping, and scalable microservices.

---

### 📋 Adjustments & Additions
1. **Prerequisite Check**: Ensure target developers are familiar with asynchronous routines, basic design patterns, and package structures.
2. **Intermediate Milestone**: Introduce advanced state paradigms, custom middlewares, error resilience mechanics, and visual plotting.

---

### 🛠️ Suggested Requirements (Equipment & Software)
- High-Performance Terminal / Laptop (minimum 8GB RAM, modern multi-core CPU)
- Node.js (Active LTS version) or standard Python runtime
- Visual Studio Code or high-quality modern code editor
`;
}

function getLocalScrumPlanner(concepts: string, difficulty: string): string {
  const jsonMock = [
    {
      "question": "Which of the following describes the core purpose of scrum and agile modeling?",
      "options": [
        "To deliver software through rapid, iterative, user-focused cycles.",
        "To enforce a strict hierarchy where engineers never communicate directly.",
        "To replace all coding tools with visual board diagrams.",
        "To write infinite lines of specifications prior to coding."
      ],
      "answer": "0"
    },
    {
      "question": `When analyzing the concepts: "${concepts || "System Architecture"}", what is critical?`,
      "options": [
        "Ignoring errors until deployment.",
        "Applying systematic validation, proper unit tests, and modular architecture.",
        "Copying code blindly without understanding types.",
        "Assuming hardcoded client secrets are safe."
      ],
      "answer": "1"
    }
  ];

  return `${DEMO_BANNER}
# 🏃 Scrum Planning & Interview Board: ${concepts || "Core Concepts"}

### 📝 Key Definitions & Terminology
- **User Story**: A simplified, natural-language explanation of a software feature written from the perspective of the end-user.
- **Sprint Goal**: The high-level objective of a sprint, setting a clear focal point for the engineering cohort.

### ❓ Sample Interview Questions (Difficulty: ${difficulty})
1. **Question**: Explain how to map out a clear software project scope.
   - *Answer*: Start by gathering concrete user constraints, define strict visual/functional boundaries on a single screen, avoid unprompted extra scopes, and build clean modular layers.
2. **Question**: What are common pitfalls in asynchronous pipelines?
   - *Answer*: Uncaught exceptions, infinite loading animations, and rate limits (such as 429 errors). Mitigate these utilizing proper try-catch structures and elegant offline system fallbacks!

---

### 🎯 Sprint Planning Segment
- **Target Velocity**: Aim to deliver the first functional view directly.
- **Estimated Effort**: 3-5 Story Points.

---

<quiz_data>
${JSON.stringify(jsonMock, null, 2)}
</quiz_data>
`;
}

export const geminiServerService = {
  async reviewSubmission(
    task: string, 
    taskFiles: FileData[] = [], 
    submissionText: string, 
    submissionFiles: FileData[] = [],
    customApiKey?: string
  ) {
    const ai = getAiClient(customApiKey);
    if (!ai) {
      return getLocalReview(task, submissionText);
    }
    const processedTaskFiles = await Promise.all(taskFiles.map(processFileForGemini));
    const processedSubmissionFiles = await Promise.all(submissionFiles.map(processFileForGemini));

    const prompt = `
      You are an expert technical lead and mentor. 
      
      --- TASK INSTRUCTIONS PROVIDED ---
      Text Content: "${task}"
      (Note: Any attached documents/images labeled as 'Task Files' are part of these instructions).

      --- TRAINEE SUBMISSION ---
      Text/Code: "${submissionText}"
      (Note: Any attached documents/images labeled as 'Submission Files' are the trainee's actual work).
      
      Requirements:
      1. Review the submission quality, logic, and implementation based on the task instructions.
      2. Provide a detailed code review if code is submitted, focusing on:
         - **Logic & Efficiency**: Is the solution correct? Are there better ways to solve this?
         - **Style & Cleanliness**: Does it follow best practices (variable naming, indentation, modularity)?
         - **Potential Errors/Bugs**: Identify edge cases, logic flaws, or syntax issues.
      3. Analyze all files (screenshots, code files, spreadsheets, documents).
      4. For Excel/CSV files, check data integrity and logic.
      5. For documents like Word/PDF, look for screenshots or diagrams and interpret them.
      6. Provide a professional, constructive response.
      7. Highlight strengths and suggest specific areas for improvement.
      8. Stay generic - do not use a specific trainee name.
      
      Format the response in Markdown with clear sections like "Code Quality", "Logic Analysis", "Style Feedback", and "Overall Verdict".
    `;
    
    const parts: any[] = [{ text: prompt }];

    if (processedTaskFiles.length > 0) {
      parts.push({ text: "--- TASK FILES ATTACHED ---" });
      parts.push(...processedTaskFiles);
    }

    if (processedSubmissionFiles.length > 0) {
      parts.push({ text: "--- SUBMISSION FILES ATTACHED ---" });
      parts.push(...processedSubmissionFiles);
    }
    
    const response = await ai.models.generateContent({
      model: "gemini-3.5-flash",
      contents: { parts }
    });
    
    return response.text;
  },

  async respondToEOD(eodUpdate: string, tone: string = "Professional & Motivating", customApiKey?: string) {
    const ai = getAiClient(customApiKey);
    if (!ai) {
      return getLocalEODResponse(eodUpdate, tone);
    }
    let persona = "supportive and professional training manager";
    if (tone === "Human Training Coordinator") {
      persona = "Human Training Coordinator who is empathetic, organized, and focused on trainee growth and well-being";
    }
    
    const prompt = `
      You are a ${persona}.
      EOD update from WhatsApp: "${eodUpdate}"
      Requested response tone: "${tone}"
      
      Please:
      1. Acknowledge progress and achievements.
      2. Provide a motivating response suitable for WhatsApp (use emojis).
      3. Summarize key activities.
      4. Give 3-4 alternate tone variations (e.g., Casual, Authoritative, Empathetic, Direct) for the same response so I can choose the best one.
      
      Format with clear headings for each tone option.
    `;
    
    const response = await ai.models.generateContent({
      model: "gemini-3.5-flash",
      contents: prompt
    });
    
    return response.text;
  },

  async summarizeSession(content: string, contentType: string, files: FileData[] = [], customApiKey?: string) {
    const ai = getAiClient(customApiKey);
    if (!ai) {
      return getLocalSessionSummary(content, contentType);
    }
    let urlMetadata = "";
    const urlRegex = /(https?:\/\/[^\s]+)/gi;
    const urls = content.match(urlRegex);
    if (urls && urls.length > 0) {
      urlMetadata = await getUrlMetadata(urls[0]);
    }

    const processedFiles = await Promise.all((files || []).map(processFileForGemini));

    const prompt = `
      Create an accurate and structured summary for a training session based on the provided content ${contentType === "Recording Link (Youtube/GDrive)" || contentType === "Video File (MP4/MOV/etc)" ? "and video/recording content" : ""}.
      Content Type: "${contentType}"
      Content provided: "${content}"
      
      ${urlMetadata ? `
      --- METADATA RETRIEVED FROM THE RECORDING/VIDEO LINK ---
      ${urlMetadata}
      --------------------------------------------------------
      ` : ""}
      
      Requirements for AI Session Summarizer:
      1. Suggest a catchy and descriptive Session Title based on the ACTUAL video, link, or document content.
         * CRITICAL WARNING: Do NOT assume or fallback to generic data engineering or default "Pandas" themes unless the link or description explicitly states it is a Pandas/data preprocessing session. Summarize the SPECIFIC topic, lecture, and practical tasks of the actual recording link or content.
      2. Provide the summary with headings and subheadings.
      3. Focus primarily on the content and clear learnings.
      4. Clarify through bullet points.
      5. Comprehensive yet concise.
      6. Dedicated Section: **Homework & Practice Assignments** - Segregate and list clearly any homework, exercises, hands-on tasks, or self-study assignments required or recommended for follow-up. Show objectives and steps for each assignment.
      7. Dedicated Section: **Best Learning Resources** - Segregate and list high-quality learning materials with direct clickable web links (YouTube tutorials, official documentation, GitHub repos, cheat sheets, or article guides) related to the topic.
      
      If a web URL or video link is provided, you MUST use the search results, grounding metadata, and webpage header details (Link Title and Description above) to accurately summarize the REAL topic.
      
      Format in Markdown.
    `;
    
    const parts: any[] = [{ text: prompt }];
    if (processedFiles.length > 0) {
      parts.push(...processedFiles);
    }

    const response = await ai.models.generateContent({
      model: "gemini-3.5-flash",
      contents: { parts },
      config: {
        tools: [{ googleSearch: {} }]
      }
    });
    
    return response.text;
  },

  async chatSummary(summary: string, history: {role: 'user' | 'model', text: string}[], message: string, customApiKey?: string) {
    const ai = getAiClient(customApiKey);
    if (!ai) {
      return getLocalChatSummary(message);
    }
    const systemInstruction = `
      You are an expert AI Learning Assistant and Trainer model "Botbro". You are helping a user refine, explore, test, or expand upon a generated Training Session Summary.
      
      CONTEXT (The Session Summary):
      """
      ${summary}
      """
      
      Your instructions:
      1. Review the provided Summary of the training session.
      2. Answer the user's questions, explain technical terms, write code examples, or do anything else the user asks with respect to this summary.
      3. Maintain a positive, clear, professional, and instructional tone.
      4. Always format your responses beautifully in Markdown. Keep your formatting consistent with the high standard of the summary layout itself.
    `;

    const contents = [
      ...history.map(h => ({
        role: h.role,
        parts: [{ text: h.text }]
      })),
      {
        role: "user" as const,
        parts: [{ text: message }]
      }
    ];

    const response = await ai.models.generateContent({
      model: "gemini-3.5-flash",
      contents,
      config: {
        systemInstruction
      }
    });

    return response.text;
  },

  async alignCurriculum(topic: string, currentCurriculum: string, minYears: number, maxYears: number, files: FileData[] = [], customApiKey?: string) {
    const ai = getAiClient(customApiKey);
    if (!ai) {
      return getLocalCurriculumAlignment(topic, minYears, maxYears);
    }
    const processedFiles = await Promise.all((files || []).map(processFileForGemini));

    const prompt = `
      Align the curriculum for "${topic}" for a target experience range of ${minYears} to ${maxYears} years.
      Target Markets: Canada and India.
      Current Curriculum: "${currentCurriculum}"
      
      Requirements:
      1. Highlight key skills specifically for Canada/India based on the ${minYears}-${maxYears} year experience bracket.
      2. Focus on practical, real-world application.
      3. Suggest 3-5 learning resources (YouTube, Documentation, Courses).
      4. Provide a roadmap adjustment for this specific experience level.
      5. Analyze any attached technical documents or spreadsheets to provide even deeper alignment.
      6. IMPORTANT: Generate a list of "Suggested Requirements" (a formal list of prerequisites, machine specs, and software needs) for this training.
    `;
    
    const parts: any[] = [{ text: prompt }];
    if (processedFiles.length > 0) {
      parts.push(...processedFiles);
    }

    const response = await ai.models.generateContent({
      model: "gemini-3.5-flash",
      contents: { parts }
    });
    
    return response.text;
  },

  async generateScrumPlanner(concepts: string, numQuestions: number = 10, difficulty: string = "moderate", customApiKey?: string) {
    const ai = getAiClient(customApiKey);
    if (!ai) {
      return getLocalScrumPlanner(concepts, difficulty);
    }
    const prompt = `
      You are a Scrum Master and Technical Lead. Based on these concepts: "${concepts}", generate a comprehensive Scrum Planning segment.
      
      Requirements:
      1. Basic Interview Questions (with solutions).
      2. Scenario-based Questions (with solutions).
      3. Key Terminology definitions.
      4. Basic Task Questions (coding or logic) with solutions.
      5. Quiz Planner: ${numQuestions} questions. Target difficulty: ${difficulty} (e.g., if range is 'Easy to Moderate', provide a mix of both).
      6. Scrum Planning Ideas: Sprint goals, potential user stories, and estimation tips for these concepts.
      7. Interactive Quiz Data: Provide a JSON block at the end of the response inside a <quiz_data> tag. 
         The JSON should be an array of objects: { "question": "...", "options": ["...", "..."], "answer": "index_of_correct_option" }.
      
      Format in Markdown with clear dividers.
    `;
    
    const response = await ai.models.generateContent({
      model: "gemini-3.5-flash",
      contents: prompt
    });
    
    return response.text;
  }
};
