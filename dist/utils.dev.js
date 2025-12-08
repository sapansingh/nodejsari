"use strict";

module.exports = {
  sleep: function sleep(ms) {
    return new Promise(function (resolve) {
      return setTimeout(resolve, ms);
    });
  },
  now: function now() {
    return new Date().toISOString().slice(0, 19).replace("T", " ");
  }
};