const db = require("./database");
const agentService = require("./agentService");
const { now } = require("./utils");
const { originateToAgent } = require("./ariHelper");
const holdingBridgeService = require("./holdingBridge");

// Ensure reference number is always valid
function safeRef(ref, fallback) {
  return ref && ref !== "" ? ref : fallback;
}

// ------------------------------------------------------------------
// ADD CALLER TO WAITING QUEUE + HOLDING BRIDGE
// ------------------------------------------------------------------
async function addWaitingCall(callData, channel, client) {
  const SQL = `
    INSERT INTO waiting_calls
    (phone_number, process, queue_name, lead_id, filename, entry_time,
     channel_name, modify_time, call_uniqueid, call_mode, call_hit_referenceno,
     trunk_id, server_ip)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)
  `;

  const reference = safeRef(callData.call_hit_referenceno, callData.call_uniqueid);

  // Put caller into holding bridge (for MOH)
  holdingBridgeService.addChannelToBridge(callData.queue_name, channel, client);

  return db.query(SQL, [
    callData.phone_number,
    callData.process,
    callData.queue_name,
    callData.lead_id || 0,
    callData.filename || "",
    now(),
    callData.channel_name,
    now(),
    callData.call_uniqueid,
    callData.call_mode || "incoming",
    reference,
    callData.trunk_id || 0,
    callData.server_ip
  ]);
}

// ------------------------------------------------------------------
// GET NEXT WAITING CALL
// ------------------------------------------------------------------
async function getNextWaitingCall(process, queue_name) {
  const SQL = `
    SELECT *
    FROM waiting_calls
    WHERE process = ? AND queue_name = ?
    ORDER BY wait_id ASC
    LIMIT 1
  `;
  const [rows] = await db.query(SQL, [process, queue_name]);
  return rows.length ? rows[0] : null;
}

// ------------------------------------------------------------------
// REMOVE WAITING CALLS
// ------------------------------------------------------------------
async function removeWaitingCall(wait_id) {
  return db.query("DELETE FROM waiting_calls WHERE wait_id = ?", [wait_id]);
}

async function removeWaitingCallByUniqueId(uniqueid) {
  console.log("🗑 Removing waiting call for uniqueid:", uniqueid);
  return db.query(
    "DELETE FROM waiting_calls WHERE call_hit_referenceno = ?",
    [uniqueid]
  );
}

// ------------------------------------------------------------------
// ASSIGN NEXT CALLER TO FREE AGENT
// ------------------------------------------------------------------
async function assignWaitingCallToAgent(client, agent, process, queueName) {
  // 1️⃣ Fetch next caller
  const caller = await getNextWaitingCall(process, queueName);
  if (!caller) return;

  const [waitingCaller] = await db.query(
    "SELECT * FROM waiting_calls WHERE phone_number = ?",
    [caller.phone_number]
  );

  if (!waitingCaller || waitingCaller.length === 0) return;

  const wc = waitingCaller[0];
  const bridgeId = wc.queue_name;

  // 2️⃣ Get caller channel from holding bridge
  const callerChannel = holdingBridgeService.getNextChannel(bridgeId);
  if (!callerChannel) {
    console.log(`⚠ No caller channel found in holding bridge: ${bridgeId}`);
    return;
  }

  console.log(`📞 Assigning caller ${wc.phone_number} to agent ${agent.extension}`);

  // 3️⃣ Stop MOH + remove from holding bridge safely
  try { await callerChannel.stopMoh(); } catch(err) { console.error("⚠ stopMoh error:", err.message); }

  try {
    if (holdingBridgeService.removeFromAriBridge) {
      await holdingBridgeService.removeFromAriBridge(bridgeId, callerChannel.id);
      console.log("✅ Removed from ARI bridge");
    }
  } catch (err) {
    console.error("❌ removeFromAriBridge FAILED:", err.message);
  }

  try { 
    holdingBridgeService.removeChannel(bridgeId, callerChannel.id);
    console.log("🗑 Removed from local holding bridge list");
  } catch {}

  // 4️⃣ Originate call → app.js handles StasisStart
  try {
    const agentChannel = await originateToAgent(
      client,
      agent.extension,
      "callcenter-app",
      `agent,${bridgeId},${wc.call_hit_referenceno},${wc.channel_name},${agent.extension}`,
      callerChannel.caller.number
    );
    console.log(`📤 Agent ${agent.extension} dialing started for caller ${wc.phone_number} ${wc.channel_name} ${wc.call_hit_referenceno} ${bridgeId} `);
  } catch (err) {
    console.error("❌ originateToAgent FAILED:", err.message);
  }
}

// ------------------------------------------------------------------
// EXPORT
// ------------------------------------------------------------------
module.exports = {
  addWaitingCall,
  getNextWaitingCall,
  removeWaitingCall,
  removeWaitingCallByUniqueId,
  assignWaitingCallToAgent
};
