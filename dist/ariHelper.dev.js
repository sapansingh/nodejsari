"use strict";

// ariHelper.js

/**
 * Helper to originate a call to an agent using ARI
 */
function originateToAgent(client, agentEndpoint, app) {
  var appArgs,
      callerId,
      timeout,
      _args = arguments;
  return regeneratorRuntime.async(function originateToAgent$(_context) {
    while (1) {
      switch (_context.prev = _context.next) {
        case 0:
          appArgs = _args.length > 3 && _args[3] !== undefined ? _args[3] : null;
          callerId = _args.length > 4 && _args[4] !== undefined ? _args[4] : null;
          timeout = _args.length > 5 && _args[5] !== undefined ? _args[5] : 30000;

          if (client) {
            _context.next = 5;
            break;
          }

          throw new Error("ARI client is required");

        case 5:
          if (agentEndpoint) {
            _context.next = 7;
            break;
          }

          throw new Error("Agent endpoint is required");

        case 7:
          if (app) {
            _context.next = 9;
            break;
          }

          throw new Error("App name is required");

        case 9:
          console.log(appArgs + app + agentEndpoint);
          return _context.abrupt("return", client.channels.originate({
            endpoint: "PJSIP/".concat(agentEndpoint),
            app: app,
            appArgs: appArgs,
            callerId: callerId,
            timeout: timeout
          }));

        case 11:
        case "end":
          return _context.stop();
      }
    }
  });
}

module.exports = {
  originateToAgent: originateToAgent
};