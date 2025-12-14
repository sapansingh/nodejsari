// queueDroppedService.js
const db = require("./database");

module.exports = {

  async insertDrop(data) {
    await db.query(`
      INSERT INTO queue_dropped_calls
      (process, queue_name, phone_number,
       entry_time, end_time, reason,
       call_hit_referenceno, agent_id)
      VALUES (?, ?, ?, ?, NOW(), ?, ?, ?)
    `, [
      data.process,
      data.queue_name,
      data.phone_number,
      data.entry_time || new Date(),
      data.reason,
      data.call_hit_referenceno || "",
      data.agent_id || null
    ]);
  }
};
