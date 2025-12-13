/* ------------------------------------------------------------------
   WAITING QUEUE MANAGER
   Updated for private bridge per caller (isolated, no audio leaks)
------------------------------------------------------------------ */

const db = require("./database");
const agentService = require("./agentService");
const { now } = require("./utils");
const { originateToAgent } = require("./ariHelper");
const holdingBridgeService = require("./holdingBridge");

/* ------------------------------------------------------------------
   HELPERS
------------------------------------------------------------------ */
function safeRef(ref, fallback) {
  return ref && ref !== "" ? ref : fallback;
}

/* ------------------------------------------------------------------
   ADD CALLER → WAITING TABLE + PRIVATE HOLDING BRIDGE (with MOH)
------------------------------------------------------------------ */
async function addWaitingCall(callData, channel, client) {
  try {
    const SQL = `
      INSERT INTO waiting_calls
        (phone_number, process, queue_name, lead_id, filename, entry_time,
         channel_name, modify_time, call_uniqueid, call_mode,
         call_hit_referenceno, trunk_id, server_ip)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)
    `;

    const reference = safeRef(
      callData.call_hit_referenceno,
      callData.call_uniqueid
    );

    // Use unique bridge per caller (call_hit_referenceno)
    await holdingBridgeService.addChannelToBridge(
      { call_hit_referenceno: reference }, // pass as callData
      channel,
      client
    );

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
  } catch (err) {
    console.error("❌ addWaitingCall error:", err.message);
  }
}

/* ------------------------------------------------------------------
   GET NEXT WAITING CALL (FIFO)
------------------------------------------------------------------ */
async function getNextWaitingCall(process, queueName) {
  const SQL = `
    SELECT *
    FROM waiting_calls
    WHERE process = ? AND queue_name = ?
    ORDER BY wait_id ASC
    LIMIT 1
  `;

  const [rows] = await db.query(SQL, [process, queueName]);
  return rows.length ? rows[0] : null;
}

/* ------------------------------------------------------------------
   REMOVE USING WAIT ID
------------------------------------------------------------------ */
async function removeWaitingCall(wait_id) {
  return db.query("DELETE FROM waiting_calls WHERE wait_id = ?", [wait_id]);
}

/* ------------------------------------------------------------------
   REMOVE USING UNIQUE CALL REFERENCE (call_hit_referenceno)
------------------------------------------------------------------ */
async function removeWaitingCallByUniqueId(uniqueid) {
  console.log(`🗑 Removing waiting call by uniqueid: ${uniqueid}`);
  return db.query(
    "DELETE FROM waiting_calls WHERE call_hit_referenceno = ?",
    [uniqueid]
  );
}

/* ------------------------------------------------------------------
   ASSIGN NEXT WAITING CALL → RING AGENT
   (Caller stays in private holding bridge until agent ANSWERS)
------------------------------------------------------------------ */
async function assignWaitingCallToAgent(client, agent, process, queueName) {
  try {
    // 1️⃣ FIFO — Get oldest caller
    const wc = await getNextWaitingCall(process, queueName);
    if (!wc) return;

    const bridgeId = wc.call_hit_referenceno; // private bridge per caller

    // 2️⃣ Retrieve caller channel from private holding bridge
    const callerChannel = holdingBridgeService.getNextChannel(bridgeId);
    if (!callerChannel) {
      console.log(
        `⚠ No caller channel found in private bridge (${bridgeId})`
      );
      return;
    }

    console.log(
      `📞 Assigning caller ${wc.phone_number} → Agent ${agent.extension}`
    );

    // 3️⃣ Stop MOH
    try {
      await callerChannel.stopMoh();
      console.log("⏹ MOH stopped");
    } catch (err) {
      console.error("⚠ stopMoh error:", err.message);
    }

    // 4️⃣ Originate agent leg (w-agent → handleAgentCallwaiting)
    const args = [
      "w-agent",
      bridgeId,
      wc.call_hit_referenceno,
      wc.call_hit_referenceno,
      agent.extension
    ].join(",");

    await originateToAgent(
      client,
      agent.extension,
      "callcenter-app",
      args,
      wc.call_hit_referenceno
    );

    console.log(
      `📤 Dialing agent ${agent.extension} for callerRef ${wc.call_hit_referenceno}`
    );
  } catch (err) {
    console.error("❌ assignWaitingCallToAgent FAILED:", err.message);
  }
}

/* ------------------------------------------------------------------
   EXPORTS
------------------------------------------------------------------ */
module.exports = {
  addWaitingCall,
  getNextWaitingCall,
  removeWaitingCall,
  removeWaitingCallByUniqueId,
  assignWaitingCallToAgent
};
