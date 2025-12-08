"use strict";

// createHoldingBridge.js
var store = require("./holdingBridgeStore");

module.exports = function createHoldingBridge(client, queueName) {
  var existing, bridge;
  return regeneratorRuntime.async(function createHoldingBridge$(_context) {
    while (1) {
      switch (_context.prev = _context.next) {
        case 0:
          existing = store.get(queueName);

          if (!existing) {
            _context.next = 3;
            break;
          }

          return _context.abrupt("return", existing);

        case 3:
          bridge = client.Bridge();
          _context.next = 6;
          return regeneratorRuntime.awrap(bridge.create({
            type: "holding"
          }));

        case 6:
          store.set(queueName, bridge.id);
          console.log("\uD83C\uDFA7 Holding bridge created for queue ".concat(queueName, ": ").concat(bridge.id));
          return _context.abrupt("return", bridge.id);

        case 9:
        case "end":
          return _context.stop();
      }
    }
  });
};