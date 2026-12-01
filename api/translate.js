module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const apiKey = process.env.DEEPL_API_KEY;
  if (!apiKey) return res.status(503).json({ error: 'Translation service is not configured' });

  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {});
    const target = String(body.target_lang || '').toUpperCase();
    const allowed = new Set(['DE', 'FR', 'IT']);
    const texts = Array.isArray(body.text) ? body.text : [];
    if (!allowed.has(target)) return res.status(400).json({ error: 'Unsupported target language' });
    if (!texts.length || texts.length > 35 || texts.some(t => typeof t !== 'string' || !t.trim() || t.length > 1800)) {
      return res.status(400).json({ error: 'Invalid translation batch' });
    }

    const endpoint = apiKey.endsWith(':fx')
      ? 'https://api-free.deepl.com/v2/translate'
      : 'https://api.deepl.com/v2/translate';
    const upstream = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Authorization': `DeepL-Auth-Key ${apiKey}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ text: texts, target_lang: target, preserve_formatting: true })
    });
    const payload = await upstream.json().catch(() => ({}));
    if (!upstream.ok) {
      console.error('DeepL API error:', upstream.status, payload?.message || payload?.detail || 'Unknown error');
      return res.status(upstream.status === 456 ? 429 : 502).json({ error: 'Translation provider rejected the request' });
    }
    return res.status(200).json({ translations: payload.translations || [] });
  } catch (error) {
    console.error('Translation route error:', error);
    return res.status(500).json({ error: 'Translation request failed' });
  }
};
