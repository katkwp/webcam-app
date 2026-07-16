import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(fileURLToPath(new URL('.', import.meta.url)), 'dist');
const envText = await readFile('.env', 'utf8').catch(() => '');
const apiKey = envText.match(/^OPENAI_API_KEY\s*=\s*(.+)$/m)?.[1]?.trim();
const mimeTypes = { '.css': 'text/css', '.js': 'text/javascript', '.html': 'text/html' };

const server = http.createServer(async (req, res) => {
  if (req.method === 'POST' && req.url === '/api/analyze') return analyze(req, res);
  const requested = req.url === '/' ? '/index.html' : req.url;
  const file = normalize(join(root, requested));
  if (!file.startsWith(root)) return send(res, 403, 'Forbidden');
  try {
    const body = await readFile(file);
    res.writeHead(200, { 'Content-Type': mimeTypes[extname(file)] || 'text/plain' });
    res.end(body);
  } catch {
    // Vite's React app is a single-page app: unknown page routes should load its entrypoint.
    if (req.method === 'GET' && !extname(requested)) {
      try {
        const index = await readFile(join(root, 'index.html'));
        res.writeHead(200, { 'Content-Type': 'text/html' });
        return res.end(index);
      } catch { /* fall through to the 404 below */ }
    }
    send(res, 404, 'Not found');
  }
});

async function analyze(req, res) {
  if (!apiKey) return json(res, 500, { error: 'Add OPENAI_API_KEY to .env first.' });
  let body = '';
  for await (const chunk of req) body += chunk;
  try {
    const { photos } = JSON.parse(body);
    if (!Array.isArray(photos) || photos.length !== 3 || photos.some(item => !item.image?.startsWith('data:image/'))) return json(res, 400, { error: 'Please capture all three poses first.' });
    const prompt = 'You are a kind, concise portrait coach. Evaluate each pose against its requested instruction. Keep feedback encouraging and do not judge the person\'s body or attractiveness. Return exactly three lines, one per photo, in this format: POSE 1: [one thing that works; one specific improvement]. POSE 2: [...]. POSE 3: [...].';
    const content = [{ type: 'input_text', text: prompt }];
    photos.forEach((item, i) => { content.push({ type: 'input_text', text: `Photo ${i + 1} instruction: ${item.instruction}` }); content.push({ type: 'input_image', image_url: item.image }); });
    const response = await fetch('https://api.openai.com/v1/responses', {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: 'gpt-4o-mini',
        input: [{ role: 'user', content: [
          ...content
        ] }]
      })
    });
    const data = await response.json();
    if (!response.ok) return json(res, response.status, { error: data.error?.message || 'OpenAI request failed.' });
    const text = data.output_text || data.output?.flatMap(item => item.content || []).map(part => part.text || '').filter(Boolean).join('\n') || '';
    const labeled = [...text.matchAll(/(?:pose\s*)?(1|2|3)\s*[:\-]\s*(.*?)(?=(?:pose\s*)?[1-3]\s*[:\-]|$)/gis)];
    const chunks = labeled.length === 3 ? labeled.sort((a, b) => Number(a[1]) - Number(b[1])).map(match => match[2].trim()) : text.split(/\n\s*\n|(?=Pose\s*[1-3])/i).map(chunk => chunk.replace(/^[-*\d.)\s]+/, '').trim()).filter(Boolean);
    return json(res, 200, { results: [0, 1, 2].map((_, i) => chunks[i] || 'Your coach returned no note for this pose. Please try the session again.') });
  } catch { return json(res, 400, { error: 'That image could not be analyzed.' }); }
}

function json(res, status, value) { res.writeHead(status, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(value)); }
function send(res, status, value) { res.writeHead(status); res.end(value); }
server.listen(3000, () => console.log('Beach Cam AI is running at http://localhost:3000'));
