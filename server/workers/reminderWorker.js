import pool from '../db/pool.js'
import config from '../config.js'
import { sendMessage, getOwnerJid } from '../bot/index.js'

let reminderTimer = null

export function startReminderWorker() {
  reminderTimer = setInterval(runReminderCycle, config.reminderIntervalMs)
  console.log(`Reminder worker started (interval: ${config.reminderIntervalMs}ms)`)
}

export function stopReminderWorker() {
  if (reminderTimer) {
    clearInterval(reminderTimer)
    reminderTimer = null
  }
}

export async function runReminderCycle() {
  try {
    const { rows } = await pool.query(`
      SELECT r.id, r.event_id, e.title, e.date, e.registration_url, e.is_registered
      FROM reminders r
      JOIN events e ON e.id = r.event_id
      WHERE r.remind_at <= NOW() AND r.sent_at IS NULL
    `)

    for (const r of rows) {
      try {
        if (!r.is_registered) {
          const ownerJid = getOwnerJid()
          if (ownerJid) {
            await sendMessage(ownerJid, buildReminderMessage(r))
          }
        }
      } catch (err) {
        console.error(`Reminder: failed to send for reminder ${r.id}:`, err.message)
      } finally {
        // Always mark sent_at regardless of send success or is_registered status
        await pool.query(`UPDATE reminders SET sent_at = NOW() WHERE id = $1`, [r.id])
      }
    }
  } catch (err) {
    console.error('Reminder cycle error:', err.message)
  }
}

function buildReminderMessage(r) {
  const dateStr = r.date ? new Date(r.date).toLocaleString('en-NG', { timeZone: config.timezone }) : 'No date set'
  let msg = `⏰ Reminder: "${r.title}"\n📅 ${dateStr}`
  if (r.registration_url) msg += `\n👉 Register: ${r.registration_url}`
  return msg
}
