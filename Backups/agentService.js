// agentService.js
const db = require("./database");

async function getFreeAgent(queueName) {
  const [rows] = await db.query(
    `SELECT * FROM agent_status 
     WHERE FIND_IN_SET(?, REPLACE(assigned_queues, '-', ',')) 
       AND status = 'IDLE' 
     ORDER BY priority ASC LIMIT 1`,
    [queueName]
  );
  return rows.length ? rows[0] : null;
}

async function markAgentBusy(agentId) {
  await db.query(
    `UPDATE agent_status SET status='RINGING', last_update_time=NOW() WHERE extension=?`,
    [agentId]
  );
}

module.exports = { getFreeAgent, markAgentBusy };
