"use strict";

var db = require("./database");

module.exports = {
  dialProcessAgent: function dialProcessAgent(processName, client, channel, CDR) {
    var agent;
    return regeneratorRuntime.async(function dialProcessAgent$(_context) {
      while (1) {
        switch (_context.prev = _context.next) {
          case 0:
            console.log("🔍 Checking free agent for process:", processName);
            _context.prev = 1;
            _context.next = 4;
            return regeneratorRuntime.awrap(db.query("SELECT * FROM agent_status WHERE process=? AND status='IDLE' AND call_mode IN('processmode','incoming') LIMIT 1", [processName]));

          case 4:
            agent = _context.sent;

            if (agent.length) {
              _context.next = 12;
              break;
            }

            console.log("⏳ No agent free → waiting..."); // Play waiting audio

            _context.next = 9;
            return regeneratorRuntime.awrap(channel.play({
              media: "sound:queue-youarenext"
            }));

          case 9:
            _context.next = 11;
            return regeneratorRuntime.awrap(new Promise(function (resolve) {
              return setTimeout(resolve, 3000);
            }));

          case 11:
            return _context.abrupt("return", this.dialProcessAgent(processName, client, channel, CDR));

          case 12:
            agent = agent[0];
            console.log("📞 Routing call to PJSIP agent:", agent.agent_id);
            CDR.startNode("process-agent"); // Mark agent busy

            _context.next = 17;
            return regeneratorRuntime.awrap(db.query("UPDATE agent_status SET status='BUSY', last_call=? WHERE agent_id=?", [Date.now(), agent.agent_id]));

          case 17:
            _context.next = 19;
            return regeneratorRuntime.awrap(channel.originate({
              endpoint: "PJSIP/".concat(agent.sip),
              // <─ PJSIP version
              app: "callcenter-app",
              callerId: channel.caller.number
            }));

          case 19:
            CDR.endNode("process-agent");
            return _context.abrupt("return", true);

          case 23:
            _context.prev = 23;
            _context.t0 = _context["catch"](1);
            console.error("❌ Process Queue Error:", _context.t0);
            return _context.abrupt("return", false);

          case 27:
          case "end":
            return _context.stop();
        }
      }
    }, null, this, [[1, 23]]);
  }
};