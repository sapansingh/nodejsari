const db = require("./database");

module.exports = {
  async dialProcessAgent(processName, client, channel, CDR) {
    console.log("🔍 Checking free agent for process:", processName);

    try {
      // Get free process agent
      let agent = await db.query(
        "SELECT * FROM agent_status WHERE process=? AND status='IDLE' AND call_mode IN('processmode','incoming') LIMIT 1",
        [processName]
      );

      if (!agent.length) {
        console.log("⏳ No agent free → waiting...");

        // Play waiting audio
        await channel.play({ media: "sound:queue-youarenext" });

        // Wait 3 seconds
        await new Promise(resolve => setTimeout(resolve, 3000));

        // Try again
        return this.dialProcessAgent(processName, client, channel, CDR);
      }

      agent = agent[0];
      console.log("📞 Routing call to PJSIP agent:", agent.agent_id);

      CDR.startNode("process-agent");

      // Mark agent busy
      await db.query(
        "UPDATE agent_status SET status='BUSY', last_call=? WHERE agent_id=?",
        [Date.now(), agent.agent_id]
      );

      // Originate to PJSIP endpoint
      await channel.originate({
        endpoint: `PJSIP/${agent.sip}`,   // <─ PJSIP version
        app: "callcenter-app",
        callerId: channel.caller.number
      });

      CDR.endNode("process-agent");

      return true;

    } catch (err) {
      console.error("❌ Process Queue Error:", err);
      return false;
    }
  }
};
