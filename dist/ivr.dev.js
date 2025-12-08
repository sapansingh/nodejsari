"use strict";

var db = require("./database");

var _require = require("./utils"),
    sleep = _require.sleep;

var fs = require("fs");

var path = require("path"); // --------------------- LOGGING ---------------------


function log(message) {
  var logLine = "[".concat(new Date().toISOString(), "] ").concat(message);
  console.log(logLine);
  fs.appendFileSync(path.join(__dirname, "callcenter.log"), logLine + "\n");
}

module.exports = {
  handleIVR: function handleIVR(ivrName, client, channel, CDR, routeHandler) {
    var pressedDigit, currentPlayback, playbackStopped, ivrData, ivr, i, j, res, option;
    return regeneratorRuntime.async(function handleIVR$(_context2) {
      while (1) {
        switch (_context2.prev = _context2.next) {
          case 0:
            log("Starting IVR: ".concat(ivrName));
            CDR.startNode("ivr");
            pressedDigit = null;
            currentPlayback = null;
            playbackStopped = false; // -----------------------------
            // STOP PLAYBACK WHEN DTMF COMES
            // -----------------------------

            channel.on("ChannelDtmfReceived", function _callee(e) {
              return regeneratorRuntime.async(function _callee$(_context) {
                while (1) {
                  switch (_context.prev = _context.next) {
                    case 0:
                      pressedDigit = e.digit;
                      playbackStopped = true;
                      log("DTMF received during IVR: ".concat(pressedDigit)); // stop the playback immediately

                      _context.prev = 3;

                      if (!currentPlayback) {
                        _context.next = 8;
                        break;
                      }

                      _context.next = 7;
                      return regeneratorRuntime.awrap(currentPlayback.stop());

                    case 7:
                      log("Playback stopped successfully");

                    case 8:
                      _context.next = 13;
                      break;

                    case 10:
                      _context.prev = 10;
                      _context.t0 = _context["catch"](3);
                      log("Playback stop error: ".concat(_context.t0));

                    case 13:
                    case "end":
                      return _context.stop();
                  }
                }
              }, null, null, [[3, 10]]);
            }); // -----------------------------
            // GET IVR DATA
            // -----------------------------

            _context2.next = 8;
            return regeneratorRuntime.awrap(db.query("\n      SELECT * FROM xpress_ivr xivr\n      JOIN xpress_files xf ON xf.File_id=xivr.voice_file\n      JOIN xpress_ivroption xi ON xi.ivr_id=xivr.ivr_id\n      WHERE xivr.ivr_name=? AND option_num='0'\n    ", [ivrName]));

          case 8:
            ivrData = _context2.sent;

            if (!(ivrData[0].length === 0)) {
              _context2.next = 12;
              break;
            }

            log("No IVR data found for ".concat(ivrName));
            return _context2.abrupt("return");

          case 12:
            ivr = ivrData[0][0];
            log("IVR File: ".concat(ivr.File_Name, ", Repeats: ").concat(ivr.repeats, ", Wait: ").concat(ivr.seconds_to_wait, "s")); // -----------------------------
            // PLAY IVR + WAIT FOR DIGITS
            // -----------------------------

            i = 0;

          case 15:
            if (!(i < ivr.repeats)) {
              _context2.next = 36;
              break;
            }

            if (!pressedDigit) {
              _context2.next = 18;
              break;
            }

            return _context2.abrupt("break", 36);

          case 18:
            log("Playing IVR audio ".concat(i + 1, "/").concat(ivr.repeats, ": ").concat(ivr.File_Name));
            currentPlayback = client.Playback();
            _context2.next = 22;
            return regeneratorRuntime.awrap(channel.play({
              media: "sound:ConVox/".concat(ivr.File_Name)
            }, currentPlayback));

          case 22:
            j = 0;

          case 23:
            if (!(j < ivr.seconds_to_wait * 5)) {
              _context2.next = 31;
              break;
            }

            if (!(pressedDigit || playbackStopped)) {
              _context2.next = 26;
              break;
            }

            return _context2.abrupt("break", 31);

          case 26:
            _context2.next = 28;
            return regeneratorRuntime.awrap(sleep(200));

          case 28:
            j++;
            _context2.next = 23;
            break;

          case 31:
            if (!pressedDigit) {
              _context2.next = 33;
              break;
            }

            return _context2.abrupt("break", 36);

          case 33:
            i++;
            _context2.next = 15;
            break;

          case 36:
            CDR.endNode("ivr"); // -----------------------------
            // NO DTMF → HANGUP
            // -----------------------------

            if (pressedDigit) {
              _context2.next = 42;
              break;
            }

            log("No DTMF received for IVR: ".concat(ivrName, " \u2192 Hanging up"));
            _context2.next = 41;
            return regeneratorRuntime.awrap(channel.play({
              media: "sound:invalid"
            }));

          case 41:
            return _context2.abrupt("return", channel.hangup());

          case 42:
            // -----------------------------
            // PROCESS VALID OPTION
            // -----------------------------
            log("DTMF pressed: ".concat(pressedDigit, " \u2192 Fetching option"));
            _context2.next = 45;
            return regeneratorRuntime.awrap(db.query("SELECT * FROM xpress_ivroption WHERE ivr_id=? AND option_num=?", [ivr.ivr_id, pressedDigit]));

          case 45:
            res = _context2.sent;

            if (!(res[0].length === 0)) {
              _context2.next = 51;
              break;
            }

            log("Invalid IVR option for DTMF: ".concat(pressedDigit, " \u2192 Hanging up"));
            _context2.next = 50;
            return regeneratorRuntime.awrap(channel.play({
              media: "sound:invalid"
            }));

          case 50:
            return _context2.abrupt("return", channel.hangup());

          case 51:
            option = res[0][0];
            log("IVR selection: ".concat(pressedDigit, " \u2192 Type: ").concat(option.option_key, ", Destination: ").concat(option.destination));
            _context2.next = 55;
            return regeneratorRuntime.awrap(routeHandler(option.option_key, option.destination));

          case 55:
            log("IVR ".concat(ivrName, " handling completed for DTMF: ").concat(pressedDigit));

          case 56:
          case "end":
            return _context2.stop();
        }
      }
    });
  }
};