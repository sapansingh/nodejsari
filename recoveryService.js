// recoveryService.js
const db = require("./database");
const queue = require("./queue");
const waitingQueue = require("./waitingQueue");
const { updateAgentStatus } = require("./agentStatus");
const queueStatusService = require("./queueStatusService");
const agentLogService = require("./agentLogService");

module.exports = {
  async recover(client) {
    console.log("🔄 Recovering live calls & queues...");

    // 1️⃣ Get all agents that were ONCALL or RINGING before crash
    const [agents] = await db.query(`
      SELECT * FROM agent_status WHERE status IN ('ONCALL','RINGING')
    `);

    for (const ag of agents) {
      // Reset them to IDLE, they might be free now
      await updateAgentStatus(ag.extension, "IDLE");
    }

    // 2️⃣ Get waiting calls from DB
    const [waitingCalls] = await db.query(`
      SELECT * FROM agent_log_buffer WHERE status='WAITING' AND islive=1
    `);

    for (const call of waitingCalls) {
      try {
        // Re-add to waiting queue
        const fakeChannel = { id: call.call_uniqueid, caller: { number: call.phone_number }, name: call.call_uniqueid };
        await waitingQueue.addWaitingCall({
          phone_number: call.phone_number,
          process: call.process,
          queue_name: call.queue_name,
          channel: fakeChannel,
          call_uniqueid: call.call_uniqueid,
          channel_name: fakeChannel.name,
          call_mode: call.call_mode,
          call_hit_referenceno: call.call_hit_referenceno,
          server_ip: call.server_ip
        }, fakeChannel, client);

        await queueStatusService.updateStatus(call.call_uniqueid, "WAITING");
        console.log(`⏳ Recovered waiting call ${call.call_uniqueid}`);
      } catch (err) {
        console.log(`⚠ Failed to recover call ${call.call_uniqueid}: ${err.message}`);
      }
    }

    console.log("✅ Recovery complete");
  }
};
