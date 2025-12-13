// -----------------------------------------------------
// app.js — CLEAN + STABLE + DEDUPED VERSION (Option A)
// -----------------------------------------------------

const ari = require("ari-client");
const db = require("./database");
const { ARI_URL, ARI_USERNAME, ARI_PASSWORD, APP_NAME } = require("./config");

const createCDR = require("./cdr");
const queue = require("./queue");
const ivr = require("./ivr");
const routingFactory = require("./routing");
const waitingQueue = require("./waitingQueue");
const waitingQueueService = require("./waitingQueueService");
const holdingBridgeService = require("./holdingBridge");
const { updateAgentStatus } = require("./agentStatus");
const { call_drop } = require("./call_drop");
const fs = require("fs");
const path = require("path");

// -----------------------------------------------------
// LOGGING
// -----------------------------------------------------
function log(msg) {
  const line = `[${new Date().toISOString()}] ${msg}`;
  console.log(line);
  try { fs.appendFileSync(path.join(__dirname, "callcenter.log"), line + "\n"); }
  catch {}
}

// -----------------------------------------------------
// ACTIVE CALLS
// -----------------------------------------------------
let activeCalls = {}; // bridgeId → { caller, agents, isWaiting }
let waitingCallers = {}; // callerId → { time, number }

// -----------------------------------------------------
// Helpers
// -----------------------------------------------------

function safeUpdateAgentWrapup(ext) {
  setTimeout(() => updateAgentStatus(ext, "WRAPUP").catch(() => {}), 300);
}

async function safeHangup(client, channelId) {
  try {
    const ch = await client.channels.get({ channelId }).catch(() => null);
    if (ch) await ch.hangup().catch(() => {});
  } catch {}
}

// -----------------------------------------------------
// HANDLE AGENT CALL (NORMAL + WAITING)
// -----------------------------------------------------
async function processAgentLeg(client, agentChan, bridgeId, callerId, exten,process) {
  try {
    const agentExt = agentChan.caller?.number || exten;
    log(`☎ Agent Leg Start: ${agentExt} for Caller ${callerId}`);

    // 1️⃣ Answer the agent
    try {
      await agentChan.answer();
console.log(process,bridgeId,callerId);
     call_drop.queue_call_drop(process,bridgeId,callerId,'answare');


    } catch {
      log(`❌ Agent ${agentExt} did NOT answer → hanging up caller`);
      safeUpdateAgentWrapup(agentExt);
      await safeHangup(client, callerId);
      return;
    }

    // 2️⃣ Mark agent ONCALL
    log(`Agent ${agentExt} answered`);
    await updateAgentStatus(agentExt, "ONCALL").catch(() => {});

    // 3️⃣ Get caller channel
    const callerChan = await client.channels.get({ channelId: callerId }).catch(() => null);
    if (!callerChan) {
      log(`⚠ Caller ${callerId} disappeared before bridging`);
      return;
    }

    // Remove caller from waiting queue
    await waitingQueue.removeWaitingCallByUniqueId(callerId);

    // 4️⃣ Stop MOH only if caller is in holding bridge
    if (holdingBridgeService.holdingBridges[bridgeId]) {
      try {
        await callerChan.stopMoh();
        log(`⏹ Stopped MOH for ${callerId}`);
      } catch (err) {
        log(`⚠ Failed to stop MOH for ${callerId}: ${err.message}`);
      }
      holdingBridgeService.removeChannel(bridgeId, callerId);
    }

    // 5️⃣ Create bridge if it doesn't exist (direct call or waiting call)
    let bridge = holdingBridgeService.holdingBridges[bridgeId];
    if (!bridge) {
      bridge = client.Bridge();
      await bridge.create({ type: "mixing" });
      holdingBridgeService.holdingBridges[bridgeId] = bridge;
      holdingBridgeService.bridgeChannels[bridgeId] = [];
      log(`🎛 Created private bridge ${bridgeId}`);
    }

    // 6️⃣ Add both caller and agent to bridge
    await bridge.addChannel({ channel: callerChan.id });
    await bridge.addChannel({ channel: agentChan.id });
    log(`➕ Caller ${callerId} and Agent ${agentExt} added to bridge ${bridgeId}`);

    // 7️⃣ Track active call
    activeCalls[bridgeId] = {
      caller: callerId,
      agents: [agentChan.id],
      isWaiting: false
    };
    waitingCallers[callerId] && delete waitingCallers[callerId];

    // 8️⃣ Cleanup on bridge destroy
    bridge.on("Destroyed", () => {
      delete activeCalls[bridgeId];
      holdingBridgeService.destroyBridge(bridgeId);
      log(`🗑 Bridge ${bridgeId} destroyed`);
    });

  } catch (err) {
    log(`Agent Leg Error: ${err.message}`);
  }
}


// -----------------------------------------------------
// HANDLE INCOMING CALL
// -----------------------------------------------------
async function handleIncomingCaller(client, channel) {
  waitingCallers[channel.id] = {
    time: Date.now(),
    number: channel.caller?.number
  };

  log(`🆕 Incoming Caller ${channel.id}`);

  // Auto timeout 30 seconds
  setTimeout(async () => {
    if (!waitingCallers[channel.id]) return;

    log(`⏳ Timeout → Hangup caller ${channel.id}`);
    await safeHangup(client, channel.id);

    const agents = queue.agentDialMap[channel.id] || [];
    for (const ag of agents) await safeHangup(client, ag);

    delete waitingCallers[channel.id];
    delete queue.agentDialMap[channel.id];

    waitingQueue.removeWaitingCallByUniqueId(channel.id).catch(() => {});
  }, 1130000);

  // Routing + CDR
  const did = channel.dialplan?.exten || "unknown";
  const CDRobj = createCDR(channel, did);
  const router = routingFactory(client, channel, CDRobj, ivr, queue);

  try {
    await channel.answer();
    CDRobj.callAnswered();

    // StasisEnd cleanup
    channel.on("StasisEnd", async (ev) => {
      const cause = ev?.cause || "unknown";
      log(`Caller End ${channel.id}: ${cause}`);

      if (waitingCallers[channel.id]) {
        const agents = queue.agentDialMap[channel.id] || [];
        for (const ag of agents) await safeHangup(client, ag);

        delete queue.agentDialMap[channel.id];
        delete waitingCallers[channel.id];
        waitingQueue.removeWaitingCallByUniqueId(channel.id).catch(() => {});
        log(`🗑 Caller removed from waiting`);
      }

      await CDRobj.setEndDetails(cause);
      await CDRobj.saveHangup().catch(() => {});
    });

    const [rows] = await db.query(
      `SELECT * FROM xpress_routes WHERE did_num=? AND active='Y'`,
      [did]
    );

    if (!rows.length) {
      log(`❌ No route for DID ${did}`);
      await channel.hangup();
      return;
    }

    await router(rows[0].Application_Type, rows[0].Application_Value);

  } catch (err) {
    log(`Incoming error: ${err.message}`);
    await channel.hangup().catch(() => {});
  }
}

// -----------------------------------------------------
// ARI CONNECT
// -----------------------------------------------------
ari.connect(ARI_URL, ARI_USERNAME, ARI_PASSWORD)
  .then((client) => {

    // --- AGENT ANSWERED EVENT ---
    client.on("ChannelAnswered", async (ev, channel) => {
      const agentExt = channel.caller?.number;
      if (agentExt) {
        await updateAgentStatus(agentExt, "ONCALL").catch(() => {});
        log(`Agent ${agentExt} ANSWERED → ONCALL`);
      }
    });

    // --- HANGUP HANDLER ---
    client.on("ChannelHangupRequest", async (ev, channel) => {
      const id = channel.id;
      let agentExt = null;

      if (channel.name?.includes("/")) {
        try { agentExt = channel.name.split("/")[1].split("-")[0]; } catch {}
      }

      log(`🔔 HangupRequest ${id} ext=${agentExt || "N/A"}`);

      // 1) Caller waiting → kill caller + ringing agents
      if (waitingCallers[id]) {
        log(`📴 Caller ${id} hung up while waiting`);

        const agents = queue.agentDialMap[id] || [];
        for (const ag of agents) await safeHangup(client, ag);

        delete waitingCallers[id];
        delete queue.agentDialMap[id];
        waitingQueue.removeWaitingCallByUniqueId(id).catch(() => {});
        return;
      }

      // 2) Agent hung up while ringing (Option A)
      if (agentExt) {
        log(`⚠ Agent ${agentExt} hung up while ringing`);

        for (const [callerId, agents] of Object.entries(queue.agentDialMap)) {
          if (agents.includes(id)) {
            log(`📴 Killing caller ${callerId} (per Option A)`);
            await safeHangup(client, callerId);

            delete waitingCallers[callerId];
            delete queue.agentDialMap[callerId];

            waitingQueue.removeWaitingCallByUniqueId(callerId).catch(() => {});
            break;
          }
        }

        safeUpdateAgentWrapup(agentExt);
      }

      // 3) Hangup in active bridge
      const entry = Object.entries(activeCalls).find(([b, c]) =>
        c.caller === id || c.agents.includes(id)
      );

      if (entry) {
        const [bridgeId, call] = entry;

        log(`🔻 Hangup inside bridge ${bridgeId}`);
        const bridge = await client.bridges.get({ bridgeId }).catch(() => null);

        if (bridge) await bridge.destroy().catch(() => {});
        delete activeCalls[bridgeId];

        if (call.caller !== id) await safeHangup(client, call.caller);
        for (const ag of call.agents)
          if (ag !== id) await safeHangup(client, ag);
      }

      // 4) Final agent cleanup
      if (agentExt) {
        log(`🔚 Agent ${agentExt} WRAPUP`);
        safeUpdateAgentWrapup(agentExt);
      }
    });

    // --- STASIS START ---
    client.on("StasisStart", async (ev, channel) => {
      const args = ev.args || [];
      try {
        if (args[0] === "agent") {
          return processAgentLeg(client, channel, args[1], args[2], args[4],args[5]);
        }
        if (args[0] === "w-agent") {
          return processAgentLeg(client, channel, args[1], args[2], args[4],args[5]);
        }
        return handleIncomingCaller(client, channel);
      } catch (err) {
        log(`StasisStart Error: ${err.message}`);
      }
    });

    client.start(APP_NAME);
    log("🚀 ARI System RUNNING");

    waitingQueueService(client);
  })
  .catch(err => console.error("ARI Connect Failed:", err.message));
