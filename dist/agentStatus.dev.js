"use strict";

function _slicedToArray(arr, i) { return _arrayWithHoles(arr) || _iterableToArrayLimit(arr, i) || _nonIterableRest(); }

function _nonIterableRest() { throw new TypeError("Invalid attempt to destructure non-iterable instance"); }

function _iterableToArrayLimit(arr, i) { if (!(Symbol.iterator in Object(arr) || Object.prototype.toString.call(arr) === "[object Arguments]")) { return; } var _arr = []; var _n = true; var _d = false; var _e = undefined; try { for (var _i = arr[Symbol.iterator](), _s; !(_n = (_s = _i.next()).done); _n = true) { _arr.push(_s.value); if (i && _arr.length === i) break; } } catch (err) { _d = true; _e = err; } finally { try { if (!_n && _i["return"] != null) _i["return"](); } finally { if (_d) throw _e; } } return _arr; }

function _arrayWithHoles(arr) { if (Array.isArray(arr)) return arr; }

// agentStatus.js
var db = require("./database"); // Allowed statuses to avoid mistakes


var VALID_STATUSES = ["IDLE", "RINGING", "ONCALL", "WRAPUP", "OFFLINE"];
/**
 * Ensures agent row exists, creates it if missing.
 */

function ensureAgent(extension) {
  var _ref, _ref2, rows;

  return regeneratorRuntime.async(function ensureAgent$(_context) {
    while (1) {
      switch (_context.prev = _context.next) {
        case 0:
          _context.next = 2;
          return regeneratorRuntime.awrap(db.query("SELECT extension FROM agent_status WHERE extension = ? LIMIT 1", [extension]));

        case 2:
          _ref = _context.sent;
          _ref2 = _slicedToArray(_ref, 1);
          rows = _ref2[0];

        case 5:
        case "end":
          return _context.stop();
      }
    }
  });
}
/**
 * Update agent status: IDLE, RINGING, ONCALL, BUSY, OFFLINE
 */


function updateAgentStatus(extension, status) {
  return regeneratorRuntime.async(function updateAgentStatus$(_context2) {
    while (1) {
      switch (_context2.prev = _context2.next) {
        case 0:
          _context2.prev = 0;

          if (VALID_STATUSES.includes(status)) {
            _context2.next = 4;
            break;
          }

          console.warn("\u26A0\uFE0F Invalid status \"".concat(status, "\" for agent ").concat(extension));
          return _context2.abrupt("return", false);

        case 4:
          _context2.next = 6;
          return regeneratorRuntime.awrap(ensureAgent(extension));

        case 6:
          if (!(status == "ONCALL")) {
            _context2.next = 11;
            break;
          }

          _context2.next = 9;
          return regeneratorRuntime.awrap(db.query("UPDATE agent_status \n       SET status = ?, last_call_time = NOW()\n       WHERE extension = ?", [status, extension]));

        case 9:
          _context2.next = 19;
          break;

        case 11:
          if (!(status == "WRAPUP")) {
            _context2.next = 16;
            break;
          }

          _context2.next = 14;
          return regeneratorRuntime.awrap(db.query("UPDATE agent_status \n       SET status = ?, last_update_time = NOW()\n       WHERE extension = ?", [status, extension]));

        case 14:
          _context2.next = 19;
          break;

        case 16:
          if (!(status == "RINGING")) {
            _context2.next = 19;
            break;
          }

          _context2.next = 19;
          return regeneratorRuntime.awrap(db.query("UPDATE agent_status \n       SET status = ?, last_update_time = NOW()\n       WHERE extension = ?", [status, extension]));

        case 19:
          // Update status
          console.log("\uD83D\uDC68\u200D\uD83D\uDCBC Agent ".concat(extension, " \u2192 ").concat(status));
          return _context2.abrupt("return", true);

        case 23:
          _context2.prev = 23;
          _context2.t0 = _context2["catch"](0);
          console.error("\u274C Agent status update failed (".concat(extension, " \u2192 ").concat(status, "):"), _context2.t0);
          return _context2.abrupt("return", false);

        case 27:
        case "end":
          return _context2.stop();
      }
    }
  }, null, null, [[0, 23]]);
}
/**
 * Fetch agent status
 */


function getAgentStatus(extension) {
  var _ref3, _ref4, rows;

  return regeneratorRuntime.async(function getAgentStatus$(_context3) {
    while (1) {
      switch (_context3.prev = _context3.next) {
        case 0:
          _context3.prev = 0;
          _context3.next = 3;
          return regeneratorRuntime.awrap(db.query("SELECT status,agent_id FROM agent_status WHERE extension = ? LIMIT 1", [extension]));

        case 3:
          _ref3 = _context3.sent;
          _ref4 = _slicedToArray(_ref3, 1);
          rows = _ref4[0];

          if (!(rows.length === 0)) {
            _context3.next = 8;
            break;
          }

          return _context3.abrupt("return", null);

        case 8:
          return _context3.abrupt("return", rows[0].status);

        case 11:
          _context3.prev = 11;
          _context3.t0 = _context3["catch"](0);
          console.error("\u274C Failed to fetch status for agent ".concat(extension, ":"), _context3.t0);
          return _context3.abrupt("return", null);

        case 15:
        case "end":
          return _context3.stop();
      }
    }
  }, null, null, [[0, 11]]);
}

function getAgent(extension) {
  var _ref5, _ref6, rows;

  return regeneratorRuntime.async(function getAgent$(_context4) {
    while (1) {
      switch (_context4.prev = _context4.next) {
        case 0:
          _context4.prev = 0;
          _context4.next = 3;
          return regeneratorRuntime.awrap(db.query("SELECT agent_id FROM agent_status WHERE extension = ? LIMIT 1", [extension]));

        case 3:
          _ref5 = _context4.sent;
          _ref6 = _slicedToArray(_ref5, 1);
          rows = _ref6[0];

          if (!(rows.length === 0)) {
            _context4.next = 8;
            break;
          }

          return _context4.abrupt("return", null);

        case 8:
          return _context4.abrupt("return", rows[0].agent_id);

        case 11:
          _context4.prev = 11;
          _context4.t0 = _context4["catch"](0);
          console.error("\u274C Failed to fetch agent for extension ".concat(extension, ":"), _context4.t0);
          return _context4.abrupt("return", null);

        case 15:
        case "end":
          return _context4.stop();
      }
    }
  }, null, null, [[0, 11]]);
}

module.exports = {
  updateAgentStatus: updateAgentStatus,
  getAgentStatus: getAgentStatus,
  getAgent: getAgent
};