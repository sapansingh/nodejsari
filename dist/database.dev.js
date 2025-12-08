"use strict";

var mysql = require("mysql2/promise");

var db = mysql.createPool({
  host: "192.168.29.72",
  user: "asterisk",
  password: "asterisk",
  database: "Synapse_cc",
  connectionLimit: 10
});
module.exports = db;