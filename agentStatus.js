// agentStatus.js
const db = require("./database");

// Allowed statuses to avoid mistakes
const VALID_STATUSES = ["IDLE", "RINGING", "ONCALL", "WRAPUP", "OFFLINE"];

/**
 * Ensures agent row exists, creates it if missing.
 */
async function ensureAgent(extension) {
  const [rows] = await db.query(
    `SELECT extension FROM agent_status WHERE extension = ? LIMIT 1`,
    [extension]
  );

//   if (rows.length === 0) {
//     await db.query(
//       `INSERT INTO agent_status (extension, status, last_call_time)
//        VALUES (?, 'IDLE', NOW())`,
//       [extension]
//     );
//     console.log(`🆕 Created agent status row for ${extension} (IDLE)`);
//   }
}

/**
 * Update agent status: IDLE, RINGING, ONCALL, BUSY, OFFLINE
 */
async function updateAgentStatus(extension, status) {
  try {
    // Validate status
    if (!VALID_STATUSES.includes(status)) {
      console.warn(`⚠️ Invalid status "${status}" for agent ${extension}`);
      return false;
    }

    // Ensure agent row exists
    await ensureAgent(extension);
    if(status=="ONCALL"){
    await db.query(
      `UPDATE agent_status 
       SET status = ?, last_call_time = NOW()
       WHERE extension = ?`,
      [status, extension]
    );
  }else if(status=="WRAPUP"){
  await db.query(
      `UPDATE agent_status 
       SET status = ?, last_update_time = NOW()
       WHERE extension = ?`,
      [status, extension]
    );
  }else if(status=="RINGING"){
  await db.query(
      `UPDATE agent_status 
       SET status = ?, last_update_time = NOW()
       WHERE extension = ?`,
      [status, extension]
    );
  }
    // Update status


    console.log(`👨‍💼 Agent ${extension} → ${status}`);
    return true;

  } catch (err) {
    console.error(`❌ Agent status update failed (${extension} → ${status}):`, err);
    return false;
  }
}

/**
 * Fetch agent status
 */
async function getAgentStatus(extension) {
  try {
    const [rows] = await db.query(
      `SELECT status,agent_id FROM agent_status WHERE extension = ? LIMIT 1`,
      [extension]
    );

    if (rows.length === 0) return null;
    return rows[0].status;

  } catch (err) {
    console.error(`❌ Failed to fetch status for agent ${extension}:`, err);
    return null;
  }
}
async function getAgent(extension) {
  try {
    const [rows] = await db.query(
      `SELECT agent_id FROM agent_status WHERE extension = ? LIMIT 1`,
      [extension]
    );

    if (rows.length === 0) return null;

    return rows[0].agent_id; // ✅ correct
  } catch (err) {
    console.error(`❌ Failed to fetch agent for extension ${extension}:`, err);
    return null;
  }
}

module.exports = {
  updateAgentStatus,
  getAgentStatus,
  getAgent
};
