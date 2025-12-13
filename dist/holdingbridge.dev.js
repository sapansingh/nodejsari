"use strict";

/* ------------------------------------------------------------------
   HOLDING BRIDGE MANAGER
   Updated for one bridge per caller (isolated, no audio leaks)
------------------------------------------------------------------ */
var holdingBridges = {}; // bridgeId → ARI bridge instance

var bridgeChannels = {}; // bridgeId → array of channel objects

module.exports = {
  holdingBridges: holdingBridges,
  bridgeChannels: bridgeChannels,

  /* ------------------------------------------------------------------
     ADD CALLER → PRIVATE HOLDING BRIDGE (with MOH)
     bridgeId should be unique per caller (e.g., call_hit_referenceno)
  ------------------------------------------------------------------ */
  addChannelToBridge: function addChannelToBridge(callData, channel, client) {
    var _this = this;

    var mohClass,
        bridgeId,
        _bridge,
        bridge,
        _args2 = arguments;

    return regeneratorRuntime.async(function addChannelToBridge$(_context2) {
      while (1) {
        switch (_context2.prev = _context2.next) {
          case 0:
            mohClass = _args2.length > 3 && _args2[3] !== undefined ? _args2[3] : "default";
            bridgeId = callData.call_hit_referenceno; // unique per caller
            // Initialize channel array

            if (!bridgeChannels[bridgeId]) bridgeChannels[bridgeId] = [];
            bridgeChannels[bridgeId].push(channel); // Create private bridge if it doesn't exist

            if (holdingBridges[bridgeId]) {
              _context2.next = 17;
              break;
            }

            _context2.prev = 5;
            _bridge = client.Bridge();
            _context2.next = 9;
            return regeneratorRuntime.awrap(_bridge.create({
              type: "mixing"
            }));

          case 9:
            holdingBridges[bridgeId] = _bridge;
            console.log("\uD83C\uDF9B Created private bridge ".concat(bridgeId));
            _context2.next = 17;
            break;

          case 13:
            _context2.prev = 13;
            _context2.t0 = _context2["catch"](5);
            console.error("\u274C Failed to create bridge ".concat(bridgeId, ":"), _context2.t0.message);
            return _context2.abrupt("return");

          case 17:
            bridge = holdingBridges[bridgeId]; // Add caller channel to bridge (muted + deaf for isolation)

            _context2.prev = 18;
            _context2.next = 21;
            return regeneratorRuntime.awrap(bridge.addChannel({
              channel: channel.id,
              muted: true,
              deaf: true
            }));

          case 21:
            console.log("\u2795 Added ".concat(channel.id, " \u2192 private bridge ").concat(bridgeId));
            _context2.next = 27;
            break;

          case 24:
            _context2.prev = 24;
            _context2.t1 = _context2["catch"](18);
            console.error("\u274C Could not add channel ".concat(channel.id, " to bridge ").concat(bridgeId, ":"), _context2.t1.message);

          case 27:
            _context2.prev = 27;
            _context2.next = 30;
            return regeneratorRuntime.awrap(channel.startMoh({
              mohClass: mohClass
            }));

          case 30:
            console.log("\uD83C\uDFB5 MOH started for ".concat(channel.id));
            _context2.next = 36;
            break;

          case 33:
            _context2.prev = 33;
            _context2.t2 = _context2["catch"](27);
            console.error("\u274C MOH failed on ".concat(channel.id, ":"), _context2.t2.message);

          case 36:
            // Auto cleanup when caller hangs up
            channel.on("StasisEnd", function _callee() {
              return regeneratorRuntime.async(function _callee$(_context) {
                while (1) {
                  switch (_context.prev = _context.next) {
                    case 0:
                      _context.next = 2;
                      return regeneratorRuntime.awrap(_this.removeFromAriBridge(bridgeId, channel.id));

                    case 2:
                      _this.removeChannel(bridgeId, channel.id);

                      _this.destroyBridgeIfEmpty(bridgeId);

                      console.log("\uD83D\uDCF4 Caller ".concat(channel.id, " hung up \u2192 private bridge ").concat(bridgeId, " cleaned"));

                    case 5:
                    case "end":
                      return _context.stop();
                  }
                }
              });
            });

          case 37:
          case "end":
            return _context2.stop();
        }
      }
    }, null, null, [[5, 13], [18, 24], [27, 33]]);
  },

  /* ------------------------------------------------------------------
     Get next channel FIFO — used when assigning caller to agent
  ------------------------------------------------------------------ */
  getNextChannel: function getNextChannel(bridgeId) {
    if (!bridgeChannels[bridgeId] || bridgeChannels[bridgeId].length === 0) return null;
    return bridgeChannels[bridgeId].shift();
  },

  /* ------------------------------------------------------------------
     Get all channels from holding bridge (for debugging)
  ------------------------------------------------------------------ */
  getChannels: function getChannels(bridgeId) {
    return bridgeChannels[bridgeId] || [];
  },

  /* ------------------------------------------------------------------
     Remove channel by ID (internal cleanup)
  ------------------------------------------------------------------ */
  removeChannel: function removeChannel(bridgeId, channelId) {
    if (!bridgeChannels[bridgeId]) return;
    bridgeChannels[bridgeId] = bridgeChannels[bridgeId].filter(function (ch) {
      return ch.id !== channelId;
    });
  },

  /* ------------------------------------------------------------------
     Remove channel from ARI BRIDGE only
  ------------------------------------------------------------------ */
  removeFromAriBridge: function removeFromAriBridge(bridgeId, channelId) {
    var bridge;
    return regeneratorRuntime.async(function removeFromAriBridge$(_context3) {
      while (1) {
        switch (_context3.prev = _context3.next) {
          case 0:
            _context3.prev = 0;
            bridge = holdingBridges[bridgeId];

            if (!bridge) {
              _context3.next = 6;
              break;
            }

            _context3.next = 5;
            return regeneratorRuntime.awrap(bridge.removeChannel({
              channel: channelId
            }));

          case 5:
            console.log("\u2796 Removed ".concat(channelId, " from private bridge ").concat(bridgeId));

          case 6:
            _context3.next = 11;
            break;

          case 8:
            _context3.prev = 8;
            _context3.t0 = _context3["catch"](0);
            console.error("\u274C Failed removing ".concat(channelId, " from bridge ").concat(bridgeId, ":"), _context3.t0.message);

          case 11:
          case "end":
            return _context3.stop();
        }
      }
    }, null, null, [[0, 8]]);
  },

  /* ------------------------------------------------------------------
     DESTROY an entire holding bridge
  ------------------------------------------------------------------ */
  destroyBridge: function destroyBridge(bridgeId) {
    delete bridgeChannels[bridgeId];
    delete holdingBridges[bridgeId];
    console.log("\uD83D\uDDD1\uFE0F Destroyed private bridge ".concat(bridgeId));
  },

  /* ------------------------------------------------------------------
     DESTROY bridge if no channels left
  ------------------------------------------------------------------ */
  destroyBridgeIfEmpty: function destroyBridgeIfEmpty(bridgeId) {
    if (!bridgeChannels[bridgeId] || bridgeChannels[bridgeId].length === 0) {
      this.destroyBridge(bridgeId);
    }
  }
};