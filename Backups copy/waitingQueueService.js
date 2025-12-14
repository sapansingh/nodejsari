// waitingQueueService.js
module.exports = function (client) {
  const db = require("./database");
  const waitingQueue = require("./waitingQueue");
  const agentService = require("./agentService");
  const holdingBridge = require("./holdingBridge");

  async function getAllQueues() {
    const [rows] = await db.query(`
      SELECT queue_name, queue_assigned_process
      FROM queues
      WHERE queue_selected='Y'
    `);
    return rows;
  }

  async function processWaitingQueue() {
    try {
      const queues = await getAllQueues();
      for (const q of queues) {
        const freeAgent = await agentService.getFreeAgent(q.queue_name);


       
          if(!freeAgent)continue;
        await waitingQueue.assignWaitingCallToAgent(
          client,
          freeAgent,
          q.queue_assigned_process,
          q.queue_name,
      
        );
      }
    } catch (err) {
      console.error("❌ Queue service error:", err);
    }
  }

  setInterval(processWaitingQueue, 5000);
  console.log("🚀 Waiting Queue Service started (polling every 5s)!");
};
