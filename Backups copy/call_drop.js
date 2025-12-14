// call_drop.js
const db = require("./database");

/**
 * Insert call drop record into queue_status
 * status: ANSWERED | ABANDONED | MISSED
 */
async function queue_call_drop({ process, queue_name, phone_number, status }) {
  try {
    await db.query(
      `INSERT INTO queue_status
      (process, queue_name, actionid, phone_number, called_time, status)
      VALUES (?, ?, ?, ?, NOW(), ?)`,
      [process, queue_name, phone_number, status]
    );
  } catch (err) {
    console.log("❌ queue_call_drop error:", err);
  }
}

module.exports = { queue_call_drop };
