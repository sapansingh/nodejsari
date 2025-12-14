// --------------------------------------------------
// queue.js — UPDATED (using agentLogService)
// --------------------------------------------------
const db = require("./database");
const waitingQueue = require("./waitingQueue");
const { APP_NAME } = require("./config");
const { updateAgentStatus } = require("./agentStatus");
const { originateToAgent } = require("./ariHelper");
const agentLogService = require("./agentLogService");

// ------------------------
// Maps
// ------------------------
const agentDialMap = {};      // callerId → [agentChannelIds]
const agentToCallerMap = {};  // agentChannelId → callerId

module.exports = {
  agentDialMap,
  agentToCallerMap,

  // --------------------------------------------------
  // Dial Queue Members
  // --------------------------------------------------
  async dialQueueMembers(queueName, client, channel, CDR) {
    CDR.startNode("queue", queueName);

    const callerId = channel.id;
    const phone = channel.caller?.number || "";

    // --------------------------------------------------
    // Get queue process
    // --------------------------------------------------
    const [[queueRow]] = await db.query(
      `SELECT queue_assigned_process FROM queues WHERE queue_name = ?`,
      [queueName]
    );
    const process = queueRow?.queue_assigned_process || "";

    // --------------------------------------------------
    // Find free agents
    // --------------------------------------------------
    const [agents] = await db.query(
      `SELECT * FROM agent_status
       WHERE FIND_IN_SET(?, REPLACE(assigned_queues, '-', ',')) 
       AND status='IDLE'
       ORDER BY priority ASC`,
      [queueName]
    );

    // --------------------------------------------------
    // NO AGENTS → WAITING
    // --------------------------------------------------
    if (!agents.length) {
      console.log(`📥 No free agent → WAITING (${callerId})`);

      // agent_log_buffer → WAITING
      await agentLogService.insertWaitingLog({
        queue_name: queueName,
        phone_number: phone,
        process,
        call_uniqueid: callerId,
        call_mode: "incoming",
        server_ip: CDR.server_ip
      });

      // waiting bridge
      await waitingQueue.addWaitingCall({
        phone_number: phone,
        process,
        queue_name: queueName,
        channel,
        call_uniqueid: callerId,
        channel_name: channel.name,
        call_mode: "incoming",
        call_hit_referenceno: CDR.call_referenceno,
        server_ip: CDR.server_ip
      }, channel, client);

      CDR.traverse_path += ">WAIT";
      CDR.endNode("queue");
      return;
    }

    // --------------------------------------------------
    // AGENT AVAILABLE → RINGING
    // --------------------------------------------------
    const agent = agents[0];
    const agentExt = agent.extension;

    console.log(`📞 Dialing Agent ${agentExt} for ${callerId}`);

    await updateAgentStatus(agentExt, "RINGING");

    // agent_log_buffer → RINGING
    await agentLogService.markRinging(callerId, agentExt);

    // --------------------------------------------------
    // ORIGINATE AGENT LEG
    // --------------------------------------------------
    const originate = await originateToAgent(
      client,
      agentExt,
      APP_NAME,
      `agent,${queueName},${callerId},${channel.name},${agentExt},${process}`,
      phone
    );

    // --------------------------------------------------
    // Track mappings
    // --------------------------------------------------
    agentDialMap[callerId] = agentDialMap[callerId] || [];
    agentDialMap[callerId].push(originate.id);
    agentToCallerMap[originate.id] = callerId;

    CDR.endNode("queue");
  }
};
