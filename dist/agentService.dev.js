"use strict";

function _slicedToArray(arr, i) { return _arrayWithHoles(arr) || _iterableToArrayLimit(arr, i) || _nonIterableRest(); }

function _nonIterableRest() { throw new TypeError("Invalid attempt to destructure non-iterable instance"); }

function _iterableToArrayLimit(arr, i) { if (!(Symbol.iterator in Object(arr) || Object.prototype.toString.call(arr) === "[object Arguments]")) { return; } var _arr = []; var _n = true; var _d = false; var _e = undefined; try { for (var _i = arr[Symbol.iterator](), _s; !(_n = (_s = _i.next()).done); _n = true) { _arr.push(_s.value); if (i && _arr.length === i) break; } } catch (err) { _d = true; _e = err; } finally { try { if (!_n && _i["return"] != null) _i["return"](); } finally { if (_d) throw _e; } } return _arr; }

function _arrayWithHoles(arr) { if (Array.isArray(arr)) return arr; }

// agentService.js
var db = require("./database");

function getFreeAgent(queueName) {
  var _ref, _ref2, rows;

  return regeneratorRuntime.async(function getFreeAgent$(_context) {
    while (1) {
      switch (_context.prev = _context.next) {
        case 0:
          _context.next = 2;
          return regeneratorRuntime.awrap(db.query("SELECT * FROM agent_status \n     WHERE FIND_IN_SET(?, REPLACE(assigned_queues, '-', ',')) \n       AND status = 'IDLE' \n     ORDER BY priority ASC LIMIT 1", [queueName]));

        case 2:
          _ref = _context.sent;
          _ref2 = _slicedToArray(_ref, 1);
          rows = _ref2[0];
          return _context.abrupt("return", rows.length ? rows[0] : null);

        case 6:
        case "end":
          return _context.stop();
      }
    }
  });
}

function markAgentBusy(agentId) {
  return regeneratorRuntime.async(function markAgentBusy$(_context2) {
    while (1) {
      switch (_context2.prev = _context2.next) {
        case 0:
          _context2.next = 2;
          return regeneratorRuntime.awrap(db.query("UPDATE agent_status SET status='RINGING', last_update_time=NOW() WHERE extension=?", [agentId]));

        case 2:
        case "end":
          return _context2.stop();
      }
    }
  });
}

module.exports = {
  getFreeAgent: getFreeAgent,
  markAgentBusy: markAgentBusy
};