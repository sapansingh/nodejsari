const pool = require('./database');

function call_log(process, queue_name, actionid, phone_number, called_time, status) {
    const sql = `
        INSERT INTO queue_status 
        (\`process\`, \`queue_name\`, \`actionid\`, \`phone_number\`, \`called_time\`, \`status\`) 
        VALUES (?, ?, ?, ?, ?, ?)
    `;

    pool.query(sql, [process, queue_name, actionid, phone_number, called_time, status], (err, result) => {
        if (err) {
            console.error('Error inserting into queue_status:', err);
        } else {
            console.log('Insert successful:', result);
        }
    });
}


