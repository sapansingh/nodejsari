// -----------------------------------------------------
// app.js — Fully Patched Version (CDR + Agent Ringing FIXED)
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
const fs = require("fs");
const path = require("path");
const agstatus=require("./agentStatus");
const startAutoWrapup=require("./autoWrapup");
// Import ALL functions from call_info module
const {
  insertAgentLogBuffer,
  updateAgentLogAnswered,
  updateAgentLogAbandoned,
  handleMissedCall
} = require("./call_info");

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
let waitingCallers = {}; // callerId → { inBridge, time, number, actionid (for agent log) }

// -----------------------------------------------------
// Helper function to create initial agent log entry
// -----------------------------------------------------
async function createInitialAgentLog(agentExt, callerNumber, queueName, callRef) {
  const agent_id = await agstatus.getAgent(agentExt);

  if (!agent_id) {
    console.error(`❌ No agent found for extension ${agentExt}`);
    return null;
  }

  console.log("Trying log agent:", agent_id);

  try {
    const actionId = await insertAgentLogBuffer(
      agent_id,      // ✅ agent_id
      'localhost',   // server_ip
      queueName,     // process
      agentExt,      // extension
      'ABANDONED',   // initial status
      {
        phone_number: callerNumber,
        call_hit_referenceno: callRef,
        call_mode: 'inbound',
        queue_name: queueName
      }
    );

    console.log(`📝 Initial agent log created for ${agentExt} with actionid ${actionId}`);
    return actionId;

  } catch (err) {
    console.error(`❌ Failed to create initial agent log:`, err);
    return null;
  }
}

// -----------------------------------------------------
// HANDLE AGENT LEG
// -----------------------------------------------------
async function handleAgentCall(client, agentChan, queueName, callerId, callRef, exten) {
  try {
    const agentExt = agentChan.caller?.number || null;
    log(`Stasis agent leg: channel=${agentChan.id} ext=${agentExt} queue=${queueName} callerId=${callerId}`);

    // Get caller info from waitingCallers
    const callerInfo = waitingCallers[callerId];
    const callerNumber = callerInfo?.number;
    
    // Create initial agent log entry if not exists
    if (callerInfo && !callerInfo.agentLogId) {
      callerInfo.agentLogId = await createInitialAgentLog(
        exten,
        callerNumber,
        queueName,
        callRef
      );
      
      // Store the agent's channel in dial map
      if (!queue.agentDialMap[callerId]) {
        queue.agentDialMap[callerId] = [];
      }
      queue.agentDialMap[callerId].push(agentChan.id);
    }
    
    try {
      await agentChan.answer();
    } catch (e) {
      log(`❌ Agent ${exten} did NOT answer the call`);
      
      // Handle missed call (agent didn't answer)
      await handleMissedCall(
        exten,
        'localhost', // server_ip
        queueName,   // process
        exten,       // extension
        {
          phone_number: callerNumber,
          call_hit_referenceno: callRef,
          call_mode: 'inbound',
          queue_name: queueName
        }
      );
      
      // Also update agent status to WRAPUP
      await updateAgentStatus(exten, "WRAPUP").catch(() => {});
      
      // Clean up agent from dial map
      if (queue.agentDialMap[callerId]) {
        const index = queue.agentDialMap[callerId].indexOf(agentChan.id);
        if (index > -1) queue.agentDialMap[callerId].splice(index, 1);
        if (queue.agentDialMap[callerId].length === 0) {
          delete queue.agentDialMap[callerId];
        }
      }
      
      // Hang up caller immediately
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

    if (exten) {
      await updateAgentStatus(exten, "ONCALL").catch(() => {});
      log(`📞 Agent ${exten} → ONCALL`);
    }

    const callerChan = await client.channels.get({ channelId: callerId }).catch(() => null);
    if (!callerChan) {
      log(`⚠ Caller channel ${callerId} not found — cannot bridge`);
      return;
    }

    // Caller is now bridged
    if (waitingCallers[callerId]) {
      waitingCallers[callerId].inBridge = true;
      
      // Update agent log to ANSWERED
      if (waitingCallers[callerId].agentLogId) {
        const ringingStart = waitingCallers[callerId].time || Date.now();
        const ringingDuration = Math.floor((Date.now() - ringingStart) / 1000);
        
        await updateAgentLogAnswered(
          waitingCallers[callerId].agentLogId,
          ringingDuration
        );
      }
    }

    const bridge = client.Bridge();
    await bridge.create({ type: "mixing" });
    await bridge.addChannel({ channel: callerChan.id }).catch(() => {});
    await bridge.addChannel({ channel: agentChan.id }).catch(() => {});

    registerCall(bridge.id, callerChan.id, [agentChan.id]);
    log(`🎉 Bridge ${bridge.id} created: caller ${callerChan.id} <-> agent ${agentChan.id}`);

    if (waitingCallers[callerChan.id]) {
      // Clean up waiting caller tracking
      delete waitingCallers[callerChan.id];
    }
    
    // Clean up agent dial map
    delete queue.agentDialMap[callerChan.id];

    bridge.on("Destroyed", () => {
      if (activeCalls[bridge.id]) {
        delete activeCalls[bridge.id];
        log(`🗑 Bridge ${bridge.id} destroyed event — cleaned activeCalls`);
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
    inBridge: false,
    agentLogId: null  // Will store agent log actionid
  };
  log(`🆕 Caller registered early: ${channel.id}`);

  // 100-second timeout to auto-hangup unbridged caller AND ringing agents
  const timeoutId = setTimeout(async () => {
    const entry = waitingCallers[channel.id];
    if (!entry) return;

    if (!entry.inBridge) {
      log(`⏳ Caller ${channel.id} waited 100 seconds → auto-hangup`);

      try {
        // Hang up caller
        const ch = await client.channels.get({ channelId: channel.id }).catch(() => null);
        if (ch) {
          await ch.hangup().catch(() => {});
          log(`📴 Caller ${channel.id} hung up (100s timeout)`);
        }

        // Hang up all agents ringing for this caller
        const agentChannels = queue.agentDialMap[channel.id] || [];
        for (const agId of agentChannels) {
          try {
            const agChan = await client.channels.get({ channelId: agId }).catch(() => null);
            if (agChan) {
              await agChan.hangup().catch(() => {});
              
              // Get agent extension
              const agentExt = agChan.name?.split("/")[1]?.split("-")[0];
              if (agentExt && !isNaN(agentExt)) {
                // Update agent log as abandoned due to timeout
                await updateAgentLogAbandoned(
                  agentExt,
                  entry.number,
                  'TIMEOUT'
                );
              }
              
              log(`📴 Hung up ringing agent channel ${agId} (100s timeout)`);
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

  // Store timeout ID for cleanup
  waitingCallers[channel.id].timeoutId = timeoutId;

  // Original routing & CDR logic
  const did = channel.dialplan?.exten || "unknown";
  let CDRobj = null;
  try {
    CDRobj = await createCDR(channel, did);  // ⭐ FIXED
  } catch (err) {
    log("❌ CDR init failed: " + (err.message || err));
  }
  const routeHandler = routingFactory(client, channel, CDRobj, ivr, queue);

  try {
    log(`Incoming call from ${channel.caller?.number || "unknown"} on DID ${did}`);
    await channel.answer();
    if (CDRobj && CDRobj.callAnswered) CDRobj.callAnswered();

    channel.on("StasisEnd", async (ev) => {
      const cause = ev?.cause || "unknown";
      log(`Caller StasisEnd ${channel.id}: ${cause}`);

      // Clear timeout if still pending
      const entry = waitingCallers[channel.id];
      if (entry && entry.timeoutId) {
        clearTimeout(entry.timeoutId);
      }

      if (waitingCallers[channel.id]) {
        const agentChannels = queue.agentDialMap[channel.id] || [];
        for (const agId of agentChannels) {
          try {
            const agChan = await client.channels.get({ channelId: agId }).catch(() => null);
            if (agChan) {
              await agChan.hangup().catch(() => {});
              
              // Get agent extension for log update
              const agentExt = agChan.name?.split("/")[1]?.split("-")[0];
              if (agentExt && !isNaN(agentExt)) {
                // Update agent log as abandoned due to caller hangup
                await updateAgentLogAbandoned(
                  agentExt,
                  entry.number,
                  'CALLER_HANGUP'
                );
              }
              
              log(`📴 Hung up ringing agent channel ${agId} (caller StasisEnd)`);
            }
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

      if (CDRobj && CDRobj.setEndDetails) {
        await CDRobj.setEndDetails(cause).catch(() => {});
        await CDRobj.saveHangup().catch(() => {});
      }
    });

    const [routeRows] = await db.query(
      `SELECT * FROM xpress_routes WHERE did_num=? AND active='Y'`,
      [did]
    );
    const route = routeRows?.length ? routeRows[0] : null;

    if (!route) {
      log(`❌ No route found for DID ${did}`);
      await channel.play({ media: "sound:invalid" }).catch(() => {});
      if (CDRobj) {
        await CDRobj.setEndDetails("undefined").catch(() => {});
        await CDRobj.saveHangup().catch(() => {});
      }
      await channel.hangup().catch(() => {});
      return;
    }

    log(`Route = ${route.Application_Type} -> ${route.Application_Value}`);
    await routeHandler(route.Application_Type, route.Application_Value);

  } catch (err) {
    log("Error in handleIncomingCaller: " + (err.message || err));
    if (CDRobj) {
      await CDRobj.setEndDetails("error").catch(() => {});
      await CDRobj.saveHangup().catch(() => {});
    }
    await channel.hangup().catch(() => {});
  }
}

// -----------------------------------------------------
// CONNECT ARI
// -----------------------------------------------------
ari.connect(ARI_URL, ARI_USERNAME, ARI_PASSWORD)
  .then((client) => {

    // Channel Answered event handler
    client.on("ChannelAnswered", async (event, channel) => {
      try {
        const agentExt = channel.caller?.number || null;
        if (agentExt && !isNaN(agentExt)) {
          await updateAgentStatus(agentExt, "ONCALL").catch(() => {});
          
          // Find which caller this agent is answering
          for (const [callerId, entry] of Object.entries(waitingCallers)) {
            if (queue.agentDialMap[callerId]?.includes(channel.id)) {
              // Calculate ringing duration
              const ringingStart = entry.time || Date.now();
              const ringingDuration = Math.floor((Date.now() - ringingStart) / 1000);
              
              // Update agent log if we have the actionid
              if (entry.agentLogId) {
                await updateAgentLogAnswered(entry.agentLogId, ringingDuration);
              }
              break;
            }
          }
          
          log(`📞 ChannelAnswered: Agent ${agentExt} → ONCALL`);
        }
      } catch (err) {
        log(`❌ ChannelAnswered error: ${err.message}`);
      }
    });

    // Universal hangup handler
    client.on("ChannelHangupRequest", async (event, channel) => {
      const id = channel.id;
      
      // AGENT HANGS UP
      if (channel.name && channel.name.includes("PJSIP/")) {
        let ext = null;
        try {
          ext = channel.name.split("/")[1].split("-")[0];
        } catch {}
        
        if (ext && !isNaN(ext)) {
          log(`⚠️ Agent ${ext} hung up → disconnect caller`);
          
          // Find which caller this agent was talking to
          let callerNumber = null;
          for (const [callerId, agents] of Object.entries(queue.agentDialMap)) {
            if (agents.includes(channel.id)) {
              callerNumber = waitingCallers[callerId]?.number;
              
              // Update agent log as abandoned due to agent hangup
              if (callerNumber) {
                await updateAgentLogAbandoned(
                  ext,
                  callerNumber,
                  'AGENT_HANGUP'
                );
              }
              
              // Clean up from agent dial map
              const index = agents.indexOf(channel.id);
              if (index > -1) agents.splice(index, 1);
              if (agents.length === 0) {
                delete queue.agentDialMap[callerId];
              }
              break;
            }
          }

          // Waiting caller
          for (const callerId in waitingCallers) {
            const entry = waitingCallers[callerId];
            if (!entry.inBridge) {
              const ch = await client.channels.get({ channelId: callerId }).catch(() => null);
              if (ch) await ch.hangup().catch(() => {});
              delete waitingCallers[callerId];
              delete queue.agentDialMap[callerId];
              log(`📴 Immediate hangup: waiting caller ${callerId} (agent ${ext} dropped)`);
            }
          }

          // Bridged caller
          for (const [bridgeId, call] of Object.entries(activeCalls)) {
            if (call.agents.includes(channel.id)) {
              const callerChan = await client.channels.get({ channelId: call.caller }).catch(() => null);
              if (callerChan) await callerChan.hangup().catch(() => {});
              delete activeCalls[bridgeId];
              log(`📴 Immediate hangup: bridged caller ${call.caller} (agent ${ext} dropped)`);
            }
          }
        }
      }

      // CALLER HANGUP BEFORE BRIDGE
      if (waitingCallers[id]) {
        log(`📴 Caller ${id} hung up early`);

        const agentChannels = queue.agentDialMap[id] || [];
        const callerNumber = waitingCallers[id]?.number;
        
        for (const agId of agentChannels) {
          try {
            const agChan = await client.channels.get({ channelId: agId }).catch(() => null);
            if (agChan) {
              await agChan.hangup().catch(() => {});
              
              // Get agent extension for log update
              const agentExt = agChan.name?.split("/")[1]?.split("-")[0];
              if (agentExt && !isNaN(agentExt) && callerNumber) {
                // Update agent log as abandoned due to caller hangup
                await updateAgentLogAbandoned(
                  agentExt,
                  callerNumber,
                  'CALLER_HANGUP'
                );
              }
              
              log(`📴 Hung up ringing agent channel ${agId} (caller disconnected)`);
            }
          } catch {}
        }

        delete queue.agentDialMap[id];
        delete waitingCallers[id];
        return;
      }

      // BRIDGE CLEANUP
      try {
        let agentExt = null;
        if (channel.name?.includes("/")) {
          try { agentExt = channel.name.split("/")[1].split("-")[0]; } catch {}
        }

        if (agentExt && !isNaN(agentExt)) {
          log(`🔚 Agent ${agentExt} hung up → WRAPUP`);
          waitingQueue.removeWaitingCall(agentExt);
          setTimeout(() => updateAgentStatus(agentExt, "WRAPUP").catch(() => {}), 500);
        }

        for (const [bridgeId, call] of Object.entries(activeCalls)) {
          if (call.caller === id || call.agents.includes(id)) {
            log(`🔔 Hangup detected for ${id} (Bridge ${bridgeId}) → cleanup`);

            const bridge = await client.bridges.get({ bridgeId }).catch(() => null);
            if (bridge) await bridge.destroy().catch(() => {});

            if (call.caller) {
              const callerChan = await client.channels.get({ channelId: call.caller }).catch(() => null);
              if (callerChan) await callerChan.hangup().catch(() => {});
            }

            for (let ag of call.agents) {
              const agentChan = await client.channels.get({ channelId: ag }).catch(() => null);
              if (agentChan) await agentChan.hangup().catch(() => {});
            }

            delete activeCalls[bridgeId];
            break;
          }
        }
      } catch (err) {
        log(`❌ Hangup error: ${err.message || err}`);
      }
    });

    // STASIS START
    client.on("StasisStart", async (event, channel) => {
      const args = event.args || [];
      try {
        if (args[0] === "agent") {
          return handleAgentCall(client, channel, args[1], args[2], args[3], args[4]);
        }
        return handleIncomingCaller(client, channel);
      } catch (err) {
        log("Error in StasisStart: " + (err.message || err));
      }
    });

    client.start(APP_NAME);
    log("🚀 ARI Callcenter System Running…");

    waitingQueueService(client);
startAutoWrapup.startAutoWrapup();

  })
  .catch((err) => {
    console.error("ARI Connect Failed:", err.message || err);
  });