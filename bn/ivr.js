const db = require("./database");
const { sleep } = require("./utils");
const fs = require("fs");
const path = require("path");

// --------------------- LOGGING ---------------------
function log(message) {
  const logLine = `[${new Date().toISOString()}] ${message}`;
  console.log(logLine);
  fs.appendFileSync(path.join(__dirname, "callcenter.log"), logLine + "\n");
}

module.exports = {
  async handleIVR(ivrName, client, channel, CDR, routeHandler) {

    log(`Starting IVR: ${ivrName}`);
    CDR.startNode("ivr");

    let pressedDigit = null;
    let currentPlayback = null;
    let playbackStopped = false;

    // -----------------------------
    // STOP PLAYBACK WHEN DTMF COMES
    // -----------------------------
    channel.on("ChannelDtmfReceived", async (e) => {
      pressedDigit = e.digit;
      playbackStopped = true;
      log(`DTMF received during IVR: ${pressedDigit}`);

      // stop the playback immediately
      try {
        if (currentPlayback) {
          await currentPlayback.stop();
          log("Playback stopped successfully");
        }
      } catch (err) {
        log(`Playback stop error: ${err}`);
      }
    });

    // -----------------------------
    // GET IVR DATA
    // -----------------------------
    const ivrData = await db.query(`
      SELECT * FROM xpress_ivr xivr
      JOIN xpress_files xf ON xf.File_id=xivr.voice_file
      JOIN xpress_ivroption xi ON xi.ivr_id=xivr.ivr_id
      WHERE xivr.ivr_name=? AND option_num='0'
    `, [ivrName]);

    if (ivrData[0].length === 0) {
      log(`No IVR data found for ${ivrName}`);
      return;
    }

    const ivr = ivrData[0][0];
    log(`IVR File: ${ivr.File_Name}, Repeats: ${ivr.repeats}, Wait: ${ivr.seconds_to_wait}s`);

    // -----------------------------
    // PLAY IVR + WAIT FOR DIGITS
    // -----------------------------
    for (let i = 0; i < ivr.repeats; i++) {
      if (pressedDigit) break;

      log(`Playing IVR audio ${i + 1}/${ivr.repeats}: ${ivr.File_Name}`);
      currentPlayback = client.Playback();

      await channel.play(
        { media: `sound:ConVox/${ivr.File_Name}` },
        currentPlayback
      );

      // Poll for DTMF (200ms)
      for (let j = 0; j < ivr.seconds_to_wait * 5; j++) {
        if (pressedDigit || playbackStopped) break;
        await sleep(200);
      }

      if (pressedDigit) break;
    }

    CDR.endNode("ivr");

    // -----------------------------
    // NO DTMF → HANGUP
    // -----------------------------
    if (!pressedDigit) {
      log(`No DTMF received for IVR: ${ivrName} → Hanging up`);
      await channel.play({ media: "sound:invalid" });
      return channel.hangup();
    }

    // -----------------------------
    // PROCESS VALID OPTION
    // -----------------------------
    log(`DTMF pressed: ${pressedDigit} → Fetching option`);
    const res = await db.query(
      `SELECT * FROM xpress_ivroption WHERE ivr_id=? AND option_num=?`,
      [ivr.ivr_id, pressedDigit]
    );

    if (res[0].length === 0) {
      log(`Invalid IVR option for DTMF: ${pressedDigit} → Hanging up`);
      await channel.play({ media: "sound:invalid" });
      return channel.hangup();
    }

    const option = res[0][0];

    log(`IVR selection: ${pressedDigit} → Type: ${option.option_key}, Destination: ${option.destination}`);

    await routeHandler(option.option_key, option.destination);

    log(`IVR ${ivrName} handling completed for DTMF: ${pressedDigit}`);
  }
};
