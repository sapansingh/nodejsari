"use strict";

var ari = require('ari-client');

var db = require('./Database');

var ARI_URL = 'http://192.168.29.72:8088';
var USERNAME = 'asterisk';
var PASSWORD = 'asterisk';
var APP_NAME = 'callcenter-app';
ari.connect(ARI_URL, USERNAME, PASSWORD).then(function (client) {
  // ---------------------- CDR SAVE ----------------------
  function saveCDR(channel) {
    var reason,
        _args = arguments;
    return regeneratorRuntime.async(function saveCDR$(_context) {
      while (1) {
        switch (_context.prev = _context.next) {
          case 0:
            reason = _args.length > 1 && _args[1] !== undefined ? _args[1] : "completed";
            _context.prev = 1;
            _context.next = 4;
            return regeneratorRuntime.awrap(db.query("INSERT INTO xpress_cdr \n        (caller, callee, start_time, end_time, hangup_reason) \n         VALUES (?,?,?,?,?)", [channel.caller.number, channel.dialplan.exten, new Date(channel.creationtime), new Date(), reason]));

          case 4:
            console.log("CDR Saved.");
            _context.next = 10;
            break;

          case 7:
            _context.prev = 7;
            _context.t0 = _context["catch"](1);
            console.log("CDR Save Failed:", _context.t0);

          case 10:
          case "end":
            return _context.stop();
        }
      }
    }, null, null, [[1, 7]]);
  } // ---------------------- QUEUE LOGIC ----------------------


  function dialQueueMembers(queueName, client, bridge, channel) {
    var agents, _iteratorNormalCompletion, _didIteratorError, _iteratorError, _iterator, _step, row, ext, chan;

    return regeneratorRuntime.async(function dialQueueMembers$(_context3) {
      while (1) {
        switch (_context3.prev = _context3.next) {
          case 0:
            console.log("Queue: Ringing agents...");
            _context3.next = 3;
            return regeneratorRuntime.awrap(db.query("SELECT agent_extension FROM xpress_queue_members WHERE queue_name=?", [queueName]));

          case 3:
            agents = _context3.sent;
            _iteratorNormalCompletion = true;
            _didIteratorError = false;
            _iteratorError = undefined;
            _context3.prev = 7;
            _iterator = agents.rows[Symbol.iterator]();

          case 9:
            if (_iteratorNormalCompletion = (_step = _iterator.next()).done) {
              _context3.next = 26;
              break;
            }

            row = _step.value;
            ext = row.agent_extension;
            console.log("Dial agent:", ext);
            _context3.prev = 13;
            _context3.next = 16;
            return regeneratorRuntime.awrap(client.channels.originate({
              endpoint: "SIP/".concat(ext),
              app: APP_NAME,
              appArgs: "agent"
            }));

          case 16:
            chan = _context3.sent;
            // Add agent to bridge
            chan.on('StasisStart', function _callee(ev, agChannel) {
              return regeneratorRuntime.async(function _callee$(_context2) {
                while (1) {
                  switch (_context2.prev = _context2.next) {
                    case 0:
                      console.log("Agent answered:", agChannel.name);
                      _context2.next = 3;
                      return regeneratorRuntime.awrap(bridge.addChannel({
                        channel: agChannel.id
                      }));

                    case 3:
                    case "end":
                      return _context2.stop();
                  }
                }
              });
            });
            _context3.next = 23;
            break;

          case 20:
            _context3.prev = 20;
            _context3.t0 = _context3["catch"](13);
            console.log("Agent ".concat(ext, " no response"));

          case 23:
            _iteratorNormalCompletion = true;
            _context3.next = 9;
            break;

          case 26:
            _context3.next = 32;
            break;

          case 28:
            _context3.prev = 28;
            _context3.t1 = _context3["catch"](7);
            _didIteratorError = true;
            _iteratorError = _context3.t1;

          case 32:
            _context3.prev = 32;
            _context3.prev = 33;

            if (!_iteratorNormalCompletion && _iterator["return"] != null) {
              _iterator["return"]();
            }

          case 35:
            _context3.prev = 35;

            if (!_didIteratorError) {
              _context3.next = 38;
              break;
            }

            throw _iteratorError;

          case 38:
            return _context3.finish(35);

          case 39:
            return _context3.finish(32);

          case 40:
          case "end":
            return _context3.stop();
        }
      }
    }, null, null, [[7, 28, 32, 40], [13, 20], [33,, 35, 39]]);
  } // ---------------------- IVR HANDLER ----------------------


  function handleIVR(ivrName, channel, client) {
    var pressedDigit, ivrData, ivr, mainivr, repeatCount, seconds_to_wait, ivr_id, playFile, i, optionRes;
    return regeneratorRuntime.async(function handleIVR$(_context4) {
      while (1) {
        switch (_context4.prev = _context4.next) {
          case 0:
            pressedDigit = null;
            channel.on('ChannelDtmfReceived', function (dtmfEvent) {
              pressedDigit = dtmfEvent.digit;
              console.log("IVR Pressed:", pressedDigit);
            });
            _context4.next = 4;
            return regeneratorRuntime.awrap(db.query("\n         SELECT * FROM xpress_ivr xivr \n         JOIN xpress_files xf ON xf.File_id=xivr.voice_file \n         JOIN xpress_ivroption xi ON xi.ivr_id=xivr.ivr_id \n         WHERE xivr.ivr_name=? AND option_num='0'\n    ", [ivrName]));

          case 4:
            ivrData = _context4.sent;

            if (!(ivrData.rows.length === 0)) {
              _context4.next = 7;
              break;
            }

            return _context4.abrupt("return");

          case 7:
            ivr = ivrData.rows[0];
            mainivr = ivr.File_Name;
            repeatCount = ivr.repeats;
            seconds_to_wait = ivr.seconds_to_wait;
            ivr_id = ivr.ivr_id;

            playFile = function playFile() {
              return new Promise(function (resolve) {
                var pb = client.Playback();
                pb.on('PlaybackFinished', function () {
                  return resolve("done");
                });
                channel.play({
                  media: "sound:ConVox/".concat(mainivr)
                }, pb);
              });
            };

            i = 0;

          case 14:
            if (!(i < repeatCount)) {
              _context4.next = 22;
              break;
            }

            if (!pressedDigit) {
              _context4.next = 17;
              break;
            }

            return _context4.abrupt("break", 22);

          case 17:
            _context4.next = 19;
            return regeneratorRuntime.awrap(Promise.race([playFile(), new Promise(function (resolve) {
              var timer = setInterval(function () {
                if (pressedDigit) {
                  clearInterval(timer);
                  resolve("dtmf");
                }
              }, 200);
            })]));

          case 19:
            i++;
            _context4.next = 14;
            break;

          case 22:
            if (pressedDigit) {
              _context4.next = 28;
              break;
            }

            _context4.next = 25;
            return regeneratorRuntime.awrap(channel.play({
              media: "sound:invalid"
            }));

          case 25:
            _context4.next = 27;
            return regeneratorRuntime.awrap(channel.hangup());

          case 27:
            return _context4.abrupt("return");

          case 28:
            _context4.next = 30;
            return regeneratorRuntime.awrap(db.query("SELECT * FROM xpress_ivroption WHERE ivr_id=? AND option_num=?", [ivr_id, pressedDigit]));

          case 30:
            optionRes = _context4.sent;

            if (!(optionRes.rows.length === 0)) {
              _context4.next = 37;
              break;
            }

            _context4.next = 34;
            return regeneratorRuntime.awrap(channel.play({
              media: "sound:invalid"
            }));

          case 34:
            _context4.next = 36;
            return regeneratorRuntime.awrap(channel.hangup());

          case 36:
            return _context4.abrupt("return");

          case 37:
            _context4.next = 39;
            return regeneratorRuntime.awrap(handleRouting(optionRes.rows[0].option_key, optionRes.rows[0].destination, channel, client));

          case 39:
          case "end":
            return _context4.stop();
        }
      }
    });
  } // ---------------------- UNIVERSAL ROUTING ----------------------


  function handleRouting(type, value, channel, client) {
    var bridge, rec;
    return regeneratorRuntime.async(function handleRouting$(_context6) {
      while (1) {
        switch (_context6.prev = _context6.next) {
          case 0:
            console.log("Routing: ".concat(type, " \u2192 ").concat(value));
            _context6.t0 = type;
            _context6.next = _context6.t0 === 'ivr' ? 4 : _context6.t0 === 'process' ? 7 : _context6.t0 === 'queue' ? 9 : _context6.t0 === 'extension' ? 19 : _context6.t0 === 'callforward' ? 22 : _context6.t0 === 'play' ? 25 : _context6.t0 === 'complete' ? 28 : _context6.t0 === 'ip' ? 35 : _context6.t0 === 'callback' ? 38 : _context6.t0 === 'sms' ? 45 : _context6.t0 === 'voicemail' ? 49 : 56;
            break;

          case 4:
            _context6.next = 6;
            return regeneratorRuntime.awrap(handleIVR(value, channel, client));

          case 6:
            return _context6.abrupt("return", _context6.sent);

          case 7:
            console.log("Run process:", value);
            return _context6.abrupt("return");

          case 9:
            _context6.next = 11;
            return regeneratorRuntime.awrap(channel.play({
              media: "sound:queue-thankyou"
            }));

          case 11:
            _context6.next = 13;
            return regeneratorRuntime.awrap(client.bridges.create({
              type: "mixing"
            }));

          case 13:
            bridge = _context6.sent;
            _context6.next = 16;
            return regeneratorRuntime.awrap(bridge.addChannel({
              channel: channel.id
            }));

          case 16:
            _context6.next = 18;
            return regeneratorRuntime.awrap(dialQueueMembers(value, client, bridge, channel));

          case 18:
            return _context6.abrupt("return");

          case 19:
            _context6.next = 21;
            return regeneratorRuntime.awrap(channel.originate({
              endpoint: "SIP/".concat(value),
              app: APP_NAME
            }));

          case 21:
            return _context6.abrupt("return", _context6.sent);

          case 22:
            _context6.next = 24;
            return regeneratorRuntime.awrap(channel.originate({
              endpoint: "SIP/".concat(value),
              app: APP_NAME
            }));

          case 24:
            return _context6.abrupt("return", _context6.sent);

          case 25:
            _context6.next = 27;
            return regeneratorRuntime.awrap(channel.play({
              media: "sound:ConVox/".concat(value)
            }));

          case 27:
            return _context6.abrupt("return", _context6.sent);

          case 28:
            _context6.next = 30;
            return regeneratorRuntime.awrap(channel.play({
              media: "sound:goodbye"
            }));

          case 30:
            _context6.next = 32;
            return regeneratorRuntime.awrap(saveCDR(channel, "completed_by_ivr"));

          case 32:
            _context6.next = 34;
            return regeneratorRuntime.awrap(channel.hangup());

          case 34:
            return _context6.abrupt("return", _context6.sent);

          case 35:
            _context6.next = 37;
            return regeneratorRuntime.awrap(channel.originate({
              endpoint: "SIP/".concat(value),
              app: APP_NAME
            }));

          case 37:
            return _context6.abrupt("return", _context6.sent);

          case 38:
            _context6.next = 40;
            return regeneratorRuntime.awrap(db.query("INSERT INTO callback_requests (caller, note) VALUES (?,?)", [channel.caller.number, value]));

          case 40:
            _context6.next = 42;
            return regeneratorRuntime.awrap(channel.play({
              media: "sound:queue-thankyou"
            }));

          case 42:
            _context6.next = 44;
            return regeneratorRuntime.awrap(channel.hangup());

          case 44:
            return _context6.abrupt("return", _context6.sent);

          case 45:
            console.log("Send SMS:", value);
            _context6.next = 48;
            return regeneratorRuntime.awrap(channel.play({
              media: "sound:vm-sent"
            }));

          case 48:
            return _context6.abrupt("return");

          case 49:
            _context6.next = 51;
            return regeneratorRuntime.awrap(channel.play({
              media: "sound:beep"
            }));

          case 51:
            rec = client.LiveRecording();
            rec.on('RecordingFinished', function _callee2(r) {
              return regeneratorRuntime.async(function _callee2$(_context5) {
                while (1) {
                  switch (_context5.prev = _context5.next) {
                    case 0:
                      _context5.next = 2;
                      return regeneratorRuntime.awrap(db.query("INSERT INTO voicemail (user, recording_file) VALUES (?,?)", [value, r.recording.name]));

                    case 2:
                      _context5.next = 4;
                      return regeneratorRuntime.awrap(channel.play({
                        media: "sound:vm-goodbye"
                      }));

                    case 4:
                      _context5.next = 6;
                      return regeneratorRuntime.awrap(channel.hangup());

                    case 6:
                    case "end":
                      return _context5.stop();
                  }
                }
              });
            });
            _context6.next = 55;
            return regeneratorRuntime.awrap(channel.record({
              name: "vm_".concat(Date.now()),
              format: 'wav',
              maxDurationSeconds: 120
            }));

          case 55:
            return _context6.abrupt("return", _context6.sent);

          case 56:
            _context6.next = 58;
            return regeneratorRuntime.awrap(channel.play({
              media: "sound:invalid"
            }));

          case 58:
            _context6.next = 60;
            return regeneratorRuntime.awrap(channel.hangup());

          case 60:
          case "end":
            return _context6.stop();
        }
      }
    });
  } // ---------------------- MAIN CALL HANDLER ----------------------


  client.on('StasisStart', function _callee3(event, channel) {
    var did, routeRes, route;
    return regeneratorRuntime.async(function _callee3$(_context7) {
      while (1) {
        switch (_context7.prev = _context7.next) {
          case 0:
            _context7.prev = 0;
            console.log("Incoming call:", channel.caller.number);
            _context7.next = 4;
            return regeneratorRuntime.awrap(channel.answer());

          case 4:
            _context7.prev = 4;
            _context7.next = 7;
            return regeneratorRuntime.awrap(channel.record({
              name: "callrec_".concat(Date.now()),
              format: 'wav',
              ifExists: 'overwrite'
            }));

          case 7:
            _context7.next = 11;
            break;

          case 9:
            _context7.prev = 9;
            _context7.t0 = _context7["catch"](4);

          case 11:
            did = event.channel.dialplan.exten;
            _context7.next = 14;
            return regeneratorRuntime.awrap(db.query("SELECT * FROM xpress_routes WHERE did_num=? AND active='Y'", [did]));

          case 14:
            routeRes = _context7.sent;

            if (!(routeRes.rows.length === 0)) {
              _context7.next = 19;
              break;
            }

            _context7.next = 18;
            return regeneratorRuntime.awrap(channel.play({
              media: "sound:invalid"
            }));

          case 18:
            return _context7.abrupt("return");

          case 19:
            route = routeRes.rows[0];
            _context7.next = 22;
            return regeneratorRuntime.awrap(handleRouting(route.Application_Type, route.Application_Value, channel, client));

          case 22:
            _context7.next = 27;
            break;

          case 24:
            _context7.prev = 24;
            _context7.t1 = _context7["catch"](0);
            console.error("Error in StasisStart:", _context7.t1);

          case 27:
          case "end":
            return _context7.stop();
        }
      }
    }, null, null, [[0, 24], [4, 9]]);
  }); // ---------------------- HANGUP WATCH ----------------------

  client.on('StasisEnd', function _callee4(event, channel) {
    return regeneratorRuntime.async(function _callee4$(_context8) {
      while (1) {
        switch (_context8.prev = _context8.next) {
          case 0:
            _context8.next = 2;
            return regeneratorRuntime.awrap(saveCDR(channel, "caller_hangup"));

          case 2:
          case "end":
            return _context8.stop();
        }
      }
    });
  });
  client.start(APP_NAME);
  console.log("ARI IVR System Running...");
})["catch"](function (err) {
  return console.error("ARI Connect Failed:", err);
});