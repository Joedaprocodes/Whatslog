export const EVENT_SCHEMA_FIELDS = [
  'title',
  'date',
  'location',
  'registration_url',
  'description',
]

export const NOTE_SCHEMA_FIELDS = [
  'title',
  'body',
  'tags',
  'pinned',
  'linked_event_id',
]

export const AUDIT_OPERATIONS = ['INSERT', 'UPDATE', 'DELETE']

export const AUDIT_ACTORS = ['bot', 'pwa']

export const PENDING_PROMPT_TYPES = ['conflict', 'ambiguous']

export const ACCENT_COLORS = {
  yellow:   '#FFD23F',
  coral:    '#FF6B6B',
  sky:      '#74B9FF',
  green:    '#88D498',
  orange:   '#FFA552',
  lavender: '#B8A9FA',
}

export const DEFAULT_ACCENT = 'yellow'
