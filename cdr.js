const db = require("./database");
const { SERVER_IP } = require("./config");
const { now } = require("./utils");

module.exports = async function createCDR(channel, did) {

  const callArrival = new Date();
  const phone = channel?.caller?.number || "";

  /* ---------------- Route lookup ---------------- */
  let routeName = "NA";
  try {
    const [rows] = await db.query(
      "SELECT Route_Name FROM xpress_routes WHERE did_num=? LIMIT 1",
      [did]
    );
    if (rows.length) routeName = rows[0].Route_Name;
  } catch (e) {
    console.error("Route lookup error:", e.message);
  }

  /* ---------------- CDR Object ---------------- */
  let CDR = {
    entry_date: now(),
    modified_date: now(),
    phone_number: phone,
    extension: "",
    uniqueid: channel.id || "",
    channel: channel.name || "",
    call_referenceno: `${phone}${Date.now()}`, // Perl compatible
    call_type: "incoming",
    billsec: 0,
    status: "RINGING",
    hangup_cause_code: "",
    call_end_node: "",
    completed_by: "",
    dialer_status: "",
    call_mode: "inbound",
    process: "",
    traverse_path: `Route_Name:${routeName}~DNID:${did}~ANI:${phone}`,
    did_num: did,
    route_name: routeName,

    ivr_node_duration: 0,
    voicemail_node_duration: 0,
    callforward_node_duration: 0,
    recordingstudio_node_duration: 0,
    queue_node_duration: 0,
    ringing_duration: 0,

    call_connect_time: null,
    queue_id: "",
    recording_file: "",
    redial_cdr_callid: 0,
    server_ip: SERVER_IP,
    islive: 1
  };

  /* ---------------- Timers ---------------- */
  let timers = {
    ringing_start: Date.now(),
    node_start: null
  };

  return {

    CDR,

    /* ---------- EXISTING FUNCTION ---------- */
    startNode(nodeName, param = "") {
      timers.node_start = Date.now();
      CDR.call_end_node = nodeName;
      CDR.traverse_path += `>${nodeName}`;

      if (nodeName === "queue") {
        CDR.queue_id = param;
      }
    },

    /* ---------- EXISTING FUNCTION ---------- */
    endNode(nodeName) {
      if (!timers.node_start) return;
      const dur = (Date.now() - timers.node_start) / 1000;
      timers.node_start = null;

      switch (nodeName) {
        case "ivr": CDR.ivr_node_duration += dur; break;
        case "queue": CDR.queue_node_duration += dur; break;
        case "voicemail": CDR.voicemail_node_duration += dur; break;
        case "callforward": CDR.callforward_node_duration += dur; break;
        case "recordingstudio": CDR.recordingstudio_node_duration += dur; break;
      }
    },

    /* ---------- EXISTING FUNCTION ---------- */
    callAnswered() {
      CDR.status = "ANSWER";
      CDR.call_connect_time = new Date();
      CDR.ringing_duration =
        (Date.now() - timers.ringing_start) / 1000;
    },

    /* ---------- EXISTING FUNCTION ---------- */
    setRecordingFile(file) {
      CDR.recording_file = file;
    },

    /* ---------- EXISTING FUNCTION ---------- */
    async setEndDetails(reason, completedBy = "caller") {
      CDR.call_end_node = reason;
      CDR.completed_by = completedBy;
      return Promise.resolve();
    },

    /* ---------- EXISTING FUNCTION ---------- */
    async saveHangup(hangupCause = "16") {
      CDR.modified_date = now();
      CDR.hangup_cause_code = String(hangupCause);
      CDR.status = "COMPLETED";

      if (CDR.call_connect_time) {
        CDR.billsec =
          (Date.now() - new Date(CDR.call_connect_time)) / 1000;
        CDR.dialer_status = "ANSWERED";
      } else {
        CDR.billsec = 0;
        CDR.dialer_status = "ABANDONED";
      }

      const SQL = `
        INSERT INTO cdr_log_buffer
        (
          entry_date, modified_date, phone_number, extension, uniqueid, channel,
          call_referenceno, call_type, billsec, status, hangup_cause_code,
          call_end_node, completed_by, dialer_status, call_mode, process,
          traverse_path, did_num, route_name,
          ivr_node_duration, voicemail_node_duration, callforward_node_duration,
          recordingstudio_node_duration, queue_node_duration, ringing_duration,
          call_connect_time, queue_id, recording_file,
          redial_cdr_callid, server_ip, islive
        )
        VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
      `;

      await db.query(SQL, [
        CDR.entry_date,
        CDR.modified_date,
        CDR.phone_number,
        CDR.extension,
        CDR.uniqueid,
        CDR.channel,
        CDR.call_referenceno,
        CDR.call_type,
        Math.floor(CDR.billsec),
        CDR.status,
        CDR.hangup_cause_code,
        CDR.call_end_node,
        CDR.completed_by,
        CDR.dialer_status,
        CDR.call_mode,
        CDR.process,
        CDR.traverse_path,
        CDR.did_num,
        CDR.route_name,
        Math.floor(CDR.ivr_node_duration),
        Math.floor(CDR.voicemail_node_duration),
        Math.floor(CDR.callforward_node_duration),
        Math.floor(CDR.recordingstudio_node_duration),
        Math.floor(CDR.queue_node_duration),
        Math.floor(CDR.ringing_duration),
        CDR.call_connect_time,
        CDR.queue_id,
        CDR.recording_file,
        CDR.redial_cdr_callid,
        CDR.server_ip,
        CDR.islive
      ]);

      console.log("📞 CDR inserted:", CDR.call_referenceno);
    }
  };
};
