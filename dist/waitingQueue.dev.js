"use strict";

function _slicedToArray(arr, i) { return _arrayWithHoles(arr) || _iterableToArrayLimit(arr, i) || _nonIterableRest(); }

function _nonIterableRest() { throw new TypeError("Invalid attempt to destructure non-iterable instance"); }

function _iterableToArrayLimit(arr, i) { if (!(Symbol.iterator in Object(arr) || Object.prototype.toString.call(arr) === "[object Arguments]")) { return; } var _arr = []; var _n = true; var _d = false; var _e = undefined; try { for (var _i = arr[Symbol.iterator](), _s; !(_n = (_s = _i.next()).done); _n = true) { _arr.push(_s.value); if (i && _arr.length === i) break; } } catch (err) { _d = true; _e = err; } finally { try { if (!_n && _i["return"] != null) _i["return"](); } finally { if (_d) throw _e; } } return _arr; }

function _arrayWithHoles(arr) { if (Array.isArray(arr)) return arr; }

var db = require("./database");

var agentService = require("./agentService");

var _require = require("./utils"),
    now = _require.now;

var _require2 = require("./ariHelper"),
    originateToAgent = _require2.originateToAgent;

var holdingBridgeService = require("./holdingBridge"); // Ensure reference number is always valid


function safeRef(ref, fallback) {
  return ref && ref !== "" ? ref : fallback;
} // ------------------------------------------------------------------
// ADD CALLER TO WAITING QUEUE + HOLDING BRIDGE
// ------------------------------------------------------------------


function addWaitingCall(callData, channel, client) {
  var SQL, reference;
  return regeneratorRuntime.async(function addWaitingCall$(_context) {
    while (1) {
      switch (_context.prev = _context.next) {
        case 0:
          SQL = "\n    INSERT INTO waiting_calls\n    (phone_number, process, queue_name, lead_id, filename, entry_time,\n     channel_name, modify_time, call_uniqueid, call_mode, call_hit_referenceno,\n     trunk_id, server_ip)\n    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)\n  ";
          reference = safeRef(callData.call_hit_referenceno, callData.call_uniqueid); // Put caller into holding bridge (for MOH)

          holdingBridgeService.addChannelToBridge(callData.queue_name, channel, client);
          return _context.abrupt("return", db.query(SQL, [callData.phone_number, callData.process, callData.queue_name, callData.lead_id || 0, callData.filename || "", now(), callData.channel_name, now(), callData.call_uniqueid, callData.call_mode || "incoming", reference, callData.trunk_id || 0, callData.server_ip]));

        case 4:
        case "end":
          return _context.stop();
      }
    }
  });
} // ------------------------------------------------------------------
// GET NEXT WAITING CALL
// ------------------------------------------------------------------


function getNextWaitingCall(process, queue_name) {
  var SQL, _ref, _ref2, rows;

  return regeneratorRuntime.async(function getNextWaitingCall$(_context2) {
    while (1) {
      switch (_context2.prev = _context2.next) {
        case 0:
          SQL = "\n    SELECT *\n    FROM waiting_calls\n    WHERE process = ? AND queue_name = ?\n    ORDER BY wait_id ASC\n    LIMIT 1\n  ";
          _context2.next = 3;
          return regeneratorRuntime.awrap(db.query(SQL, [process, queue_name]));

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
} // ------------------------------------------------------------------
// REMOVE WAITING CALLS
// ------------------------------------------------------------------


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

function removeWaitingCallByUniqueId(uniqueid) {
  return regeneratorRuntime.async(function removeWaitingCallByUniqueId$(_context4) {
    while (1) {
      switch (_context4.prev = _context4.next) {
        case 0:
          console.log("🗑 Removing waiting call for uniqueid:", uniqueid);
          return _context4.abrupt("return", db.query("DELETE FROM waiting_calls WHERE call_hit_referenceno = ?", [uniqueid]));

        case 2:
        case "end":
          return _context4.stop();
      }
    }
  });
} // ------------------------------------------------------------------
// ASSIGN NEXT CALLER TO FREE AGENT
// ------------------------------------------------------------------


function assignWaitingCallToAgent(client, agent, process, queueName) {
  var caller, _ref3, _ref4, waitingCaller, wc, bridgeId, callerChannel, agentChannel;

  return regeneratorRuntime.async(function assignWaitingCallToAgent$(_context5) {
    while (1) {
      switch (_context5.prev = _context5.next) {
        case 0:
          _context5.next = 2;
          return regeneratorRuntime.awrap(getNextWaitingCall(process, queueName));

        case 2:
          caller = _context5.sent;

          if (caller) {
            _context5.next = 5;
            break;
          }

          return _context5.abrupt("return");

        case 5:
          _context5.next = 7;
          return regeneratorRuntime.awrap(db.query("SELECT * FROM waiting_calls WHERE phone_number = ?", [caller.phone_number]));

        case 7:
          _ref3 = _context5.sent;
          _ref4 = _slicedToArray(_ref3, 1);
          waitingCaller = _ref4[0];

          if (!(!waitingCaller || waitingCaller.length === 0)) {
            _context5.next = 12;
            break;
          }

          return _context5.abrupt("return");

        case 12:
          wc = waitingCaller[0];
          bridgeId = wc.queue_name; // 2️⃣ Get caller channel from holding bridge

          callerChannel = holdingBridgeService.getNextChannel(bridgeId);

          if (callerChannel) {
            _context5.next = 18;
            break;
          }

          console.log("\u26A0 No caller channel found in holding bridge: ".concat(bridgeId));
          return _context5.abrupt("return");

        case 18:
          console.log("\uD83D\uDCDE Assigning caller ".concat(wc.phone_number, " to agent ").concat(agent.extension)); // 3️⃣ Stop MOH (but DO NOT remove from bridge yet)

          _context5.prev = 19;
          _context5.next = 22;
          return regeneratorRuntime.awrap(callerChannel.stopMoh());

        case 22:
          console.log("⏹ MOH stopped");
          _context5.next = 28;
          break;

        case 25:
          _context5.prev = 25;
          _context5.t0 = _context5["catch"](19);
          console.error("⚠ stopMoh error:", _context5.t0.message);

        case 28:
          _context5.prev = 28;
          _context5.next = 31;
          return regeneratorRuntime.awrap(originateToAgent(client, agent.extension, "callcenter-app", "agent,".concat(bridgeId, ",").concat(wc.call_hit_referenceno, ",").concat(callerChannel.id, ",").concat(agent.extension), callerChannel.caller.number));

        case 31:
          agentChannel = _context5.sent;
          console.log("\uD83D\uDCE4 Agent ".concat(agent.extension, " dialing started for caller ").concat(wc.phone_number, " \u2192 CallerChannelID=").concat(callerChannel.id));
          _context5.next = 38;
          break;

        case 35:
          _context5.prev = 35;
          _context5.t1 = _context5["catch"](28);
          console.error("❌ originateToAgent FAILED:", _context5.t1.message);

        case 38:
        case "end":
          return _context5.stop();
      }
    }
  }, null, null, [[19, 25], [28, 35]]);
} // ------------------------------------------------------------------
// EXPORT
// ------------------------------------------------------------------


module.exports = {
  addWaitingCall: addWaitingCall,
  getNextWaitingCall: getNextWaitingCall,
  removeWaitingCall: removeWaitingCall,
  removeWaitingCallByUniqueId: removeWaitingCallByUniqueId,
  assignWaitingCallToAgent: assignWaitingCallToAgent
};