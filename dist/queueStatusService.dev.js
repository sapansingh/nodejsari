"use strict";

// queueStatusService.js
var db = require("./database");

module.exports = {
  insertWaiting: function insertWaiting(data) {
    return regeneratorRuntime.async(function insertWaiting$(_context) {
      while (1) {
        switch (_context.prev = _context.next) {
          case 0:
            _context.next = 2;
            return regeneratorRuntime.awrap(db.query("\n      INSERT INTO queue_status\n      (process, queue_name, actionid, phone_number, called_time, status)\n      VALUES (?, ?, ?, ?, NOW(), 'WAITING')\n    ", [data.process, data.queue_name, data.call_uniqueid, data.phone_number]));

          case 2:
          case "end":
            return _context.stop();
        }
      }
    });
  },
  updateStatus: function updateStatus(callId, status) {
    return regeneratorRuntime.async(function updateStatus$(_context2) {
      while (1) {
        switch (_context2.prev = _context2.next) {
          case 0:
            _context2.next = 2;
            return regeneratorRuntime.awrap(db.query("\n      UPDATE queue_status\n      SET status=?\n      WHERE actionid=?\n    ", [status, callId]));

          case 2:
          case "end":
            return _context2.stop();
        }
      }
    });
  }
};