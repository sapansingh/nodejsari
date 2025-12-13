"use strict";

// call_drop.js
var db = require("./database");
/**
 * Insert call drop record into queue_status
 * status: ANSWERED | ABANDONED | MISSED
 */


function queue_call_drop(_ref) {
  var process, queue_name, phone_number, status;
  return regeneratorRuntime.async(function queue_call_drop$(_context) {
    while (1) {
      switch (_context.prev = _context.next) {
        case 0:
          process = _ref.process, queue_name = _ref.queue_name, phone_number = _ref.phone_number, status = _ref.status;
          _context.prev = 1;
          _context.next = 4;
          return regeneratorRuntime.awrap(db.query("INSERT INTO queue_status\n      (process, queue_name, actionid, phone_number, called_time, status)\n      VALUES (?, ?, ?, ?, NOW(), ?)", [process, queue_name, phone_number, status]));

        case 4:
          _context.next = 9;
          break;

        case 6:
          _context.prev = 6;
          _context.t0 = _context["catch"](1);
          console.log("❌ queue_call_drop error:", _context.t0);

        case 9:
        case "end":
          return _context.stop();
      }
    }
  }, null, null, [[1, 6]]);
}

module.exports = {
  queue_call_drop: queue_call_drop
};