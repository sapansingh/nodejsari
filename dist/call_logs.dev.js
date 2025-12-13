"use strict";

var pool = require('./database');

function call_log(process, queue_name, actionid, phone_number, called_time, status) {
  var sql = "\n        INSERT INTO queue_status \n        (`process`, `queue_name`, `actionid`, `phone_number`, `called_time`, `status`) \n        VALUES (?, ?, ?, ?, ?, ?)\n    ";
  pool.query(sql, [process, queue_name, actionid, phone_number, called_time, status], function (err, result) {
    if (err) {
      console.error('Error inserting into queue_status:', err);
    } else {
      console.log('Insert successful:', result);
    }
  });
}