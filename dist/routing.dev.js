"use strict";

module.exports = function (client, channel, CDR, ivr, queue) {
  return function routeHandler(type, value) {
    return regeneratorRuntime.async(function routeHandler$(_context) {
      while (1) {
        switch (_context.prev = _context.next) {
          case 0:
            CDR.startNode(type);
            _context.t0 = type;
            _context.next = _context.t0 === "ivr" ? 4 : _context.t0 === "queue" ? 7 : _context.t0 === "extension" ? 10 : _context.t0 === "callforward" ? 13 : _context.t0 === "voicemail" ? 16 : _context.t0 === "play" ? 23 : _context.t0 === "sms" ? 26 : _context.t0 === "callback" ? 28 : _context.t0 === "ip" ? 30 : _context.t0 === "process" ? 33 : _context.t0 === "complete" ? 37 : 42;
            break;

          case 4:
            _context.next = 6;
            return regeneratorRuntime.awrap(ivr.handleIVR(value, client, channel, CDR, routeHandler));

          case 6:
            return _context.abrupt("break", 46);

          case 7:
            _context.next = 9;
            return regeneratorRuntime.awrap(queue.dialQueueMembers(value, client, channel, CDR));

          case 9:
            return _context.abrupt("break", 46);

          case 10:
            _context.next = 12;
            return regeneratorRuntime.awrap(channel.originate({
              endpoint: "SIP/".concat(value),
              app: "callcenter-app"
            }));

          case 12:
            return _context.abrupt("break", 46);

          case 13:
            _context.next = 15;
            return regeneratorRuntime.awrap(channel.originate({
              endpoint: "SIP/".concat(value),
              app: "callcenter-app"
            }));

          case 15:
            return _context.abrupt("break", 46);

          case 16:
            _context.next = 18;
            return regeneratorRuntime.awrap(channel.play({
              media: "sound:beep"
            }));

          case 18:
            CDR.startNode("voicemail");
            _context.next = 21;
            return regeneratorRuntime.awrap(channel.record({
              name: "vm_".concat(Date.now()),
              format: "wav",
              maxDurationSeconds: 120
            }));

          case 21:
            CDR.endNode("voicemail");
            return _context.abrupt("break", 46);

          case 23:
            _context.next = 25;
            return regeneratorRuntime.awrap(channel.play({
              media: "sound:ConVox/".concat(value)
            }));

          case 25:
            return _context.abrupt("break", 46);

          case 26:
            console.log("SMS Sent:", value);
            return _context.abrupt("break", 46);

          case 28:
            console.log("Callback stored");
            return _context.abrupt("break", 46);

          case 30:
            _context.next = 32;
            return regeneratorRuntime.awrap(channel.originate({
              endpoint: "SIP/".concat(value),
              app: "callcenter-app"
            }));

          case 32:
            return _context.abrupt("break", 46);

          case 33:
            CDR.process = value;
            _context.next = 36;
            return regeneratorRuntime.awrap(queue.dialProcessAgent(value, client, channel, CDR));

          case 36:
            return _context.abrupt("break", 46);

          case 37:
            _context.next = 39;
            return regeneratorRuntime.awrap(channel.play({
              media: "sound:goodbye"
            }));

          case 39:
            _context.next = 41;
            return regeneratorRuntime.awrap(channel.hangup());

          case 41:
            return _context.abrupt("break", 46);

          case 42:
            _context.next = 44;
            return regeneratorRuntime.awrap(channel.play({
              media: "sound:invalid"
            }));

          case 44:
            _context.next = 46;
            return regeneratorRuntime.awrap(channel.hangup());

          case 46:
            CDR.endNode(type);

          case 47:
          case "end":
            return _context.stop();
        }
      }
    });
  };
};