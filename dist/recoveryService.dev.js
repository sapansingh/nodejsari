"use strict";

function _slicedToArray(arr, i) { return _arrayWithHoles(arr) || _iterableToArrayLimit(arr, i) || _nonIterableRest(); }

function _nonIterableRest() { throw new TypeError("Invalid attempt to destructure non-iterable instance"); }

function _iterableToArrayLimit(arr, i) { if (!(Symbol.iterator in Object(arr) || Object.prototype.toString.call(arr) === "[object Arguments]")) { return; } var _arr = []; var _n = true; var _d = false; var _e = undefined; try { for (var _i = arr[Symbol.iterator](), _s; !(_n = (_s = _i.next()).done); _n = true) { _arr.push(_s.value); if (i && _arr.length === i) break; } } catch (err) { _d = true; _e = err; } finally { try { if (!_n && _i["return"] != null) _i["return"](); } finally { if (_d) throw _e; } } return _arr; }

function _arrayWithHoles(arr) { if (Array.isArray(arr)) return arr; }

// recoveryService.js
var db = require("./database");

var queue = require("./queue");

var waitingQueue = require("./waitingQueue");

var _require = require("./agentStatus"),
    updateAgentStatus = _require.updateAgentStatus;

var queueStatusService = require("./queueStatusService");

var agentLogService = require("./agentLogService");

module.exports = {
  recover: function recover(client) {
    var _ref, _ref2, agents, _iteratorNormalCompletion, _didIteratorError, _iteratorError, _iterator, _step, ag, _ref3, _ref4, waitingCalls, _iteratorNormalCompletion2, _didIteratorError2, _iteratorError2, _iterator2, _step2, call, fakeChannel;

    return regeneratorRuntime.async(function recover$(_context) {
      while (1) {
        switch (_context.prev = _context.next) {
          case 0:
            console.log("🔄 Recovering live calls & queues..."); // 1️⃣ Get all agents that were ONCALL or RINGING before crash

            _context.next = 3;
            return regeneratorRuntime.awrap(db.query("\n      SELECT * FROM agent_status WHERE status IN ('ONCALL','RINGING')\n    "));

          case 3:
            _ref = _context.sent;
            _ref2 = _slicedToArray(_ref, 1);
            agents = _ref2[0];
            _iteratorNormalCompletion = true;
            _didIteratorError = false;
            _iteratorError = undefined;
            _context.prev = 9;
            _iterator = agents[Symbol.iterator]();

          case 11:
            if (_iteratorNormalCompletion = (_step = _iterator.next()).done) {
              _context.next = 18;
              break;
            }

            ag = _step.value;
            _context.next = 15;
            return regeneratorRuntime.awrap(updateAgentStatus(ag.extension, "IDLE"));

          case 15:
            _iteratorNormalCompletion = true;
            _context.next = 11;
            break;

          case 18:
            _context.next = 24;
            break;

          case 20:
            _context.prev = 20;
            _context.t0 = _context["catch"](9);
            _didIteratorError = true;
            _iteratorError = _context.t0;

          case 24:
            _context.prev = 24;
            _context.prev = 25;

            if (!_iteratorNormalCompletion && _iterator["return"] != null) {
              _iterator["return"]();
            }

          case 27:
            _context.prev = 27;

            if (!_didIteratorError) {
              _context.next = 30;
              break;
            }

            throw _iteratorError;

          case 30:
            return _context.finish(27);

          case 31:
            return _context.finish(24);

          case 32:
            _context.next = 34;
            return regeneratorRuntime.awrap(db.query("\n      SELECT * FROM agent_log_buffer WHERE status='WAITING' AND islive=1\n    "));

          case 34:
            _ref3 = _context.sent;
            _ref4 = _slicedToArray(_ref3, 1);
            waitingCalls = _ref4[0];
            _iteratorNormalCompletion2 = true;
            _didIteratorError2 = false;
            _iteratorError2 = undefined;
            _context.prev = 40;
            _iterator2 = waitingCalls[Symbol.iterator]();

          case 42:
            if (_iteratorNormalCompletion2 = (_step2 = _iterator2.next()).done) {
              _context.next = 59;
              break;
            }

            call = _step2.value;
            _context.prev = 44;
            // Re-add to waiting queue
            fakeChannel = {
              id: call.call_uniqueid,
              caller: {
                number: call.phone_number
              },
              name: call.call_uniqueid
            };
            _context.next = 48;
            return regeneratorRuntime.awrap(waitingQueue.addWaitingCall({
              phone_number: call.phone_number,
              process: call.process,
              queue_name: call.queue_name,
              channel: fakeChannel,
              call_uniqueid: call.call_uniqueid,
              channel_name: fakeChannel.name,
              call_mode: call.call_mode,
              call_hit_referenceno: call.call_hit_referenceno,
              server_ip: call.server_ip
            }, fakeChannel, client));

          case 48:
            _context.next = 50;
            return regeneratorRuntime.awrap(queueStatusService.updateStatus(call.call_uniqueid, "WAITING"));

          case 50:
            console.log("\u23F3 Recovered waiting call ".concat(call.call_uniqueid));
            _context.next = 56;
            break;

          case 53:
            _context.prev = 53;
            _context.t1 = _context["catch"](44);
            console.log("\u26A0 Failed to recover call ".concat(call.call_uniqueid, ": ").concat(_context.t1.message));

          case 56:
            _iteratorNormalCompletion2 = true;
            _context.next = 42;
            break;

          case 59:
            _context.next = 65;
            break;

          case 61:
            _context.prev = 61;
            _context.t2 = _context["catch"](40);
            _didIteratorError2 = true;
            _iteratorError2 = _context.t2;

          case 65:
            _context.prev = 65;
            _context.prev = 66;

            if (!_iteratorNormalCompletion2 && _iterator2["return"] != null) {
              _iterator2["return"]();
            }

          case 68:
            _context.prev = 68;

            if (!_didIteratorError2) {
              _context.next = 71;
              break;
            }

            throw _iteratorError2;

          case 71:
            return _context.finish(68);

          case 72:
            return _context.finish(65);

          case 73:
            console.log("✅ Recovery complete");

          case 74:
          case "end":
            return _context.stop();
        }
      }
    }, null, null, [[9, 20, 24, 32], [25,, 27, 31], [40, 61, 65, 73], [44, 53], [66,, 68, 72]]);
  }
};