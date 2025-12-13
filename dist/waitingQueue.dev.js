"use strict";

function _slicedToArray(arr, i) { return _arrayWithHoles(arr) || _iterableToArrayLimit(arr, i) || _nonIterableRest(); }

function _nonIterableRest() { throw new TypeError("Invalid attempt to destructure non-iterable instance"); }

function _iterableToArrayLimit(arr, i) { if (!(Symbol.iterator in Object(arr) || Object.prototype.toString.call(arr) === "[object Arguments]")) { return; } var _arr = []; var _n = true; var _d = false; var _e = undefined; try { for (var _i = arr[Symbol.iterator](), _s; !(_n = (_s = _i.next()).done); _n = true) { _arr.push(_s.value); if (i && _arr.length === i) break; } } catch (err) { _d = true; _e = err; } finally { try { if (!_n && _i["return"] != null) _i["return"](); } finally { if (_d) throw _e; } } return _arr; }

function _arrayWithHoles(arr) { if (Array.isArray(arr)) return arr; }

/* ------------------------------------------------------------------
   WAITING QUEUE MANAGER
   Updated for private bridge per caller (isolated, no audio leaks)
------------------------------------------------------------------ */
var db = require("./database");

var agentService = require("./agentService");

var _require = require("./utils"),
    now = _require.now;

var _require2 = require("./ariHelper"),
    originateToAgent = _require2.originateToAgent;

var holdingBridgeService = require("./holdingBridge");
/* ------------------------------------------------------------------
   HELPERS
------------------------------------------------------------------ */


function safeRef(ref, fallback) {
  return ref && ref !== "" ? ref : fallback;
}
/* ------------------------------------------------------------------
   ADD CALLER → WAITING TABLE + PRIVATE HOLDING BRIDGE (with MOH)
------------------------------------------------------------------ */


function addWaitingCall(callData, channel, client) {
  var SQL, reference;
  return regeneratorRuntime.async(function addWaitingCall$(_context) {
    while (1) {
      switch (_context.prev = _context.next) {
        case 0:
          _context.prev = 0;
          SQL = "\n      INSERT INTO waiting_calls\n        (phone_number, process, queue_name, lead_id, filename, entry_time,\n         channel_name, modify_time, call_uniqueid, call_mode,\n         call_hit_referenceno, trunk_id, server_ip)\n      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)\n    ";
          reference = safeRef(callData.call_hit_referenceno, callData.call_uniqueid); // Use unique bridge per caller (call_hit_referenceno)

          _context.next = 5;
          return regeneratorRuntime.awrap(holdingBridgeService.addChannelToBridge({
            call_hit_referenceno: reference
          }, // pass as callData
          channel, client));

        case 5:
          return _context.abrupt("return", db.query(SQL, [callData.phone_number, callData.process, callData.queue_name, callData.lead_id || 0, callData.filename || "", now(), callData.channel_name, now(), callData.call_uniqueid, callData.call_mode || "incoming", reference, callData.trunk_id || 0, callData.server_ip]));

        case 8:
          _context.prev = 8;
          _context.t0 = _context["catch"](0);
          console.error("❌ addWaitingCall error:", _context.t0.message);

        case 11:
        case "end":
          return _context.stop();
      }
    }
  }, null, null, [[0, 8]]);
}
/* ------------------------------------------------------------------
   GET NEXT WAITING CALL (FIFO)
------------------------------------------------------------------ */


function getNextWaitingCall(process, queueName) {
  var SQL, _ref, _ref2, rows;

  return regeneratorRuntime.async(function getNextWaitingCall$(_context2) {
    while (1) {
      switch (_context2.prev = _context2.next) {
        case 0:
          SQL = "\n    SELECT *\n    FROM waiting_calls\n    WHERE process = ? AND queue_name = ?\n    ORDER BY wait_id ASC\n    LIMIT 1\n  ";
          _context2.next = 3;
          return regeneratorRuntime.awrap(db.query(SQL, [process, queueName]));

        case 3:
          _ref = _context2.sent;
          _ref2 = _slicedToArray(_ref, 1);
          rows = _ref2[0];
          return _context2.abrupt("return", rows.length ? rows[0] : null);

        case 7:
        case "end":
          return _context2.stop();
      }
    }
  });
}
/* ------------------------------------------------------------------
   REMOVE USING WAIT ID
------------------------------------------------------------------ */


function removeWaitingCall(wait_id) {
  return regeneratorRuntime.async(function removeWaitingCall$(_context3) {
    while (1) {
      switch (_context3.prev = _context3.next) {
        case 0:
          return _context3.abrupt("return", db.query("DELETE FROM waiting_calls WHERE wait_id = ?", [wait_id]));

        case 1:
        case "end":
          return _context3.stop();
      }
    }
  });
}
/* ------------------------------------------------------------------
   REMOVE USING UNIQUE CALL REFERENCE (call_hit_referenceno)
------------------------------------------------------------------ */


function removeWaitingCallByUniqueId(uniqueid) {
  return regeneratorRuntime.async(function removeWaitingCallByUniqueId$(_context4) {
    while (1) {
      switch (_context4.prev = _context4.next) {
        case 0:
          console.log("\uD83D\uDDD1 Removing waiting call by uniqueid: ".concat(uniqueid));
          return _context4.abrupt("return", db.query("DELETE FROM waiting_calls WHERE call_hit_referenceno = ?", [uniqueid]));

        case 2:
        case "end":
          return _context4.stop();
      }
    }
  });
}
/* ------------------------------------------------------------------
   ASSIGN NEXT WAITING CALL → RING AGENT
   (Caller stays in private holding bridge until agent ANSWERS)
------------------------------------------------------------------ */


function assignWaitingCallToAgent(client, agent, process, queueName) {
  var wc, bridgeId, callerChannel, args;
  return regeneratorRuntime.async(function assignWaitingCallToAgent$(_context5) {
    while (1) {
      switch (_context5.prev = _context5.next) {
        case 0:
          _context5.prev = 0;
          _context5.next = 3;
          return regeneratorRuntime.awrap(getNextWaitingCall(process, queueName));

        case 3:
          wc = _context5.sent;

          if (wc) {
            _context5.next = 6;
            break;
          }

          return _context5.abrupt("return");

        case 6:
          bridgeId = wc.call_hit_referenceno; // private bridge per caller
          // 2️⃣ Retrieve caller channel from private holding bridge

          callerChannel = holdingBridgeService.getNextChannel(bridgeId);

          if (callerChannel) {
            _context5.next = 11;
            break;
          }

          console.log("\u26A0 No caller channel found in private bridge (".concat(bridgeId, ")"));
          return _context5.abrupt("return");

        case 11:
          console.log("\uD83D\uDCDE Assigning caller ".concat(wc.phone_number, " \u2192 Agent ").concat(agent.extension)); // 3️⃣ Stop MOH

          _context5.prev = 12;
          _context5.next = 15;
          return regeneratorRuntime.awrap(callerChannel.stopMoh());

        case 15:
          console.log("⏹ MOH stopped");
          _context5.next = 21;
          break;

        case 18:
          _context5.prev = 18;
          _context5.t0 = _context5["catch"](12);
          console.error("⚠ stopMoh error:", _context5.t0.message);

        case 21:
          // 4️⃣ Originate agent leg (w-agent → handleAgentCallwaiting)
          args = ["w-agent", bridgeId, wc.call_hit_referenceno, wc.call_hit_referenceno, agent.extension].join(",");
          _context5.next = 24;
          return regeneratorRuntime.awrap(originateToAgent(client, agent.extension, "callcenter-app", args, wc.call_hit_referenceno));

        case 24:
          console.log("\uD83D\uDCE4 Dialing agent ".concat(agent.extension, " for callerRef ").concat(wc.call_hit_referenceno));
          _context5.next = 30;
          break;

        case 27:
          _context5.prev = 27;
          _context5.t1 = _context5["catch"](0);
          console.error("❌ assignWaitingCallToAgent FAILED:", _context5.t1.message);

        case 30:
        case "end":
          return _context5.stop();
      }
    }
  }, null, null, [[0, 27], [12, 18]]);
}
/* ------------------------------------------------------------------
   EXPORTS
------------------------------------------------------------------ */


module.exports = {
  addWaitingCall: addWaitingCall,
  getNextWaitingCall: getNextWaitingCall,
  removeWaitingCall: removeWaitingCall,
  removeWaitingCallByUniqueId: removeWaitingCallByUniqueId,
  assignWaitingCallToAgent: assignWaitingCallToAgent
};