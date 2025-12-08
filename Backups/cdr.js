const db = require("./database");
const { SERVER_IP } = require("./config");
const { now } = require("./utils");

module.exports = function createCDR(channel, did) {
  // Call arrival time (valid timestamp)
  const callArrival = new Date();

  let CDR = {
    entry_date: now(),                          // always valid datetime
    modified_date: now(),                       // always valid datetime
    phone_number: channel.caller?.number || "",
    extension: "",
    uniqueid: channel.id || "",
    channel: channel.name || "",
    call_referenceno: `CR-${Date.now()}`,
    call_type: "incoming",
    billsec: 0,
    status: "RINGING",
    hangup_cause_code: "",
    call_end_node: "undefined",                 // default node
    completed_by: "system",
    dialer_status: "",
    call_mode: "",
    process: "",
    traverse_path: "",                          // enlarged VARCHAR(1000)
    did_num: did,
    route_name: "",
    ivr_node_duration: 0,
    voicemail_node_duration: 0,
    callforward_node_duration: 0,
    recordingstudio_node_duration: 0,
    queue_node_duration: 0,
    ringing_duration: 0,
    call_connect_time: callArrival,             // always valid datetime
    queue_id: "",
    recording_file: "",
    redial_cdr_callid: 0,
    server_ip: SERVER_IP,
    islive: 1
  };

  // Timers
  let timers = {
    ringing_start: Date.now(),
    node_start: 0
  };

  return {
    CDR,

    // Start node + track duration
    startNode(nodeName, param = "") {
      timers.node_start = Date.now();
      CDR.traverse_path += `>${nodeName}`;
      CDR.route_name = nodeName;

      if (nodeName === "queue") {
        CDR.queue_id = param;
      }
    },

    // End node + calculate duration
    endNode(nodeName) {
      const dur = (Date.now() - timers.node_start) / 1000;
      switch (nodeName) {
        case "ivr": CDR.ivr_node_duration += dur; break;
        case "queue": CDR.queue_node_duration += dur; break;
        case "voicemail": CDR.voicemail_node_duration += dur; break;
        case "callforward": CDR.callforward_node_duration += dur; break;
        case "recordingstudio": CDR.recordingstudio_node_duration += dur; break;
      }
    },

    // Call answered
    callAnswered() {
      CDR.status = "ANSWER";
      CDR.ringing_duration = (Date.now() - timers.ringing_start) / 1000;
    },

    // Set recording filename
    setRecordingFile(file) {
      CDR.recording_file = file;
    },

async setEndDetails(reason, completedBy = "caller") {
  CDR.call_end_node = reason;
  CDR.completed_by = completedBy;
  return Promise.resolve(); // now it's awaitable
},

    // Save CDR at hangup
    async saveHangup(hangupCause = "16") {
      CDR.modified_date = now();

      // Billsec calculation
      if (CDR.status === "ANSWER") {
        CDR.billsec = (Date.now() - new Date(CDR.call_connect_time)) / 1000;
      } else {
        CDR.billsec = 0;
      }

      CDR.hangup_cause_code = String(hangupCause);
      CDR.status = "COMPLETED";

      const SQL = `
        INSERT INTO cdr_log_buffer 
        (entry_date, modified_date, phone_number, extension, uniqueid, channel,
         call_referenceno, call_type, billsec, status, hangup_cause_code, call_end_node,
         completed_by, dialer_status, call_mode, process, traverse_path, did_num,
         route_name, ivr_node_duration, voicemail_node_duration, callforward_node_duration,
         recordingstudio_node_duration, queue_node_duration, ringing_duration,
         call_connect_time, queue_id, recording_file, redial_cdr_callid,
         server_ip, islive)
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
        CDR.billsec,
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
        CDR.ivr_node_duration,
        CDR.voicemail_node_duration,
        CDR.callforward_node_duration,
        CDR.recordingstudio_node_duration,
        CDR.queue_node_duration,
        CDR.ringing_duration,
        CDR.call_connect_time,
        CDR.queue_id,
        CDR.recording_file,
        CDR.redial_cdr_callid,
        CDR.server_ip,
        CDR.islive
      ]);

      console.log("📟 CDR Inserted for", CDR.phone_number);
    }
  };
};
