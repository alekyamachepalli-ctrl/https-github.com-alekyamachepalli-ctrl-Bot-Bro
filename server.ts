import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import { geminiServerService } from "./server/gemini";
import dotenv from "dotenv";

dotenv.config();

async function startServer() {
  const app = express();
  const PORT = 3000;

  // Middleware to parse JSON bodies with a larger limit for base64 files
  app.use(express.json({ limit: '10mb' }));

  // API Routes
  app.post("/api/review-submission", async (req, res) => {
    try {
      const { task, taskFiles, submissionText, submissionFiles } = req.body;
      const result = await geminiServerService.reviewSubmission(task, taskFiles, submissionText, submissionFiles);
      res.json({ result });
    } catch (error: any) {
      console.error("Error in /api/review-submission:", error);
      res.status(500).json({ error: error.message || "Internal Server Error" });
    }
  });

  app.post("/api/respond-to-eod", async (req, res) => {
    try {
      const { eodUpdate, tone } = req.body;
      const result = await geminiServerService.respondToEOD(eodUpdate, tone);
      res.json({ result });
    } catch (error: any) {
      console.error("Error in /api/respond-to-eod:", error);
      res.status(500).json({ error: error.message || "Internal Server Error" });
    }
  });

  app.post("/api/summarize-session", async (req, res) => {
    try {
      const { content, contentType, files } = req.body;
      const result = await geminiServerService.summarizeSession(content, contentType, files);
      res.json({ result });
    } catch (error: any) {
      console.error("Error in /api/summarize-session:", error);
      res.status(500).json({ error: error.message || "Internal Server Error" });
    }
  });

  app.post("/api/chat-summary", async (req, res) => {
    try {
      const { summary, history, message } = req.body;
      const result = await geminiServerService.chatSummary(summary, history, message);
      res.json({ result });
    } catch (error: any) {
      console.error("Error in /api/chat-summary:", error);
      res.status(500).json({ error: error.message || "Internal Server Error" });
    }
  });

  app.post("/api/align-curriculum", async (req, res) => {
    try {
      const { topic, currentCurriculum, minYears, maxYears, files } = req.body;
      const result = await geminiServerService.alignCurriculum(topic, currentCurriculum, minYears, maxYears, files);
      res.json({ result });
    } catch (error: any) {
      console.error("Error in /api/align-curriculum:", error);
      res.status(500).json({ error: error.message || "Internal Server Error" });
    }
  });

  app.post("/api/generate-scrum-planner", async (req, res) => {
    try {
      const { concepts, numQuestions, difficulty } = req.body;
      const result = await geminiServerService.generateScrumPlanner(concepts, numQuestions, difficulty);
      res.json({ result });
    } catch (error: any) {
      console.error("Error in /api/generate-scrum-planner:", error);
      res.status(500).json({ error: error.message || "Internal Server Error" });
    }
  });

  app.post("/api/create-google-form", async (req, res) => {
    try {
      const { title, questions, accessToken } = req.body;
      
      // 1. Create the Form
      const createResponse = await fetch("https://forms.googleapis.com/v1/forms", {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${accessToken}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          info: { title }
        })
      });
      
      const formData: any = await createResponse.json();
      if (formData.error) throw new Error(formData.error.message || "Failed to create form");
      
      const formId = formData.formId;
      
      // 2. Prepare requests for batchUpdate
      const requests: any[] = [
        // Enable Quiz Mode and Collect Emails
        {
          updateSettings: {
            settings: {
              quizSettings: { isQuiz: true }
            },
            updateMask: "quizSettings.isQuiz"
          }
        }
      ];

      // Add Questions with Grading
      questions.forEach((q: any, index: number) => {
        requests.push({
          createItem: {
            item: {
              title: q.question,
              questionItem: {
                question: {
                  required: true,
                  grading: {
                    pointValue: 1,
                    correctAnswers: {
                      answers: [{ value: q.options[q.answer] }]
                    }
                  },
                  choiceQuestion: {
                    type: "RADIO",
                    options: q.options.map((opt: string) => ({ value: opt }))
                  }
                }
              }
            },
            location: { index }
          }
        });
      });
      
      const updateResponse = await fetch(`https://forms.googleapis.com/v1/forms/${formId}:batchUpdate`, {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${accessToken}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({ requests })
      });
      
      const updateData: any = await updateResponse.json();
      if (updateData.error) throw new Error(updateData.error.message || "Failed to add questions");
      
      res.json({ 
        formId, 
        formUrl: formData.responderUri || `https://docs.google.com/forms/d/${formId}/viewform`,
        editUrl: `https://docs.google.com/forms/d/${formId}/edit`
      });
    } catch (error: any) {
      console.error("Error in /api/create-google-form:", error);
      res.status(500).json({ error: error.message || "Internal Server Error" });
    }
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
