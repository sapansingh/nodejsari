const ari = require('ari-client');
const db = require('./Database');

const ARI_URL = 'http://192.168.29.72:8088';
const USERNAME = 'asterisk';
const PASSWORD = 'asterisk';
const APP_NAME = 'callcenter-app';

ari.connect(ARI_URL, USERNAME, PASSWORD).then(client => {

  // ---------------------- CDR SAVE ----------------------
  async function saveCDR(channel, reason = "completed") {
    try {
      await db.query(
        `INSERT INTO xpress_cdr 
        (caller, callee, start_time, end_time, hangup_reason) 
         VALUES (?,?,?,?,?)`,
        [
          channel.caller.number,
          channel.dialplan.exten,
          new Date(channel.creationtime),
          new Date(),
          reason
        ]
      );
      console.log("CDR Saved.");
    } catch (err) {
      console.log("CDR Save Failed:", err);
    }
  }

  // ---------------------- QUEUE LOGIC ----------------------
  async function dialQueueMembers(queueName, client, bridge, channel) {
    console.log("Queue: Ringing agents...");

    const agents = await db.query(
      `SELECT agent_extension FROM xpress_queue_members WHERE queue_name=?`,
      [queueName]
    );

    for (let row of agents.rows) {
      const ext = row.agent_extension;
      console.log("Dial agent:", ext);

      try {
        let chan = await client.channels.originate({
          endpoint: `SIP/${ext}`,
          app: APP_NAME,
          appArgs: "agent"
        });

        // Add agent to bridge
        chan.on('StasisStart', async (ev, agChannel) => {
          console.log("Agent answered:", agChannel.name);
          await bridge.addChannel({ channel: agChannel.id });
        });

      } catch (err) {
        console.log(`Agent ${ext} no response`);
      }
    }
  }

  // ---------------------- IVR HANDLER ----------------------
  async function handleIVR(ivrName, channel, client) {

    let pressedDigit = null;

    channel.on('ChannelDtmfReceived', (dtmfEvent) => {
      pressedDigit = dtmfEvent.digit;
      console.log("IVR Pressed:", pressedDigit);
    });

    const ivrData = await db.query(`
         SELECT * FROM xpress_ivr xivr 
         JOIN xpress_files xf ON xf.File_id=xivr.voice_file 
         JOIN xpress_ivroption xi ON xi.ivr_id=xivr.ivr_id 
         WHERE xivr.ivr_name=? AND option_num='0'
    `, [ivrName]);

    if (ivrData.rows.length === 0) return;

    const ivr = ivrData.rows[0];
    const mainivr = ivr.File_Name;
    const repeatCount = ivr.repeats;
    const seconds_to_wait = ivr.seconds_to_wait;
    const ivr_id = ivr.ivr_id;

    const playFile = () => {
      return new Promise(resolve => {
        const pb = client.Playback();
        pb.on('PlaybackFinished', () => resolve("done"));
        channel.play({ media: `sound:ConVox/${mainivr}` }, pb);
      });
    };

    for (let i = 0; i < repeatCount; i++) {
      if (pressedDigit) break;

      await Promise.race([
        playFile(),
        new Promise(resolve => {
          let timer = setInterval(() => {
            if (pressedDigit) {
              clearInterval(timer);
              resolve("dtmf");
            }
          }, 200);
        })
      ]);
    }

    if (!pressedDigit) {
      await channel.play({ media: "sound:invalid" });
      await channel.hangup();
      return;
    }

    const optionRes = await db.query(
      `SELECT * FROM xpress_ivroption WHERE ivr_id=? AND option_num=?`,
      [ivr_id, pressedDigit]
    );

    if (optionRes.rows.length === 0) {
      await channel.play({ media: "sound:invalid" });
      await channel.hangup();
      return;
    }

    await handleRouting(optionRes.rows[0].option_key, optionRes.rows[0].destination, channel, client);
  }

  // ---------------------- UNIVERSAL ROUTING ----------------------
  async function handleRouting(type, value, channel, client) {

    console.log(`Routing: ${type} → ${value}`);

    switch (type) {

      case 'ivr':
        return await handleIVR(value, channel, client);

      case 'process':
        console.log("Run process:", value);
        return;

      case 'queue':
        await channel.play({ media: "sound:queue-thankyou" });
        const bridge = await client.bridges.create({ type: "mixing" });
        await bridge.addChannel({ channel: channel.id });
        await dialQueueMembers(value, client, bridge, channel);
        return;

      case 'extension':
        return await channel.originate({
          endpoint: `SIP/${value}`,
          app: APP_NAME
        });

      case 'callforward':
        return await channel.originate({
          endpoint: `SIP/${value}`,
          app: APP_NAME
        });

      case 'play':
        return await channel.play({ media: `sound:ConVox/${value}` });

      case 'complete':
        await channel.play({ media: "sound:goodbye" });
        await saveCDR(channel, "completed_by_ivr");
        return await channel.hangup();

      case 'ip':
        return await channel.originate({
          endpoint: `SIP/${value}`,
          app: APP_NAME
        });

      case 'callback':
        await db.query(
          "INSERT INTO callback_requests (caller, note) VALUES (?,?)",
          [channel.caller.number, value]
        );
        await channel.play({ media: "sound:queue-thankyou" });
        return await channel.hangup();

      case 'sms':
        console.log("Send SMS:", value);
        await channel.play({ media: "sound:vm-sent" });
        return;

      case 'voicemail':
        await channel.play({ media: "sound:beep" });
        let rec = client.LiveRecording();

        rec.on('RecordingFinished', async (r) => {
          await db.query(
            `INSERT INTO voicemail (user, recording_file) VALUES (?,?)`,
            [value, r.recording.name]
          );
          await channel.play({ media: "sound:vm-goodbye" });
          await channel.hangup();
        });

        return await channel.record({
          name: `vm_${Date.now()}`,
          format: 'wav',
          maxDurationSeconds: 120
        });

      default:
        await channel.play({ media: "sound:invalid" });
        await channel.hangup();
    }
  }

  // ---------------------- MAIN CALL HANDLER ----------------------
  client.on('StasisStart', async (event, channel) => {
    try {
      console.log("Incoming call:", channel.caller.number);
      await channel.answer();

      // Auto-record call
      try {
        await channel.record({
          name: `callrec_${Date.now()}`,
          format: 'wav',
          ifExists: 'overwrite'
        });
      } catch (err) {}

      const did = event.channel.dialplan.exten;

      const routeRes = await db.query(
        `SELECT * FROM xpress_routes WHERE did_num=? AND active='Y'`,
        [did]
      );

      if (routeRes.rows.length === 0) {
        await channel.play({ media: "sound:invalid" });
        return;
      }

      const route = routeRes.rows[0];

      await handleRouting(route.Application_Type, route.Application_Value, channel, client);

    } catch (err) {
      console.error("Error in StasisStart:", err);
    }
  });

  // ---------------------- HANGUP WATCH ----------------------
  client.on('StasisEnd', async (event, channel) => {
    await saveCDR(channel, "caller_hangup");
  });

  client.start(APP_NAME);
  console.log("ARI IVR System Running...");

}).catch(err => console.error("ARI Connect Failed:", err));
