
import { GoogleGenAI, Type } from "@google/genai";
import { AIPlanResponse } from "../types";

const apiKey = process.env.API_KEY || '';
const ai = new GoogleGenAI({ apiKey });

export const generateProjectPlan = async (prompt: string): Promise<AIPlanResponse | null> => {
  if (!navigator.onLine) {
    alert("You are currently offline. AI features require an internet connection.");
    return null;
  }

  try {
    const model = 'gemini-3-flash-preview'; // Good for structured data generation
    
    const response = await ai.models.generateContent({
      model,
      contents: `You are an expert Project Manager. Create a realistic project plan based on this request: "${prompt}".
      
      Generate a project name and a list of 5-10 key tasks.
      For each task, estimate:
      - startOffsetDays: how many days from now the task should start (can be 0).
      - durationDays: how long the task takes.
      - priority: "Low", "Medium", "High".
      - description: A short description.
      `,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            projectName: { type: Type.STRING },
            tasks: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  title: { type: Type.STRING },
                  description: { type: Type.STRING },
                  startOffsetDays: { type: Type.NUMBER },
                  durationDays: { type: Type.NUMBER },
                  priority: { type: Type.STRING }
                }
              }
            }
          }
        }
      }
    });

    if (response.text) {
      return JSON.parse(response.text) as AIPlanResponse;
    }
    return null;

  } catch (error) {
    console.error("Error generating project plan:", error);
    alert("Failed to generate plan. Please check your API key and connection.");
    return null;
  }
};
