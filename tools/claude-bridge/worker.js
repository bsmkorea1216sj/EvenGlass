import { GoogleGenAI } from '@google/genai';

export default {
  async fetch(request, env, ctx) {
    const ai = new GoogleGenAI({ apiKey: env.GEMINI_API_KEY });
    const reqData = await request.json();
    const userPrompt = reqData.prompt;

    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: userPrompt,
    });

    return new Response(JSON.stringify({
      response: response.text
    }), {
      headers: { 'Content-Type': 'application/json' },
    });
  },
};
