import 'dotenv/config';
import { generateLongWhiteboardVideo } from './longVideoEngine.js';

const customTopic = process.argv.slice(2).join(' ').trim();
const geminiApiKey = (process.env.GEMINI_API_KEY || '').trim();

const res = await generateLongWhiteboardVideo({
  customTopic,
  pillar: 'marketing_funnel',
  language: 'en',
  geminiApiKey,
  publishToYouTube: false,
});

console.log(JSON.stringify(res, null, 2));
