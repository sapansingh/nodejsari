const db = require("./database");

const updateAgentStatus = async () => {
  const query = `
  UPDATE agent_status AS s
JOIN agent_details AS d 
  ON d.agent_id = s.agent_id
SET s.status = 'IDLE'
WHERE d.auto_wrapup_clean = 'Y' AND s.status='WRAPUP'
  AND s.last_call_time <= NOW() - INTERVAL 10 SECOND;

  `;

  try {
    await db.query(query);
    console.log("Agent status updated to IDLE");
  } catch (error) {
    console.error("Error updating agent status:", error);
  }
};

const startAutoWrapup = () => {
  // run immediately
  updateAgentStatus();

  // run every 10 seconds
  return setInterval(updateAgentStatus, 10000);
};

module.exports = {
  startAutoWrapup,
};
