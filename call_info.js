const db = require("./database");

function createLogger() {
  return function log(message) {
    const logLine = `[${new Date().toISOString()}] ${message}`;
    console.log(logLine);
  };
}

async function insertAgentLogBuffer(agentId, serverIp, process, extension, status, callData = {}) {
  const log = createLogger();
  
  try {
    const query = `
      INSERT INTO agent_log_buffer 
      (agent_id, server_ip, process, extension, status, entry_date, pause_epoch, 
       phone_number, lead_id, call_hit_referenceno, call_mode, queue_name)
      VALUES (?, ?, ?, ?, ?, NOW(), UNIX_TIMESTAMP(NOW()), 
              ?, ?, ?, ?, ?)
    `;
    
    const [result] = await db.query(query, [
      agentId,
      serverIp || 'localhost',
      process || 'default',
      extension,
      status,
      callData.phone_number || null,
      callData.lead_id || 0,
      callData.call_hit_referenceno || null,
      callData.call_mode || 'inbound',
      callData.queue_name || null
    ]);


    await db.query(`UPDATE agent_status SET lead_id=? WHERE extension=?;`,[result.insertId,extension]);
    
    log(`📝 Agent Log Buffer INSERTED for agent ${agentId}: ${status}`);
    return result.insertId;
  } catch (err) {
    log(`❌ Agent Log Buffer INSERT failed: ${err.message}`);
    return null;
  }
}

// Update agent log for answered calls
async function updateAgentLogAnswered(actionid, ringingDuration) {
  const log = createLogger();
  
  try {
    const query = `
      UPDATE agent_log_buffer 
      SET status='ANSWERED', talk_epoch=UNIX_TIMESTAMP(NOW()), 
          modify_date=NOW(), ringing_duration=?
      WHERE actionid=? AND status='ABANDONED'
    `;
    
    const [result] = await db.query(query, [ringingDuration || 0, actionid]);
    log(`📝 Updated agent log buffer to ANSWERED for actionid ${actionid}`);
    return result.affectedRows;
  } catch (err) {
    log(`❌ Agent Log Buffer UPDATE failed: ${err.message}`);
    return 0;
  }
}

// Update agent log for missed/abandoned calls
async function updateAgentLogAbandoned(agentId, phoneNumber, hangupCause = 'TIMEOUT') {
  const log = createLogger();
  
  try {
    const query = `
      UPDATE agent_log_buffer 
      SET status='ABANDONED', modify_date=NOW(), 
          hangup_cause=?, hangup_cause_code=408, islive=2
      WHERE agent_id=? AND phone_number=? AND status='ABANDONED'
    `;
    
    const [result] = await db.query(query, [hangupCause, agentId, phoneNumber]);
    log(`📝 Updated agent log buffer to ABANDONED for agent ${agentId}`);
    return result.affectedRows;
  } catch (err) {
    log(`❌ Agent Log Buffer UPDATE failed: ${err.message}`);
    return 0;
  }
}

// Update agent status to MISSED and insert new IDLE record (per AGI logic)
async function handleMissedCall(agentId, serverIp, process, extension, callData = {}) {
  const log = createLogger();
  
  try {
    // Insert new IDLE record (per AGI logic)
    const actionId = await insertAgentLogBuffer(
      agentId,
      serverIp,
      process,
      extension,
      'IDLE',
      callData
    );
    
    if (actionId) {
      // Update agent status to MISSED with new actionid
      const updateQuery = `
        UPDATE agent_status 
        SET status='MISSED', actionid=?, last_update_time=NOW(), 
            phone_number='', channel='', call_hit_referenceno=''
        WHERE extension=?
      `;
      
      await db.query(updateQuery, [actionId, extension]);
      log(`📝 Agent ${extension} set to MISSED with new actionid ${actionId}`);
    }
    
    return actionId;
  } catch (err) {
    log(`❌ Handle missed call failed: ${err.message}`);
    return null;
  }
}

module.exports = {
  insertAgentLogBuffer,
  updateAgentLogAnswered,
  updateAgentLogAbandoned,
  handleMissedCall
};