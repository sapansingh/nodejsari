// holdingBridge.js
const holdingBridges = {};      // bridgeId -> ARI bridge
const bridgeChannels = {};      // bridgeId -> array of channel objects

module.exports = {
  holdingBridges,
  bridgeChannels,

  // Add caller into holding bridge + start MOH
  async addChannelToBridge(bridgeId, channel, client, mohClass = "default") {
    if (!bridgeChannels[bridgeId]) bridgeChannels[bridgeId] = [];
    bridgeChannels[bridgeId].push(channel);

    // Create ARI bridge if missing
    if (!holdingBridges[bridgeId]) {
      const bridge = client.Bridge();
      await bridge.create({ type: "mixing" });
      holdingBridges[bridgeId] = bridge;
      console.log(`🎛 Created holding bridge ${bridgeId}`);
    }

    const bridge = holdingBridges[bridgeId];

    // Add caller channel to ARI bridge
    try {
      await bridge.addChannel({ channel: channel.id });
      console.log(`➕ Added channel ${channel.id} to holding bridge ${bridgeId}`);
    } catch (err) {
      console.error(`❌ Error adding channel ${channel.id} to bridge:`, err.message);
    }

    // Start MOH
    try {
      await channel.startMoh({ mohClass });
      console.log(`🎵 MOH started for ${channel.id}`);
    } catch (err) {
      console.error(`❌ MOH failed on ${channel.id}:`, err.message);
    }

    // Auto remove when caller hangs up
    channel.on("StasisEnd", () => {
      this.removeChannel(bridgeId, channel.id);
      console.log(`📴 Caller ${channel.id} hung up (removed from holding bridge)`);
    });
  },

  // Remove channel from queue and return it
  getNextChannel(bridgeId) {
    if (!bridgeChannels[bridgeId] || bridgeChannels[bridgeId].length === 0)
      return null;

    return bridgeChannels[bridgeId].shift();
  },

  getChannels(bridgeId) {
    return bridgeChannels[bridgeId] || [];
  },

  removeChannel(bridgeId, channelId) {
    if (!bridgeChannels[bridgeId]) return;
    bridgeChannels[bridgeId] = bridgeChannels[bridgeId].filter(c => c.id !== channelId);
  },

  async removeFromAriBridge(bridgeId, channelId) {
    try {
      const bridge = holdingBridges[bridgeId];
      if (bridge) await bridge.removeChannel({ channel: channelId });
    } catch (err) {
      console.error(`❌ Failed to remove ${channelId} from ARI bridge:`, err.message);
    }
  },

  destroyBridge(bridgeId) {
    delete bridgeChannels[bridgeId];
    delete holdingBridges[bridgeId];
    console.log(`🗑️ Destroyed holding bridge ${bridgeId}`);
  }
};
