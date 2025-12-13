"use strict";

function _slicedToArray(arr, i) { return _arrayWithHoles(arr) || _iterableToArrayLimit(arr, i) || _nonIterableRest(); }

function _nonIterableRest() { throw new TypeError("Invalid attempt to destructure non-iterable instance"); }

function _iterableToArrayLimit(arr, i) { if (!(Symbol.iterator in Object(arr) || Object.prototype.toString.call(arr) === "[object Arguments]")) { return; } var _arr = []; var _n = true; var _d = false; var _e = undefined; try { for (var _i = arr[Symbol.iterator](), _s; !(_n = (_s = _i.next()).done); _n = true) { _arr.push(_s.value); if (i && _arr.length === i) break; } } catch (err) { _d = true; _e = err; } finally { try { if (!_n && _i["return"] != null) _i["return"](); } finally { if (_d) throw _e; } } return _arr; }

function _arrayWithHoles(arr) { if (Array.isArray(arr)) return arr; }

// queue.js
var db = require("./database");

var waitingQueue = require("./waitingQueue");

var agentService = require("./agentService");

var _require = require("./config"),
    APP_NAME = _require.APP_NAME;

var _require2 = require("./agentStatus"),
    updateAgentStatus = _require2.updateAgentStatus;

var _require3 = require("./ariHelper"),
    originateToAgent = _require3.originateToAgent; // ------------------------
// Maps
// ------------------------


var agentDialMap = {}; // callerId → [agentChannelIds]

var agentToCallerMap = {}; // agentChannelId → callerId

module.exports = {
  agentDialMap: agentDialMap,
  agentToCallerMap: agentToCallerMap,
  dialQueueMembers: function dialQueueMembers(queueName, client, channel, CDR) {
    var _ref, _ref2, agents, _ref3, _ref4, process, agent, processes, originate;

    return regeneratorRuntime.async(function dialQueueMembers$(_context) {
      while (1) {
        switch (_context.prev = _context.next) {
          case 0:
            CDR.startNode("queue", queueName); // Check for free agents

            _context.next = 3;
            return regeneratorRuntime.awrap(db.query("SELECT * FROM agent_status WHERE FIND_IN_SET(?, REPLACE(assigned_queues, '-', ',')) AND status='IDLE' ORDER BY priority ASC", [queueName]));

          case 3:
            _ref = _context.sent;
            _ref2 = _slicedToArray(_ref, 1);
            agents = _ref2[0];
            _context.next = 8;
            return regeneratorRuntime.awrap(db.query("SELECT queue_assigned_process FROM queues WHERE queue_name = ?", [queueName]));

          case 8:
            _ref3 = _context.sent;
            _ref4 = _slicedToArray(_ref3, 1);
            process = _ref4[0];

            if (agents.length) {
              _context.next = 18;
              break;
            }

            console.log("\uD83D\uDCE5 No free agent \u2192 add caller to waiting queue/bridge");
            _context.next = 15;
            return regeneratorRuntime.awrap(waitingQueue.addWaitingCall({
              phone_number: channel.caller.number,
              process: process[0].queue_assigned_process,
              queue_name: queueName,
              channel: channel,
              call_uniqueid: channel.id,
              channel_name: channel.name,
              call_mode: "incoming",
              call_hit_referenceno: CDR.call_referenceno,
              server_ip: CDR.server_ip
            }, channel, client));

          case 15:
            CDR.traverse_path += ">WAIT";
            CDR.endNode("queue");
            return _context.abrupt("return");

          case 18:
            // Dial first free agent immediately
            agent = agents[0];
            _context.next = 21;
            return regeneratorRuntime.awrap(updateAgentStatus(agent.extension, "RINGING"));

          case 21:
            processes = process[0].queue_assigned_process;
            console.log("this priocess:-" + processes);
            _context.next = 25;
            return regeneratorRuntime.awrap(originateToAgent(client, agent.extension, APP_NAME, "agent,".concat(queueName, ",").concat(channel.id, ",").concat(channel.name, ",").concat(agent.extension, ",").concat(processes), channel.caller.number));

          case 25:
            originate = _context.sent;
            // Update bidirectional maps
            agentDialMap[channel.id] = agentDialMap[channel.id] || [];
            agentDialMap[channel.id].push(originate.id);
            agentToCallerMap[originate.id] = channel.id;
            CDR.endNode("queue");

          case 30:
          case "end":
            return _context.stop();
        }
      }
    });
  }
};