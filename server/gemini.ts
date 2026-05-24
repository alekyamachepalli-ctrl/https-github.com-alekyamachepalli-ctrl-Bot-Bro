import { GoogleGenAI } from "@google/genai";

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    }
  }
});

export interface FileData {
  inlineData: {
    mimeType: string;
    data: string;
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

export const geminiServerService = {
  async reviewSubmission(
    task: string, 
    taskFiles: FileData[] = [], 
    submissionText: string, 
    submissionFiles: FileData[] = []
  ) {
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

    if (taskFiles.length > 0) {
      parts.push({ text: "--- TASK FILES ATTACHED ---" });
      parts.push(...taskFiles);
    }

    if (submissionFiles.length > 0) {
      parts.push({ text: "--- SUBMISSION FILES ATTACHED ---" });
      parts.push(...submissionFiles);
    }
    
    const response = await ai.models.generateContent({
      model: "gemini-3.5-flash",
      contents: { parts }
    });
    
    return response.text;
  },

  async respondToEOD(eodUpdate: string, tone: string = "Professional & Motivating") {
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

  async summarizeSession(content: string, contentType: string, files: FileData[] = []) {
    let urlMetadata = "";
    const urlRegex = /(https?:\/\/[^\s]+)/gi;
    const urls = content.match(urlRegex);
    if (urls && urls.length > 0) {
      urlMetadata = await getUrlMetadata(urls[0]);
    }

    const prompt = `
      Create an accurate and structured summary for a training session based on the provided content ${contentType === "Recording Link (Youtube/GDrive)" ? "and video/recording link" : ""}.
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
    if (files.length > 0) {
      parts.push(...files);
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

  async chatSummary(summary: string, history: {role: 'user' | 'model', text: string}[], message: string) {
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

  async alignCurriculum(topic: string, currentCurriculum: string, minYears: number, maxYears: number, files: FileData[] = []) {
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
    if (files.length > 0) {
      parts.push(...files);
    }

    const response = await ai.models.generateContent({
      model: "gemini-3.5-flash",
      contents: { parts }
    });
    
    return response.text;
  },

  async generateScrumPlanner(concepts: string, numQuestions: number = 10, difficulty: string = "moderate") {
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
