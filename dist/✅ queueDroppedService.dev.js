"use strict";

// queueDroppedService.js
var db = require("./database");

module.exports = {
  insertDrop: function insertDrop(data) {
    return regeneratorRuntime.async(function insertDrop$(_context) {
      while (1) {
        switch (_context.prev = _context.next) {
          case 0:
            _context.next = 2;
            return regeneratorRuntime.awrap(db.query("\n      INSERT INTO queue_dropped_calls\n      (process, queue_name, phone_number,\n       entry_time, end_time, reason,\n       call_hit_referenceno, agent_id)\n      VALUES (?, ?, ?, ?, NOW(), ?, ?, ?)\n    ", [data.process, data.queue_name, data.phone_number, data.entry_time || new Date(), data.reason, data.call_hit_referenceno || "", data.agent_id || null]));

          case 2:
          case "end":
            return _context.stop();
        }
      }
    });
  }
};