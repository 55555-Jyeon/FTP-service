// Vercel Serverless Function Template
// This function will handle AI API calls safely in production without exposing API keys.

export default async function handler(req: any, res: any) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method Not Allowed' });
  }

  try {
    const { places, options } = req.body;

    // TODO: Connect OpenAI / Gemini API here with process.env.OPENAI_API_KEY
    
    return res.status(200).json({
      message: 'AI Travel recommendation template',
      receivedPlacesCount: places?.length || 0,
      options,
    });
  } catch (error: any) {
    return res.status(500).json({ error: error.message });
  }
}
