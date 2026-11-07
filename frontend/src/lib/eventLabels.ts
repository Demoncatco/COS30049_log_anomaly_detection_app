// Plain-language names for the 29 HDFS event types (E1 to E29), copied from
// backend/models/feature_labels.py so the results page can label event sequences
// without an extra request. Keep the two lists in step if the templates change.

export const EVENT_DESCRIPTIONS: Record<string, string> = {
  E1: 'block added that already exists',
  E2: 'block verification succeeded',
  E3: 'block served to a client',
  E4: 'exception while serving block',
  E5: 'started receiving block',
  E6: 'finished receiving block (DataNode)',
  E7: 'exception in writeBlock',
  E8: 'PacketResponder interrupted',
  E9: 'finished receiving block (with sender)',
  E10: 'PacketResponder exception',
  E11: 'PacketResponder terminating',
  E12: 'exception writing block to mirror',
  E13: 'received empty packet',
  E14: 'exception while receiving block',
  E15: 'block file offset changed',
  E16: 'block sent to another node',
  E17: 'failed to transfer block',
  E18: 'started transferring block',
  E19: 'block reopened',
  E20: 'failed to delete block (not found)',
  E21: 'block file deleted',
  E22: 'NameNode allocated new block',
  E23: 'block marked for deletion',
  E24: 'block dropped from replication queue',
  E25: 'NameNode asked node to copy block',
  E26: 'NameNode recorded a stored copy',
  E27: "duplicate 'stored copy' report",
  E28: "'stored copy' report for deleted file",
  E29: 'replication timed out',
}

// Event IDs whose template matches ERROR_WORDS in backend/services/hdfs_parsing.py
// (exception, error, fail, interrupt, timed out), so the counts agree with the backend
export const ERROR_EVENTS = new Set(['E4', 'E7', 'E8', 'E10', 'E12', 'E14', 'E17', 'E20', 'E29'])

export function describeEvent(eventId: string): string {
  if (eventId === '</s>') return 'session ended'
  if (eventId === '<s>') return 'start of the session'
  return EVENT_DESCRIPTIONS[eventId] ?? 'unknown event'
}

// Meaning of each anomaly pattern name, copied from CLUSTER_DESCRIPTIONS in
// backend/services/explain.py (the Assignment 2 KMeans profiles)
export const PATTERN_DESCRIPTIONS: Record<string, string> = {
  'Deletion fails at the end': 'The block was written and recorded normally, but an error appeared when it was removed.',
  'Write fails immediately': 'The session stops on an error while the block is being written, and nothing is logged afterwards.',
  'Repeated errors, then recovery': 'Several receiving errors happen, the block is copied to another node, and the session then finishes.',
  'Started, then silent': 'The block is created and one transfer begins, then nothing else is logged, not even an error.',
  'Extra copying': 'The block is copied to other nodes more often than usual, with no missing step and no error.',
  'Failing reads': 'Clients read the block often and many of those reads fail. This group is the closest to normal behaviour.',
}