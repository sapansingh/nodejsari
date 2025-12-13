// -----------------------------------------------------
// app.js — Fully Patched Version (Fixes Agent Ringing Issues)
// -----------------------------------------------------

const ari = require("ari-client");
const db = require("./database");

const { ARI_URL, ARI_USERNAME, ARI_PASSWORD, APP_NAME } = require("./config");

const createCDR = require("./cdr");
const queue = require("./queue");
const ivr = require("./ivr");
const routingFactory = require("./routing");
const waitingQueue = require("./waitingQueue");
const { updateAgentStatus } = require("./agentStatus");
const waitingQueueService = require("./waitingQueueService");
const holdingBridgeService = require("./holdingBridge");
const fs = require("fs");
const path = require("path");

// -----------------------------------------------------
// LOGGING
// -----------------------------------------------------
function log(message) {
  const logLine = `[${new Date().toISOString()}] ${message}`;
  console.log(logLine);
  try {
    fs.appendFileSync(path.join(__dirname, "callcenter.log"), logLine + "\n");
  } catch (err) {
    console.error("Failed to write log:", err.message);
  }
}

// -----------------------------------------------------
// ACTIVE CALLS (bridge-centric)
// -----------------------------------------------------
let activeCalls = {};

function registerCall(bridgeId, callerId, agentIds = []) {
  activeCalls[bridgeId] = { caller: callerId, agents: agentIds.slice(), isWaiting: true };
}

function addAgentToCall(bridgeId, agentId) {
  if (!activeCalls[bridgeId]) return;
  if (!activeCalls[bridgeId].agents.includes(agentId)) {
    activeCalls[bridgeId].agents.push(agentId);
  }
  activeCalls[bridgeId].isWaiting = false;
}

// -----------------------------------------------------
// Track callers BEFORE bridging
// -----------------------------------------------------
let waitingCallers = {}; // callerId → { inBridge, time, number }

// -----------------------------------------------------
// HANDLE AGENT LEG
// -----------------------------------------------------
async function handleAgentCall(client, agentChan, queueName, callerId, callRef, exten) {
  try {
    const agentExt = agentChan.caller?.number || null;
    log(`Stasis agent leg: channel=${agentChan.id} ext=${agentExt} queue=${queueName} callerId=${callerId}`);

    //
    // 1️⃣ Agent answers call
    //
    try {
      await agentChan.answer();
    } catch (e) {
      log(`❌ Agent ${exten} did NOT answer the call`);
      await updateAgentStatus(exten, "WRAPUP").catch(() => {});

      // Hangup caller
      try {
        const callerChan = await client.channels.get({ channelId: callerId }).catch(() => null);
        if (callerChan) {
          await callerChan.hangup().catch(() => {});
          log(`📴 Caller ${callerId} hung up because agent did not answer`);
        }
      } catch {}

      return;
    }

    log(`Agent channel ${agentChan.name} answered (ext=${exten})`);
    await updateAgentStatus(exten, "ONCALL").catch(() => {});
    log(`📞 Agent ${exten} → ONCALL`);


    //
    // 2️⃣ Get caller channel safely (should exist now)
    //
    const callerChan = await client.channels.get({ channelId: callerId }).catch(() => null);
    if (!callerChan) {
      log(`⚠ Caller channel ${callerId} not found — cannot bridge`);
      return;
    }



    //
    // 3️⃣ NOW remove caller from holding bridge (VERY IMPORTANT)
    //
    try {
      if (holdingBridgeService.removeFromAriBridge) {
        await holdingBridgeService.removeFromAriBridge(queueName, callerId);
        log(`🚪 Removed caller ${callerId} from ARI holding bridge`);
      }
    } catch (err) {
      log(`⚠ removeFromAriBridge failed: ${err.message}`);
    }

    try {
      if (holdingBridgeService.removeChannel) {
        holdingBridgeService.removeChannel(queueName, callerId);
        log(`🗑 Removed caller ${callerId} from local holding list`);
      }
    } catch (err) {
      log(`⚠ removeChannel failed: ${err.message}`);
    }



    //
    // 4️⃣ Create conversation bridge
    //
    const bridge = client.Bridge();
    await bridge.create({ type: "mixing" });

    await bridge.addChannel({ channel: callerChan.id }).catch(err => {
      log(`⚠ Failed adding caller to bridge: ${err.message}`);
    });

    await bridge.addChannel({ channel: agentChan.id }).catch(err => {
      log(`⚠ Failed adding agent to bridge: ${err.message}`);
    });

    registerCall(bridge.id, callerChan.id, [agentChan.id]);

    log(`🎉 Bridge ${bridge.id} created: caller ${callerChan.id} <-> agent ${agentChan.id}`);

    if (waitingCallers[callerChan.id]) delete waitingCallers[callerChan.id];
    if (queue?.agentDialMap) delete queue.agentDialMap[callerChan.id];



    //
    // 5️⃣ Cleanup when bridge ends
    //
    bridge.on("Destroyed", () => {
      if (activeCalls[bridge.id]) {
        delete activeCalls[bridge.id];
        log(`🗑 Bridge ${bridge.id} destroyed — cleaned activeCalls`);
      }
    });

  } catch (err) {
    log("Agent Call Error: " + (err.message || err));
  }
}

//New Handle wait

async function handleAgentCallwaiting(client, agentChan, queueName, callerId, callRef, exten) {
  try {
    const agentExt = agentChan.caller?.number || null;
    log(`Stasis agent leg: channel=${agentChan.id} ext=${agentExt} queue=${queueName} callerId=${callerId}`);

    //
    // 1️⃣ Agent answers call
    //
    try {
      await agentChan.answer();
    } catch (e) {
      log(`❌ Agent ${exten} did NOT answer the call`);
      await updateAgentStatus(exten, "WRAPUP").catch(() => {});

      // Hangup caller
      try {
        const callerChan = await client.channels.get({ channelId: callerId }).catch(() => null);
        if (callerChan) {
          await callerChan.hangup().catch(() => {});
          log(`📴 Caller ${callerId} hung up because agent did not answer`);
        }
      } catch {}

      return;
    }

    log(`Agent channel ${agentChan.name} answered (ext=${exten})`);
    await updateAgentStatus(exten, "ONCALL").catch(() => {});
    log(`📞 Agent ${exten} → ONCALL`);


    //
    // 2️⃣ Get caller channel safely (should exist now)
    //
    const callerChan = await client.channels.get({ channelId: callerId }).catch(() => null);
    if (!callerChan) {
      log(`⚠ Caller channel ${callerId} not found — cannot bridge`);
      return;
    }



    //
    // 3️⃣ NOW remove caller from holding bridge (VERY IMPORTANT)
    //
    try {
      if (holdingBridgeService.removeFromAriBridge) {
        await holdingBridgeService.removeFromAriBridge(queueName, callerId);
        log(`🚪 Removed caller ${callerId} from ARI holding bridge`);
      }
    } catch (err) {
      log(`⚠ removeFromAriBridge failed: ${err.message}`);
    }

    try {
      if (holdingBridgeService.removeChannel) {
        holdingBridgeService.removeChannel(queueName, callerId);
        log(`🗑 Removed caller ${callerId} from local holding list`);
      }
    } catch (err) {
      log(`⚠ removeChannel failed: ${err.message}`);
    }



    //
    // 4️⃣ Create conversation bridge
    //
    const bridge = client.Bridge();
    await bridge.create({ type: "mixing" });

    await bridge.addChannel({ channel: callerChan.id }).catch(err => {
      log(`⚠ Failed adding caller to bridge: ${err.message}`);
    });

    await bridge.addChannel({ channel: agentChan.id }).catch(err => {
      log(`⚠ Failed adding agent to bridge: ${err.message}`);
    });

    registerCall(bridge.id, callerChan.id, [agentChan.id]);

    log(`🎉 Bridge ${bridge.id} created: caller ${callerChan.id} <-> agent ${agentChan.id}`);

    if (waitingCallers[callerChan.id]) delete waitingCallers[callerChan.id];
    if (queue?.agentDialMap) delete queue.agentDialMap[callerChan.id];



    //
    // 5️⃣ Cleanup when bridge ends
    //
    bridge.on("Destroyed", () => {
      if (activeCalls[bridge.id]) {
        delete activeCalls[bridge.id];
        log(`🗑 Bridge ${bridge.id} destroyed — cleaned activeCalls`);
      }
    });

  } catch (err) {
    log("Agent Call Error: " + (err.message || err));
  }
}



// -----------------------------------------------------
// HANDLE INCOMING CALLER
// -----------------------------------------------------
async function handleIncomingCaller(client, channel) {

  // Register caller immediately
  waitingCallers[channel.id] = {
    id: channel.id,
    time: Date.now(),
    number: channel.caller?.number || null,
    inBridge: false
  };
  log(`🆕 Caller registered early: ${channel.id}`);

  // 30-second timeout to auto-hangup unbridged caller AND ringing agents
  setTimeout(async () => {
    const entry = waitingCallers[channel.id];
    if (!entry) return;

    if (!entry.inBridge) {
      log(`⏳ Caller ${channel.id} waited 30 seconds → auto-hangup`);

      try {
        // Hang up caller
        const ch = await client.channels.get({ channelId: channel.id }).catch(() => null);
        if (ch) await ch.hangup().catch(() => {});

        // Hang up all agents ringing for this caller
        const agentChannels = queue.agentDialMap[channel.id] || [];
        for (const agId of agentChannels) {
          try {
            const agChan = await client.channels.get({ channelId: agId }).catch(() => null);
            if (agChan) {
              await agChan.hangup().catch(() => {});
              log(`📴 Hung up ringing agent channel ${agId} (30s timeout)`);
            }
          } catch {}
        }

      } catch (err) {
        log(`❌ Timeout hangup error: ${err.message || err}`);
      }

      // Cleanup
      delete waitingCallers[channel.id];
      delete queue.agentDialMap[channel.id];
      waitingQueue.removeWaitingCallByUniqueId(channel.id).catch(() => {});
    }
  }, 100000);

  // Original routing & CDR logic
  const did = channel.dialplan?.exten || "unknown";
  const CDRobj = createCDR(channel, did);
  const routeHandler = routingFactory(client, channel, CDRobj, ivr, queue);

  try {
    log(`Incoming call from ${channel.caller?.number || "unknown"} on DID ${did}`);
    await channel.answer();
    CDRobj.callAnswered();

    channel.on("StasisEnd", async (ev) => {
      const cause = ev?.cause || "unknown";
      log(`Caller StasisEnd ${channel.id}: ${cause}`);

      if (waitingCallers[channel.id]) {
        const agentChannels = queue.agentDialMap[channel.id] || [];
        for (const agId of agentChannels) {
          try {
            const agChan = await client.channels.get({ channelId: agId }).catch(() => null);
            if (agChan) await agChan.hangup().catch(() => {});
          } catch {}
        }
        delete queue.agentDialMap[channel.id];
        delete waitingCallers[channel.id];

        waitingQueue.removeWaitingCallByUniqueId(channel.id).catch(() => {});
        log(`🗑 Removed caller ${channel.id} from waiting (StasisEnd)`);
      }

      for (const [bridgeId, call] of Object.entries(activeCalls)) {
        if (call.caller === channel.id && call.isWaiting) {
          await waitingQueue.removeWaitingCallByUniqueId(channel.id).catch(() => {});
        }
      }

      await CDRobj.setEndDetails(cause);
      await CDRobj.saveHangup().catch(() => {});
    });

    const [routeRows] = await db.query(
      `SELECT * FROM xpress_routes WHERE did_num=? AND active='Y'`,
      [did]
    );
    const route = routeRows?.length ? routeRows[0] : null;

    if (!route) {
      log(`❌ No route found for DID ${did}`);
      await channel.play({ media: "sound:invalid" }).catch(() => {});
      await CDRobj.setEndDetails("undefined");
      await CDRobj.saveHangup().catch(() => {});
      await channel.hangup().catch(() => {});
      return;
    }

    log(`Route = ${route.Application_Type} -> ${route.Application_Value}`);
    await routeHandler(route.Application_Type, route.Application_Value);

  } catch (err) {
    log("Error in handleIncomingCaller: " + (err.message || err));
    await CDRobj.setEndDetails("error").catch(() => {});
    await CDRobj.saveHangup().catch(() => {});
    await channel.hangup().catch(() => {});
  }
}

// -----------------------------------------------------
// CONNECT ARI
// -----------------------------------------------------
ari.connect(ARI_URL, ARI_USERNAME, ARI_PASSWORD)
  .then((client) => {

    client.on("ChannelAnswered", async (event, channel) => {
      try {
        const agentExt = channel.caller?.number || null;
        if (agentExt && !isNaN(agentExt)) {
          await updateAgentStatus(agentExt, "ONCALL").catch(() => {});
          log(`📞 ChannelAnswered: Agent ${agentExt} → ONCALL`);
        }
      } catch {}
    });

    // Universal hangup handler
    client.on("ChannelHangupRequest", async (event, channel) => {
  const id = channel.id;
  let agentExt = null;

  // Extract agent extension if present
  if (channel.name?.includes("/")) {
    try { agentExt = channel.name.split("/")[1].split("-")[0]; } catch {}
  }

  log(`🔔 ChannelHangupRequest for ${id} ext=${agentExt || "N/A"}`);

  // ----------------------------------------------------------
  // 1️⃣ CALLER HANGUP (WAITING — NOT BRIDGED)
  // ----------------------------------------------------------
  if (waitingCallers[id]) {
    log(`📴 Caller ${id} hung up while waiting`);

    // Hang up any ringing agents associated with this caller
    const agentChannels = queue.agentDialMap[id] || [];
    for (const agId of agentChannels) {
      const agChan = await client.channels.get({ channelId: agId }).catch(() => null);
      if (agChan) {
        await agChan.hangup().catch(() => {});
        log(`📴 Hung up ringing agent channel ${agId}`);
      }
    }

    // Cleanup maps
    delete waitingCallers[id];
    delete queue.agentDialMap[id];
    await waitingQueue.removeWaitingCallByUniqueId(id).catch(() => {});

    return; // 💥 IMPORTANT — STOP HERE
  }

  // ----------------------------------------------------------
  // 2️⃣ AGENT HANGUP (BEFORE ANSWER)
  // ----------------------------------------------------------
  if (agentExt && !isNaN(agentExt)) {
    log(`⚠️ Agent ${agentExt} hung up while ringing`);

    // Find which caller this agent was ringing for
    for (const [callerId, agents] of Object.entries(queue.agentDialMap)) {
      if (agents.includes(id)) {
        log(`📴 Agent ${agentExt} was ringing for caller ${callerId}`);

        const callerChan = await client.channels.get({ channelId: callerId }).catch(() => null);
        if (callerChan) await callerChan.hangup().catch(() => {});

        delete waitingCallers[callerId];
        delete queue.agentDialMap[callerId];
        await waitingQueue.removeWaitingCallByUniqueId(callerId).catch(() => {});

        break; // Only one match possible
      }
    }

    // Set agent to WRAPUP
    setTimeout(() => updateAgentStatus(agentExt, "WRAPUP").catch(() => {}), 500);
  }

  // ----------------------------------------------------------
  // 3️⃣ HANGUP IN AN ACTIVE BRIDGE (Agent OR Caller)
  // ----------------------------------------------------------
  const bridgeEntry = Object.entries(activeCalls).find(
    ([bridgeId, call]) =>
      call.caller === id || call.agents.includes(id)
  );

  if (bridgeEntry) {
    const [bridgeId, call] = bridgeEntry;
    log(`🔻 Channel ${id} is part of Bridge ${bridgeId} → cleaning it`);

    // Destroy only THIS bridge — not all bridges
    const bridge = await client.bridges.get({ bridgeId }).catch(() => null);
    if (bridge) {
      await bridge.destroy().catch(() => {});
      log(`💥 Bridge ${bridgeId} destroyed`);
    }

    // Hangup the other remaining party
    if (call.caller && call.caller !== id) {
      const callerChan = await client.channels.get({ channelId: call.caller }).catch(() => null);
      if (callerChan) await callerChan.hangup().catch(() => {});
    }

    for (const agId of call.agents) {
      if (agId !== id) {
        const agChan = await client.channels.get({ channelId: agId }).catch(() => null);
        if (agChan) await agChan.hangup().catch(() => {});
      }
    }

    delete activeCalls[bridgeId];
  }

  // ----------------------------------------------------------
  // 4️⃣ POST-HANGUP AGENT STATE CLEANUP
  // ----------------------------------------------------------
  if (agentExt && !isNaN(agentExt)) {
    log(`🔚 Agent ${agentExt} finalizing → WRAPUP`);
    waitingQueue.removeWaitingCall(agentExt);
    setTimeout(() => updateAgentStatus(agentExt, "WRAPUP").catch(() => {}), 500);
  }
});

    // STASIS START
    client.on("StasisStart", async (event, channel) => {
      const args = event.args || [];

      console.log(args);
      try {
        if (args[0] === "agent") {

          
          return handleAgentCall(client, channel, args[1], args[2], args[3], args[4]);
        }else if(args[0] === "w-agent"){
            
            return handleAgentCallwaiting(client, channel, args[1], args[2], args[3], args[4]);
        }
        return handleIncomingCaller(client, channel);
      } catch (err) {
        log("Error in StasisStart: " + (err.message || err));
      }
    });

    client.start(APP_NAME);
    log("🚀 ARI Callcenter System Running…");
waitingQueueService(client);
  })
  .catch((err) => {
    console.error("ARI Connect Failed:", err.message || err);
  }); 