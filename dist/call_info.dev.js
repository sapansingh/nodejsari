"use strict";

function _slicedToArray(arr, i) { return _arrayWithHoles(arr) || _iterableToArrayLimit(arr, i) || _nonIterableRest(); }

function _nonIterableRest() { throw new TypeError("Invalid attempt to destructure non-iterable instance"); }

function _iterableToArrayLimit(arr, i) { if (!(Symbol.iterator in Object(arr) || Object.prototype.toString.call(arr) === "[object Arguments]")) { return; } var _arr = []; var _n = true; var _d = false; var _e = undefined; try { for (var _i = arr[Symbol.iterator](), _s; !(_n = (_s = _i.next()).done); _n = true) { _arr.push(_s.value); if (i && _arr.length === i) break; } } catch (err) { _d = true; _e = err; } finally { try { if (!_n && _i["return"] != null) _i["return"](); } finally { if (_d) throw _e; } } return _arr; }

function _arrayWithHoles(arr) { if (Array.isArray(arr)) return arr; }

var db = require("./database");

function createLogger() {
  return function log(message) {
    var logLine = "[".concat(new Date().toISOString(), "] ").concat(message);
    console.log(logLine);
  };
}

function insertAgentLogBuffer(agentId, serverIp, process, extension, status) {
  var callData,
      log,
      query,
      _ref,
      _ref2,
      result,
      _args = arguments;

  return regeneratorRuntime.async(function insertAgentLogBuffer$(_context) {
    while (1) {
      switch (_context.prev = _context.next) {
        case 0:
          callData = _args.length > 5 && _args[5] !== undefined ? _args[5] : {};
          log = createLogger();
          _context.prev = 2;
          query = "\n      INSERT INTO agent_log_buffer \n      (agent_id, server_ip, process, extension, status, entry_date, pause_epoch, \n       phone_number, lead_id, call_hit_referenceno, call_mode, queue_name)\n      VALUES (?, ?, ?, ?, ?, NOW(), UNIX_TIMESTAMP(NOW()), \n              ?, ?, ?, ?, ?)\n    ";
          _context.next = 6;
          return regeneratorRuntime.awrap(db.query(query, [agentId, serverIp || 'localhost', process || 'default', extension, status, callData.phone_number || null, callData.lead_id || 0, callData.call_hit_referenceno || null, callData.call_mode || 'inbound', callData.queue_name || null]));

        case 6:
          _ref = _context.sent;
          _ref2 = _slicedToArray(_ref, 1);
          result = _ref2[0];
          _context.next = 11;
          return regeneratorRuntime.awrap(db.query("UPDATE agent_status SET lead_id=? WHERE extension=?;", [result.insertId, extension]));

        case 11:
          log("\uD83D\uDCDD Agent Log Buffer INSERTED for agent ".concat(agentId, ": ").concat(status));
          return _context.abrupt("return", result.insertId);

        case 15:
          _context.prev = 15;
          _context.t0 = _context["catch"](2);
          log("\u274C Agent Log Buffer INSERT failed: ".concat(_context.t0.message));
          return _context.abrupt("return", null);

        case 19:
        case "end":
          return _context.stop();
      }
    }
  }, null, null, [[2, 15]]);
} // Update agent log for answered calls


function updateAgentLogAnswered(actionid, ringingDuration) {
  var log, query, _ref3, _ref4, result;

  return regeneratorRuntime.async(function updateAgentLogAnswered$(_context2) {
    while (1) {
      switch (_context2.prev = _context2.next) {
        case 0:
          log = createLogger();
          _context2.prev = 1;
          query = "\n      UPDATE agent_log_buffer \n      SET status='ANSWERED', talk_epoch=UNIX_TIMESTAMP(NOW()), \n          modify_date=NOW(), ringing_duration=?\n      WHERE actionid=? AND status='ABANDONED'\n    ";
          _context2.next = 5;
          return regeneratorRuntime.awrap(db.query(query, [ringingDuration || 0, actionid]));

        case 5:
          _ref3 = _context2.sent;
          _ref4 = _slicedToArray(_ref3, 1);
          result = _ref4[0];
          log("\uD83D\uDCDD Updated agent log buffer to ANSWERED for actionid ".concat(actionid));
          return _context2.abrupt("return", result.affectedRows);

        case 12:
          _context2.prev = 12;
          _context2.t0 = _context2["catch"](1);
          log("\u274C Agent Log Buffer UPDATE failed: ".concat(_context2.t0.message));
          return _context2.abrupt("return", 0);

        case 16:
        case "end":
          return _context2.stop();
      }
    }
  }, null, null, [[1, 12]]);
} // Update agent log for missed/abandoned calls


function updateAgentLogAbandoned(agentId, phoneNumber) {
  var hangupCause,
      log,
      query,
      _ref5,
      _ref6,
      result,
      _args3 = arguments;

  return regeneratorRuntime.async(function updateAgentLogAbandoned$(_context3) {
    while (1) {
      switch (_context3.prev = _context3.next) {
        case 0:
          hangupCause = _args3.length > 2 && _args3[2] !== undefined ? _args3[2] : 'TIMEOUT';
          log = createLogger();
          _context3.prev = 2;
          query = "\n      UPDATE agent_log_buffer \n      SET status='ABANDONED', modify_date=NOW(), \n          hangup_cause=?, hangup_cause_code=408, islive=2\n      WHERE agent_id=? AND phone_number=? AND status='ABANDONED'\n    ";
          _context3.next = 6;
          return regeneratorRuntime.awrap(db.query(query, [hangupCause, agentId, phoneNumber]));

        case 6:
          _ref5 = _context3.sent;
          _ref6 = _slicedToArray(_ref5, 1);
          result = _ref6[0];
          log("\uD83D\uDCDD Updated agent log buffer to ABANDONED for agent ".concat(agentId));
          return _context3.abrupt("return", result.affectedRows);

        case 13:
          _context3.prev = 13;
          _context3.t0 = _context3["catch"](2);
          log("\u274C Agent Log Buffer UPDATE failed: ".concat(_context3.t0.message));
          return _context3.abrupt("return", 0);

        case 17:
        case "end":
          return _context3.stop();
      }
    }
  }, null, null, [[2, 13]]);
} // Update agent status to MISSED and insert new IDLE record (per AGI logic)


function handleMissedCall(agentId, serverIp, process, extension) {
  var callData,
      log,
      actionId,
      updateQuery,
      _args4 = arguments;
  return regeneratorRuntime.async(function handleMissedCall$(_context4) {
    while (1) {
      switch (_context4.prev = _context4.next) {
        case 0:
          callData = _args4.length > 4 && _args4[4] !== undefined ? _args4[4] : {};
          log = createLogger();
          _context4.prev = 2;
          _context4.next = 5;
          return regeneratorRuntime.awrap(insertAgentLogBuffer(agentId, serverIp, process, extension, 'IDLE', callData));

        case 5:
          actionId = _context4.sent;

          if (!actionId) {
            _context4.next = 11;
            break;
          }

          // Update agent status to MISSED with new actionid
          updateQuery = "\n        UPDATE agent_status \n        SET status='MISSED', actionid=?, last_update_time=NOW(), \n            phone_number='', channel='', call_hit_referenceno=''\n        WHERE extension=?\n      ";
          _context4.next = 10;
          return regeneratorRuntime.awrap(db.query(updateQuery, [actionId, extension]));

        case 10:
          log("\uD83D\uDCDD Agent ".concat(extension, " set to MISSED with new actionid ").concat(actionId));

        case 11:
          return _context4.abrupt("return", actionId);

        case 14:
          _context4.prev = 14;
          _context4.t0 = _context4["catch"](2);
          log("\u274C Handle missed call failed: ".concat(_context4.t0.message));
          return _context4.abrupt("return", null);

        case 18:
        case "end":
          return _context4.stop();
      }
    }
  }, null, null, [[2, 14]]);
}

module.exports = {
  insertAgentLogBuffer: insertAgentLogBuffer,
  updateAgentLogAnswered: updateAgentLogAnswered,
  updateAgentLogAbandoned: updateAgentLogAbandoned,
  handleMissedCall: handleMissedCall
};