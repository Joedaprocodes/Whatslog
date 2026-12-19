import { GoogleGenerativeAI, SchemaType } from '@google/generative-ai'
import config from '../config.js'

const genai = new GoogleGenerativeAI(process.env.GEMINI_API_KEY || '')

const EVENT_SCHEMA = {
  type: SchemaType.OBJECT,
  properties: {
    title:            { type: SchemaType.STRING,  nullable: true },
    date:             { type: SchemaType.STRING,  nullable: true, description: 'ISO 8601 datetime or null if no date is present in the source' },
    location:         { type: SchemaType.STRING,  nullable: true },
    registration_url: { type: SchemaType.STRING,  nullable: true },
    description:      { type: SchemaType.STRING,  nullable: true },
  },
  required: [],
}

const extractionModel = genai.getGenerativeModel({
  model: 'gemini-1.5-flash',
  generationConfig: {
    responseMimeType: 'application/json',
    responseSchema: EVENT_SCHEMA,
  },
  systemInstruction: `You extract event details from WhatsApp messages and flyer images.
Return a JSON object with keys: title, date (ISO 8601 or null), location, registration_url, description.
CRITICAL: If no date is explicitly stated in the source, return null for the date field. Never invent or guess a date.
Return null for any field that is not present in the source.`,
})

const nlModel = genai.getGenerativeModel({
  model: 'gemini-1.5-flash',
  systemInstruction: `You are the ${config.botName} assistant. You interpret natural-language commands from the app owner.
Available operations: create_event, update_event, delete_event, create_note, update_note, delete_note,
mark_registered, set_reminder, toggle_allowlist, recap, list_events, list_notes.
Return JSON: { "operation": "<op>", "params": {...} }
If the command is ambiguous (multiple items could match), return:
{ "operation": "ambiguous", "candidates": [...], "message": "<clarification question>" }`,
  generationConfig: {
    responseMimeType: 'application/json',
  },
})

/**
 * Extract event details from text or image.
 * @param {{ type: 'text', body: string } | { type: 'image', base64: string, mimeType: string }} input
 * @returns {Promise<{ title, date, location, registration_url, description } | null>}
 */
export async function extract(input) {
  try {
    let parts
    if (input.type === 'text') {
      parts = [{ text: `Extract event details from this WhatsApp message:\n\n${input.body}` }]
    } else {
      parts = [
        { inlineData: { mimeType: input.mimeType, data: input.base64 } },
        { text: 'Extract event details from this flyer image.' },
      ]
    }

    const result = await extractionModel.generateContent(parts)
    const raw = result.response.text()
    const parsed = JSON.parse(raw)

    // Normalise — ensure all keys present, coerce empty strings to null
    return {
      title:            parsed.title            || null,
      date:             parsed.date             || null,
      location:         parsed.location         || null,
      registration_url: parsed.registration_url || null,
      description:      parsed.description      || null,
    }
  } catch {
    return null
  }
}

/**
 * Interpret a natural-language command from the owner's self-chat.
 * @param {string} body  - Message text (botName prefix already stripped)
 * @param {object} context - Current DB context { recentEvents, recentNotes, groups }
 * @returns {Promise<{ operation: string, params: object } | { operation: 'ambiguous', candidates: any[], message: string } | null>}
 */
export async function extractNLCommand(body, context) {
  try {
    const contextText = JSON.stringify({
      recentEvents: context.recentEvents?.slice(0, 20) || [],
      recentNotes: context.recentNotes?.slice(0, 20) || [],
      groups: context.groups || [],
    })

    const prompt = `Context (current app state):
${contextText}

Owner command: "${body}"

Identify the operation and extract parameters. If multiple items could match, return ambiguous with candidates.`

    const result = await nlModel.generateContent(prompt)
    return JSON.parse(result.response.text())
  } catch {
    return null
  }
}
