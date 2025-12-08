"use strict";

function _slicedToArray(arr, i) { return _arrayWithHoles(arr) || _iterableToArrayLimit(arr, i) || _nonIterableRest(); }

function _nonIterableRest() { throw new TypeError("Invalid attempt to destructure non-iterable instance"); }

function _iterableToArrayLimit(arr, i) { if (!(Symbol.iterator in Object(arr) || Object.prototype.toString.call(arr) === "[object Arguments]")) { return; } var _arr = []; var _n = true; var _d = false; var _e = undefined; try { for (var _i = arr[Symbol.iterator](), _s; !(_n = (_s = _i.next()).done); _n = true) { _arr.push(_s.value); if (i && _arr.length === i) break; } } catch (err) { _d = true; _e = err; } finally { try { if (!_n && _i["return"] != null) _i["return"](); } finally { if (_d) throw _e; } } return _arr; }

function _arrayWithHoles(arr) { if (Array.isArray(arr)) return arr; }

var db = require("./database"); // your database module


var bridges = {}; // store holding bridges by queue

var bridgeUsageCount = {}; // track number of callers in each bridge

module.exports = {
  getOrCreateBridge: function getOrCreateBridge(client, queueName) {
    var mohClass, _ref, _ref2, rows, bridge;

    return regeneratorRuntime.async(function getOrCreateBridge$(_context) {
      while (1) {
        switch (_context.prev = _context.next) {
          case 0:
            if (!bridges[queueName]) {
              _context.next = 2;
              break;
            }

            return _context.abrupt("return", bridges[queueName]);

          case 2:
            // Get MOH class from DB
            mohClass = "default";
            _context.prev = 3;
            _context.next = 6;
            return regeneratorRuntime.awrap(db.query("SELECT hold_music_class FROM queues WHERE queue_name=?", [queueName]));

          case 6:
            _ref = _context.sent;
            _ref2 = _slicedToArray(_ref, 1);
            rows = _ref2[0];
            if (rows.length && rows[0].hold_music_class) mohClass = rows[0].hold_music_class;
            _context.next = 15;
            break;

          case 12:
            _context.prev = 12;
            _context.t0 = _context["catch"](3);
            console.error("\u274C Error fetching MOH for queue ".concat(queueName, ":"), _context.t0.message);

          case 15:
            _context.next = 17;
            return regeneratorRuntime.awrap(client.Bridge());

          case 17:
            bridge = _context.sent;
            _context.next = 20;
            return regeneratorRuntime.awrap(bridge.create({
              type: "mixing",
              name: "waiting_bridge_".concat(queueName)
            }));

          case 20:
            _context.prev = 20;
            _context.next = 23;
            return regeneratorRuntime.awrap(bridge.startMoh({
              mohClass: mohClass
            }));

          case 23:
            console.log("\uD83C\uDFA7 Waiting bridge created for queue ".concat(queueName, " with MOH: ").concat(mohClass));
            _context.next = 29;
            break;

          case 26:
            _context.prev = 26;
            _context.t1 = _context["catch"](20);
            console.error("\u274C Failed to start MOH on bridge ".concat(bridge.id, ":"), _context.t1.message);

          case 29:
            bridges[queueName] = bridge;
            bridgeUsageCount[queueName] = 0; // Cleanup: remove bridge when no channels left

            bridge.on("ChannelLeft", function (event, channel) {
              bridgeUsageCount[queueName] = bridge.channels.length;

              if (bridgeUsageCount[queueName] === 0) {
                // destroy bridge
                bridge.destroy()["catch"](function () {});
                delete bridges[queueName];
                delete bridgeUsageCount[queueName];
                console.log("\uD83D\uDDD1 Holding bridge for queue ".concat(queueName, " destroyed (no more callers)"));
              }
            });
            return _context.abrupt("return", bridge);

          case 33:
          case "end":
            return _context.stop();
        }
      }
    }, null, null, [[3, 12], [20, 26]]);
  },
  // Add a channel to bridge and increment usage
  addChannelToBridge: function addChannelToBridge(queueName, channel) {
    var bridge;
    return regeneratorRuntime.async(function addChannelToBridge$(_context2) {
      while (1) {
        switch (_context2.prev = _context2.next) {
          case 0:
            _context2.next = 2;
            return regeneratorRuntime.awrap(this.getOrCreateBridge(channel.client, queueName));

          case 2:
            bridge = _context2.sent;
            _context2.next = 5;
            return regeneratorRuntime.awrap(bridge.addChannel({
              channel: channel.id
            }));

          case 5:
            bridgeUsageCount[queueName] += 1;
            return _context2.abrupt("return", bridge);

          case 7:
          case "end":
            return _context2.stop();
        }
      }
    }, null, this);
  }
};