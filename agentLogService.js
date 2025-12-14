// --------------------------------------------------
// agentLogService.js — FINAL
// --------------------------------------------------
const db = require("./database");

module.exports = {

  // --------------------------------------------------
  // Caller enters queue (WAITING)
  // --------------------------------------------------
  async insertWaitingLog(data) {
    await db.query(`
      INSERT INTO agent_log_buffer
      (queue_name, phone_number, process,
       wait_epoch, status,
       call_uniqueid, call_mode,
       entry_date, server_ip)
      VALUES (?, ?, ?,
              UNIX_TIMESTAMP(), 'WAITING',
              ?, ?,
              NOW(), ?)
    `, [
      data.queue_name,
      data.phone_number,
      data.process,
      data.call_uniqueid,
      data.call_mode || 'incoming',
      data.server_ip || '192.168.29.72'
    ]);
  },

  // --------------------------------------------------
  // Agent is ringing
  // --------------------------------------------------
  async markRinging(callId, agentExt) {
    await db.query(`
      UPDATE agent_log_buffer
      SET agent_id=?,
          extension=?,
          status='RINGING'
      WHERE call_uniqueid=? AND islive=1
    `, [agentExt, agentExt, callId]);
  },

  // --------------------------------------------------
  // Agent answered
  // --------------------------------------------------
  async markAnswered(callId) {
    await db.query(`
      UPDATE agent_log_buffer
      SET talk_epoch=UNIX_TIMESTAMP(),
          status='INCALL'
      WHERE call_uniqueid=? AND islive=1
    `, [callId]);
  },

  // --------------------------------------------------
  // Caller abandoned while waiting
  // --------------------------------------------------
  async markAbandoned(callId) {
    await db.query(`
      UPDATE agent_log_buffer
      SET dispo_epoch=UNIX_TIMESTAMP(),
          wait_sec=UNIX_TIMESTAMP()-wait_epoch,
          status='ABANDONED',
          completed_by='caller'
      WHERE call_uniqueid=? AND islive=1
    `, [callId]);
  },

  // --------------------------------------------------
  // Agent did not answer
  // --------------------------------------------------
  async markNoAnswer(callId, agentExt) {
    await db.query(`
      UPDATE agent_log_buffer
      SET dispo_epoch=UNIX_TIMESTAMP(),
          status='NOANSWER',
          completed_by='agent',
          agent_id=?,
          extension=?
      WHERE call_uniqueid=? AND islive=1
    `, [agentExt, agentExt, callId]);
  },

  // --------------------------------------------------
  // Normal call completion
  // --------------------------------------------------
  async completeCall(callId, completedBy, cause) {
    await db.query(`
      UPDATE agent_log_buffer
      SET dispo_epoch=UNIX_TIMESTAMP(),
          talk_sec=IF(talk_epoch>0,
                      UNIX_TIMESTAMP()-talk_epoch,
                      0),
          status='COMPLETED',
          completed_by=?,
          hangup_cause=?
      WHERE call_uniqueid=? AND islive=1
    `, [completedBy, cause || '', callId]);
  }
};
