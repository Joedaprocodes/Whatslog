import makeWASocket, {
  useMultiFileAuthState,
  DisconnectReason,
  downloadMediaMessage,
  fetchLatestBaileysVersion,
  Browsers,
} from '@whiskeysockets/baileys'
import { Boom } from '@hapi/boom'
import P from 'pino'
import fs from 'fs/promises'
import { resolve, dirname } from 'path'
import { fileURLToPath } from 'url'

const AUTH_DIR = resolve(dirname(fileURLToPath(import.meta.url)), '../auth_state')
const BACKOFF_FILE = resolve(dirname(fileURLToPath(import.meta.url)), '../pairing-backoff.json')
import pool from '../db/pool.js'
import config from '../config.js'
import { extract, extractNLCommand } from '../extractor/index.js'
import { upsertEventWithConflictCheck } from '../db/conflictCheck.js'
import { writeAudit } from '../db/audit.js'

const PAIRING_CODE_TTL_MS = 150_000
const PAIRING_RATE_LIMIT_BACKOFF_MS = 15 * 60_000
const PAIRING_FAILURE_BACKOFF_MS = 30_000

let sock = null
let reconnectTimer = null
let ownerJid = null
let botStatus = 'disconnected'
let authState = null
let socketReady = false
let socketGeneration = 0
let pairingRequestInFlight = false
let pairingRetryAfter = 0
let pairing = { code: null, issuedAt: 0, status: 'none', error: null }

export function getBotStatus() { return botStatus }
export function getOwnerJid() { return ownerJid }

function normalizePhoneNumber(raw) {
  const digits = (raw || '').replace(/\D/g, '')
  if (!digits) return null
  const normalized = digits.startsWith('0') ? `234${digits.slice(1)}` : digits
  return normalized.length >= 8 && normalized.length <= 15 ? normalized : null
}

function getConfiguredPhoneNumber() {
  return normalizePhoneNumber(process.env.WHATSAPP_PHONE_NUMBER)
}

function maskPhoneNumber(phoneNumber) {
  if (!phoneNumber) return null
  return `+${phoneNumber.slice(0, 3)} •••• ${phoneNumber.slice(-4)}`
}

export function clearPairingCode() {
  pairing = { code: null, issuedAt: 0, status: 'none', error: null }
}

export function getPairingState() {
  const linked = botStatus === 'connected' || !!authState?.creds.registered
  const expiresAt = pairing.issuedAt ? pairing.issuedAt + PAIRING_CODE_TTL_MS : null
  const expired = !!pairing.code && (!expiresAt || Date.now() >= expiresAt)

  let status = 'none'
  if (linked) status = 'linked'
  else if (expired) status = 'expired'
  else if (pairing.status === 'failed') status = 'failed'
  else if (pairing.code) status = 'active'

  return {
    status,
    code: status === 'active' ? pairing.code : null,
    issuedAt: pairing.issuedAt || null,
    expiresAt: status === 'active' ? expiresAt : null,
    validForMs: PAIRING_CODE_TTL_MS,
    phoneNumber: maskPhoneNumber(getConfiguredPhoneNumber()),
    error: pairing.error,
    retryAfter: pairingRetryAfter > Date.now() ? pairingRetryAfter : null,
  }
}

function pairingError(message) {
  const error = new Error(message)
  error.status = 409
  return error
}

function isRateLimitError(err) {
  const message = (err?.message || '').toLowerCase()
  return message.includes('rate-overlimit') || message.includes('429') || message.includes('too many')
}

async function persistPairingRetryAfter(timestamp, error = null) {
  pairingRetryAfter = timestamp
  try {
    if (timestamp > Date.now()) {
      await fs.writeFile(BACKOFF_FILE, JSON.stringify({ retryAfter: timestamp, error }))
    } else {
      await fs.rm(BACKOFF_FILE, { force: true })
    }
  } catch (err) {
    console.error('Could not persist pairing backoff:', err.message)
  }
}

function logPairingCode(code, isReissue) {
  console.log('')
  if (isReissue) console.log('*** Previous code replaced — use this one instead ***')
  console.log('=================================')
  console.log(' WhatsApp Pairing Code: ' + code)
  console.log(` (valid ${PAIRING_CODE_TTL_MS / 1000} seconds — enter it on the phone now)`)
  console.log('=================================')
  console.log('On your phone: WhatsApp > Settings > Linked Devices > Link a Device,')
  console.log('then tap "Link with phone number instead" and enter the code above.')
  console.log('')
}

export async function requestFreshPairingCode() {
  if (botStatus === 'connected' || authState?.creds.registered) {
    throw pairingError('WhatsApp is already linked — no new code needed')
  }
  if (!sock || !socketReady) {
    throw pairingError('Bot is still connecting — try again in a few seconds')
  }
  if (pairingRequestInFlight) {
    throw pairingError('A pairing code request is already in progress')
  }
  if (Date.now() < pairingRetryAfter) {
    const minutes = Math.ceil((pairingRetryAfter - Date.now()) / 60_000)
    throw pairingError(`WhatsApp is rate-limiting pairing requests — try again in ${minutes} minute${minutes === 1 ? '' : 's'}`)
  }
  const phoneNumber = getConfiguredPhoneNumber()
  if (!phoneNumber) {
    throw pairingError('Set WHATSAPP_PHONE_NUMBER to a full international number first')
  }
  if (pairing.issuedAt && Date.now() - pairing.issuedAt < 10_000) {
    throw pairingError('A code was just issued — wait a few seconds before requesting another')
  }
  return issuePairingCode(phoneNumber, socketGeneration)
}

async function issuePairingCodeIfNeeded(generation) {
  if (authState?.creds.registered || pairingRequestInFlight) return
  if (Date.now() < pairingRetryAfter) return
  // One code per socket: rotating it while the user types makes WhatsApp reject it.
  const canRetry = pairing.status === 'none' || (pairing.status === 'failed' && Date.now() >= pairingRetryAfter)
  if (!canRetry) return
  const phoneNumber = getConfiguredPhoneNumber()
  if (phoneNumber) await issuePairingCode(phoneNumber, generation)
}

async function issuePairingCode(phoneNumber, generation) {
  pairingRequestInFlight = true
  const isReissue = !!pairing.code
  try {
    const code = await sock.requestPairingCode(phoneNumber)
    if (generation !== socketGeneration) return getPairingState()
    pairing = { code, issuedAt: Date.now(), status: 'active', error: null }
    await persistPairingRetryAfter(0)
    logPairingCode(code, isReissue)
    return getPairingState()
  } catch (err) {
    if (generation === socketGeneration) {
      pairing = { code: null, issuedAt: 0, status: 'failed', error: err.message }
      await persistPairingRetryAfter(
        Date.now() + (isRateLimitError(err) ? PAIRING_RATE_LIMIT_BACKOFF_MS : PAIRING_FAILURE_BACKOFF_MS),
        err.message
      )
    }
    throw err
  } finally {
    pairingRequestInFlight = false
  }
}

export async function sendMessage(jid, text) {
  if (!sock) throw new Error('Bot not connected')
  await sock.sendMessage(jid, { text })
}

export async function startBot() {
  let persistedError = null
  try {
    const data = JSON.parse(await fs.readFile(BACKOFF_FILE, 'utf8'))
    if (Number.isFinite(data.retryAfter)) pairingRetryAfter = data.retryAfter
    persistedError = data.error || null
  } catch {}
  await connect()
  if (pairingRetryAfter > Date.now() && persistedError) {
    pairing = { code: null, issuedAt: 0, status: 'failed', error: persistedError }
  }
}

export async function restartBot() {
  if (reconnectTimer) {
    clearTimeout(reconnectTimer)
    reconnectTimer = null
  }
  socketGeneration++
  if (sock) {
    try { sock.end() } catch {}
    sock = null
  }
  socketReady = false
  clearPairingCode()
  await connect()
}

async function connect() {
  const generation = ++socketGeneration
  socketReady = false
  clearPairingCode()

  const { state, saveCreds } = await useMultiFileAuthState(AUTH_DIR)
  authState = state
  const { version } = await fetchLatestBaileysVersion()

  const phoneNumber = getConfiguredPhoneNumber()
  const usePairingCode = !!phoneNumber
  if (process.env.WHATSAPP_PHONE_NUMBER && !usePairingCode) {
    console.error('WHATSAPP_PHONE_NUMBER looks invalid (need full international number, e.g. 2348012345678).')
  }

  const currentSock = makeWASocket({
    version,
    logger: P({ level: process.env.BAILEYS_LOG_LEVEL || 'silent' }),
    auth: state,
    browser: Browsers.ubuntu('Chrome'),
    connectTimeoutMs: 20_000,
  })
  sock = currentSock

  currentSock.ev.on('creds.update', saveCreds)

  currentSock.ev.on('connection.update', async ({ connection, lastDisconnect, qr }) => {
    if (generation !== socketGeneration) return

    // QR is only emitted once the WebSocket handshake is done, so it is the
    // reliable moment to ask WhatsApp for a pairing code.
    if (qr) {
      socketReady = true
      if (usePairingCode) {
        try {
          await issuePairingCodeIfNeeded(generation)
        } catch (err) {
          console.error('Pairing code request failed:', err.message)
        }
      } else {
        console.log('QR login available. Set WHATSAPP_PHONE_NUMBER in .env for pairing-code login.')
      }
    }

    if (connection === 'open') {
      socketReady = true
      botStatus = 'connected'
      clearPairingCode()
      console.log('WhatsApp connected.')
      await bindOwner()
      await discoverGroups()
    }

    if (connection === 'close') {
      socketReady = false
      botStatus = 'disconnected'
      clearPairingCode()
      const statusCode = (lastDisconnect?.error instanceof Boom)
        ? lastDisconnect.error.output.statusCode
        : 0

      if (statusCode === DisconnectReason.loggedOut) {
        console.log('WhatsApp session logged out — clearing stale credentials and retrying pairing in 3s...')
        try {
          await fs.rm(AUTH_DIR, { recursive: true, force: true })
        } catch (e) {
          console.error('Could not clear auth_state:', e.message)
        }
        authState = null
        if (reconnectTimer) clearTimeout(reconnectTimer)
        reconnectTimer = setTimeout(connect, 3_000)
        return
      }

      console.log('WhatsApp disconnected (' + statusCode + '). Reconnecting in 5s...')
      // Single throttled reconnect — never overlaps sockets
      if (reconnectTimer) clearTimeout(reconnectTimer)
      reconnectTimer = setTimeout(connect, 5_000)
    }
  })

  currentSock.ev.on('messages.upsert', async ({ messages, type }) => {
    if (generation !== socketGeneration) return
    if (type !== 'notify') return
    for (const msg of messages) {
      if (!msg.message) continue
      try {
        await routeMessage(msg)
      } catch (err) {
        console.error('Message handler error:', err.message)
      }
    }
  })
}

async function bindOwner() {
  if (!sock?.user?.id) return
  const jid = sock.user.id
  ownerJid = jid
  const { rowCount } = await pool.query('SELECT 1 FROM owner WHERE wa_jid = $1', [jid])
  if (rowCount === 0) {
    await pool.query('INSERT INTO owner (wa_jid) VALUES ($1) ON CONFLICT DO NOTHING', [jid])
    console.log(`Owner bound: ${jid}`)
  }
}

async function discoverGroups() {
  try {
    const groups = await sock.groupFetchAllParticipating()
    for (const [jid, meta] of Object.entries(groups)) {
      await pool.query(
        `INSERT INTO groups (wa_jid, name) VALUES ($1, $2)
         ON CONFLICT (wa_jid) DO UPDATE SET name = EXCLUDED.name`,
        [jid, meta.subject || jid]
      )
    }
    console.log(`Discovered ${Object.keys(groups).length} groups.`)
  } catch (err) {
    console.error('Group discovery error:', err.message)
  }
}

async function routeMessage(msg) {
  const remoteJid = msg.key.remoteJid
  const fromMe = msg.key.fromMe
  const reaction = msg.message?.reactionMessage

  // Handle reactions
  if (reaction) {
    if (reaction.text === config.captureEmoji) {
      await handleCaptureReaction(msg, reaction)
    }
    return
  }

  // Self-chat messages
  if (fromMe && remoteJid === ownerJid) {
    await handleSelfChatMessage(msg)
    return
  }

  // Group messages
  if (!fromMe && remoteJid?.endsWith('@g.us')) {
    await handleGroupMessage(msg, remoteJid)
  }
}

async function handleGroupMessage(msg, groupJid) {
  // Upsert the group
  const groupName = msg.pushName || groupJid
  const { rows: groupRows } = await pool.query(
    `INSERT INTO groups (wa_jid, name) VALUES ($1, $2)
     ON CONFLICT (wa_jid) DO UPDATE SET name = EXCLUDED.name
     RETURNING id, is_allowlisted`,
    [groupJid, groupName]
  )
  const group = groupRows[0]
  if (!group.is_allowlisted) return

  // Cache message
  const body = msg.message?.conversation ||
    msg.message?.extendedTextMessage?.text || null
  const waMessageId = msg.key.id
  const senderJid = msg.key.participant || msg.key.remoteJid

  await pool.query(
    `INSERT INTO group_messages (group_id, wa_message_id, sender_jid, body, captured_at)
     VALUES ($1, $2, $3, $4, NOW())
     ON CONFLICT (wa_message_id) DO NOTHING`,
    [group.id, waMessageId, senderJid, body]
  )
}

async function handleCaptureReaction(msg, reaction) {
  const originalMsgId = reaction.key.id
  const groupJid = msg.key.remoteJid

  // Look up the original message body
  const { rows } = await pool.query(
    `SELECT gm.body, g.is_allowlisted FROM group_messages gm
     JOIN groups g ON g.id = gm.group_id
     WHERE gm.wa_message_id = $1`,
    [originalMsgId]
  )
  if (rows.length === 0 || !rows[0].is_allowlisted || !rows[0].body) return

  const result = await extract({ type: 'text', body: rows[0].body })
  if (!result || !result.title) {
    if (ownerJid) await sendMessage(ownerJid, `Could not extract event from that message.`)
    return
  }

  const outcome = await upsertEventWithConflictCheck(result, null, 'bot')
  if (ownerJid) {
    if (outcome.type === 'created') {
      await sendMessage(ownerJid, buildSaveConfirmation(outcome.event))
    } else {
      const { existing, incoming } = outcome.prompt.payload
      await sendMessage(ownerJid, buildConflictPrompt(existing, incoming))
    }
  }
}

async function handleSelfChatMessage(msg) {
  const body = msg.message?.conversation ||
    msg.message?.extendedTextMessage?.text || ''

  const botPrefix = config.botName.toLowerCase()

  // NL command
  if (body.toLowerCase().startsWith(botPrefix)) {
    const command = body.slice(config.botName.length).trim()
    await handleNLCommand(command)
    return
  }

  // Plain image in self-chat (flyer)
  if (msg.message?.imageMessage) {
    await handleSelfChatImage(msg)
  }
}

async function handleSelfChatImage(msg) {
  try {
    const buffer = await downloadMediaMessage(msg, 'buffer', {})
    const base64 = buffer.toString('base64')
    const mimeType = msg.message.imageMessage.mimetype || 'image/jpeg'

    const result = await extract({ type: 'image', base64, mimeType })
    if (!result || !result.title) {
      await sendMessage(ownerJid, `Could not extract event from image.`)
      return
    }

    const outcome = await upsertEventWithConflictCheck(result, null, 'bot')
    if (outcome.type === 'created') {
      await sendMessage(ownerJid, buildSaveConfirmation(outcome.event))
    } else {
      const { existing, incoming } = outcome.prompt.payload
      await sendMessage(ownerJid, buildConflictPrompt(existing, incoming))
    }
  } catch (err) {
    console.error('Self-chat image error:', err.message)
  }
}

async function handleNLCommand(command) {
  // Check for numeric reply to pending prompt
  const numericMatch = command.trim().match(/^[123]$/)
  if (numericMatch) {
    await resolveNumericReply(parseInt(command.trim(), 10))
    return
  }

  // Gather context for Gemini
  const [eventsRes, notesRes, groupsRes] = await Promise.all([
    pool.query('SELECT id, title, date, is_registered FROM events ORDER BY created_at DESC LIMIT 20'),
    pool.query('SELECT id, title, body, pinned FROM notes ORDER BY created_at DESC LIMIT 20'),
    pool.query('SELECT id, name, is_allowlisted FROM groups'),
  ])

  const context = {
    recentEvents: eventsRes.rows,
    recentNotes: notesRes.rows,
    groups: groupsRes.rows,
  }

  const intent = await extractNLCommand(command, context)
  if (!intent) {
    await sendMessage(ownerJid, `Sorry, I didn't understand that command.`)
    return
  }

  await dispatchNLOperation(intent, command)
}

async function dispatchNLOperation(intent, originalCommand) {
  const { operation, params } = intent

  try {
    switch (operation) {
      case 'create_event': {
        const { rows } = await pool.query(
          `INSERT INTO events (title, date, location, registration_url, description)
           VALUES ($1, $2, $3, $4, $5) RETURNING *`,
          [params.title, params.date || null, params.location || null, params.registration_url || null, params.description || null]
        )
        await writeAudit({ tableName: 'events', operation: 'INSERT', rowId: rows[0].id, actor: 'bot', payload: rows[0] })
        await sendMessage(ownerJid, `✅ Event created: "${rows[0].title}"${rows[0].date ? ` on ${new Date(rows[0].date).toLocaleDateString()}` : ''}`)
        break
      }
      case 'update_event': {
        const { rows } = await pool.query(
          `UPDATE events SET title=COALESCE($1,title), date=COALESCE($2,date),
           location=COALESCE($3,location), registration_url=COALESCE($4,registration_url),
           description=COALESCE($5,description), is_registered=COALESCE($6,is_registered),
           updated_at=NOW() WHERE id=$7 RETURNING *`,
          [params.title, params.date, params.location, params.registration_url, params.description, params.is_registered, params.id]
        )
        if (rows.length === 0) { await sendMessage(ownerJid, 'Event not found.'); break }
        await writeAudit({ tableName: 'events', operation: 'UPDATE', rowId: rows[0].id, actor: 'bot', payload: rows[0] })
        await sendMessage(ownerJid, `✅ Event updated: "${rows[0].title}"`)
        break
      }
      case 'delete_event': {
        const { rows } = await pool.query('DELETE FROM events WHERE id=$1 RETURNING *', [params.id])
        if (rows.length === 0) { await sendMessage(ownerJid, 'Event not found.'); break }
        await writeAudit({ tableName: 'events', operation: 'DELETE', rowId: rows[0].id, actor: 'bot', payload: rows[0] })
        await sendMessage(ownerJid, `🗑️ Event deleted: "${rows[0].title}"`)
        break
      }
      case 'create_note': {
        const { rows } = await pool.query(
          `INSERT INTO notes (title, body, tags, pinned) VALUES ($1, $2, $3, $4) RETURNING *`,
          [params.title || null, params.body || null, params.tags || [], params.pinned || false]
        )
        await writeAudit({ tableName: 'notes', operation: 'INSERT', rowId: rows[0].id, actor: 'bot', payload: rows[0] })
        await sendMessage(ownerJid, `📝 Note saved: "${rows[0].title || rows[0].body?.slice(0, 50)}"`)
        break
      }
      case 'update_note': {
        const { rows } = await pool.query(
          `UPDATE notes SET title=COALESCE($1,title), body=COALESCE($2,body),
           tags=COALESCE($3,tags), pinned=COALESCE($4,pinned), updated_at=NOW()
           WHERE id=$5 RETURNING *`,
          [params.title, params.body, params.tags, params.pinned, params.id]
        )
        if (rows.length === 0) { await sendMessage(ownerJid, 'Note not found.'); break }
        await writeAudit({ tableName: 'notes', operation: 'UPDATE', rowId: rows[0].id, actor: 'bot', payload: rows[0] })
        await sendMessage(ownerJid, `✅ Note updated.`)
        break
      }
      case 'delete_note': {
        const { rows } = await pool.query('DELETE FROM notes WHERE id=$1 RETURNING *', [params.id])
        if (rows.length === 0) { await sendMessage(ownerJid, 'Note not found.'); break }
        await writeAudit({ tableName: 'notes', operation: 'DELETE', rowId: rows[0].id, actor: 'bot', payload: rows[0] })
        await sendMessage(ownerJid, `🗑️ Note deleted.`)
        break
      }
      case 'mark_registered': {
        const { rows } = await pool.query(
          `UPDATE events SET is_registered=true, updated_at=NOW() WHERE id=$1 RETURNING *`,
          [params.id]
        )
        if (rows.length === 0) { await sendMessage(ownerJid, 'Event not found.'); break }
        await writeAudit({ tableName: 'events', operation: 'UPDATE', rowId: rows[0].id, actor: 'bot', payload: rows[0] })
        await sendMessage(ownerJid, `✅ Marked as registered: "${rows[0].title}"`)
        break
      }
      case 'set_reminder': {
        const { rows } = await pool.query(
          `INSERT INTO reminders (event_id, remind_at) VALUES ($1, $2) RETURNING *`,
          [params.event_id, params.remind_at]
        )
        await sendMessage(ownerJid, `⏰ Reminder set for "${params.remind_at}"`)
        break
      }
      case 'toggle_allowlist': {
        const { rows } = await pool.query(
          `UPDATE groups SET is_allowlisted = NOT is_allowlisted, updated_at=NOW()
           WHERE id=$1 RETURNING *`,
          [params.id]
        )
        if (rows.length === 0) { await sendMessage(ownerJid, 'Group not found.'); break }
        await writeAudit({ tableName: 'groups', operation: 'UPDATE', rowId: rows[0].id, actor: 'bot', payload: rows[0] })
        await sendMessage(ownerJid, `🔄 "${rows[0].name}" allowlist → ${rows[0].is_allowlisted ? 'ON ✅' : 'OFF ❌'}`)
        break
      }
      case 'recap':
        await runRecap({ timeWindow: params.timeWindow, groupJid: params.groupJid || null })
        break
      case 'ambiguous': {
        const { rows: promptRows } = await pool.query(
          `INSERT INTO pending_prompts (type, payload) VALUES ('ambiguous', $1) RETURNING *`,
          [JSON.stringify({ candidates: intent.candidates, originalCommand })]
        )
        await writeAudit({ tableName: 'pending_prompts', operation: 'INSERT', rowId: promptRows[0].id, actor: 'bot', payload: promptRows[0] })
        let replyText = `${intent.message || 'Which did you mean?'}\n`
        intent.candidates.forEach((c, i) => {
          replyText += `\n${i + 1}. ${c.title || c.name || JSON.stringify(c)}`
        })
        await sendMessage(ownerJid, replyText)
        break
      }
      default:
        await sendMessage(ownerJid, `I understood the command but don't know how to handle "${operation}" yet.`)
    }
  } catch (err) {
    console.error('NL dispatch error:', err.message)
    await sendMessage(ownerJid, `Something went wrong: ${err.message}`)
  }
}

async function resolveNumericReply(choice) {
  const { rows } = await pool.query(
    `SELECT * FROM pending_prompts WHERE resolved_at IS NULL ORDER BY created_at DESC LIMIT 1`
  )
  if (rows.length === 0) {
    await sendMessage(ownerJid, `No pending prompt to resolve.`)
    return
  }

  const prompt = rows[0]

  if (prompt.type === 'conflict') {
    const { existing, incoming } = prompt.payload
    if (choice === 1) {
      await pool.query(
        `UPDATE events SET title=$1,date=$2,location=$3,registration_url=$4,description=$5,updated_at=NOW() WHERE id=$6`,
        [incoming.title, incoming.date, incoming.location, incoming.registration_url, incoming.description, existing.id]
      )
      await sendMessage(ownerJid, `✅ Updated existing event: "${incoming.title}"`)
    } else if (choice === 2) {
      const { rows: newRows } = await pool.query(
        `INSERT INTO events (title,date,location,registration_url,description) VALUES ($1,$2,$3,$4,$5) RETURNING *`,
        [incoming.title, incoming.date, incoming.location, incoming.registration_url, incoming.description]
      )
      await sendMessage(ownerJid, `✅ Created new event: "${newRows[0].title}"`)
    } else {
      await sendMessage(ownerJid, `Ignored.`)
    }
  } else if (prompt.type === 'ambiguous') {
    const { candidates, originalCommand } = prompt.payload
    const selected = candidates[choice - 1]
    if (selected) {
      await sendMessage(ownerJid, `Got it — processing with: "${selected.title || selected.name}"`)
      await dispatchNLOperation({ operation: prompt.payload.operation || 'update_event', params: { ...prompt.payload.params, id: selected.id } }, originalCommand)
    }
  }

  await pool.query(`UPDATE pending_prompts SET resolved_at=NOW(), resolution=$1 WHERE id=$2`, [JSON.stringify({ choice }), prompt.id])
}

async function runRecap({ timeWindow, groupJid }) {
  try {
    const { start, end } = resolveTimeWindow(timeWindow)
    let query, queryParams

    if (groupJid) {
      query = `SELECT gm.body FROM group_messages gm
               JOIN groups g ON g.id = gm.group_id
               WHERE g.wa_jid = $1 AND gm.captured_at BETWEEN $2 AND $3
               ORDER BY gm.captured_at ASC LIMIT 200`
      queryParams = [groupJid, start, end]
    } else {
      query = `SELECT body FROM group_messages WHERE captured_at BETWEEN $1 AND $2 ORDER BY captured_at ASC LIMIT 200`
      queryParams = [start, end]
    }

    const { rows } = await pool.query(query, queryParams)

    if (rows.length === 0) {
      await sendMessage(ownerJid, `No messages found in that period.`)
      return
    }

    const { GoogleGenerativeAI } = await import('@google/generative-ai')
    const genai = new GoogleGenerativeAI(process.env.GEMINI_API_KEY || '')
    const model = genai.getGenerativeModel({ model: 'gemini-1.5-flash' })

    const combined = rows.map((r) => r.body).filter(Boolean).join('\n---\n')
    const result = await model.generateContent(
      `Summarise these WhatsApp group messages in a few concise bullet points:\n\n${combined}`
    )
    const summary = result.response.text()
    await sendMessage(ownerJid, `📋 Recap:\n\n${summary}`)
  } catch (err) {
    console.error('Recap error:', err.message)
    await sendMessage(ownerJid, `Recap failed: ${err.message}`)
  }
}

function resolveTimeWindow(timeWindow = 'today') {
  const now = new Date()
  const tz = config.timezone
  const todayStr = now.toLocaleDateString('en-CA', { timeZone: tz }) // YYYY-MM-DD

  if (timeWindow === 'today') {
    const start = new Date(`${todayStr}T00:00:00`)
    const end = new Date(`${todayStr}T23:59:59`)
    return { start, end }
  }

  if (timeWindow === 'this week') {
    const day = now.getDay()
    const startOfWeek = new Date(now)
    startOfWeek.setDate(now.getDate() - day)
    startOfWeek.setHours(0, 0, 0, 0)
    return { start: startOfWeek, end: now }
  }

  const match = timeWindow.match(/last\s+(\d+)\s+(hour|hours|day|days)/i)
  if (match) {
    const amount = parseInt(match[1], 10)
    const unit = match[2].toLowerCase()
    const ms = unit.startsWith('hour') ? amount * 3600000 : amount * 86400000
    return { start: new Date(now - ms), end: now }
  }

  // Default: last 24 hours
  return { start: new Date(now - 86400000), end: now }
}

function buildSaveConfirmation(event) {
  let msg = `✅ Saved: "${event.title}"`
  if (event.date) msg += ` — ${new Date(event.date).toLocaleString('en-NG', { timeZone: config.timezone })}`
  if (event.location) msg += ` @ ${event.location}`
  return msg
}

function buildConflictPrompt(existing, incoming) {
  return `⚠️ Possible duplicate event detected.\n\nExisting: "${existing.title}"${existing.date ? ` on ${new Date(existing.date).toLocaleDateString()}` : ''}\nIncoming: "${incoming.title}"${incoming.date ? ` on ${new Date(incoming.date).toLocaleDateString()}` : ''}\n\nReply with:\n1. Update existing\n2. Create new\n3. Ignore`
}

