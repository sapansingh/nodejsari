"use strict";

var db = require("./database");

var _require = require("./config"),
    SERVER_IP = _require.SERVER_IP;

var _require2 = require("./utils"),
    now = _require2.now;

module.exports = function createCDR(channel, did) {
  // Record arrival time immediately
  var callArrival = new Date();
  var CDR = {
    entry_date: now(),
    modified_date: now(),
    phone_number: channel.caller.number || "",
    extension: "",
    uniqueid: channel.id || "",
    channel: channel.name || "",
    call_referenceno: "CR-".concat(Date.now()),
    call_type: "incoming",
    billsec: 0,
    status: "RINGING",
    hangup_cause_code: "",
    call_end_node: "undefined",
    completed_by: "system",
    dialer_status: "",
    call_mode: "",
    process: "",
    traverse_path: "",
    did_num: did,
    route_name: "",
    ivr_node_duration: 0,
    voicemail_node_duration: 0,
    callforward_node_duration: 0,
    recordingstudio_node_duration: 0,
    queue_node_duration: 0,
    ringing_duration: 0,
    call_connect_time: callArrival,
    // Always set on call arrival
    queue_id: "",
    recording_file: "",
    redial_cdr_callid: 0,
    server_ip: SERVER_IP,
    islive: 1
  }; // Timers

  var timers = {
    ringing_start: Date.now(),
    node_start: 0
  };
  return {
    CDR: CDR,
    startNode: function startNode(nodeName) {
      var param = arguments.length > 1 && arguments[1] !== undefined ? arguments[1] : "";
      timers.node_start = Date.now();
      CDR.traverse_path += ">".concat(nodeName);
      CDR.route_name = nodeName;
      if (nodeName === "queue") CDR.queue_id = param;
    },
    endNode: function endNode(nodeName) {
      var dur = (Date.now() - timers.node_start) / 1000;

      switch (nodeName) {
        case "ivr":
          CDR.ivr_node_duration += dur;
          break;

        case "queue":
          CDR.queue_node_duration += dur;
          break;

        case "voicemail":
          CDR.voicemail_node_duration += dur;
          break;

        case "callforward":
          CDR.callforward_node_duration += dur;
          break;

        case "recordingstudio":
          CDR.recordingstudio_node_duration += dur;
          break;
      }
    },
    callAnswered: function callAnswered() {
      // If call answered, update ringing duration and status
      CDR.status = "ANSWER";
      CDR.ringing_duration = (Date.now() - timers.ringing_start) / 1000;
    },
    setRecordingFile: function setRecordingFile(file) {
      CDR.recording_file = file;
    },
    setEndDetails: function setEndDetails(reason) {
      var completedBy = arguments.length > 1 && arguments[1] !== undefined ? arguments[1] : "caller";
      CDR.call_end_node = reason;
      CDR.completed_by = completedBy;
    },
    saveHangup: function saveHangup() {
      var hangupCause,
          SQL,
          _args = arguments;
      return regeneratorRuntime.async(function saveHangup$(_context) {
        while (1) {
          switch (_context.prev = _context.next) {
            case 0:
              hangupCause = _args.length > 0 && _args[0] !== undefined ? _args[0] : "16";
              CDR.modified_date = now(); // Billsec: 0 if never answered, else duration since connect

              if (CDR.status === "ANSWER") {
                CDR.billsec = (Date.now() - new Date(CDR.call_connect_time)) / 1000;
              } else {
                CDR.billsec = 0; // missed call or never answered
              }

              CDR.hangup_cause_code = String(hangupCause);
              CDR.status = "COMPLETED";
              SQL = "\n        INSERT INTO cdr_log_buffer \n        (entry_date, modified_date, phone_number, extension, uniqueid, channel,\n         call_referenceno, call_type, billsec, status, hangup_cause_code, call_end_node,\n         completed_by, dialer_status, call_mode, process, traverse_path, did_num,\n         route_name, ivr_node_duration, voicemail_node_duration, callforward_node_duration,\n         recordingstudio_node_duration, queue_node_duration, ringing_duration,\n         call_connect_time, queue_id, recording_file, redial_cdr_callid,\n         server_ip, islive)\n        VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)\n      ";
              _context.next = 8;
              return regeneratorRuntime.awrap(db.query(SQL, [CDR.entry_date, CDR.modified_date, CDR.phone_number, CDR.extension, CDR.uniqueid, CDR.channel, CDR.call_referenceno, CDR.call_type, CDR.billsec, CDR.status, CDR.hangup_cause_code, CDR.call_end_node, CDR.completed_by, CDR.dialer_status, CDR.call_mode, CDR.process, CDR.traverse_path, CDR.did_num, CDR.route_name, CDR.ivr_node_duration, CDR.voicemail_node_duration, CDR.callforward_node_duration, CDR.recordingstudio_node_duration, CDR.queue_node_duration, CDR.ringing_duration, CDR.call_connect_time, // always a valid datetime
              CDR.queue_id, CDR.recording_file, CDR.redial_cdr_callid, CDR.server_ip, CDR.islive]));

            case 8:
              console.log("📟 CDR Inserted for", CDR.phone_number);

            case 9:
            case "end":
              return _context.stop();
          }
        }
      });
    }
  };
};