/**
 * Whatslog application configuration.
 * Edit values here to reconfigure the bot — no env vars, no restarts needed
 * beyond the normal Node.js process restart.
 */
const config = Object.freeze({
  /** Display name used as the bot's command prefix in WhatsApp */
  botName: 'Whatslog',

  /** Emoji that triggers instant event capture when reacted in an allowlisted group */
  captureEmoji: '📝',

  /** How often the background scanner checks for unprocessed messages (ms) */
  scannerIntervalMs: 60_000,

  /** How often the reminder worker checks for due reminders (ms) */
  reminderIntervalMs: 60_000,

  /** Maximum number of group_messages rows claimed per scanner cycle */
  maxScanBatchSize: 50,

  /** IANA timezone used for recap time-window resolution */
  timezone: 'Africa/Lagos',
})

export default config
