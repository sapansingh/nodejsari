// queueStatusService.js
const db = require("./database");

module.exports = {

  async insertWaiting(data) {
    await db.query(`
      INSERT INTO queue_status
      (process, queue_name, actionid, phone_number, called_time, status)
      VALUES (?, ?, ?, ?, NOW(), 'WAITING')
    `, [
      data.process,
      data.queue_name,
      data.call_uniqueid,
      data.phone_number
    ]);
  },

  async updateStatus(callId, status) {
    await db.query(`
      UPDATE queue_status
      SET status=?
      WHERE actionid=?
    `, [status, callId]);
  }
};
