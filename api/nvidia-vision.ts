const NVIDIA_URL = 'https://integrate.api.nvidia.com/v1/chat/completions';
const NVIDIA_MODEL = 'nvidia/nemotron-3.5-super-vl-120b-a12b';
const MAX_IMAGE_CHARS = 1_800_000;

export const config = {
  api: { bodyParser: { sizeLimit: '2mb' } },
  maxDuration: 60,
};

type ApiRequest = { method?: string; headers: { authorization?: string }; body?: any };
type ApiResponse = { setHeader(name: string, value: string): void; status(code: number): { json(payload: unknown): unknown } };

export default async function handler(req: ApiRequest, res: ApiResponse) {
  res.setHeader('Cache-Control', 'no-store');

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Method not allowed.' });
  }

  const apiKey = process.env.NVIDIA_API_KEY;
  const supabaseUrl = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL;
  const supabaseAnonKey = process.env.VITE_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY;
  if (!apiKey) return res.status(503).json({ error: 'NVIDIA is not configured. Add NVIDIA_API_KEY to Vercel server environment variables.' });
  if (!supabaseUrl || !supabaseAnonKey) return res.status(503).json({ error: 'Server authentication is not configured.' });

  const authorization = req.headers.authorization;
  if (!authorization?.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Sign in to use NVIDIA vision analysis.' });
  }

  try {
    const authResponse = await fetch(`${supabaseUrl.replace(/\/$/, '')}/auth/v1/user`, {
      headers: { apikey: supabaseAnonKey, Authorization: authorization },
    });
    if (!authResponse.ok) return res.status(401).json({ error: 'Your session is invalid or expired. Sign in again.' });

    const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
    const imageDataUrl = body?.imageDataUrl;
    const prompt = typeof body?.prompt === 'string' ? body.prompt.trim() : '';

    if (typeof imageDataUrl !== 'string' || imageDataUrl.length > MAX_IMAGE_CHARS ||
        !/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+=*$/.test(imageDataUrl)) {
      return res.status(400).json({ error: 'Provide a valid JPEG, PNG or WebP image under 1.3 MB.' });
    }
    if (!prompt || prompt.length > 300) {
      return res.status(400).json({ error: 'Enter an analysis prompt between 1 and 300 characters.' });
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 50_000);
    let nvidiaResponse: Response;
    try {
      nvidiaResponse = await fetch(NVIDIA_URL, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          model: NVIDIA_MODEL,
          messages: [{
            role: 'user',
            content: [
              { type: 'image_url', image_url: { url: imageDataUrl } },
              {
                type: 'text',
                text: `Analyze this single camera frame for computer-vision assistance. User request: ${prompt}\nReturn concise JSON only with keys scene_summary and objects. objects must be an array of objects with label, confidence_estimate (0 to 1 or null), and location_description. Only report visually supported objects. If uncertain, say so. Do not identify people or infer identity, gender, age, ethnicity, or other sensitive traits. This is a secondary visual interpretation, not ground-truth detection.`,
              },
            ],
          }],
          temperature: 0.1,
          top_p: 0.9,
          max_tokens: 1000,
          stream: false,
          reasoning_effort: 'none',
          response_format: { type: 'json_object' },
        }),
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timeout);
    }

    const responseText = await nvidiaResponse.text();
    if (!nvidiaResponse.ok) {
      const safeDetail = responseText.slice(0, 500);
      const status = nvidiaResponse.status === 429 ? 429 :
        nvidiaResponse.status === 401 || nvidiaResponse.status === 403 ? 502 :
        nvidiaResponse.status >= 500 ? 502 : 400;
      return res.status(status).json({
        error: nvidiaResponse.status === 429
          ? 'NVIDIA rate limit reached. Wait before trying again.'
          : 'NVIDIA vision analysis failed.',
        detail: safeDetail,
      });
    }

    let completion: any;
    try {
      completion = JSON.parse(responseText);
    } catch {
      return res.status(502).json({ error: 'NVIDIA returned an unreadable response.' });
    }
    const analysis = completion?.choices?.[0]?.message?.content;
    if (typeof analysis !== 'string' || !analysis.trim()) {
      return res.status(502).json({ error: 'NVIDIA returned no analysis text.' });
    }

    return res.status(200).json({ model: NVIDIA_MODEL, analysis: analysis.trim() });
  } catch (error) {
    const message = error instanceof Error && error.name === 'AbortError'
      ? 'NVIDIA request timed out. Try again with a smaller or simpler frame.'
      : 'Could not reach NVIDIA vision analysis.';
    return res.status(502).json({ error: message });
  }
}
