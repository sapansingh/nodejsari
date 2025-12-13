// queue.js
const db = require("./database");
const waitingQueue = require("./waitingQueue");
const agentService = require("./agentService");
const { APP_NAME } = require("./config");
const { updateAgentStatus } = require("./agentStatus");
const { originateToAgent } = require("./ariHelper");

// ------------------------
// Maps
// ------------------------
const agentDialMap = {};      // callerId → [agentChannelIds]
const agentToCallerMap = {};  // agentChannelId → callerId

module.exports = {
  agentDialMap,
  agentToCallerMap,

  async dialQueueMembers(queueName, client, channel, CDR) {
    CDR.startNode("queue", queueName);

    // Check for free agents
    const [agents] = await db.query(
      `SELECT * FROM agent_status WHERE FIND_IN_SET(?, REPLACE(assigned_queues, '-', ',')) AND status='IDLE' ORDER BY priority ASC`,
      [queueName]
    );

    const [process] = await db.query(
      `SELECT queue_assigned_process FROM queues WHERE queue_name = ?`,
      [queueName]
    );

    if (!agents.length) {
      console.log(`📥 No free agent → add caller to waiting queue/bridge`);
      await waitingQueue.addWaitingCall({
        phone_number: channel.caller.number,
        process: process[0].queue_assigned_process,
        queue_name: queueName,
        channel,
        call_uniqueid: channel.id,
        channel_name: channel.name,
        call_mode: "incoming",
        call_hit_referenceno: CDR.call_referenceno,
        server_ip: CDR.server_ip
      }, channel, client);

      CDR.traverse_path += ">WAIT";
      CDR.endNode("queue");
      return;
    }

    // Dial first free agent immediately
    const agent = agents[0];
    await updateAgentStatus(agent.extension, "RINGING");
let processes=process[0].queue_assigned_process;
console.log("this priocess:-"+processes);
    const originate = await originateToAgent(
      client,
      agent.extension,
      APP_NAME,
      `agent,${queueName},${channel.id},${channel.name},${agent.extension},${processes}`,channel.caller.number
    );

    // Update bidirectional maps
    agentDialMap[channel.id] = agentDialMap[channel.id] || [];
    agentDialMap[channel.id].push(originate.id);

    agentToCallerMap[originate.id] = channel.id;

    CDR.endNode("queue");
  }
};
