const db = require("./database");
const waitingQueue = require("./waitingQueue");
const { APP_NAME } = require("./config");
const { updateAgentStatus } = require("./agentStatus");

// Track agent originate channels by caller ID
const agentDialMap = {};
const WAIT_INTERVAL = 5000; // 5s retry interval for waiting calls

/**
 * Polls for free agents and dials the waiting call
 */
async function tryDialWaitingCall(waitingCall, client, bridge, CDR) {
  const [agents] = await db.query(
    `
    SELECT *
    FROM agent_status
    WHERE FIND_IN_SET(?, REPLACE(assigned_queues, '-', ','))
      AND status = 'IDLE'
    ORDER BY priority ASC
    `,
    [waitingCall.queue_name]
  );

  if (!agents.length) {
    // Retry after interval
    console.log(`⌛ No free agents for ${waitingCall.queue_name}, retrying in 5s...`);
    setTimeout(() => tryDialWaitingCall(waitingCall, client, bridge, CDR), WAIT_INTERVAL);
    return;
  }

  const agent = agents[0]; // pick first free agent
  try {
    await updateAgentStatus(agent.extension, "RINGING");
    console.log(`📲 Dialing waiting call ${waitingCall.call_uniqueid} to Agent ${agent.extension}`);

    const originate = await client.channels.originate({
      endpoint: `PJSIP/${agent.extension}`,
      app: APP_NAME,
      appArgs: `agent,${waitingCall.queue_name},${waitingCall.call_uniqueid},${waitingCall.channel_name},${agent.extension}`
    });

    if (!agentDialMap[waitingCall.call_uniqueid]) {
      agentDialMap[waitingCall.call_uniqueid] = [];
    }

    if (originate?.id) {
      agentDialMap[waitingCall.call_uniqueid].push(originate.id);
      console.log(`🔗 Tracking waiting call ${waitingCall.call_uniqueid} → agentChan ${originate.id}`);
    }

    // Remove from waiting queue after successful dial
    await waitingQueue.removeWaitingCall(waitingCall.call_uniqueid);
  } catch (err) {
    console.error(`❌ Failed dialing waiting call to agent ${agent.extension}:`, err.message);
    await updateAgentStatus(agent.extension, "IDLE");
    // Retry after interval
    setTimeout(() => tryDialWaitingCall(waitingCall, client, bridge, CDR), WAIT_INTERVAL);
  }
}

module.exports = {
  agentDialMap,

  async dialQueueMembers(queueName, client, bridge, channel, CDR) {
    CDR.startNode("queue", queueName);

    const [agents] = await db.query(
      `
       SELECT *
       FROM agent_status
       WHERE FIND_IN_SET(?, REPLACE(assigned_queues, '-', ','))
         AND status = 'IDLE'
       ORDER BY priority ASC
      `,
      [queueName]
    );

    if (!agents.length) {
      console.log("📥 All agents busy → Adding to waiting queue & playing busy tone");

      // Play busy sound
      try {
        await client.channels.play({
          channelId: channel.id,
          media: 'sound:emri'
        });
      } catch (err) {
        console.error("❌ Failed to play busy sound:", err.message);
      }

      // Add call to waiting queue
      const waitingCall = {
        phone_number: channel.caller.number,
        process: queueName,
        queue_name: queueName,
        lead_id: 0,
        filename: "",
        channel_name: channel.name,
        call_uniqueid: channel.id,
        call_mode: "incoming",
        call_hit_referenceno: CDR.call_referenceno,
        trunk_id: 0,
        server_ip: CDR.server_ip
      };

      await waitingQueue.addWaitingCall(waitingCall);
      tryDialWaitingCall(waitingCall, client, bridge, CDR);

      CDR.traverse_path += ">BUSY";
      CDR.endNode("queue");
      return;
    }

    console.log(`📞 Dialing free agents for queue: ${queueName}`);
    console.log(`🟢 Free agents: ${agents.map(a => a.extension).join(", ")}`);

    if (!agentDialMap[channel.id]) agentDialMap[channel.id] = [];

    for (let agent of agents) {
      try {
        const agentExt = agent.extension;
        await updateAgentStatus(agentExt, "RINGING");
        console.log(`📲 Calling Agent ${agentExt} (Priority: ${agent.priority})`);

        const originate = await client.channels.originate({
          endpoint: `PJSIP/${agentExt}`,
          app: APP_NAME,
          appArgs: `agent,${queueName},${channel.id},${channel.name},${agentExt}`
        });

        if (originate?.id) {
          agentDialMap[channel.id].push(originate.id);
          console.log(`🔗 Tracking: caller ${channel.id} → agentChan ${originate.id}`);
        }
      } catch (err) {
        console.error(`❌ Failed dialing agent ${agent.extension}:`, err.message);
        await updateAgentStatus(agent.extension, "IDLE");
      }
    }

    CDR.endNode("queue");
  }
};
