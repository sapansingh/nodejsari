"use strict";

function _slicedToArray(arr, i) { return _arrayWithHoles(arr) || _iterableToArrayLimit(arr, i) || _nonIterableRest(); }

function _nonIterableRest() { throw new TypeError("Invalid attempt to destructure non-iterable instance"); }

function _iterableToArrayLimit(arr, i) { if (!(Symbol.iterator in Object(arr) || Object.prototype.toString.call(arr) === "[object Arguments]")) { return; } var _arr = []; var _n = true; var _d = false; var _e = undefined; try { for (var _i = arr[Symbol.iterator](), _s; !(_n = (_s = _i.next()).done); _n = true) { _arr.push(_s.value); if (i && _arr.length === i) break; } } catch (err) { _d = true; _e = err; } finally { try { if (!_n && _i["return"] != null) _i["return"](); } finally { if (_d) throw _e; } } return _arr; }

function _arrayWithHoles(arr) { if (Array.isArray(arr)) return arr; }

// waitingQueueService.js
module.exports = function (client) {
  var db = require("./database");

  var waitingQueue = require("./waitingQueue");

  var agentService = require("./agentService");

  var holdingBridge = require("./holdingBridge");

  function getAllQueues() {
    var _ref, _ref2, rows;

    return regeneratorRuntime.async(function getAllQueues$(_context) {
      while (1) {
        switch (_context.prev = _context.next) {
          case 0:
            _context.next = 2;
            return regeneratorRuntime.awrap(db.query("\n      SELECT queue_name, queue_assigned_process\n      FROM queues\n      WHERE queue_selected='Y'\n    "));

          case 2:
            _ref = _context.sent;
            _ref2 = _slicedToArray(_ref, 1);
            rows = _ref2[0];
            return _context.abrupt("return", rows);

          case 6:
          case "end":
            return _context.stop();
        }
      }
    });
  }

  function processWaitingQueue() {
    var queues, _iteratorNormalCompletion, _didIteratorError, _iteratorError, _iterator, _step, q, freeAgent;

    return regeneratorRuntime.async(function processWaitingQueue$(_context2) {
      while (1) {
        switch (_context2.prev = _context2.next) {
          case 0:
            _context2.prev = 0;
            _context2.next = 3;
            return regeneratorRuntime.awrap(getAllQueues());

          case 3:
            queues = _context2.sent;
            _iteratorNormalCompletion = true;
            _didIteratorError = false;
            _iteratorError = undefined;
            _context2.prev = 7;
            _iterator = queues[Symbol.iterator]();

          case 9:
            if (_iteratorNormalCompletion = (_step = _iterator.next()).done) {
              _context2.next = 21;
              break;
            }

            q = _step.value;
            _context2.next = 13;
            return regeneratorRuntime.awrap(agentService.getFreeAgent(q.queue_name));

          case 13:
            freeAgent = _context2.sent;

            if (freeAgent) {
              _context2.next = 16;
              break;
            }

            return _context2.abrupt("continue", 18);

          case 16:
            _context2.next = 18;
            return regeneratorRuntime.awrap(waitingQueue.assignWaitingCallToAgent(client, freeAgent, q.queue_assigned_process, q.queue_name));

          case 18:
            _iteratorNormalCompletion = true;
            _context2.next = 9;
            break;

          case 21:
            _context2.next = 27;
            break;

          case 23:
            _context2.prev = 23;
            _context2.t0 = _context2["catch"](7);
            _didIteratorError = true;
            _iteratorError = _context2.t0;

          case 27:
            _context2.prev = 27;
            _context2.prev = 28;

            if (!_iteratorNormalCompletion && _iterator["return"] != null) {
              _iterator["return"]();
            }

          case 30:
            _context2.prev = 30;

            if (!_didIteratorError) {
              _context2.next = 33;
              break;
            }

            throw _iteratorError;

          case 33:
            return _context2.finish(30);

          case 34:
            return _context2.finish(27);

          case 35:
            _context2.next = 40;
            break;

          case 37:
            _context2.prev = 37;
            _context2.t1 = _context2["catch"](0);
            console.error("❌ Queue service error:", _context2.t1);

          case 40:
          case "end":
            return _context2.stop();
        }
      }
    }, null, null, [[0, 37], [7, 23, 27, 35], [28,, 30, 34]]);
  }

  setInterval(processWaitingQueue, 5000);
  console.log("🚀 Waiting Queue Service started (polling every 5s)!");
};