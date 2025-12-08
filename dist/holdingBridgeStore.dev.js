"use strict";

var store = require("./holdingBridgeStore");

function assignWaitingCallToAgent(client, agent, process, queueName) {
  var caller, liveCallerChannel, _holdingBridgeId, holdingBridge, talkingBridge, holdingBridgeId, _holdingBridge, agentChannel;

  return regeneratorRuntime.async(function assignWaitingCallToAgent$(_context) {
    while (1) {
      switch (_context.prev = _context.next) {
        case 0:
          _context.next = 2;
          return regeneratorRuntime.awrap(getNextWaitingCall(process, queueName));

        case 2:
          caller = _context.sent;

          if (caller) {
            _context.next = 5;
            break;
          }

          return _context.abrupt("return");

        case 5:
          _context.prev = 5;
          _context.next = 8;
          return regeneratorRuntime.awrap(client.channels.get({
            channelId: caller.call_hit_referenceno
          }));

        case 8:
          liveCallerChannel = _context.sent;
          _context.next = 13;
          break;

        case 11:
          _context.prev = 11;
          _context.t0 = _context["catch"](5);

        case 13:
          if (liveCallerChannel) {
            _context.next = 18;
            break;
          }

          console.error("\u274C Caller channel missing. Removing row.");
          _context.next = 17;
          return regeneratorRuntime.awrap(removeWaitingCall(caller.wait_id));

        case 17:
          return _context.abrupt("return");

        case 18:
          if (agent) {
            _context.next = 30;
            break;
          }

          // Agent busy → put caller in holding bridge
          _holdingBridgeId = store.get(queueName);

          if (_holdingBridgeId) {
            _context.next = 23;
            break;
          }

          console.error("\u274C No holding bridge for queue ".concat(queueName));
          return _context.abrupt("return");

        case 23:
          _context.next = 25;
          return regeneratorRuntime.awrap(client.bridges.get({
            bridgeId: _holdingBridgeId
          }));

        case 25:
          holdingBridge = _context.sent;
          _context.next = 28;
          return regeneratorRuntime.awrap(holdingBridge.addChannel({
            channel: liveCallerChannel.id
          }));

        case 28:
          console.log("\u23F3 Caller ".concat(liveCallerChannel.id, " added to holding bridge ").concat(holdingBridge.id));
          return _context.abrupt("return");

        case 30:
          _context.next = 32;
          return regeneratorRuntime.awrap(client.bridges.create({
            type: "mixing"
          }));

        case 32:
          talkingBridge = _context.sent;
          // Remove caller from holding bridge if already there
          holdingBridgeId = store.get(queueName);

          if (!holdingBridgeId) {
            _context.next = 45;
            break;
          }

          _context.next = 37;
          return regeneratorRuntime.awrap(client.bridges.get({
            bridgeId: holdingBridgeId
          }));

        case 37:
          _holdingBridge = _context.sent;
          _context.prev = 38;
          _context.next = 41;
          return regeneratorRuntime.awrap(_holdingBridge.removeChannel({
            channel: liveCallerChannel.id
          }));

        case 41:
          _context.next = 45;
          break;

        case 43:
          _context.prev = 43;
          _context.t1 = _context["catch"](38);

        case 45:
          _context.next = 47;
          return regeneratorRuntime.awrap(originateToAgent(client, agent.extension, "callcenter", "agent,".concat(queueName, ",").concat(caller.call_hit_referenceno, ",").concat(caller.channel_name, ",").concat(agent.extension), caller.phone_number));

        case 47:
          agentChannel = _context.sent;
          _context.next = 50;
          return regeneratorRuntime.awrap(talkingBridge.addChannel({
            channel: liveCallerChannel.id
          }));

        case 50:
          _context.next = 52;
          return regeneratorRuntime.awrap(talkingBridge.addChannel({
            channel: agentChannel.id
          }));

        case 52:
          _context.next = 54;
          return regeneratorRuntime.awrap(agentService.markAgentBusy(agent.extension));

        case 54:
          _context.next = 56;
          return regeneratorRuntime.awrap(removeWaitingCall(caller.wait_id));

        case 56:
          console.log("\uD83C\uDF89 Caller ".concat(liveCallerChannel.id, " bridged to agent ").concat(agent.extension));

        case 57:
        case "end":
          return _context.stop();
      }
    }
  }, null, null, [[5, 11], [38, 43]]);
}