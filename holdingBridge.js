/* ------------------------------------------------------------------
   HOLDING BRIDGE MANAGER
   Updated for one bridge per caller (isolated, no audio leaks)
------------------------------------------------------------------ */

const holdingBridges = {};   // bridgeId → ARI bridge instance
const bridgeChannels = {};   // bridgeId → array of channel objects

module.exports = {
  holdingBridges,
  bridgeChannels,

  /* ------------------------------------------------------------------
     ADD CALLER → PRIVATE HOLDING BRIDGE (with MOH)
     bridgeId should be unique per caller (e.g., call_hit_referenceno)
  ------------------------------------------------------------------ */
  async addChannelToBridge(callData, channel, client, mohClass = "default") {
    const bridgeId = callData.call_hit_referenceno; // unique per caller

    // Initialize channel array
    if (!bridgeChannels[bridgeId]) bridgeChannels[bridgeId] = [];
    bridgeChannels[bridgeId].push(channel);

    // Create private bridge if it doesn't exist
    if (!holdingBridges[bridgeId]) {
      try {
        const bridge = client.Bridge();
        await bridge.create({ type: "mixing" });
        holdingBridges[bridgeId] = bridge;
        console.log(`🎛 Created private bridge ${bridgeId}`);
      } catch (err) {
        console.error(`❌ Failed to create bridge ${bridgeId}:`, err.message);
        return;
      }
    }

    const bridge = holdingBridges[bridgeId];

    // Add caller channel to bridge (muted + deaf for isolation)
    try {
      await bridge.addChannel({ channel: channel.id, muted: true, deaf: true });
      console.log(`➕ Added ${channel.id} → private bridge ${bridgeId}`);
    } catch (err) {
      console.error(`❌ Could not add channel ${channel.id} to bridge ${bridgeId}:`, err.message);
    }

    // Start MOH for caller individually
    try {
      await channel.startMoh({ mohClass });
      console.log(`🎵 MOH started for ${channel.id}`);
    } catch (err) {
      console.error(`❌ MOH failed on ${channel.id}:`, err.message);
    }

    // Auto cleanup when caller hangs up
    channel.on("StasisEnd", async () => {
      await this.removeFromAriBridge(bridgeId, channel.id);
      this.removeChannel(bridgeId, channel.id);
      this.destroyBridgeIfEmpty(bridgeId);
      console.log(`📴 Caller ${channel.id} hung up → private bridge ${bridgeId} cleaned`);
    });
  },

  /* ------------------------------------------------------------------
     Get next channel FIFO — used when assigning caller to agent
  ------------------------------------------------------------------ */
  getNextChannel(bridgeId) {
    if (!bridgeChannels[bridgeId] || bridgeChannels[bridgeId].length === 0) return null;
    return bridgeChannels[bridgeId].shift();
  },

  /* ------------------------------------------------------------------
     Get all channels from holding bridge (for debugging)
  ------------------------------------------------------------------ */
  getChannels(bridgeId) {
    return bridgeChannels[bridgeId] || [];
  },

  /* ------------------------------------------------------------------
     Remove channel by ID (internal cleanup)
  ------------------------------------------------------------------ */
  removeChannel(bridgeId, channelId) {
    if (!bridgeChannels[bridgeId]) return;
    bridgeChannels[bridgeId] = bridgeChannels[bridgeId].filter(ch => ch.id !== channelId);
  },

  /* ------------------------------------------------------------------
     Remove channel from ARI BRIDGE only
  ------------------------------------------------------------------ */
  async removeFromAriBridge(bridgeId, channelId) {
    try {
      const bridge = holdingBridges[bridgeId];
      if (bridge) {
        await bridge.removeChannel({ channel: channelId });
        console.log(`➖ Removed ${channelId} from private bridge ${bridgeId}`);
      }
    } catch (err) {
      console.error(`❌ Failed removing ${channelId} from bridge ${bridgeId}:`, err.message);
    }
  },

  /* ------------------------------------------------------------------
     DESTROY an entire holding bridge
  ------------------------------------------------------------------ */
  destroyBridge(bridgeId) {
    delete bridgeChannels[bridgeId];
    delete holdingBridges[bridgeId];
    console.log(`🗑️ Destroyed private bridge ${bridgeId}`);
  },

  /* ------------------------------------------------------------------
     DESTROY bridge if no channels left
  ------------------------------------------------------------------ */
  destroyBridgeIfEmpty(bridgeId) {
    if (!bridgeChannels[bridgeId] || bridgeChannels[bridgeId].length === 0) {
      this.destroyBridge(bridgeId);
    }
  }
};
