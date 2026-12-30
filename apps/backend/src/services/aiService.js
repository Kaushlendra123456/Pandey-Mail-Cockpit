const { GoogleGenerativeAI } = require('@google/generative-ai');

const genAI = process.env.GEMINI_API_KEY
  ? new GoogleGenerativeAI(process.env.GEMINI_API_KEY)
  : null;

async function analyzeEmailWithAI({ sender, subject, body, snippet }) {
  if (!genAI) {
    return null;
  }

  try {
    const model = genAI.getGenerativeModel({ model: 'gemini-3.5-flash-lite' });

    const prompt = `
You are an executive email assistant. Analyze the email below and return ONLY a valid JSON object (no markdown, no backticks) with these exact keys:
- "urgency": one of "URGENT", "NORMAL", or "LOW"
- "summary": array of 2 to 3 crisp, plain-English bullet points summarizing the email
- "actionItems": array of 1 to 2 actionable tasks or deadlines (empty array if none)
- "suggestions": array of 3 concise reply drafts: [professional, friendly, short]

From: ${sender}
Subject: ${subject}
Body:
${(body || snippet || '').slice(0, 2000)}
`;

    const result = await model.generateContent(prompt);
    const raw = result.response.text().trim();
    const cleaned = raw.replace(/^```json\s*/i, '').replace(/```$/, '').trim();
    return JSON.parse(cleaned);
  } catch (err) {
    console.error('Gemini AI Error:', err.message);
    return null;
  }
}

module.exports = { analyzeEmailWithAI };
