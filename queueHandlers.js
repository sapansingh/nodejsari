// queueHandler.js
const waitingQueue = require("./waitingQueue");
const db = require("./database");

/**
 * When agent becomes FREE → assign waiting caller
 * Called by agent-status updater or ARI event handler
 */
async function handleFreeAgent(agent_extension, client) {

  console.log(`🟢 Agent ${agent_extension} is now FREE`);

  // Get full agent info
  const [rows] = await db.query(
    "SELECT * FROM agent_status WHERE agent_extension = ? LIMIT 1",
    [agent_extension]
  );

  if (!rows.length) {
    console.log("⚠ Agent not found:", agent_extension);
    return;
  }

  const agent = rows[0];

  if (!agent.assigned_queues) {
    console.log("⚠ Agent has no queue assigned");
    return;
  }

  // Agents may have multiple queues: queue1-queue2-queue3
  const queues = agent.assigned_queues.replace(/-/g, ",").split(",");

  for (const queueName of queues) {

    console.log(`🔍 Checking waiting queue for: ${queueName}`);

    const waiting = await waitingQueue.getNextWaitingCall(queueName, queueName);
    if (!waiting) continue;

    console.log(`📤 Assigning waiting caller ${waiting.phone_number} → Agent ${agent_extension}`);

    // Build agent object for originate
    const agentObj = {
      extension: agent.agent_extension,

      async originateCall(w) {
        return client.channels.originate({
          endpoint: `PJSIP/${this.extension}`,
          app: "callcenter-app",
          appArgs: `agent,${queueName},${w.call_hit_referenceno}`
        });
      }
    };

    // Assign call
    const result = await waitingQueue.assignWaitingCallToAgent(
      agentObj,
      queueName,
      queueName
    );

    if (result) {
      console.log("🎉 Waiting call assigned successfully!");
      return;
    }
  }

  console.log("📭 No waiting callers for any queues of this agent.");
}

module.exports = {
  handleFreeAgent
};
