// ariHelper.js
/**
 * Helper to originate a call to an agent using ARI
 */
async function originateToAgent(client, agentEndpoint, app, appArgs = null, callerId = null, timeout = 30000) {
  if (!client) throw new Error("ARI client is required");
  if (!agentEndpoint) throw new Error("Agent endpoint is required");
  if (!app) throw new Error("App name is required");
console.log(appArgs+app+agentEndpoint);
  return client.channels.originate({
    endpoint: `PJSIP/${agentEndpoint}`,
    app,
    appArgs,
    callerId,
    timeout
  });
}

module.exports = { originateToAgent };
