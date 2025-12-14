"use strict";

// --------------------------------------------------
// agentLogService.js — FINAL
// --------------------------------------------------
var db = require("./database");

module.exports = {
  // --------------------------------------------------
  // Caller enters queue (WAITING)
  // --------------------------------------------------
  insertWaitingLog: function insertWaitingLog(data) {
    return regeneratorRuntime.async(function insertWaitingLog$(_context) {
      while (1) {
        switch (_context.prev = _context.next) {
          case 0:
            _context.next = 2;
            return regeneratorRuntime.awrap(db.query("\n      INSERT INTO agent_log_buffer\n      (queue_name, phone_number, process,\n       wait_epoch, status,\n       call_uniqueid, call_mode,\n       entry_date, server_ip)\n      VALUES (?, ?, ?,\n              UNIX_TIMESTAMP(), 'WAITING',\n              ?, ?,\n              NOW(), ?)\n    ", [data.queue_name, data.phone_number, data.process, data.call_uniqueid, data.call_mode || 'incoming', data.server_ip || '192.168.29.72']));

          case 2:
          case "end":
            return _context.stop();
        }
      }
    });
  },
  // --------------------------------------------------
  // Agent is ringing
  // --------------------------------------------------
  markRinging: function markRinging(callId, agentExt) {
    return regeneratorRuntime.async(function markRinging$(_context2) {
      while (1) {
        switch (_context2.prev = _context2.next) {
          case 0:
            _context2.next = 2;
            return regeneratorRuntime.awrap(db.query("\n      UPDATE agent_log_buffer\n      SET agent_id=?,\n          extension=?,\n          status='RINGING'\n      WHERE call_uniqueid=? AND islive=1\n    ", [agentExt, agentExt, callId]));

          case 2:
          case "end":
            return _context2.stop();
        }
      }
    });
  },
  // --------------------------------------------------
  // Agent answered
  // --------------------------------------------------
  markAnswered: function markAnswered(callId) {
    return regeneratorRuntime.async(function markAnswered$(_context3) {
      while (1) {
        switch (_context3.prev = _context3.next) {
          case 0:
            _context3.next = 2;
            return regeneratorRuntime.awrap(db.query("\n      UPDATE agent_log_buffer\n      SET talk_epoch=UNIX_TIMESTAMP(),\n          status='INCALL'\n      WHERE call_uniqueid=? AND islive=1\n    ", [callId]));

          case 2:
          case "end":
            return _context3.stop();
        }
      }
    });
  },
  // --------------------------------------------------
  // Caller abandoned while waiting
  // --------------------------------------------------
  markAbandoned: function markAbandoned(callId) {
    return regeneratorRuntime.async(function markAbandoned$(_context4) {
      while (1) {
        switch (_context4.prev = _context4.next) {
          case 0:
            _context4.next = 2;
            return regeneratorRuntime.awrap(db.query("\n      UPDATE agent_log_buffer\n      SET dispo_epoch=UNIX_TIMESTAMP(),\n          wait_sec=UNIX_TIMESTAMP()-wait_epoch,\n          status='ABANDONED',\n          completed_by='caller'\n      WHERE call_uniqueid=? AND islive=1\n    ", [callId]));

          case 2:
          case "end":
            return _context4.stop();
        }
      }
    });
  },
  // --------------------------------------------------
  // Agent did not answer
  // --------------------------------------------------
  markNoAnswer: function markNoAnswer(callId, agentExt) {
    return regeneratorRuntime.async(function markNoAnswer$(_context5) {
      while (1) {
        switch (_context5.prev = _context5.next) {
          case 0:
            _context5.next = 2;
            return regeneratorRuntime.awrap(db.query("\n      UPDATE agent_log_buffer\n      SET dispo_epoch=UNIX_TIMESTAMP(),\n          status='NOANSWER',\n          completed_by='agent',\n          agent_id=?,\n          extension=?\n      WHERE call_uniqueid=? AND islive=1\n    ", [agentExt, agentExt, callId]));

          case 2:
          case "end":
            return _context5.stop();
        }
      }
    });
  },
  // --------------------------------------------------
  // Normal call completion
  // --------------------------------------------------
  completeCall: function completeCall(callId, completedBy, cause) {
    return regeneratorRuntime.async(function completeCall$(_context6) {
      while (1) {
        switch (_context6.prev = _context6.next) {
          case 0:
            _context6.next = 2;
            return regeneratorRuntime.awrap(db.query("\n      UPDATE agent_log_buffer\n      SET dispo_epoch=UNIX_TIMESTAMP(),\n          talk_sec=IF(talk_epoch>0,\n                      UNIX_TIMESTAMP()-talk_epoch,\n                      0),\n          status='COMPLETED',\n          completed_by=?,\n          hangup_cause=?\n      WHERE call_uniqueid=? AND islive=1\n    ", [completedBy, cause || '', callId]));

          case 2:
          case "end":
            return _context6.stop();
        }
      }
    });
  }
};