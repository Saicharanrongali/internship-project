import 'dotenv/config';
import express from 'express';
import bodyParser from 'body-parser';

const app = express();
app.use(bodyParser.json());

const PORT = process.env.PORT || 4000;

// If GEMINI_API_KEY is set in environment, forward requests to the real Gemini API.
// Otherwise, return a local mock response.
const GEMINI_API_KEY = process.env.GEMINI_API_KEY || '';
const GEMINI_MODEL = process.env.GEMINI_MODEL || 'gemini-2.5-flash-preview-09-2025';
const GEMINI_URL = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${GEMINI_API_KEY}`;

function sampleSchedule() {
  const today = new Date();
  const d1 = new Date(today);
  const d2 = new Date(today);
  d2.setDate(today.getDate() + 1);

  function fmt(d) {
    return d.toISOString().substring(0, 10);
  }

  return [
    {
      date: fmt(d1),
      tasks: [
        { timeSlot: "09:00 AM - 10:30 AM", topic: "Cell Structure - Revision", durationMinutes: 90 },
        { timeSlot: "06:00 PM - 07:00 PM", topic: "Genetics - Practice problems", durationMinutes: 60 }
      ]
    },
    {
      date: fmt(d2),
      tasks: [
        { timeSlot: "10:00 AM - 12:00 PM", topic: "Evolution - Concept mapping", durationMinutes: 120 }
      ]
    }
  ];
}

app.post('/api/generate-schedule', async (req, res) => {
  // If GEMINI_API_KEY is available, proxy the request to the real Gemini API.
  if (GEMINI_API_KEY) {
    try {
      // Forward body to Gemini API using Node's fetch (available in Node 18+)
      const r = await fetch(GEMINI_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(req.body),
        // note: do not include any extra auth headers since API key is in URL
      });
      const data = await r.json();
      return res.status(r.ok ? 200 : 502).json(data);
    } catch (err) {
      console.error('Error proxying to Gemini API:', err);
      return res.status(500).json({ error: 'Failed to call Gemini API' });
    }
  }

  // Otherwise, return local mock response
  const plan = sampleSchedule();
  const contentText = JSON.stringify(plan);

  const mockResponse = {
    candidates: [
      {
        content: {
          parts: [
            { text: contentText }
          ]
        }
      }
    ]
  };

  setTimeout(() => {
    res.json(mockResponse);
  }, 600);
});

app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
  if (GEMINI_API_KEY) {
    console.log('GEMINI_API_KEY detected — requests will be proxied to the real Gemini API.');
  } else {
    console.log('No GEMINI_API_KEY — running in mock mode.');
  }
});
