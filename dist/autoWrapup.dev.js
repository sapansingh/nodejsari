"use strict";

var db = require("./database");

var updateAgentStatus = function updateAgentStatus() {
  var query;
  return regeneratorRuntime.async(function updateAgentStatus$(_context) {
    while (1) {
      switch (_context.prev = _context.next) {
        case 0:
          query = "\n  UPDATE agent_status AS s\nJOIN agent_details AS d \n  ON d.agent_id = s.agent_id\nSET s.status = 'IDLE'\nWHERE d.auto_wrapup_clean = 'Y' AND s.status='WRAPUP'\n  AND s.last_call_time <= NOW() - INTERVAL 10 SECOND;\n\n  ";
          _context.prev = 1;
          _context.next = 4;
          return regeneratorRuntime.awrap(db.query(query));

        case 4:
          console.log("Agent status updated to IDLE");
          _context.next = 10;
          break;

        case 7:
          _context.prev = 7;
          _context.t0 = _context["catch"](1);
          console.error("Error updating agent status:", _context.t0);

        case 10:
        case "end":
          return _context.stop();
      }
    }
  }, null, null, [[1, 7]]);
};

var startAutoWrapup = function startAutoWrapup() {
  // run immediately
  updateAgentStatus(); // run every 10 seconds

  return setInterval(updateAgentStatus, 10000);
};

module.exports = {
  startAutoWrapup: startAutoWrapup
};