"use strict";

// holdingBridgeManager.js
var store = require("./holdingBridgeStore");

function initHoldingBridges(client, queues) {
  var _iteratorNormalCompletion, _didIteratorError, _iteratorError, _loop, _iterator, _step;

  return regeneratorRuntime.async(function initHoldingBridges$(_context2) {
    while (1) {
      switch (_context2.prev = _context2.next) {
        case 0:
          _iteratorNormalCompletion = true;
          _didIteratorError = false;
          _iteratorError = undefined;
          _context2.prev = 3;

          _loop = function _loop() {
            var q, bridge;
            return regeneratorRuntime.async(function _loop$(_context) {
              while (1) {
                switch (_context.prev = _context.next) {
                  case 0:
                    q = _step.value;

                    if (store.get(q.queue_name)) {
                      _context.next = 8;
                      break;
                    }

                    bridge = client.Bridge();
                    _context.next = 5;
                    return regeneratorRuntime.awrap(bridge.create({
                      type: "mixing",
                      name: "holding_".concat(q.queue_name)
                    }));

                  case 5:
                    store.set(q.queue_name, bridge.id);
                    bridge.on("Destroyed", function () {
                      console.log("\uD83D\uDDD1 Holding bridge destroyed for queue ".concat(q.queue_name));
                      store.set(q.queue_name, null); // allow recreation if needed
                    });
                    console.log("\uD83C\uDFA7 Holding bridge initialized for queue ".concat(q.queue_name, ": ").concat(bridge.id));

                  case 8:
                  case "end":
                    return _context.stop();
                }
              }
            });
          };

          _iterator = queues[Symbol.iterator]();

        case 6:
          if (_iteratorNormalCompletion = (_step = _iterator.next()).done) {
            _context2.next = 12;
            break;
          }

          _context2.next = 9;
          return regeneratorRuntime.awrap(_loop());

        case 9:
          _iteratorNormalCompletion = true;
          _context2.next = 6;
          break;

        case 12:
          _context2.next = 18;
          break;

        case 14:
          _context2.prev = 14;
          _context2.t0 = _context2["catch"](3);
          _didIteratorError = true;
          _iteratorError = _context2.t0;

        case 18:
          _context2.prev = 18;
          _context2.prev = 19;

          if (!_iteratorNormalCompletion && _iterator["return"] != null) {
            _iterator["return"]();
          }

        case 21:
          _context2.prev = 21;

          if (!_didIteratorError) {
            _context2.next = 24;
            break;
          }

          throw _iteratorError;

        case 24:
          return _context2.finish(21);

        case 25:
          return _context2.finish(18);

        case 26:
        case "end":
          return _context2.stop();
      }
    }
  }, null, null, [[3, 14, 18, 26], [19,, 21, 25]]);
}

module.exports = {
  initHoldingBridges: initHoldingBridges
};