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

  // Helper to map Gemini ApiError/StandardErrors to friendly responses
  const getFriendlyErrorMessage = (error: any): { message: string, isQuotaExceeded: boolean } => {
    let errStr = "";
    if (error && typeof error === "object") {
      errStr = error.message || JSON.stringify(error);
    } else {
      errStr = String(error);
    }

    const isQuota = 
      errStr.includes("429") || 
      errStr.toUpperCase().includes("QUOTA") || 
      errStr.includes("RESOURCE_EXHAUSTED");

    if (isQuota) {
      return {
        message: "The Gemini API quota has been exceeded for the shared system key. Please configure your own custom Gemini API Key in the Settings (top-right icon) to continue without limits!",
        isQuotaExceeded: true
      };
    }

    if (errStr.toLowerCase().includes("api_key_invalid") || errStr.toLowerCase().includes("api key not valid") || errStr.toLowerCase().includes("invalid api key")) {
      return {
        message: "The custom Gemini API Key provided is invalid. Please double-check it in the Settings panel and make sure it has the correct permissions.",
        isQuotaExceeded: false
      };
    }

    return {
      message: error.message || "An error occurred while communicating with the Gemini API.",
      isQuotaExceeded: false
    };
  };

  // API Routes
  app.post("/api/review-submission", async (req, res) => {
    const customApiKey = req.headers["x-gemini-api-key"] as string | undefined;
    try {
      const { task, taskFiles, submissionText, submissionFiles } = req.body;
      const result = await geminiServerService.reviewSubmission(
        task, 
        taskFiles, 
        submissionText, 
        submissionFiles, 
        customApiKey
      );
      res.json({ result });
    } catch (error: any) {
      console.error("Error in /api/review-submission:", error);
      const friendly = getFriendlyErrorMessage(error);
      res.status(500).json({ error: friendly.message, isQuotaExceeded: friendly.isQuotaExceeded });
    }
  });

  app.post("/api/respond-to-eod", async (req, res) => {
    const customApiKey = req.headers["x-gemini-api-key"] as string | undefined;
    try {
      const { eodUpdate, tone } = req.body;
      const result = await geminiServerService.respondToEOD(eodUpdate, tone, customApiKey);
      res.json({ result });
    } catch (error: any) {
      console.error("Error in /api/respond-to-eod:", error);
      const friendly = getFriendlyErrorMessage(error);
      res.status(500).json({ error: friendly.message, isQuotaExceeded: friendly.isQuotaExceeded });
    }
  });

  app.post("/api/summarize-session", async (req, res) => {
    const customApiKey = req.headers["x-gemini-api-key"] as string | undefined;
    try {
      const { content, contentType, files } = req.body;
      const result = await geminiServerService.summarizeSession(content, contentType, files, customApiKey);
      res.json({ result });
    } catch (error: any) {
      console.error("Error in /api/summarize-session:", error);
      const friendly = getFriendlyErrorMessage(error);
      res.status(500).json({ error: friendly.message, isQuotaExceeded: friendly.isQuotaExceeded });
    }
  });

  app.post("/api/chat-summary", async (req, res) => {
    const customApiKey = req.headers["x-gemini-api-key"] as string | undefined;
    try {
      const { summary, history, message } = req.body;
      const result = await geminiServerService.chatSummary(summary, history, message, customApiKey);
      res.json({ result });
    } catch (error: any) {
      console.error("Error in /api/chat-summary:", error);
      const friendly = getFriendlyErrorMessage(error);
      res.status(500).json({ error: friendly.message, isQuotaExceeded: friendly.isQuotaExceeded });
    }
  });

  app.post("/api/align-curriculum", async (req, res) => {
    const customApiKey = req.headers["x-gemini-api-key"] as string | undefined;
    try {
      const { topic, currentCurriculum, minYears, maxYears, files } = req.body;
      const result = await geminiServerService.alignCurriculum(
        topic, 
        currentCurriculum, 
        minYears, 
        maxYears, 
        files, 
        customApiKey
      );
      res.json({ result });
    } catch (error: any) {
      console.error("Error in /api/align-curriculum:", error);
      const friendly = getFriendlyErrorMessage(error);
      res.status(500).json({ error: friendly.message, isQuotaExceeded: friendly.isQuotaExceeded });
    }
  });

  app.post("/api/generate-scrum-planner", async (req, res) => {
    const customApiKey = req.headers["x-gemini-api-key"] as string | undefined;
    try {
      const { concepts, numQuestions, difficulty } = req.body;
      const result = await geminiServerService.generateScrumPlanner(concepts, numQuestions, difficulty, customApiKey);
      res.json({ result });
    } catch (error: any) {
      console.error("Error in /api/generate-scrum-planner:", error);
      const friendly = getFriendlyErrorMessage(error);
      res.status(500).json({ error: friendly.message, isQuotaExceeded: friendly.isQuotaExceeded });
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
