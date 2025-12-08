"use strict";

// holdingBridge.js
var holdingBridges = {}; // bridgeId -> ARI bridge

var bridgeChannels = {}; // bridgeId -> array of channel objects

module.exports = {
  holdingBridges: holdingBridges,
  bridgeChannels: bridgeChannels,
  // Add caller into holding bridge + start MOH
  addChannelToBridge: function addChannelToBridge(bridgeId, channel, client) {
    var _this = this;

    var mohClass,
        _bridge,
        bridge,
        _args = arguments;

    return regeneratorRuntime.async(function addChannelToBridge$(_context) {
      while (1) {
        switch (_context.prev = _context.next) {
          case 0:
            mohClass = _args.length > 3 && _args[3] !== undefined ? _args[3] : "default";
            if (!bridgeChannels[bridgeId]) bridgeChannels[bridgeId] = [];
            bridgeChannels[bridgeId].push(channel); // Create ARI bridge if missing

            if (holdingBridges[bridgeId]) {
              _context.next = 9;
              break;
            }

            _bridge = client.Bridge();
            _context.next = 7;
            return regeneratorRuntime.awrap(_bridge.create({
              type: "mixing"
            }));

          case 7:
            holdingBridges[bridgeId] = _bridge;
            console.log("\uD83C\uDF9B Created holding bridge ".concat(bridgeId));

          case 9:
            bridge = holdingBridges[bridgeId]; // Add caller channel to ARI bridge

            _context.prev = 10;
            _context.next = 13;
            return regeneratorRuntime.awrap(bridge.addChannel({
              channel: channel.id
            }));

          case 13:
            console.log("\u2795 Added channel ".concat(channel.id, " to holding bridge ").concat(bridgeId));
            _context.next = 19;
            break;

          case 16:
            _context.prev = 16;
            _context.t0 = _context["catch"](10);
            console.error("\u274C Error adding channel ".concat(channel.id, " to bridge:"), _context.t0.message);

          case 19:
            _context.prev = 19;
            _context.next = 22;
            return regeneratorRuntime.awrap(channel.startMoh({
              mohClass: mohClass
            }));

          case 22:
            console.log("\uD83C\uDFB5 MOH started for ".concat(channel.id));
            _context.next = 28;
            break;

          case 25:
            _context.prev = 25;
            _context.t1 = _context["catch"](19);
            console.error("\u274C MOH failed on ".concat(channel.id, ":"), _context.t1.message);

          case 28:
            // Auto remove when caller hangs up
            channel.on("StasisEnd", function () {
              _this.removeChannel(bridgeId, channel.id);

              console.log("\uD83D\uDCF4 Caller ".concat(channel.id, " hung up (removed from holding bridge)"));
            });

          case 29:
          case "end":
            return _context.stop();
        }
      }
    }, null, null, [[10, 16], [19, 25]]);
  },
  // Remove channel from queue and return it
  getNextChannel: function getNextChannel(bridgeId) {
    if (!bridgeChannels[bridgeId] || bridgeChannels[bridgeId].length === 0) return null;
    return bridgeChannels[bridgeId].shift();
  },
  getChannels: function getChannels(bridgeId) {
    return bridgeChannels[bridgeId] || [];
  },
  removeChannel: function removeChannel(bridgeId, channelId) {
    if (!bridgeChannels[bridgeId]) return;
    bridgeChannels[bridgeId] = bridgeChannels[bridgeId].filter(function (c) {
      return c.id !== channelId;
    });
  },
  removeFromAriBridge: function removeFromAriBridge(bridgeId, channelId) {
    var bridge;
    return regeneratorRuntime.async(function removeFromAriBridge$(_context2) {
      while (1) {
        switch (_context2.prev = _context2.next) {
          case 0:
            _context2.prev = 0;
            bridge = holdingBridges[bridgeId];

            if (!bridge) {
              _context2.next = 5;
              break;
            }

            _context2.next = 5;
            return regeneratorRuntime.awrap(bridge.removeChannel({
              channel: channelId
            }));

          case 5:
            _context2.next = 10;
            break;

          case 7:
            _context2.prev = 7;
            _context2.t0 = _context2["catch"](0);
            console.error("\u274C Failed to remove ".concat(channelId, " from ARI bridge:"), _context2.t0.message);

          case 10:
          case "end":
            return _context2.stop();
        }
      }
    }, null, null, [[0, 7]]);
  },
  destroyBridge: function destroyBridge(bridgeId) {
    delete bridgeChannels[bridgeId];
    delete holdingBridges[bridgeId];
    console.log("\uD83D\uDDD1\uFE0F Destroyed holding bridge ".concat(bridgeId));
  }
};