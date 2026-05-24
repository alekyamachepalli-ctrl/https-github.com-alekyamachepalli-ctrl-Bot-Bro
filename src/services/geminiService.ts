export interface FileData {
  inlineData: {
    mimeType: string;
    data: string;
  };
}

export const geminiService = {
  async reviewSubmission(
    task: string, 
    taskFiles: FileData[] = [], 
    submissionText: string, 
    submissionFiles: FileData[] = []
  ) {
    const response = await fetch("/api/review-submission", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ task, taskFiles, submissionText, submissionFiles }),
    });
    const data = await response.json();
    if (data.error) throw new Error(data.error);
    return data.result;
  },

  async respondToEOD(eodUpdate: string, tone: string = "Professional & Motivating") {
    const response = await fetch("/api/respond-to-eod", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ eodUpdate, tone }),
    });
    const data = await response.json();
    if (data.error) throw new Error(data.error);
    return data.result;
  },

  async summarizeSession(content: string, contentType: string, files: FileData[] = []) {
    const response = await fetch("/api/summarize-session", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ content, contentType, files }),
    });
    const data = await response.json();
    if (data.error) throw new Error(data.error);
    return data.result;
  },

  async chatSummary(summary: string, history: {role: 'user' | 'model', text: string}[], message: string) {
    const response = await fetch("/api/chat-summary", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ summary, history, message }),
    });
    const data = await response.json();
    if (data.error) throw new Error(data.error);
    return data.result;
  },

  async alignCurriculum(topic: string, currentCurriculum: string, minYears: number, maxYears: number, files: FileData[] = []) {
    const response = await fetch("/api/align-curriculum", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ topic, currentCurriculum, minYears, maxYears, files }),
    });
    const data = await response.json();
    if (data.error) throw new Error(data.error);
    return data.result;
  },

  async generateScrumPlanner(concepts: string, numQuestions: number = 10, difficulty: string = "moderate") {
    const response = await fetch("/api/generate-scrum-planner", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ concepts, numQuestions, difficulty }),
    });
    const data = await response.json();
    if (data.error) throw new Error(data.error);
    return data.result;
  }
};
